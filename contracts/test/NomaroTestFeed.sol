// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Test-only Chainlink-style feed with settable rounds (phase 1 ids), plus hostile modes. Never deployed on mainnet;
///         the E2E deploys it on a local anvil fork only.
contract NomaroTestFeed {
    struct Round {
        int256 answer;
        uint256 updatedAt;
    }

    uint8 public decimals;
    uint80 public latest;
    bool public revertAll;
    bool public revertHistory;
    mapping(uint80 => Round) public rounds;
    uint80 public constant PHASE = uint80(1) << 64;

    constructor(uint8 d) {
        decimals = d;
    }

    function push(int256 answer, uint256 updatedAt) external returns (uint80 id) {
        id = latest == 0 ? PHASE + 1 : latest + 1;
        rounds[id] = Round(answer, updatedAt);
        latest = id;
    }

    function setModes(bool all, bool history) external {
        revertAll = all;
        revertHistory = history;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!revertAll, "feed down");
        Round memory r = rounds[latest];
        return (latest, r.answer, r.updatedAt, r.updatedAt, latest);
    }

    function getRoundData(uint80 id) external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!revertAll && !revertHistory, "feed down");
        Round memory r = rounds[id];
        require(r.updatedAt != 0, "No data present");
        return (id, r.answer, r.updatedAt, r.updatedAt, id);
    }
}
