//! Checks a message signed by a wallet from Ethereum, Base or Avalanche.

use soroban_sdk::{Address, Bytes, BytesN, Env};

const ADDRESS_LENGTH: usize = 56;
const BEFORE: &[u8] = b"Link this wallet to my Grantis ID:\n";
const AFTER: &[u8] = b"\n\nThis is free and moves no money.";

/// The wallet that signed "link me to this ID", padded to 32 bytes, as `personal_sign` does it.
pub fn linking_wallet(
    env: &Env,
    person: &Address,
    signature: &BytesN<64>,
    recovery_id: u32,
) -> BytesN<32> {
    let mut address = [0u8; ADDRESS_LENGTH];
    person.to_string().copy_into_slice(&mut address);

    let mut signed = Bytes::from_slice(env, b"\x19Ethereum Signed Message:\n");
    // Every Stellar address is 56 characters, so the length never changes: 35 + 56 + 34.
    signed.extend_from_slice(b"125");
    signed.extend_from_slice(BEFORE);
    signed.extend_from_slice(&address);
    signed.extend_from_slice(AFTER);

    let digest = env.crypto().keccak256(&signed);
    let key = env
        .crypto()
        .secp256k1_recover(&digest, signature, recovery_id);
    // An address is the last 20 bytes of the hash of the public key, without its 0x04 prefix.
    let hash = env
        .crypto()
        .keccak256(&Bytes::from(key).slice(1..))
        .to_array();
    let mut wallet = [0u8; 32];
    wallet[12..].copy_from_slice(&hash[12..]);
    BytesN::from_array(env, &wallet)
}
