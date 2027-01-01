// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// Circle's USDC, version 2.2.
interface IUSDC {
    function approve(address spender, uint256 value) external returns (bool);

    /// Moves USDC that its owner signed for. Only the address it's meant for may call this.
    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        bytes calldata signature
    ) external;
}

/// Circle's CCTP V2.
interface ITokenMessenger {
    function depositForBurnWithHook(
        uint256 amount,
        uint32 destinationDomain,
        bytes32 mintRecipient,
        address burnToken,
        bytes32 destinationCaller,
        uint256 maxFee,
        uint32 minFinalityThreshold,
        bytes calldata hookData
    ) external;
}

/// Pay a studio on Stellar by signing one message, with someone else paying the gas.
///
/// The buyer signs an ordinary USDC authorization. Its nonce is a fingerprint of everything else
/// about the payment, so whoever submits it can't change the pass, who gets it, the studio or the
/// fee. The money goes straight on to Stellar with the buyer's address attached, and that is where
/// any refund goes.
///
/// There is no owner, no fee and nothing to change. It never holds money between transactions.
contract GrantisTill {
    /// Circle's number for Stellar.
    uint32 public constant STELLAR = 27;
    /// How the studio contract knows this layout, and that a buyer is named in it.
    uint8 public constant REQUEST_VERSION = 3;
    bytes32 public constant FINGERPRINT = keccak256(
        "GrantisPayment(bytes32 studio,uint32 passId,uint32 terms,bytes32 holder,uint256 maxFee,uint32 finality,bytes32 salt)"
    );

    IUSDC public immutable usdc;
    ITokenMessenger public immutable messenger;

    struct Payment {
        /// Whose USDC this is, and who a refund goes to.
        address buyer;
        /// Everything that leaves their wallet, Circle's fee included.
        uint256 amount;
        /// The studio contract on Stellar.
        bytes32 studio;
        uint32 passId;
        /// The version of the pass the buyer saw.
        uint32 terms;
        /// A Stellar account to hold the pass, or zero for the buyer's own wallet.
        bytes32 holder;
        uint256 maxFee;
        uint32 finality;
        /// The signature is worthless after this.
        uint256 validBefore;
        bytes32 salt;
    }

    event Paid(address indexed buyer, bytes32 indexed nonce, uint32 indexed passId, uint256 amount);

    constructor(IUSDC usdc_, ITokenMessenger messenger_) {
        usdc = usdc_;
        messenger = messenger_;
        // Safe to leave open: this contract is empty except in the middle of a payment.
        usdc_.approve(address(messenger_), type(uint256).max);
    }

    /// Anyone may submit a payment its buyer has signed. All of it happens, or none of it does.
    function pay(Payment calldata p, bytes calldata signature) external returns (bytes32 nonce) {
        nonce = nonceOf(p);
        usdc.receiveWithAuthorization(p.buyer, address(this), p.amount, 0, p.validBefore, nonce, signature);
        messenger.depositForBurnWithHook(
            p.amount, STELLAR, p.studio, address(usdc), p.studio, p.maxFee, p.finality, requestOf(p)
        );
        emit Paid(p.buyer, nonce, p.passId, p.amount);
    }

    /// What the buyer signs as the nonce. The signature itself covers the buyer, the amount, this
    /// contract, the chain and the expiry.
    function nonceOf(Payment calldata p) public pure returns (bytes32) {
        return keccak256(
            abi.encode(FINGERPRINT, p.studio, p.passId, p.terms, p.holder, p.maxFee, p.finality, p.salt)
        );
    }

    /// What the studio contract reads on the other side.
    function requestOf(Payment calldata p) public pure returns (bytes memory) {
        return abi.encodePacked(
            REQUEST_VERSION, p.passId, p.terms, p.holder == 0 ? uint8(0) : uint8(1), p.holder, bytes32(uint256(uint160(p.buyer)))
        );
    }
}
