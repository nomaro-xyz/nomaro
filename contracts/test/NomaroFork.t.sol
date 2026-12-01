// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NomaroSketchSeal, INomaroPriceFeed} from "../src/NomaroSketchSeal.sol";
import {NomaroMarginMath} from "../src/NomaroMarginMath.sol";

/// @notice Runs against a fork of Robinhood Chain (chain 4663):
///   forge test --match-contract Fork --fork-url <RPC> --evm-version cancun
/// Without --fork-url every test returns early (block.chainid != 4663).
contract NomaroForkTest is Test {
    address constant ETH_USD = 0x78F3556b67E17Df817D51Ef5a990cDaF09E8d3A9;
    address constant RH_TSLA_USD = 0x4A1166a659A55625345e9515b32adECea5547C38;
    bytes32 constant SALT = keccak256("fork-salt");

    function _onFork() internal view returns (bool) {
        return block.chainid == 4663;
    }

    function _sketch(uint64 entry) internal pure returns (NomaroMarginMath.Sketch memory) {
        return NomaroMarginMath.Sketch(true, entry, 1000e6, 100e6, 5000, 500, 0);
    }

    /// Seal in the past (time travel inside the fork), then reveal at the real first ETH/USD round after the check time.
    function test_Fork_seal_and_reveal_on_real_eth_usd_rounds() public {
        if (!_onFork()) return;
        INomaroPriceFeed f = INomaroPriceFeed(ETH_USD);
        (uint80 latest,,,,) = f.latestRoundData();
        // walk back 8 rounds: the check time sits one second after the round before the target
        uint80 target = latest - 8;
        (,,, uint256 prevAt,) = f.getRoundData(target - 1);
        uint64 checkAt = uint64(prevAt + 1);
        NomaroSketchSeal seal = new NomaroSketchSeal();
        NomaroMarginMath.Sketch memory s = _sketch(2000e8);
        uint256 id = _sealBefore(seal, s, checkAt);
        assertEq(seal.checkReveal(id, s, SALT, target), 0, "first round after check accepted");
        assertEq(seal.checkReveal(id, s, SALT, target + 1), seal.R_ROUND_NOT_FIRST(), "a later round is refused");
        assertEq(seal.checkReveal(id, s, SALT, target - 1), seal.R_ROUND_TOO_EARLY(), "an earlier round is refused");
        seal.reveal(id, s, SALT, target);
        NomaroSketchSeal.Settlement memory st = seal.getSettlement(id);
        (, int256 ans,, uint256 targetAt,) = f.getRoundData(target);
        assertEq(uint256(st.price), uint256(ans));
        assertEq(uint256(st.roundUpdatedAt), targetAt);
    }

    function _sealBefore(NomaroSketchSeal seal, NomaroMarginMath.Sketch memory s, uint64 checkAt) internal returns (uint256 id) {
        uint256 nowTs = block.timestamp;
        vm.warp(checkAt - 2 hours);
        // latestRoundData at the warped time still returns the fork head's round: sealing only needs a live feed.
        id = seal.seal(seal.commitmentOf(address(this), s, SALT), ETH_USD, checkAt);
        vm.warp(nowTs);
    }

    /// The math on a real stock feed price: the example's -3 % gives -30 % of margin before costs.
    function test_Fork_preview_on_real_stock_feed() public {
        if (!_onFork()) return;
        (, int256 p,,,) = INomaroPriceFeed(RH_TSLA_USD).latestRoundData();
        assertGt(p, 0);
        NomaroSketchSeal seal = new NomaroSketchSeal();
        NomaroMarginMath.Sketch memory s = NomaroMarginMath.Sketch(true, uint64(uint256(p)), 1000e6, 100e6, 0, 0, 0);
        uint64 down3 = uint64((uint256(p) * 97) / 100);
        NomaroMarginMath.Outcome memory o = seal.previewAt(s, down3);
        // integer truncation may leave a few micro-USD
        assertApproxEqAbs(o.pnl, -30e6, 10);
        assertApproxEqAbs(o.pnlOfMarginPpm, -300_000, 1);
    }

    /// Gas of the writes on the real chain state.
    function test_Fork_gas() public {
        if (!_onFork()) return;
        NomaroSketchSeal seal = new NomaroSketchSeal();
        bytes32 c = seal.commitmentOf(address(this), _sketch(2000e8), SALT);
        uint256 g = gasleft();
        seal.seal(c, ETH_USD, uint64(block.timestamp + 1 days));
        emit log_named_uint("seal gas", g - gasleft());
    }
}
