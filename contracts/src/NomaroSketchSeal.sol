// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {NomaroMarginMath} from "./NomaroMarginMath.sol";

/// @notice The part of a Chainlink AggregatorV3 proxy this contract reads.
interface INomaroPriceFeed {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
    function getRoundData(uint80 roundId)
        external
        view
        returns (uint80, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

/// @title NomaroSketchSeal
/// @notice Commit-reveal record for margin stress tests. A trader seals keccak(sketch, salt) before a check time, naming the
///         price feed in public. After the check time the sketch can be revealed once; the contract then settles it against
///         the FIRST round of that feed updated at or after the check time (the revealer names the round, the contract
///         proves it is the first one), so the result cannot be picked afterwards. The size stays private until a reveal.
///         A seal that is not revealed within REVEAL_WINDOW after its check time lapses, and every sealer's lapses stay
///         countable, so dropping the bad ones shows.
///         Also exposes the margin math as pure views so the site can compare its browser result with the contract.
/// @dev No funds, no owner, no admin, no fee, no upgrade path, not payable. Any wallet can seal; anyone holding the
///      preimage can reveal, and the preimage binds the sealer, the chain and this contract.
contract NomaroSketchSeal {
    using NomaroMarginMath for NomaroMarginMath.Sketch;

    /// @notice Domain tag of the commitment preimage.
    bytes32 public constant COMMIT_TAG = keccak256("NOMARO_SKETCH_SEAL_V1");
    /// @notice Shortest time between sealing and the check time.
    uint64 public constant MIN_LEAD = 1 hours;
    /// @notice Longest time between sealing and the check time.
    uint64 public constant MAX_LEAD = 365 days;
    /// @notice How long after the check time a reveal is accepted.
    uint64 public constant REVEAL_WINDOW = 30 days;
    /// @notice Settlement prices are kept with this many decimals.
    uint8 public constant PRICE_DECIMALS = 8;

    // Reason bits for checkSeal / checkReveal (mirrored in src/lib/seal/reasons.ts). Bits 0-5 are the sketch bits of
    // NomaroMarginMath.validate.
    uint256 public constant R_FEED_NO_CODE = 1 << 8; // the feed address has no code
    uint256 public constant R_FEED_UNREADABLE = 1 << 9; // decimals() / latestRoundData() failed or decimals > 18
    uint256 public constant R_FEED_NO_PRICE = 1 << 10; // latest answer <= 0 or never updated
    uint256 public constant R_CHECK_TOO_SOON = 1 << 11; // check time earlier than now + MIN_LEAD
    uint256 public constant R_CHECK_TOO_FAR = 1 << 12; // check time later than now + MAX_LEAD
    uint256 public constant R_EMPTY_COMMITMENT = 1 << 13; // commitment is zero
    uint256 public constant R_UNKNOWN_SEAL = 1 << 14; // no seal with this id
    uint256 public constant R_ALREADY_REVEALED = 1 << 15; // the seal was revealed before
    uint256 public constant R_NOT_YET = 1 << 16; // the check time has not come
    uint256 public constant R_LAPSED = 1 << 17; // the reveal window has closed
    uint256 public constant R_WRONG_PREIMAGE = 1 << 18; // sketch + salt do not hash to the sealed commitment
    uint256 public constant R_ROUND_UNREADABLE = 1 << 19; // getRoundData(round) failed or has no price
    uint256 public constant R_ROUND_TOO_EARLY = 1 << 20; // the round was updated before the check time
    uint256 public constant R_ROUND_NOT_FIRST = 1 << 21; // the round before it is also at or after the check time
    uint256 public constant R_ROUND_PREV_UNREADABLE = 1 << 22; // the round before it cannot be read
    uint256 public constant R_PRICE_RANGE = 1 << 23; // settlement price outside the math's range
    uint256 public constant R_RESULT_RANGE = 1 << 24; // settled numbers do not fit the stored fields (absurd sketches only)

    enum Status {
        None,
        Sealed,
        Revealed
    }

    struct Seal {
        address sealer;
        uint64 sealedAt;
        uint64 checkAt;
        Status status;
        address feed;
        uint80 sealedRound; // latest feed round when sealed (context only)
        bytes32 commitment;
    }

    struct Settlement {
        uint80 roundId;
        uint64 roundUpdatedAt;
        uint64 price; // 8 decimals
        uint64 revealedAt;
        int128 pnl;
        int128 equity;
        int64 pnlOfMarginPpm;
        bool liquidated;
    }

    error Refused(uint256 reasons);
    error InvalidSketch(uint256 reasons);
    error PriceOutOfRange();

    event Sealed(
        uint256 indexed id,
        address indexed sealer,
        address indexed feed,
        bytes32 commitment,
        uint64 checkAt,
        uint80 sealedRound
    );
    event Revealed(
        uint256 indexed id,
        address indexed sealer,
        address indexed revealer,
        NomaroMarginMath.Sketch sketch,
        uint80 roundId,
        uint64 roundUpdatedAt,
        uint64 price,
        int256 pnl,
        int256 equity,
        int256 pnlOfMarginPpm,
        bool liquidated
    );

    uint256 public sealCount;
    uint256 public revealCount;
    mapping(uint256 => Seal) private _seals;
    mapping(uint256 => Settlement) private _settlements;
    mapping(address => uint256) public sealedBy;
    mapping(address => uint256) public revealedBy;

    // ---------------------------------------------------------------------------------------------------------------
    // Seal

    /// @notice Seal a sketch commitment. Returns the seal id (ids start at 1).
    /// @param commitment commitmentOf(msg.sender, sketch, salt), computed in the browser so the sketch never leaves it.
    /// @param feed Chainlink-style feed the sketch will be settled against.
    /// @param checkAt Unix time from which the first feed round settles the sketch.
    function seal(bytes32 commitment, address feed, uint64 checkAt) external returns (uint256 id) {
        (uint256 bits, uint80 round) = _checkSeal(commitment, feed, checkAt);
        if (bits != 0) revert Refused(bits);
        id = ++sealCount;
        _seals[id] = Seal({
            sealer: msg.sender,
            sealedAt: uint64(block.timestamp),
            checkAt: checkAt,
            status: Status.Sealed,
            feed: feed,
            sealedRound: round,
            commitment: commitment
        });
        sealedBy[msg.sender] += 1;
        emit Sealed(id, msg.sender, feed, commitment, checkAt, round);
    }

    /// @notice Reason bitmask a seal() with these inputs would be refused with (0 = would pass).
    function checkSeal(bytes32 commitment, address feed, uint64 checkAt) external view returns (uint256 bits) {
        (bits,) = _checkSeal(commitment, feed, checkAt);
    }

    function _checkSeal(bytes32 commitment, address feed, uint64 checkAt) private view returns (uint256 bits, uint80 round) {
        if (commitment == bytes32(0)) bits |= R_EMPTY_COMMITMENT;
        if (checkAt < block.timestamp + MIN_LEAD) bits |= R_CHECK_TOO_SOON;
        if (checkAt > block.timestamp + MAX_LEAD) bits |= R_CHECK_TOO_FAR;
        uint256 feedBits;
        (feedBits, round,) = _readLatest(feed);
        bits |= feedBits;
    }

    function _readLatest(address feed) private view returns (uint256 bits, uint80 round, uint8 dec) {
        if (feed.code.length == 0) return (R_FEED_NO_CODE, 0, 0);
        try INomaroPriceFeed(feed).decimals() returns (uint8 d) {
            if (d > 18) return (R_FEED_UNREADABLE, 0, 0);
            dec = d;
        } catch {
            return (R_FEED_UNREADABLE, 0, 0);
        }
        try INomaroPriceFeed(feed).latestRoundData() returns (uint80 r, int256 answer, uint256, uint256 updatedAt, uint80) {
            if (answer <= 0 || updatedAt == 0) bits |= R_FEED_NO_PRICE;
            round = r;
        } catch {
            bits |= R_FEED_UNREADABLE;
        }
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Reveal

    /// @notice Reveal a sealed sketch and settle it at `roundId`, which must be the first round of the sealed feed updated
    ///         at or after the seal's check time.
    function reveal(uint256 id, NomaroMarginMath.Sketch calldata sketch, bytes32 salt, uint80 roundId) external {
        (uint256 bits, uint64 price, uint64 updatedAt) = _checkReveal(id, sketch, salt, roundId);
        if (bits != 0) revert Refused(bits);
        Seal storage s = _seals[id];
        s.status = Status.Revealed;
        NomaroMarginMath.Outcome memory o = NomaroMarginMath.outcomeAt(sketch, price);
        _settlements[id] = Settlement({
            roundId: roundId,
            roundUpdatedAt: updatedAt,
            price: price,
            revealedAt: uint64(block.timestamp),
            pnl: int128(o.pnl),
            equity: int128(o.equity),
            pnlOfMarginPpm: int64(o.pnlOfMarginPpm),
            liquidated: o.liquidated
        });
        revealCount += 1;
        revealedBy[s.sealer] += 1;
        emit Revealed(id, s.sealer, msg.sender, sketch, roundId, updatedAt, price, o.pnl, o.equity, o.pnlOfMarginPpm, o.liquidated);
    }

    /// @notice Reason bitmask a reveal() with these inputs would be refused with (0 = would pass).
    function checkReveal(uint256 id, NomaroMarginMath.Sketch calldata sketch, bytes32 salt, uint80 roundId)
        external
        view
        returns (uint256 bits)
    {
        (bits,,) = _checkReveal(id, sketch, salt, roundId);
    }

    function _checkReveal(uint256 id, NomaroMarginMath.Sketch calldata sketch, bytes32 salt, uint80 roundId)
        private
        view
        returns (uint256 bits, uint64 price, uint64 updatedAt)
    {
        Seal storage s = _seals[id];
        if (s.status == Status.None) return (R_UNKNOWN_SEAL, 0, 0);
        if (s.status == Status.Revealed) bits |= R_ALREADY_REVEALED;
        if (block.timestamp < s.checkAt) bits |= R_NOT_YET;
        if (block.timestamp >= uint256(s.checkAt) + REVEAL_WINDOW) bits |= R_LAPSED;
        bits |= NomaroMarginMath.validate(sketch);
        if (commitmentOf(s.sealer, sketch, salt) != s.commitment) bits |= R_WRONG_PREIMAGE;
        uint256 roundBits;
        (roundBits, price, updatedAt) = _checkRound(s.feed, s.checkAt, roundId);
        bits |= roundBits;
        // The settlement is stored in int128 / int64 fields: refuse instead of letting a cast wrap.
        if (bits == 0) {
            NomaroMarginMath.Outcome memory o = NomaroMarginMath.outcomeAt(sketch, price);
            if (
                o.pnl > type(int128).max || o.pnl < type(int128).min || o.equity > type(int128).max || o.equity < type(int128).min
                    || o.pnlOfMarginPpm > type(int64).max || o.pnlOfMarginPpm < type(int64).min
            ) bits |= R_RESULT_RANGE;
        }
    }

    function _checkRound(address feed, uint64 checkAt, uint80 roundId)
        private
        view
        returns (uint256 bits, uint64 price, uint64 updatedAt)
    {
        uint8 dec;
        try INomaroPriceFeed(feed).decimals() returns (uint8 d) {
            dec = d;
        } catch {
            return (R_ROUND_UNREADABLE, 0, 0);
        }
        if (dec > 18) return (R_ROUND_UNREADABLE, 0, 0);
        int256 answer;
        uint256 upd;
        try INomaroPriceFeed(feed).getRoundData(roundId) returns (uint80, int256 a, uint256, uint256 u, uint80) {
            answer = a;
            upd = u;
        } catch {
            return (R_ROUND_UNREADABLE, 0, 0);
        }
        if (answer <= 0 || upd == 0) return (R_ROUND_UNREADABLE, 0, 0);
        if (upd < checkAt) bits |= R_ROUND_TOO_EARLY;
        // The round before must be earlier than the check time. Chainlink proxy round ids are phaseId << 64 | n; when n
        // is 1 the round opens a phase and has no predecessor inside it, so it is accepted as the first.
        if (uint64(roundId) > 1) {
            try INomaroPriceFeed(feed).getRoundData(roundId - 1) returns (uint80, int256, uint256, uint256 prevUpd, uint80) {
                if (prevUpd >= checkAt) bits |= R_ROUND_NOT_FIRST;
            } catch {
                bits |= R_ROUND_PREV_UNREADABLE;
            }
        }
        uint256 scaled = _scale(uint256(answer), dec);
        if (scaled == 0 || scaled > NomaroMarginMath.MAX_PRICE) bits |= R_PRICE_RANGE;
        else price = uint64(scaled);
        updatedAt = uint64(upd);
    }

    function _scale(uint256 answer, uint8 dec) private pure returns (uint256) {
        if (dec == PRICE_DECIMALS) return answer;
        if (dec > PRICE_DECIMALS) return answer / (10 ** (dec - PRICE_DECIMALS));
        return answer * (10 ** (PRICE_DECIMALS - dec));
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Views

    /// @notice The commitment a sealer publishes for a sketch and a 32-byte secret salt.
    function commitmentOf(address sealer, NomaroMarginMath.Sketch calldata sketch, bytes32 salt)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(COMMIT_TAG, block.chainid, address(this), sealer, sketch, salt));
    }

    function getSeal(uint256 id) external view returns (Seal memory) {
        return _seals[id];
    }

    function getSettlement(uint256 id) external view returns (Settlement memory) {
        return _settlements[id];
    }

    /// @notice True when a sealed, unrevealed seal can no longer be revealed.
    function isLapsed(uint256 id) external view returns (bool) {
        Seal storage s = _seals[id];
        return s.status == Status.Sealed && block.timestamp >= uint256(s.checkAt) + REVEAL_WINDOW;
    }

    /// @notice Validation bitmask of a sketch (0 = valid).
    function validateSketch(NomaroMarginMath.Sketch calldata sketch) external pure returns (uint256) {
        return NomaroMarginMath.validate(sketch);
    }

    /// @notice The margin math at `price` (8 decimals). Reverts on an invalid sketch or price.
    function previewAt(NomaroMarginMath.Sketch calldata sketch, uint64 price)
        external
        pure
        returns (NomaroMarginMath.Outcome memory)
    {
        uint256 bits = NomaroMarginMath.validate(sketch);
        if (bits != 0) revert InvalidSketch(bits);
        if (price == 0 || price > NomaroMarginMath.MAX_PRICE) revert PriceOutOfRange();
        return NomaroMarginMath.outcomeAt(sketch, price);
    }

    /// @notice previewAt for several prices in one call (the site's move table).
    function previewMany(NomaroMarginMath.Sketch calldata sketch, uint64[] calldata prices)
        external
        pure
        returns (NomaroMarginMath.Outcome[] memory out)
    {
        uint256 bits = NomaroMarginMath.validate(sketch);
        if (bits != 0) revert InvalidSketch(bits);
        out = new NomaroMarginMath.Outcome[](prices.length);
        for (uint256 i = 0; i < prices.length; i++) {
            if (prices[i] == 0 || prices[i] > NomaroMarginMath.MAX_PRICE) revert PriceOutOfRange();
            out[i] = NomaroMarginMath.outcomeAt(sketch, prices[i]);
        }
    }

    /// @notice Approximate liquidation price of a sketch (8 decimals) and whether one exists above zero.
    function liquidationPriceOf(NomaroMarginMath.Sketch calldata sketch) external pure returns (uint256, bool) {
        uint256 bits = NomaroMarginMath.validate(sketch);
        if (bits != 0) revert InvalidSketch(bits);
        return NomaroMarginMath.liquidationPrice(sketch);
    }
}
