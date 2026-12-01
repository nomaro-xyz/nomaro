// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title NomaroMarginMath
/// @notice Margin arithmetic for a linear perpetual position sketch: profit and loss at a price, fees, funding, equity,
///         maintenance requirement, share of the initial margin, and the approximate liquidation price.
///         The site runs the same integer arithmetic in the browser (src/lib/margin/math.ts) and can compare both results.
/// @dev Units: prices have 8 decimals (Chainlink style), USD amounts have 6 decimals (micro-USD), rates are parts per million
///      (ppm, 1e6 = 100 %). Every division truncates toward zero, exactly like BigInt division in JavaScript.
///      This is a model of a generic linear contract. Real venues use their own mark price, fee tiers, funding schedule
///      and liquidation engine, so a venue's numbers can differ.
library NomaroMarginMath {
    uint256 internal constant PPM = 1_000_000;
    uint256 internal constant MAX_MAINT_PPM = 500_000; // 50 %
    uint256 internal constant MAX_FEE_PPM = 50_000; // 5 % per side
    int256 internal constant MAX_FUNDING_PPM = 1_000_000; // +/-100 % of entry notional over the sketch
    uint256 internal constant MAX_USD = 1e15 * 1e6; // one quadrillion USD, far above any real position
    uint256 internal constant MAX_PRICE = 1e12 * 1e8; // one trillion USD per unit

    // Validation bits (also the bits of NomaroSketchSeal.checkReveal for an invalid sketch).
    uint256 internal constant V_ENTRY = 1 << 0; // entry price is zero or above MAX_PRICE
    uint256 internal constant V_NOTIONAL = 1 << 1; // notional is zero or above MAX_USD
    uint256 internal constant V_MARGIN = 1 << 2; // margin is zero or above MAX_USD
    uint256 internal constant V_MAINT = 1 << 3; // maintenance rate above 50 %
    uint256 internal constant V_FEE = 1 << 4; // fee rate above 5 %
    uint256 internal constant V_FUNDING = 1 << 5; // funding beyond +/-100 %

    /// @notice One position sketch. Nothing here is a real position: it is the trader's own what-if.
    struct Sketch {
        bool isLong;
        uint64 entryPrice; // 8 decimals
        uint64 notional; // micro-USD, position size at entry
        uint64 margin; // micro-USD, initial margin
        uint32 maintPpm; // maintenance margin rate, of position value at the checked price
        uint32 feePpm; // fee rate charged on entry notional and again on exit notional
        int32 fundingPpm; // funding this position pays (+) or receives (-) over the sketch, of entry notional
    }

    struct Outcome {
        int256 pnl; // price profit or loss, micro-USD, before fees and funding
        uint256 exitNotional; // position value at the checked price
        uint256 fees; // entry + exit fee
        int256 funding; // paid (+) or received (-)
        int256 equity; // margin + pnl - fees - funding
        uint256 maintReq; // exitNotional * maintPpm
        int256 pnlOfMarginPpm; // pnl / margin, ppm (the order's example: -300000 = -30 %)
        int256 equityOfMarginPpm; // equity / margin, ppm (share of the initial margin left)
        bool liquidated; // equity <= maintenance requirement at this price
        uint256 liqPrice; // approximate liquidation price, 8 decimals (0 when hasLiqPrice is false)
        bool hasLiqPrice; // false: a long that cannot be liquidated above zero, or a short that is under water at any price
    }

    /// @notice Validation bitmask; 0 = valid.
    function validate(Sketch memory s) internal pure returns (uint256 bits) {
        if (s.entryPrice == 0 || s.entryPrice > MAX_PRICE) bits |= V_ENTRY;
        if (s.notional == 0 || s.notional > MAX_USD) bits |= V_NOTIONAL;
        if (s.margin == 0 || s.margin > MAX_USD) bits |= V_MARGIN;
        if (s.maintPpm > MAX_MAINT_PPM) bits |= V_MAINT;
        if (s.feePpm > MAX_FEE_PPM) bits |= V_FEE;
        if (int256(s.fundingPpm) > MAX_FUNDING_PPM || int256(s.fundingPpm) < -MAX_FUNDING_PPM) bits |= V_FUNDING;
    }

    /// @notice Price profit or loss: side * notional * (price - entry) / entry.
    function pnlAt(Sketch memory s, uint256 price) internal pure returns (int256) {
        int256 move = int256(price) - int256(uint256(s.entryPrice));
        int256 raw = (int256(uint256(s.notional)) * move) / int256(uint256(s.entryPrice));
        return s.isLong ? raw : -raw;
    }

    /// @notice Full outcome of the sketch at `price` (8 decimals). Assumes validate(s) == 0 and price <= MAX_PRICE.
    function outcomeAt(Sketch memory s, uint256 price) internal pure returns (Outcome memory o) {
        uint256 n = s.notional;
        o.pnl = pnlAt(s, price);
        o.exitNotional = (n * price) / s.entryPrice;
        o.fees = (n * s.feePpm) / PPM + (o.exitNotional * s.feePpm) / PPM;
        o.funding = (int256(n) * int256(s.fundingPpm)) / int256(PPM);
        o.equity = int256(uint256(s.margin)) + o.pnl - int256(o.fees) - o.funding;
        o.maintReq = (o.exitNotional * s.maintPpm) / PPM;
        o.pnlOfMarginPpm = (o.pnl * int256(PPM)) / int256(uint256(s.margin));
        o.equityOfMarginPpm = (o.equity * int256(PPM)) / int256(uint256(s.margin));
        o.liquidated = o.equity <= int256(o.maintReq);
        (o.liqPrice, o.hasLiqPrice) = liquidationPrice(s);
    }

    /// @notice Approximate liquidation price: where equity meets the maintenance requirement, with the exit fee counted.
    ///         Long:  P = entry * (N - M + entryFee + funding) / (N * (1 - fee - maint))
    ///         Short: P = entry * (N + M - entryFee - funding) / (N * (1 + fee + maint))
    function liquidationPrice(Sketch memory s) internal pure returns (uint256 price, bool exists) {
        int256 n = int256(uint256(s.notional));
        int256 entryFee = (n * int256(uint256(s.feePpm))) / int256(PPM);
        int256 funding = (n * int256(s.fundingPpm)) / int256(PPM);
        int256 m = int256(uint256(s.margin));
        int256 rate = int256(uint256(s.feePpm) + uint256(s.maintPpm));
        int256 num;
        int256 den;
        if (s.isLong) {
            num = n - m + entryFee + funding;
            den = (n * (int256(PPM) - rate)) / int256(PPM);
        } else {
            num = n + m - entryFee - funding;
            den = (n * (int256(PPM) + rate)) / int256(PPM);
        }
        if (num <= 0 || den <= 0) return (0, false);
        price = (uint256(num) * uint256(s.entryPrice)) / uint256(den);
        exists = true;
    }
}
