// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAxelarGateway {
    function validateContractCall(
        bytes32 commandId,
        string calldata sourceChain,
        string calldata sourceAddress,
        bytes32 payloadHash
    ) external returns (bool);
}

/**
 * @title PaidGrantedPass
 * @notice Minimal Axelar GMP receiver granting a nontransferable 30-day pass on Avalanche.
 * @dev Validates gateway approval, exact case-sensitive Stellar source chain and router address,
 *      versioned ABI payload, and consume-once order keys.
 */
contract PaidGrantedPass {
    uint32 public constant SUPPORTED_PAYLOAD_VERSION = 1;
    uint64 public constant PASS_DURATION_SECONDS = 2_592_000; // 30 days

    IAxelarGateway public immutable gateway;
    string public trustedSourceChain;
    string public destinationChain;
    address public admin;
    address public pendingAdmin;
    bool public paused;

    bool public routerConfigured;
    string public trustedSourceAddress;
    bytes32 public expectedRouteHash;

    struct OrderGrant {
        bool exists;
        address beneficiary;
        bytes32 settlementRef;
        uint64 durationSeconds;
        uint64 grantedAt;
        uint64 expiresAt;
    }

    mapping(bytes32 => OrderGrant) private _orderGrants;
    mapping(address => uint64) private _passExpiresAt;

    event TrustedRouterConfigured(string sourceAddress, bytes32 routeHash);
    event PassGranted(
        bytes32 indexed orderKey,
        bytes32 indexed settlementRef,
        address indexed beneficiary,
        uint64 grantedAt,
        uint64 expiresAt
    );
    event DuplicateGrantIgnored(bytes32 indexed orderKey);
    event PausedStateChanged(bool paused);
    event AdminTransferProposed(address indexed currentAdmin, address indexed proposedAdmin);
    event AdminTransferred(address indexed previousAdmin, address indexed newAdmin);

    error OnlyAdmin();
    error OnlyPendingAdmin();
    error ZeroAdmin();
    error ContractPaused();
    error RouterAlreadyConfigured();
    error RouterNotConfigured();
    error InvalidRouterAddress();
    error UntrustedSourceChain(string actual);
    error UntrustedSourceAddress(string actual);
    error NotApprovedByGateway(bytes32 commandId);
    error InvalidPayloadVersion(uint32 version);
    error InvalidRouteHash(bytes32 actual, bytes32 expected);
    error InvalidBeneficiary();
    error InvalidDuration(uint64 durationSeconds);
    error ConflictingDuplicateOrder(bytes32 orderKey);

    constructor(
        address gateway_,
        string memory trustedSourceChain_,
        string memory destinationChain_,
        address admin_
    ) {
        require(gateway_ != address(0), "zero gateway");
        require(admin_ != address(0), "zero admin");
        gateway = IAxelarGateway(gateway_);
        trustedSourceChain = trustedSourceChain_;
        destinationChain = destinationChain_;
        admin = admin_;
    }

    /**
     * @notice One-time peer binding to the deployed Soroban studio router C-address.
     *         Dispatch remains disabled until this is configured.
     */
    function configureTrustedRouter(string calldata routerContractId_) external {
        if (msg.sender != admin) revert OnlyAdmin();
        if (routerConfigured) revert RouterAlreadyConfigured();
        if (bytes(routerContractId_).length == 0) revert InvalidRouterAddress();

        trustedSourceAddress = routerContractId_;
        expectedRouteHash = keccak256(
            abi.encode(trustedSourceChain, destinationChain, routerContractId_, address(this))
        );
        routerConfigured = true;

        emit TrustedRouterConfigured(routerContractId_, expectedRouteHash);
    }

    function setPaused(bool paused_) external {
        if (msg.sender != admin) revert OnlyAdmin();
        paused = paused_;
        emit PausedStateChanged(paused_);
    }

    function transferAdmin(address newAdmin_) external {
        if (msg.sender != admin) revert OnlyAdmin();
        if (newAdmin_ == address(0)) revert ZeroAdmin();
        pendingAdmin = newAdmin_;
        emit AdminTransferProposed(admin, newAdmin_);
    }

    function acceptAdmin() external {
        if (msg.sender != pendingAdmin) revert OnlyPendingAdmin();
        address prev = admin;
        admin = pendingAdmin;
        pendingAdmin = address(0);
        emit AdminTransferred(prev, admin);
    }

    /**
     * @notice Axelar GMP execution entry point.
     */
    function execute(
        bytes32 commandId,
        string calldata sourceChain,
        string calldata sourceAddress,
        bytes calldata payload
    ) external {
        if (paused) revert ContractPaused();
        if (!routerConfigured) revert RouterNotConfigured();

        if (keccak256(bytes(sourceChain)) != keccak256(bytes(trustedSourceChain))) {
            revert UntrustedSourceChain(sourceChain);
        }
        if (keccak256(bytes(sourceAddress)) != keccak256(bytes(trustedSourceAddress))) {
            revert UntrustedSourceAddress(sourceAddress);
        }
        if (!gateway.validateContractCall(commandId, sourceChain, sourceAddress, keccak256(payload))) {
            revert NotApprovedByGateway(commandId);
        }

        (
            uint32 version,
            bytes32 routeHash,
            bytes32 orderKey,
            bytes32 settlementRef,
            address beneficiary,
            uint64 durationSeconds
        ) = abi.decode(payload, (uint32, bytes32, bytes32, bytes32, address, uint64));

        if (version != SUPPORTED_PAYLOAD_VERSION) revert InvalidPayloadVersion(version);
        if (routeHash != expectedRouteHash) revert InvalidRouteHash(routeHash, expectedRouteHash);
        if (beneficiary == address(0)) revert InvalidBeneficiary();
        if (durationSeconds != PASS_DURATION_SECONDS) revert InvalidDuration(durationSeconds);

        OrderGrant storage existing = _orderGrants[orderKey];
        if (existing.exists) {
            if (
                existing.beneficiary == beneficiary
                    && existing.settlementRef == settlementRef
                    && existing.durationSeconds == durationSeconds
            ) {
                emit DuplicateGrantIgnored(orderKey);
                return;
            }
            revert ConflictingDuplicateOrder(orderKey);
        }

        uint64 grantedAt = uint64(block.timestamp);
        uint64 currentExpiry = _passExpiresAt[beneficiary];
        uint64 startFrom = currentExpiry > grantedAt ? currentExpiry : grantedAt;
        uint64 newExpiry = startFrom + durationSeconds;

        _orderGrants[orderKey] = OrderGrant({
            exists: true,
            beneficiary: beneficiary,
            settlementRef: settlementRef,
            durationSeconds: durationSeconds,
            grantedAt: grantedAt,
            expiresAt: newExpiry
        });
        _passExpiresAt[beneficiary] = newExpiry;

        emit PassGranted(orderKey, settlementRef, beneficiary, grantedAt, newExpiry);
    }

    function getPass(address wallet)
        external
        view
        returns (bool active, uint64 expiresAt, uint64 checkedBlock)
    {
        expiresAt = _passExpiresAt[wallet];
        active = expiresAt > uint64(block.timestamp);
        checkedBlock = uint64(block.number);
    }

    function hasActivePass(address wallet) external view returns (bool) {
        return _passExpiresAt[wallet] > uint64(block.timestamp);
    }

    function getOrderGrant(bytes32 orderKey) external view returns (OrderGrant memory) {
        return _orderGrants[orderKey];
    }
}
