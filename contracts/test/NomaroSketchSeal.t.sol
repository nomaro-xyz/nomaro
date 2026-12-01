// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NomaroSketchSeal} from "../src/NomaroSketchSeal.sol";
import {NomaroMarginMath} from "../src/NomaroMarginMath.sol";
import {NomaroTestFeed} from "./NomaroTestFeed.sol";

/// @dev A contract that is not a feed at all (hostile: returns garbage / reverts).
contract NomaroNotAFeed {
    fallback() external {
        revert("nope");
    }
}

contract NomaroSketchSealTest is Test {
    NomaroSketchSeal seal;
    NomaroTestFeed feed;
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    bytes32 constant SALT = keccak256("salt-1");

    function setUp() public {
        vm.warp(1_800_000_000);
        seal = new NomaroSketchSeal();
        feed = new NomaroTestFeed(8);
        feed.push(2000e8, block.timestamp - 60);
    }

    function _example() internal pure returns (NomaroMarginMath.Sketch memory s) {
        // The order's example: long, $1,000 notional, $100 margin.
        s = NomaroMarginMath.Sketch({
            isLong: true,
            entryPrice: 2000e8,
            notional: 1000e6,
            margin: 100e6,
            maintPpm: 0,
            feePpm: 0,
            fundingPpm: 0
        });
    }

    function _sealAs(address who, NomaroMarginMath.Sketch memory s, uint64 checkAt) internal returns (uint256 id) {
        bytes32 c = seal.commitmentOf(who, s, SALT);
        vm.prank(who);
        id = seal.seal(c, address(feed), checkAt);
    }

    // ---------------------------------------------------------------- math

    function test_OrderExample_minus3pct_is_minus30pct_of_margin() public view {
        NomaroMarginMath.Outcome memory o = seal.previewAt(_example(), 1940e8);
        assertEq(o.pnl, -30e6, "-$30");
        assertEq(o.pnlOfMarginPpm, -300_000, "-30 % of margin");
        assertEq(o.equity, 70e6, "$70 left");
        assertEq(o.equityOfMarginPpm, 700_000);
        assertFalse(o.liquidated);
        assertTrue(o.hasLiqPrice);
        assertEq(o.liqPrice, 1800e8, "-10 % with no fees and no maintenance");
    }

    function test_Short_mirrors_long() public view {
        NomaroMarginMath.Sketch memory s = _example();
        s.isLong = false;
        NomaroMarginMath.Outcome memory o = seal.previewAt(s, 1940e8);
        assertEq(o.pnl, 30e6);
        assertEq(o.liqPrice, 2200e8);
    }

    function test_Fees_funding_maintenance() public view {
        NomaroMarginMath.Sketch memory s = _example();
        s.feePpm = 500; // 0.05 % per side
        s.fundingPpm = 1000; // pays 0.1 %
        s.maintPpm = 5000; // 0.5 %
        NomaroMarginMath.Outcome memory o = seal.previewAt(s, 1940e8);
        assertEq(o.fees, 500_000 + 485_000); // 0.5 USD + 0.485 USD
        assertEq(o.funding, 1e6);
        assertEq(o.equity, 100e6 - 30e6 - 985_000 - 1e6);
        assertEq(o.maintReq, 4_850_000);
        // liquidation: entry * (N - M + fee + funding) / (N * (1 - fee - maint))
        uint256 num = 1000e6 - 100e6 + 500_000 + 1e6;
        uint256 den = (1000e6 * (1e6 - 5500)) / 1e6;
        assertEq(o.liqPrice, (num * 2000e8) / den);
        // one cent below the (truncated) liquidation price the long is liquidated; one dollar above it is not
        NomaroMarginMath.Outcome memory at = seal.previewAt(s, uint64(o.liqPrice - 1e6));
        assertTrue(at.liquidated);
        NomaroMarginMath.Outcome memory above = seal.previewAt(s, uint64(o.liqPrice + 1e8));
        assertFalse(above.liquidated);
    }

    function test_Long_with_margin_above_notional_has_no_liq_price() public view {
        NomaroMarginMath.Sketch memory s = _example();
        s.margin = 1500e6;
        (uint256 p, bool exists) = seal.liquidationPriceOf(s);
        assertEq(p, 0);
        assertFalse(exists);
    }

    function test_Shrink_halves_the_loss_share() public view {
        NomaroMarginMath.Sketch memory a = _example();
        NomaroMarginMath.Sketch memory b = _example();
        b.notional = 500e6;
        assertEq(seal.previewAt(a, 1940e8).pnlOfMarginPpm, -300_000);
        assertEq(seal.previewAt(b, 1940e8).pnlOfMarginPpm, -150_000);
    }

    function test_PreviewMany() public view {
        uint64[] memory prices = new uint64[](3);
        prices[0] = 1800e8;
        prices[1] = 2000e8;
        prices[2] = 2200e8;
        NomaroMarginMath.Outcome[] memory out = seal.previewMany(_example(), prices);
        assertEq(out.length, 3);
        assertEq(out[0].pnl, -100e6);
        assertTrue(out[0].liquidated);
        assertEq(out[1].pnl, 0);
        assertEq(out[2].pnl, 100e6);
    }

    function test_Invalid_sketch_reverts_with_bits() public {
        NomaroMarginMath.Sketch memory s = _example();
        s.entryPrice = 0;
        s.margin = 0;
        s.maintPpm = 600_000;
        s.feePpm = 60_000;
        s.fundingPpm = 2_000_000;
        uint256 bits = seal.validateSketch(s);
        assertEq(bits, (1 << 0) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5));
        vm.expectRevert(abi.encodeWithSelector(NomaroSketchSeal.InvalidSketch.selector, bits));
        seal.previewAt(s, 1e8);
    }

    function test_Price_zero_reverts() public {
        vm.expectRevert(NomaroSketchSeal.PriceOutOfRange.selector);
        seal.previewAt(_example(), 0);
    }

    // ---------------------------------------------------------------- seal

    function test_Seal_records_and_emits() public {
        uint64 checkAt = uint64(block.timestamp + 1 days);
        bytes32 c = seal.commitmentOf(alice, _example(), SALT);
        vm.expectEmit(true, true, true, true);
        emit NomaroSketchSeal.Sealed(1, alice, address(feed), c, checkAt, feed.latest());
        vm.prank(alice);
        uint256 id = seal.seal(c, address(feed), checkAt);
        assertEq(id, 1);
        NomaroSketchSeal.Seal memory s = seal.getSeal(1);
        assertEq(s.sealer, alice);
        assertEq(s.commitment, c);
        assertEq(uint8(s.status), 1);
        assertEq(seal.sealCount(), 1);
        assertEq(seal.sealedBy(alice), 1);
    }

    function test_Seal_refusals() public {
        NomaroNotAFeed bad = new NomaroNotAFeed();
        uint64 now_ = uint64(block.timestamp);
        assertEq(seal.checkSeal(bytes32(0), address(feed), now_ + 1 days), seal.R_EMPTY_COMMITMENT());
        assertEq(seal.checkSeal(bytes32(uint256(1)), address(feed), now_ + 10 minutes), seal.R_CHECK_TOO_SOON());
        assertEq(seal.checkSeal(bytes32(uint256(1)), address(feed), now_ + 400 days), seal.R_CHECK_TOO_FAR());
        assertEq(seal.checkSeal(bytes32(uint256(1)), address(0xdead), now_ + 1 days), seal.R_FEED_NO_CODE());
        assertEq(seal.checkSeal(bytes32(uint256(1)), address(bad), now_ + 1 days), seal.R_FEED_UNREADABLE());
        NomaroTestFeed empty = new NomaroTestFeed(8);
        assertEq(seal.checkSeal(bytes32(uint256(1)), address(empty), now_ + 1 days), seal.R_FEED_NO_PRICE());
        NomaroTestFeed weird = new NomaroTestFeed(30);
        assertEq(seal.checkSeal(bytes32(uint256(1)), address(weird), now_ + 1 days), seal.R_FEED_UNREADABLE());
        vm.expectRevert(abi.encodeWithSelector(NomaroSketchSeal.Refused.selector, seal.R_EMPTY_COMMITMENT()));
        seal.seal(bytes32(0), address(feed), now_ + 1 days);
    }

    // ---------------------------------------------------------------- reveal

    function test_Reveal_settles_at_first_round_after_check() public {
        uint64 checkAt = uint64(block.timestamp + 1 days);
        uint256 id = _sealAs(alice, _example(), checkAt);
        feed.push(1990e8, checkAt - 100); // before the check time
        vm.warp(checkAt + 600);
        uint80 first = feed.push(1940e8, checkAt + 30); // first at/after check
        feed.push(2100e8, checkAt + 500); // a later, nicer round
        assertEq(seal.checkReveal(id, _example(), SALT, first), 0);
        assertEq(seal.checkReveal(id, _example(), SALT, first + 1), seal.R_ROUND_NOT_FIRST());
        assertEq(seal.checkReveal(id, _example(), SALT, first - 1), seal.R_ROUND_TOO_EARLY());
        vm.prank(bob); // anyone holding the preimage may reveal
        seal.reveal(id, _example(), SALT, first);
        NomaroSketchSeal.Settlement memory st = seal.getSettlement(id);
        assertEq(st.price, 1940e8);
        assertEq(int256(st.pnl), -30e6);
        assertEq(int256(st.pnlOfMarginPpm), -300_000);
        assertEq(uint8(seal.getSeal(id).status), 2);
        assertEq(seal.revealCount(), 1);
        assertEq(seal.revealedBy(alice), 1);
        assertEq(seal.checkReveal(id, _example(), SALT, first), seal.R_ALREADY_REVEALED());
        vm.expectRevert(abi.encodeWithSelector(NomaroSketchSeal.Refused.selector, seal.R_ALREADY_REVEALED()));
        seal.reveal(id, _example(), SALT, first);
    }

    function test_Reveal_wrong_preimage_and_other_sealer() public {
        uint64 checkAt = uint64(block.timestamp + 1 hours);
        uint256 id = _sealAs(alice, _example(), checkAt);
        vm.warp(checkAt + 10);
        uint80 r = feed.push(1950e8, checkAt + 5);
        NomaroMarginMath.Sketch memory other = _example();
        other.notional = 2000e6; // claim a different size afterwards
        assertEq(seal.checkReveal(id, other, SALT, r), seal.R_WRONG_PREIMAGE());
        assertEq(seal.checkReveal(id, _example(), keccak256("other"), r), seal.R_WRONG_PREIMAGE());
        // a copy of alice's commitment sealed by bob cannot be revealed with alice's preimage
        bytes32 c = seal.commitmentOf(alice, _example(), SALT);
        vm.warp(block.timestamp - 20);
        vm.prank(bob);
        uint256 id2 = seal.seal(c, address(feed), uint64(block.timestamp + 1 hours));
        vm.warp(block.timestamp + 2 hours);
        uint80 r2 = feed.push(1950e8, block.timestamp - 1);
        assertEq(seal.checkReveal(id2, _example(), SALT, r2) & seal.R_WRONG_PREIMAGE(), seal.R_WRONG_PREIMAGE());
    }

    function test_Reveal_too_early_and_lapsed() public {
        uint64 checkAt = uint64(block.timestamp + 1 hours);
        uint256 id = _sealAs(alice, _example(), checkAt);
        uint80 r = feed.push(1950e8, block.timestamp);
        assertEq(seal.checkReveal(id, _example(), SALT, r) & seal.R_NOT_YET(), seal.R_NOT_YET());
        vm.warp(checkAt + 30 days);
        assertTrue(seal.isLapsed(id));
        assertEq(seal.checkReveal(id, _example(), SALT, r) & seal.R_LAPSED(), seal.R_LAPSED());
        assertEq(seal.checkReveal(99, _example(), SALT, r), seal.R_UNKNOWN_SEAL());
    }

    function test_Reveal_hostile_feeds() public {
        uint64 checkAt = uint64(block.timestamp + 1 hours);
        uint256 id = _sealAs(alice, _example(), checkAt);
        vm.warp(checkAt + 100);
        uint80 r = feed.push(1950e8, checkAt + 50);
        feed.setModes(false, true); // history reads revert
        assertEq(seal.checkReveal(id, _example(), SALT, r), seal.R_ROUND_UNREADABLE());
        feed.setModes(true, false); // everything reverts
        assertEq(seal.checkReveal(id, _example(), SALT, r), seal.R_ROUND_UNREADABLE());
        feed.setModes(false, false);
        uint80 neg = feed.push(-1, checkAt + 60);
        assertEq(seal.checkReveal(id, _example(), SALT, neg), seal.R_ROUND_UNREADABLE());
        assertEq(seal.checkReveal(id, _example(), SALT, r + 50), seal.R_ROUND_UNREADABLE());
    }

    function test_Reveal_refuses_results_that_do_not_fit() public {
        // A sub-microcent entry settled at a huge price: pnl beyond int128 must be refused, not wrapped.
        NomaroMarginMath.Sketch memory s = NomaroMarginMath.Sketch(true, 1, uint64(1e18), 1, 0, 0, 0);
        uint64 checkAt = uint64(block.timestamp + 1 hours);
        uint256 id = _sealAs(alice, s, checkAt);
        vm.warp(checkAt + 1);
        uint80 r = feed.push(int256(uint256(1e19)), checkAt);
        assertEq(seal.checkReveal(id, s, SALT, r), seal.R_RESULT_RANGE());
        vm.expectRevert(abi.encodeWithSelector(NomaroSketchSeal.Refused.selector, seal.R_RESULT_RANGE()));
        seal.reveal(id, s, SALT, r);
    }

    function test_Reveal_scales_18_decimal_feed() public {
        NomaroTestFeed f18 = new NomaroTestFeed(18);
        f18.push(2000e18, block.timestamp);
        uint64 checkAt = uint64(block.timestamp + 2 hours);
        bytes32 c = seal.commitmentOf(alice, _example(), SALT);
        vm.prank(alice);
        uint256 id = seal.seal(c, address(f18), checkAt);
        vm.warp(checkAt + 1);
        uint80 r = f18.push(1940e18, checkAt);
        seal.reveal(id, _example(), SALT, r);
        assertEq(seal.getSettlement(id).price, 1940e8);
    }

    function test_First_round_of_phase_still_needs_to_be_after_check() public {
        NomaroTestFeed f = new NomaroTestFeed(8);
        uint64 checkAt = uint64(block.timestamp + 1 hours);
        f.push(2000e8, block.timestamp);
        bytes32 c = seal.commitmentOf(alice, _example(), SALT);
        vm.prank(alice);
        uint256 id = seal.seal(c, address(f), checkAt);
        // round id phase<<64 | 1 was pushed before the check: too early
        assertEq(seal.checkReveal(id, _example(), SALT, f.latest()) & seal.R_ROUND_TOO_EARLY(), seal.R_ROUND_TOO_EARLY());
    }

    // ---------------------------------------------------------------- fuzz

    function testFuzz_PnL_sign_and_symmetry(uint64 entry, uint64 notional, uint64 margin, uint64 price) public view {
        entry = uint64(bound(entry, 1, 1e18));
        price = uint64(bound(price, 1, 1e18));
        notional = uint64(bound(notional, 1, 1e18));
        margin = uint64(bound(margin, 1, 1e18));
        NomaroMarginMath.Sketch memory s = NomaroMarginMath.Sketch(true, entry, notional, margin, 0, 0, 0);
        NomaroMarginMath.Outcome memory l = seal.previewAt(s, price);
        s.isLong = false;
        NomaroMarginMath.Outcome memory sh = seal.previewAt(s, price);
        assertEq(l.pnl, -sh.pnl);
        if (price > entry) assertGe(l.pnl, 0);
        if (price < entry) assertLe(l.pnl, 0);
        assertEq(l.equity, int256(uint256(margin)) + l.pnl);
    }

    function testFuzz_LiqPrice_is_the_boundary(bool isLong, uint64 entry, uint64 notional, uint64 margin, uint32 fee, uint32 maint)
        public
        view
    {
        entry = uint64(bound(entry, 1e6, 1e14));
        notional = uint64(bound(notional, 1e6, 1e14));
        margin = uint64(bound(margin, notional / 100 + 1, notional)); // leverage 1x..100x
        fee = uint32(bound(fee, 0, 2000));
        maint = uint32(bound(maint, 0, 50_000));
        NomaroMarginMath.Sketch memory s = NomaroMarginMath.Sketch(isLong, entry, notional, margin, maint, fee, 0);
        (uint256 p, bool exists) = seal.liquidationPriceOf(s);
        if (!exists || p == 0 || p > NomaroMarginMath.MAX_PRICE) return;
        // a step of 0.2 % beyond the liquidation price is liquidated, 0.2 % on the safe side is not (rounding margin)
        uint256 step = p / 500 + 2;
        if (isLong) {
            if (p > step) assertTrue(seal.previewAt(s, uint64(p - step)).liquidated, "below long liq");
            assertFalse(seal.previewAt(s, uint64(p + step)).liquidated, "above long liq");
        } else {
            assertTrue(seal.previewAt(s, uint64(p + step)).liquidated, "above short liq");
            if (p > step) assertFalse(seal.previewAt(s, uint64(p - step)).liquidated, "below short liq");
        }
    }

    function testFuzz_Commitment_binds_every_field(uint64 notional, bytes32 salt) public view {
        notional = uint64(bound(notional, 1, 1e18));
        NomaroMarginMath.Sketch memory a = _example();
        a.notional = notional;
        NomaroMarginMath.Sketch memory b = _example();
        b.notional = notional == 1 ? 2 : notional - 1;
        assertTrue(seal.commitmentOf(alice, a, salt) != seal.commitmentOf(alice, b, salt));
        assertTrue(seal.commitmentOf(alice, a, salt) != seal.commitmentOf(bob, a, salt));
    }
}
