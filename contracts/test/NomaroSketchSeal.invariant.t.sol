// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {NomaroSketchSeal} from "../src/NomaroSketchSeal.sol";
import {NomaroMarginMath} from "../src/NomaroMarginMath.sol";
import {NomaroTestFeed} from "./NomaroTestFeed.sol";

/// @dev Drives random seals, reveals (right and wrong preimages and rounds), feed rounds and time.
contract NomaroSealHandler is Test {
    NomaroSketchSeal public seal;
    NomaroTestFeed public feed;
    address[3] public actors = [address(0x1001), address(0x1002), address(0x1003)];
    mapping(uint256 => NomaroMarginMath.Sketch) internal sketchOf;
    mapping(uint256 => bytes32) internal saltOf;
    uint256 public ghostSealed;
    uint256 public ghostRevealed;
    uint256 public ghostWrongAccepted;

    constructor(NomaroSketchSeal s, NomaroTestFeed f) {
        seal = s;
        feed = f;
    }

    function doSeal(uint256 actorSeed, uint64 notional, uint64 lead, bool isLong) external {
        address a = actors[actorSeed % 3];
        lead = uint64(bound(lead, 1 hours, 10 days));
        NomaroMarginMath.Sketch memory s =
            NomaroMarginMath.Sketch(isLong, 2000e8, uint64(bound(notional, 1e6, 1e12)), 100e6, 5000, 500, 0);
        bytes32 salt = keccak256(abi.encode(actorSeed, notional, block.timestamp));
        bytes32 c = seal.commitmentOf(a, s, salt);
        vm.prank(a);
        uint256 id = seal.seal(c, address(feed), uint64(block.timestamp) + lead);
        sketchOf[id] = s;
        saltOf[id] = salt;
        ghostSealed++;
    }

    function doPush(int256 move) external {
        move = bound(move, -500e8, 500e8);
        feed.push(2000e8 + move, block.timestamp);
    }

    function doWarp(uint256 dt) external {
        vm.warp(block.timestamp + bound(dt, 1, 3 days));
    }

    function doReveal(uint256 idSeed, uint256 roundBack, bool tamper) external {
        uint256 n = seal.sealCount();
        if (n == 0) return;
        uint256 id = bound(idSeed, 1, n);
        NomaroMarginMath.Sketch memory s = sketchOf[id];
        if (tamper) s.notional += 1;
        uint80 latest = feed.latest();
        uint80 r = latest - uint80(bound(roundBack, 0, uint64(latest) - 1));
        try seal.reveal(id, s, saltOf[id], r) {
            if (tamper) ghostWrongAccepted++;
            ghostRevealed++;
        } catch {}
    }
}

contract NomaroSketchSealInvariantTest is Test {
    NomaroSketchSeal seal;
    NomaroTestFeed feed;
    NomaroSealHandler handler;

    function setUp() public {
        vm.warp(1_800_000_000);
        seal = new NomaroSketchSeal();
        feed = new NomaroTestFeed(8);
        feed.push(2000e8, block.timestamp);
        handler = new NomaroSealHandler(seal, feed);
        targetContract(address(handler));
    }

    function invariant_counts_match_ghosts() public view {
        assertEq(seal.sealCount(), handler.ghostSealed());
        assertEq(seal.revealCount(), handler.ghostRevealed());
        assertLe(seal.revealCount(), seal.sealCount());
    }

    function invariant_no_tampered_reveal_accepted() public view {
        assertEq(handler.ghostWrongAccepted(), 0);
    }

    function invariant_settlements_follow_the_rules() public view {
        uint256 n = seal.sealCount();
        for (uint256 id = 1; id <= n; id++) {
            NomaroSketchSeal.Seal memory s = seal.getSeal(id);
            if (s.status != NomaroSketchSeal.Status.Revealed) continue;
            NomaroSketchSeal.Settlement memory st = seal.getSettlement(id);
            assertGe(st.roundUpdatedAt, s.checkAt, "settled on a round before the check time");
            assertLt(st.revealedAt, uint256(s.checkAt) + seal.REVEAL_WINDOW(), "revealed after the window");
            // the round before the settlement round is earlier than the check time
            if (uint64(st.roundId) > 1) {
                (,,, uint256 prev,) = feed.getRoundData(st.roundId - 1);
                assertLt(prev, s.checkAt, "not the first round");
            }
        }
    }

    function invariant_holds_no_ether() public view {
        assertEq(address(seal).balance, 0);
    }
}
