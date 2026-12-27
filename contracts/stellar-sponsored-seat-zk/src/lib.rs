#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::bn254::{Bn254Fr, Bn254G1Affine, Bn254G2Affine},
    vec, Address, BytesN, Env, String, Vec, U256,
};

pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

/// BN254 base field prime p = 21888242871839275222246405745257275088696311157297823662689037894645226208583
const BN254_FQ_MODULUS: [u8; 32] = [
    0x30, 0x64, 0x4e, 0x72, 0xe1, 0x31, 0xa0, 0x29, 0xb8, 0x50, 0x45, 0xb6, 0x81, 0x81, 0x58, 0x5d,
    0x97, 0x81, 0x6a, 0x91, 0x68, 0x71, 0xca, 0x8d, 0x3c, 0x20, 0x8c, 0x16, 0xd8, 0x7c, 0xfd, 0x47,
];

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Groth16VerifyingKey {
    pub alpha: BytesN<64>,
    pub beta: BytesN<128>,
    pub gamma: BytesN<128>,
    pub delta: BytesN<128>,
    pub ic: Vec<BytesN<64>>,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    CohortVk(String),
    CohortAdmin(String),
    UsedNullifier(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum ZkError {
    VerifyingKeyNotSet = 1,
    InvalidPublicInputs = 2,
    InvalidProof = 3,
    NullifierAlreadyUsed = 4,
    Unauthorized = 5,
    PointNotOnCurve = 6,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsoredSeatZkVerified {
    #[topic]
    pub cohort_id: String,
    pub nullifier: BytesN<32>,
    pub caller: Address,
}

fn negate_g1(env: &Env, point_bytes: &BytesN<64>) -> Result<Bn254G1Affine, ZkError> {
    let raw = point_bytes.to_array();
    let mut x = [0u8; 32];
    let mut y = [0u8; 32];
    x.copy_from_slice(&raw[..32]);
    y.copy_from_slice(&raw[32..64]);

    let is_zero = x.iter().all(|b| *b == 0) && y.iter().all(|b| *b == 0);
    if is_zero {
        return Ok(Bn254G1Affine::from_bytes(point_bytes.clone()));
    }

    let p = U256::from_be_bytes(env, &BytesN::from_array(env, &BN254_FQ_MODULUS).into());
    let y_u256 = U256::from_be_bytes(env, &BytesN::from_array(env, &y).into());
    if y_u256 >= p {
        return Err(ZkError::PointNotOnCurve);
    }

    let neg_y = p.sub(&y_u256);
    let neg_y_bytes = neg_y.to_be_bytes();
    let mut out = [0u8; 64];
    out[..32].copy_from_slice(&x);
    for i in 0..32 {
        out[32 + i] = neg_y_bytes.get(i as u32).unwrap_or(0);
    }

    let neg_point = Bn254G1Affine::from_bytes(BytesN::from_array(env, &out));
    if !env.crypto().bn254().g1_is_on_curve(&neg_point) {
        return Err(ZkError::PointNotOnCurve);
    }
    Ok(neg_point)
}

#[contract]
pub struct GrantisSponsoredSeatZk;

#[contractimpl]
impl GrantisSponsoredSeatZk {
    /// Registers or updates the Groth16 BN254 verifying key for a sponsored cohort.
    pub fn set_verifying_key(
        env: Env,
        admin: Address,
        cohort_id: String,
        vk: Groth16VerifyingKey,
    ) -> Result<(), ZkError> {
        admin.require_auth();

        let admin_key = DataKey::CohortAdmin(cohort_id.clone());
        if let Some(existing_admin) = env.storage().persistent().get::<DataKey, Address>(&admin_key) {
            if existing_admin != admin {
                return Err(ZkError::Unauthorized);
            }
        } else {
            env.storage().persistent().set(&admin_key, &admin);
            env.storage()
                .persistent()
                .extend_ttl(&admin_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        }

        if vk.ic.is_empty() {
            return Err(ZkError::InvalidPublicInputs);
        }

        let vk_key = DataKey::CohortVk(cohort_id);
        env.storage().persistent().set(&vk_key, &vk);
        env.storage()
            .persistent()
            .extend_ttl(&vk_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    /// Verifies a Groth16 BN254 proof on-chain via native Soroban pairing check:
    ///   e(-A, B) * e(alpha, beta) * e(vk_x, gamma) * e(C, delta) == 1
    /// and atomically burns the single-use `nullifier` to prevent replay.
    pub fn verify_and_consume(
        env: Env,
        caller: Address,
        cohort_id: String,
        nullifier: BytesN<32>,
        proof_a: BytesN<64>,
        proof_b: BytesN<128>,
        proof_c: BytesN<64>,
        public_inputs: Vec<BytesN<32>>,
    ) -> Result<bool, ZkError> {
        caller.require_auth();

        let nullifier_key = DataKey::UsedNullifier(nullifier.clone());
        if env.storage().persistent().has(&nullifier_key) {
            return Err(ZkError::NullifierAlreadyUsed);
        }

        let vk_key = DataKey::CohortVk(cohort_id.clone());
        let vk: Groth16VerifyingKey = env
            .storage()
            .persistent()
            .get(&vk_key)
            .ok_or(ZkError::VerifyingKeyNotSet)?;

        if public_inputs.len() + 1 != vk.ic.len() {
            return Err(ZkError::InvalidPublicInputs);
        }

        let bn254 = env.crypto().bn254();
        let ic0 = Bn254G1Affine::from_bytes(vk.ic.get(0).ok_or(ZkError::InvalidPublicInputs)?);
        let mut vk_x = ic0;

        for i in 0..public_inputs.len() {
            let input_bytes = public_inputs.get(i).ok_or(ZkError::InvalidPublicInputs)?;
            let scalar = Bn254Fr::from_bytes(input_bytes);
            let ic_i =
                Bn254G1Affine::from_bytes(vk.ic.get(i + 1).ok_or(ZkError::InvalidPublicInputs)?);
            let term = bn254.g1_mul(&ic_i, &scalar);
            vk_x = bn254.g1_add(&vk_x, &term);
        }

        let neg_a = negate_g1(&env, &proof_a)?;
        let alpha = Bn254G1Affine::from_bytes(vk.alpha);
        let c = Bn254G1Affine::from_bytes(proof_c);

        let b = Bn254G2Affine::from_bytes(proof_b);
        let beta = Bn254G2Affine::from_bytes(vk.beta);
        let gamma = Bn254G2Affine::from_bytes(vk.gamma);
        let delta = Bn254G2Affine::from_bytes(vk.delta);

        let vp1 = vec![&env, neg_a, alpha, vk_x, c];
        let vp2 = vec![&env, b, beta, gamma, delta];

        if !bn254.pairing_check(vp1, vp2) {
            return Err(ZkError::InvalidProof);
        }

        env.storage().persistent().set(&nullifier_key, &true);
        env.storage()
            .persistent()
            .extend_ttl(&nullifier_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        SponsoredSeatZkVerified {
            cohort_id,
            nullifier,
            caller,
        }
        .publish(&env);

        Ok(true)
    }

    pub fn is_nullifier_used(env: Env, nullifier: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .get(&DataKey::UsedNullifier(nullifier))
            .unwrap_or(false)
    }

    pub fn get_cohort_verifying_key(
        env: Env,
        cohort_id: String,
    ) -> Result<Groth16VerifyingKey, ZkError> {
        env.storage()
            .persistent()
            .get(&DataKey::CohortVk(cohort_id))
            .ok_or(ZkError::VerifyingKeyNotSet)
    }
}
