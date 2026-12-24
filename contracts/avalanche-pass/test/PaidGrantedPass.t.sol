// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAxelarGateway, PaidGrantedPass} from "../src/PaidGrantedPass.sol";

interface Vm {
    function prank(address) external;
    function warp(uint256) external;
    function expectRevert(bytes calldata) external;
    function expectEmit(bool, bool, bool, bool) external;
}

contract MockAxelarGateway is IAxelarGateway {
    mapping(bytes32 => bool) public approved;
    mapping(bytes32 => bool) public executed;

    function approve(
        bytes32 commandId,
        string calldata sourceChain,
        string calldata sourceAddress,
        bytes32 payloadHash
    ) external {
        approved[keccak256(abi.encode(commandId, sourceChain, sourceAddress, payloadHash))] = true;
    }

    function validateContractCall(
        bytes32 commandId,
        string calldata sourceChain,
        string calldata sourceAddress,
        bytes32 payloadHash
    ) external returns (bool) {
        bytes32 key = keccak256(abi.encode(commandId, sourceChain, sourceAddress, payloadHash));
        if (!approved[key] || executed[key]) return false;
        executed[key] = true;
        return true;
    }
}

contract PaidGrantedPassTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    string constant SRC_CHAIN = "stellar-2026-q1-2";
    string constant DEST_CHAIN = "Avalanche";
    string constant ROUTER_C = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
    address constant ADMIN = address(0xA11CE);
    address constant BENEFICIARY = address(0x1111111111111111111111111111111111111111);
    address constant OTHER = address(0x9999999999999999999999999999999999999999);
    uint64 constant DURATION = 2_592_000;

    MockAxelarGateway gateway;
    PaidGrantedPass pass;

    function setUp() public {
        vm.warp(1_766_610_000);
        gateway = new MockAxelarGateway();
        pass = new PaidGrantedPass(address(gateway), SRC_CHAIN, DEST_CHAIN, ADMIN);
    }

    function _configureRouter() internal {
        vm.prank(ADMIN);
        pass.configureTrustedRouter(ROUTER_C);
    }

    function _payload(bytes32 orderKey, bytes32 settlementRef, address beneficiary, uint64 duration)
        internal
        view
        returns (bytes memory)
    {
        return abi.encode(
            uint32(1), pass.expectedRouteHash(), orderKey, settlementRef, beneficiary, duration
        );
    }

    function _approveAndExecute(bytes32 cmdId, bytes memory payload) internal {
        gateway.approve(cmdId, SRC_CHAIN, ROUTER_C, keccak256(payload));
        pass.execute(cmdId, SRC_CHAIN, ROUTER_C, payload);
    }

    function testGrantAndAccessCheck() public {
        _configureRouter();
        bytes32 orderKey = keccak256("ord_81");
        bytes32 settlementRef = keccak256("settlement_81");
        bytes memory payload = _payload(orderKey, settlementRef, BENEFICIARY, DURATION);

        _approveAndExecute(bytes32(uint256(1)), payload);

        (bool active, uint64 expiresAt,) = pass.getPass(BENEFICIARY);
        require(active, "beneficiary should be active");
        require(expiresAt == uint64(block.timestamp) + DURATION, "wrong expiry");
        require(!pass.hasActivePass(OTHER), "other wallet must not be active");

        // Warp past expiry: active becomes false, historical grant stays recorded
        vm.warp(block.timestamp + DURATION + 1);
        require(!pass.hasActivePass(BENEFICIARY), "should expire");
        PaidGrantedPass.OrderGrant memory g = pass.getOrderGrant(orderKey);
        require(g.exists && g.beneficiary == BENEFICIARY, "grant history preserved");
    }

    function testDuplicateOrderIsNoOpAndPreservesExpiry() public {
        _configureRouter();
        bytes32 orderKey = keccak256("ord_81");
        bytes32 settlementRef = keccak256("settlement_81");
        bytes memory payload = _payload(orderKey, settlementRef, BENEFICIARY, DURATION);

        _approveAndExecute(bytes32(uint256(1)), payload);
        (, uint64 firstExpiry,) = pass.getPass(BENEFICIARY);

        vm.warp(block.timestamp + 3600);
        // Second delivery with a new Axelar commandId for the exact same order
        _approveAndExecute(bytes32(uint256(2)), payload);
        (, uint64 secondExpiry,) = pass.getPass(BENEFICIARY);
        require(secondExpiry == firstExpiry, "duplicate must not extend expiry");
    }

    function testConflictingDuplicateOrderReverts() public {
        _configureRouter();
        bytes32 orderKey = keccak256("ord_81");
        bytes memory p1 = _payload(orderKey, keccak256("s1"), BENEFICIARY, DURATION);
        bytes memory p2 = _payload(orderKey, keccak256("s1"), OTHER, DURATION);

        _approveAndExecute(bytes32(uint256(1)), p1);
        gateway.approve(bytes32(uint256(2)), SRC_CHAIN, ROUTER_C, keccak256(p2));

        vm.expectRevert(abi.encodeWithSelector(PaidGrantedPass.ConflictingDuplicateOrder.selector, orderKey));
        pass.execute(bytes32(uint256(2)), SRC_CHAIN, ROUTER_C, p2);
    }

    function testTwoDistinctOrdersExtendFromExistingExpiry() public {
        _configureRouter();
        bytes memory p1 = _payload(keccak256("ord_1"), keccak256("s1"), BENEFICIARY, DURATION);
        bytes memory p2 = _payload(keccak256("ord_2"), keccak256("s2"), BENEFICIARY, DURATION);

        _approveAndExecute(bytes32(uint256(1)), p1);
        (, uint64 firstExpiry,) = pass.getPass(BENEFICIARY);

        vm.warp(block.timestamp + 100);
        _approveAndExecute(bytes32(uint256(2)), p2);
        (, uint64 secondExpiry,) = pass.getPass(BENEFICIARY);
        require(secondExpiry == firstExpiry + DURATION, "should stack from existing expiry");
    }

    function testUntrustedSourceRejected() public {
        _configureRouter();
        bytes memory payload = _payload(keccak256("ord_81"), keccak256("s1"), BENEFICIARY, DURATION);

        gateway.approve(bytes32(uint256(1)), "stellar-wrong", ROUTER_C, keccak256(payload));
        vm.expectRevert(
            abi.encodeWithSelector(PaidGrantedPass.UntrustedSourceChain.selector, "stellar-wrong")
        );
        pass.execute(bytes32(uint256(1)), "stellar-wrong", ROUTER_C, payload);

        gateway.approve(bytes32(uint256(2)), SRC_CHAIN, "CWRONG", keccak256(payload));
        vm.expectRevert(
            abi.encodeWithSelector(PaidGrantedPass.UntrustedSourceAddress.selector, "CWRONG")
        );
        pass.execute(bytes32(uint256(2)), SRC_CHAIN, "CWRONG", payload);
    }

    function testExecuteBeforeRouterConfiguredReverts() public {
        bytes memory payload = abi.encode(
            uint32(1), bytes32(0), keccak256("ord_81"), keccak256("s1"), BENEFICIARY, DURATION
        );
        vm.expectRevert(abi.encodeWithSelector(PaidGrantedPass.RouterNotConfigured.selector));
        pass.execute(bytes32(uint256(1)), SRC_CHAIN, ROUTER_C, payload);
    }

    function testUnapprovedGatewayMessageReverts() public {
        _configureRouter();
        bytes memory payload = _payload(keccak256("ord_81"), keccak256("s1"), BENEFICIARY, DURATION);
        vm.expectRevert(
            abi.encodeWithSelector(PaidGrantedPass.NotApprovedByGateway.selector, bytes32(uint256(99)))
        );
        pass.execute(bytes32(uint256(99)), SRC_CHAIN, ROUTER_C, payload);
    }

    function testInvalidPayloadFieldsRevert() public {
        _configureRouter();
        bytes memory badVersion = abi.encode(
            uint32(2), pass.expectedRouteHash(), keccak256("ord_81"), keccak256("s1"), BENEFICIARY, DURATION
        );
        gateway.approve(bytes32(uint256(1)), SRC_CHAIN, ROUTER_C, keccak256(badVersion));
        vm.expectRevert(abi.encodeWithSelector(PaidGrantedPass.InvalidPayloadVersion.selector, uint32(2)));
        pass.execute(bytes32(uint256(1)), SRC_CHAIN, ROUTER_C, badVersion);

        bytes memory badDuration = _payload(keccak256("ord_82"), keccak256("s2"), BENEFICIARY, 86_400);
        gateway.approve(bytes32(uint256(2)), SRC_CHAIN, ROUTER_C, keccak256(badDuration));
        vm.expectRevert(abi.encodeWithSelector(PaidGrantedPass.InvalidDuration.selector, uint64(86_400)));
        pass.execute(bytes32(uint256(2)), SRC_CHAIN, ROUTER_C, badDuration);
    }

    function testMatchesProtocolGoldenVectorEncoding() public pure {
        // Values generated by packages/protocol/src/protocol.test.ts (tests/fixtures/golden-vectors.json)
        bytes32 expectedRouteHash = 0x8afb7096f06ac677c8990f9c97332531d66caa0766e1e8019f3f94f8d36355c2;
        bytes32 computedRouteHash = keccak256(
            abi.encode(
                string("stellar-2026-q1-2"),
                string("Avalanche"),
                string("CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ"),
                address(0x2222222222222222222222222222222222222222)
            )
        );
        require(computedRouteHash == expectedRouteHash, "routeHash mismatch vs packages/protocol");

        bytes memory encoded = abi.encode(
            uint32(1),
            expectedRouteHash,
            keccak256("ord_81"),
            bytes32(0xba39a20e4d5f435d581c2823b08bf8edff67c87649563d8e91d93e91daaef260),
            address(0x1111111111111111111111111111111111111111),
            uint64(2_592_000)
        );
        bytes memory expectedHex = hex"00000000000000000000000000000000000000000000000000000000000000018afb7096f06ac677c8990f9c97332531d66caa0766e1e8019f3f94f8d36355c25cf8df0efd9fc36c9a5756e0ececa15a40e0f2b7d5864924ec501a10367612cbba39a20e4d5f435d581c2823b08bf8edff67c87649563d8e91d93e91daaef26000000000000000000000000011111111111111111111111111111111111111110000000000000000000000000000000000000000000000000000000000278d00";
        require(keccak256(encoded) == keccak256(expectedHex), "ABI payload mismatch vs packages/protocol");
    }

    function testPauseBlocksExecuteAndUnpauseRestores() public {
        _configureRouter();
        vm.prank(ADMIN);
        pass.setPaused(true);
        require(pass.paused(), "expected paused");

        bytes memory payload = _payload(keccak256("ord_pause"), keccak256("ref_pause"), BENEFICIARY, DURATION);
        vm.expectRevert(abi.encodeWithSelector(PaidGrantedPass.ContractPaused.selector));
        pass.execute(keccak256("cmd_pause"), SRC_CHAIN, ROUTER_C, payload);

        vm.prank(ADMIN);
        pass.setPaused(false);
        require(!pass.paused(), "expected unpaused");
    }

    function testTwoStepAdminTransfer() public {
        vm.prank(ADMIN);
        pass.transferAdmin(OTHER);
        require(pass.pendingAdmin() == OTHER, "expected pending admin");

        vm.prank(BENEFICIARY);
        vm.expectRevert(abi.encodeWithSelector(PaidGrantedPass.OnlyPendingAdmin.selector));
        pass.acceptAdmin();

        vm.prank(OTHER);
        pass.acceptAdmin();
        require(pass.admin() == OTHER, "expected new admin");
        require(pass.pendingAdmin() == address(0), "expected cleared pending admin");
    }
}
