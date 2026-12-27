#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Bytes, BytesN, Env,
    String,
};

pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PqAttestationRecord {
    pub order_id: String,
    pub revision: u32,
    pub commitment_sha256: BytesN<32>,
    pub ed25519_pubkey: BytesN<32>,
    pub ml_dsa_65_pubkey_sha256: BytesN<32>,
    pub attested_by: Address,
    pub attested_at: u64,
    pub pq_verified: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Attestation(String, u32),
    LatestRevision(String),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum AttestorError {
    AlreadyAttested = 1,
    InvalidRevision = 2,
    NotFound = 3,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReceiptPqAttested {
    #[topic]
    pub order_id: String,
    pub revision: u32,
    pub commitment_sha256: BytesN<32>,
    pub attested_by: Address,
}

#[contract]
pub struct GrantisPqAttestor;

#[contractimpl]
impl GrantisPqAttestor {
    /// Verifies BOTH an Ed25519 signature and a native Protocol 30 ML-DSA-65 (FIPS 204)
    /// signature over `message` (with FIPS 204 `context` separation) before recording
    /// the order receipt commitment on Stellar Testnet.
    ///
    /// Panics / reverts atomically on-chain if either signature is invalid.
    pub fn verify_and_record(
        env: Env,
        caller: Address,
        order_id: String,
        revision: u32,
        message: Bytes,
        context: Bytes,
        ed25519_pubkey: BytesN<32>,
        ed25519_sig: BytesN<64>,
        ml_dsa_65_pubkey: BytesN<1952>,
        ml_dsa_65_sig: BytesN<3309>,
    ) -> Result<PqAttestationRecord, AttestorError> {
        caller.require_auth();
        if revision == 0 {
            return Err(AttestorError::InvalidRevision);
        }

        let key = DataKey::Attestation(order_id.clone(), revision);
        if env.storage().persistent().has(&key) {
            return Err(AttestorError::AlreadyAttested);
        }

        // Load-bearing hybrid verification on Stellar Protocol 30:
        // 1. Classical Ed25519 check (reverts transaction on invalid signature)
        env.crypto()
            .ed25519_verify(&ed25519_pubkey, &message, &ed25519_sig);
        // 2. Native post-quantum ML-DSA-65 (FIPS 204) check (reverts on invalid signature)
        env.crypto()
            .ml_dsa_65_verify(&ml_dsa_65_pubkey, &message, &ml_dsa_65_sig, &context);

        let commitment_sha256: BytesN<32> = env.crypto().sha256(&message).into();
        let pk_bytes: Bytes = ml_dsa_65_pubkey.into();
        let ml_dsa_65_pubkey_sha256: BytesN<32> = env.crypto().sha256(&pk_bytes).into();

        let record = PqAttestationRecord {
            order_id: order_id.clone(),
            revision,
            commitment_sha256: commitment_sha256.clone(),
            ed25519_pubkey,
            ml_dsa_65_pubkey_sha256,
            attested_by: caller.clone(),
            attested_at: env.ledger().timestamp(),
            pq_verified: true,
        };

        env.storage().persistent().set(&key, &record);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        let latest_key = DataKey::LatestRevision(order_id.clone());
        let current_latest: u32 = env.storage().persistent().get(&latest_key).unwrap_or(0);
        if revision > current_latest {
            env.storage().persistent().set(&latest_key, &revision);
            env.storage()
                .persistent()
                .extend_ttl(&latest_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        }

        ReceiptPqAttested {
            order_id,
            revision,
            commitment_sha256,
            attested_by: caller,
        }
        .publish(&env);

        Ok(record)
    }

    pub fn get_attestation(
        env: Env,
        order_id: String,
        revision: u32,
    ) -> Result<PqAttestationRecord, AttestorError> {
        let key = DataKey::Attestation(order_id, revision);
        env.storage()
            .persistent()
            .get(&key)
            .ok_or(AttestorError::NotFound)
    }

    pub fn get_latest_revision(env: Env, order_id: String) -> u32 {
        env.storage()
            .persistent()
            .get(&DataKey::LatestRevision(order_id))
            .unwrap_or(0)
    }
}
