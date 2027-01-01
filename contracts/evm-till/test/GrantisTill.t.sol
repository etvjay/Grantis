// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {GrantisTill, ITokenMessenger, IUSDC} from "../src/GrantisTill.sol";

interface Vm {
    function sign(uint256 key, bytes32 digest) external pure returns (uint8 v, bytes32 r, bytes32 s);
    function addr(uint256 key) external pure returns (address);
    function prank(address) external;
    function warp(uint256) external;
    function expectRevert(bytes calldata) external;
}

/// The parts of Circle's USDC that matter here, with the same checks in the same order.
contract FakeUSDC is IUSDC {
    bytes32 public constant RECEIVE = keccak256(
        "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );
    bytes32 public immutable domain;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => mapping(bytes32 => bool)) public used;

    constructor() {
        domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("USDC"),
                keccak256("2"),
                block.chainid,
                address(this)
            )
        );
    }

    function mint(address to, uint256 value) external {
        balanceOf[to] += value;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        return true;
    }

    function burnFrom(address from, uint256 value) external {
        allowance[from][msg.sender] -= value;
        balanceOf[from] -= value;
    }

    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        bytes calldata signature
    ) external {
        require(to == msg.sender, "caller must be the payee");
        require(block.timestamp > validAfter, "not yet valid");
        require(block.timestamp < validBefore, "expired");
        require(!used[from][nonce], "used");
        bytes32 digest = keccak256(
            abi.encodePacked(
                "\x19\x01", domain, keccak256(abi.encode(RECEIVE, from, to, value, validAfter, validBefore, nonce))
            )
        );
        require(ecrecover(digest, uint8(signature[64]), bytes32(signature[:32]), bytes32(signature[32:64])) == from, "invalid signature");
        used[from][nonce] = true;
        balanceOf[from] -= value;
        balanceOf[to] += value;
    }
}

contract FakeMessenger is ITokenMessenger {
    uint256 public amount;
    uint32 public domain;
    bytes32 public recipient;
    bytes32 public caller;
    uint256 public maxFee;
    uint32 public finality;
    bytes public hook;
    address public sender;
    bool public closed;

    function close() external {
        closed = true;
    }

    function depositForBurnWithHook(
        uint256 amount_,
        uint32 domain_,
        bytes32 recipient_,
        address token,
        bytes32 caller_,
        uint256 maxFee_,
        uint32 finality_,
        bytes calldata hook_
    ) external {
        require(!closed, "burning is paused");
        FakeUSDC(token).burnFrom(msg.sender, amount_);
        (amount, domain, recipient, caller, maxFee, finality, hook, sender) =
            (amount_, domain_, recipient_, caller_, maxFee_, finality_, hook_, msg.sender);
    }
}

contract GrantisTillTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    uint256 constant MAYA = 0xA11CE;
    bytes32 constant STUDIO = bytes32(uint256(0x57D10));
    bytes32 constant ACCOUNT = bytes32(uint256(0xACC0));
    address constant SERVER = address(0x5E7);

    FakeUSDC usdc;
    FakeMessenger messenger;
    GrantisTill till;
    address maya;

    function setUp() public {
        vm.warp(1_800_000_000);
        usdc = new FakeUSDC();
        messenger = new FakeMessenger();
        till = new GrantisTill(usdc, messenger);
        maya = vm.addr(MAYA);
        usdc.mint(maya, 25_000_000);
    }

    function payment() internal view returns (GrantisTill.Payment memory) {
        return GrantisTill.Payment({
            buyer: maya,
            amount: 10_005_000,
            studio: STUDIO,
            passId: 237_620_547,
            terms: 1,
            holder: 0,
            maxFee: 5_000,
            finality: 1000,
            validBefore: block.timestamp + 900,
            salt: bytes32(uint256(7))
        });
    }

    function signed(GrantisTill.Payment memory p, uint256 key) internal view returns (bytes memory) {
        bytes32 digest = keccak256(
            abi.encodePacked(
                "\x19\x01",
                usdc.domain(),
                keccak256(abi.encode(usdc.RECEIVE(), p.buyer, address(till), p.amount, 0, p.validBefore, till.nonceOf(p)))
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_oneSignaturePaysAndNamesTheBuyer() public {
        GrantisTill.Payment memory p = payment();
        bytes memory signature = signed(p, MAYA);
        vm.prank(SERVER);
        bytes32 nonce = till.pay(p, signature);

        require(nonce == till.nonceOf(p) && usdc.used(maya, nonce), "nonce");
        require(usdc.balanceOf(maya) == 14_995_000, "only what was signed for leaves the wallet");
        require(usdc.balanceOf(address(till)) == 0 && usdc.balanceOf(SERVER) == 0, "nobody in the middle keeps any");
        require(messenger.amount() == 10_005_000 && messenger.domain() == 27, "burn");
        require(messenger.recipient() == STUDIO && messenger.caller() == STUDIO, "only the studio contract can collect");
        require(messenger.maxFee() == 5_000 && messenger.finality() == 1000, "fee");
        require(messenger.sender() == address(till), "sender");
        // The same bytes are checked in the studio contract's tests and the SDK's.
        bytes memory expected = abi.encodePacked(
            hex"03", hex"0e29cd43", hex"00000001", hex"00", bytes32(0), bytes32(uint256(uint160(maya)))
        );
        require(keccak256(messenger.hook()) == keccak256(expected) && expected.length == 74, "hook");
    }

    function test_thePassCanGoToAStellarAccount() public {
        GrantisTill.Payment memory p = payment();
        p.holder = ACCOUNT;
        till.pay(p, signed(p, MAYA));
        bytes memory expected = abi.encodePacked(
            hex"03", hex"0e29cd43", hex"00000001", hex"01", ACCOUNT, bytes32(uint256(uint160(maya)))
        );
        require(keccak256(messenger.hook()) == keccak256(expected), "hook");
    }

    /// The SDK's tests expect this same answer, and so does the contract on Base Sepolia.
    function test_theSdkWorksOutTheSameFingerprint() public view {
        GrantisTill.Payment memory p = payment();
        p.studio = hex"f8d2fb305158a6ab2b9b3b9d9aaeb466f94c68b22bb6eb2eb512aef649aa1cfe";
        require(till.nonceOf(p) == hex"78284dfc8cb783e68abca5aae246b850d6d7f27d7aef4df322921595804293b6", "nonce");
    }

    function test_whoeverSubmitsItCannotChangeAnything() public {
        bytes memory signature = signed(payment(), MAYA);
        for (uint256 i = 0; i < 10; i++) {
            GrantisTill.Payment memory p = payment();
            if (i == 0) p.studio = bytes32(uint256(1));
            if (i == 1) p.passId += 1;
            if (i == 2) p.terms += 1;
            if (i == 3) p.holder = ACCOUNT;
            if (i == 4) p.maxFee += 1;
            if (i == 5) p.finality = 2000;
            if (i == 6) p.salt = bytes32(uint256(8));
            if (i == 7) p.amount += 1;
            if (i == 8) p.validBefore += 1;
            if (i == 9) p.buyer = SERVER;
            vm.prank(SERVER);
            vm.expectRevert(abi.encodeWithSignature("Error(string)", "invalid signature"));
            till.pay(p, signature);
        }
        require(usdc.balanceOf(maya) == 25_000_000, "untouched");
    }

    function test_onlyTheBuyersOwnSignatureWorks() public {
        GrantisTill.Payment memory p = payment();
        bytes memory forged = signed(p, 0xBAD);
        vm.expectRevert(abi.encodeWithSignature("Error(string)", "invalid signature"));
        till.pay(p, forged);
    }

    function test_aSignatureWorksOnceAndNotForever() public {
        GrantisTill.Payment memory p = payment();
        bytes memory signature = signed(p, MAYA);
        till.pay(p, signature);
        vm.expectRevert(abi.encodeWithSignature("Error(string)", "used"));
        till.pay(p, signature);

        p.salt = bytes32(uint256(9));
        signature = signed(p, MAYA);
        vm.warp(p.validBefore);
        vm.expectRevert(abi.encodeWithSignature("Error(string)", "expired"));
        till.pay(p, signature);
        require(usdc.balanceOf(maya) == 14_995_000, "paid once");
    }

    function test_nobodyCanTakeTheMoneyWithoutPayingTheStudio() public {
        GrantisTill.Payment memory p = payment();
        bytes memory signature = signed(p, MAYA);
        bytes32 nonce = till.nonceOf(p);
        vm.prank(SERVER);
        vm.expectRevert(abi.encodeWithSignature("Error(string)", "caller must be the payee"));
        usdc.receiveWithAuthorization(maya, address(till), p.amount, 0, p.validBefore, nonce, signature);
    }

    function test_ifTheBurnFailsTheBuyerKeepsEverything() public {
        GrantisTill.Payment memory p = payment();
        bytes memory signature = signed(p, MAYA);
        messenger.close();
        vm.expectRevert(abi.encodeWithSignature("Error(string)", "burning is paused"));
        till.pay(p, signature);
        require(usdc.balanceOf(maya) == 25_000_000 && !usdc.used(maya, till.nonceOf(p)), "nothing happened");
    }
}
