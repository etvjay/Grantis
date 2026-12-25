#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env,
};

pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum SeatStatus {
    Funded = 1,
    Completed = 2,
    Canceled = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FundingRound {
    pub token: Address,
    pub sponsor: Address,
    pub studio: Address,
    pub student_share: i128,
    pub sponsor_share: i128,
    pub budget_remaining: i128,
    pub cutoff_ts: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsoredSeat {
    pub student_refund: Address,
    pub student_paid: i128,
    pub sponsor_reserved: i128,
    pub status: SeatStatus,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Round(BytesN<32>),
    NullifierUsed(BytesN<32>, BytesN<32>),
    Seat(BytesN<32>, BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum SponsoredError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    RoundAlreadyExists = 3,
    RoundNotFound = 4,
    InvalidConfig = 5,
    InvalidCutoff = 6,
    PastCutoff = 7,
    BeforeCutoff = 8,
    NullifierAlreadyUsed = 9,
    InsufficientSponsorBudget = 10,
    SeatAlreadyExists = 11,
    SeatNotFound = 12,
    InvalidSeatStatus = 13,
    ArithmeticOverflow = 14,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AidApprovedSeatFunded {
    #[topic]
    pub round_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub nullifier: BytesN<32>,
    pub student_paid: i128,
    pub sponsor_reserved: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsoredSeatCompleted {
    #[topic]
    pub round_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub total_to_studio: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsoredSeatCanceled {
    #[topic]
    pub round_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub student_refunded: i128,
    pub sponsor_budget_restored: i128,
}

fn require_admin(env: &Env) -> Result<Address, SponsoredError> {
    let admin: Address = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(SponsoredError::NotInitialized)?;
    admin.require_auth();
    Ok(admin)
}

#[contract]
pub struct GrantisSponsoredSeat;

#[contractimpl]
impl GrantisSponsoredSeat {
    pub fn initialize(env: Env, admin: Address) -> Result<(), SponsoredError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(SponsoredError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn create_round(
        env: Env,
        round_id: BytesN<32>,
        token: Address,
        sponsor: Address,
        studio: Address,
        student_share: i128,
        sponsor_share: i128,
        sponsor_budget: i128,
        cutoff_ts: u64,
    ) -> Result<(), SponsoredError> {
        require_admin(&env)?;
        sponsor.require_auth();

        if student_share <= 0 || sponsor_share <= 0 || sponsor_budget < sponsor_share {
            return Err(SponsoredError::InvalidConfig);
        }
        if cutoff_ts <= env.ledger().timestamp() {
            return Err(SponsoredError::InvalidCutoff);
        }

        let key = DataKey::Round(round_id);
        if env.storage().persistent().has(&key) {
            return Err(SponsoredError::RoundAlreadyExists);
        }

        token::Client::new(&env, &token).transfer(
            &sponsor,
            &env.current_contract_address(),
            &sponsor_budget,
        );

        let round = FundingRound {
            token,
            sponsor,
            studio,
            student_share,
            sponsor_share,
            budget_remaining: sponsor_budget,
            cutoff_ts,
        };
        env.storage().persistent().set(&key, &round);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    /// Reserves both student (5 USDC) and sponsor (5 USDC) shares atomically.
    /// Enforces one-time nullifier per funding round without storing any PII on-chain.
    pub fn reserve_seat(
        env: Env,
        round_id: BytesN<32>,
        order_key: BytesN<32>,
        nullifier: BytesN<32>,
        student: Address,
        refund_address: Address,
    ) -> Result<i128, SponsoredError> {
        student.require_auth();

        let round_key = DataKey::Round(round_id.clone());
        let mut round: FundingRound = env
            .storage()
            .persistent()
            .get(&round_key)
            .ok_or(SponsoredError::RoundNotFound)?;

        if env.ledger().timestamp() > round.cutoff_ts {
            return Err(SponsoredError::PastCutoff);
        }

        let nullifier_key = DataKey::NullifierUsed(round_id.clone(), nullifier.clone());
        if env.storage().persistent().has(&nullifier_key) {
            return Err(SponsoredError::NullifierAlreadyUsed);
        }

        let seat_key = DataKey::Seat(round_id.clone(), order_key.clone());
        if env.storage().persistent().has(&seat_key) {
            return Err(SponsoredError::SeatAlreadyExists);
        }

        if round.budget_remaining < round.sponsor_share {
            return Err(SponsoredError::InsufficientSponsorBudget);
        }

        token::Client::new(&env, &round.token).transfer(
            &student,
            &env.current_contract_address(),
            &round.student_share,
        );

        round.budget_remaining = round
            .budget_remaining
            .checked_sub(round.sponsor_share)
            .ok_or(SponsoredError::InsufficientSponsorBudget)?;

        let seat = SponsoredSeat {
            student_refund: refund_address,
            student_paid: round.student_share,
            sponsor_reserved: round.sponsor_share,
            status: SeatStatus::Funded,
        };

        env.storage().persistent().set(&nullifier_key, &true);
        env.storage().persistent().set(&seat_key, &seat);
        env.storage().persistent().set(&round_key, &round);
        env.storage()
            .persistent()
            .extend_ttl(&nullifier_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&round_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        AidApprovedSeatFunded {
            round_id,
            order_key,
            nullifier,
            student_paid: seat.student_paid,
            sponsor_reserved: seat.sponsor_reserved,
        }
        .publish(&env);

        Ok(round.budget_remaining)
    }

    pub fn complete_seat(
        env: Env,
        round_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Result<i128, SponsoredError> {
        require_admin(&env)?;

        let round: FundingRound = env
            .storage()
            .persistent()
            .get(&DataKey::Round(round_id.clone()))
            .ok_or(SponsoredError::RoundNotFound)?;

        let seat_key = DataKey::Seat(round_id.clone(), order_key.clone());
        let mut seat: SponsoredSeat = env
            .storage()
            .persistent()
            .get(&seat_key)
            .ok_or(SponsoredError::SeatNotFound)?;

        if seat.status != SeatStatus::Funded {
            return Err(SponsoredError::InvalidSeatStatus);
        }

        let total = seat
            .student_paid
            .checked_add(seat.sponsor_reserved)
            .ok_or(SponsoredError::ArithmeticOverflow)?;

        seat.status = SeatStatus::Completed;
        env.storage().persistent().set(&seat_key, &seat);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Round(round_id.clone()), TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        token::Client::new(&env, &round.token).transfer(
            &env.current_contract_address(),
            &round.studio,
            &total,
        );

        SponsoredSeatCompleted {
            round_id,
            order_key,
            total_to_studio: total,
        }
        .publish(&env);

        Ok(total)
    }

    /// Cancels a funded seat: returns exact student share (5, NOT 10) to the locked
    /// refund address and restores exact sponsor share (5) to `round.budget_remaining`.
    pub fn cancel_seat(
        env: Env,
        round_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Result<i128, SponsoredError> {
        let round_key = DataKey::Round(round_id.clone());
        let mut round: FundingRound = env
            .storage()
            .persistent()
            .get(&round_key)
            .ok_or(SponsoredError::RoundNotFound)?;

        // Before cutoff only admin can cancel; after cutoff cancellation is permissionless
        if env.ledger().timestamp() <= round.cutoff_ts {
            require_admin(&env)?;
        }

        let seat_key = DataKey::Seat(round_id.clone(), order_key.clone());
        let mut seat: SponsoredSeat = env
            .storage()
            .persistent()
            .get(&seat_key)
            .ok_or(SponsoredError::SeatNotFound)?;

        if seat.status != SeatStatus::Funded {
            return Err(SponsoredError::InvalidSeatStatus);
        }

        seat.status = SeatStatus::Canceled;
        round.budget_remaining = round
            .budget_remaining
            .checked_add(seat.sponsor_reserved)
            .ok_or(SponsoredError::ArithmeticOverflow)?;

        env.storage().persistent().set(&seat_key, &seat);
        env.storage().persistent().set(&round_key, &round);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&round_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        token::Client::new(&env, &round.token).transfer(
            &env.current_contract_address(),
            &seat.student_refund,
            &seat.student_paid,
        );

        SponsoredSeatCanceled {
            round_id,
            order_key,
            student_refunded: seat.student_paid,
            sponsor_budget_restored: seat.sponsor_reserved,
        }
        .publish(&env);

        Ok(round.budget_remaining)
    }

    pub fn withdraw_unused_budget(env: Env, round_id: BytesN<32>) -> Result<i128, SponsoredError> {
        let round_key = DataKey::Round(round_id);
        let mut round: FundingRound = env
            .storage()
            .persistent()
            .get(&round_key)
            .ok_or(SponsoredError::RoundNotFound)?;

        if env.ledger().timestamp() <= round.cutoff_ts {
            return Err(SponsoredError::BeforeCutoff);
        }

        let amount = round.budget_remaining;
        round.budget_remaining = 0;
        env.storage().persistent().set(&round_key, &round);
        env.storage()
            .persistent()
            .extend_ttl(&round_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        if amount > 0 {
            token::Client::new(&env, &round.token).transfer(
                &env.current_contract_address(),
                &round.sponsor,
                &amount,
            );
        }
        Ok(amount)
    }

    pub fn get_round(env: Env, round_id: BytesN<32>) -> Option<FundingRound> {
        env.storage().persistent().get(&DataKey::Round(round_id))
    }

    pub fn get_seat(
        env: Env,
        round_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Option<SponsoredSeat> {
        env.storage()
            .persistent()
            .get(&DataKey::Seat(round_id, order_key))
    }

    pub fn is_nullifier_used(env: Env, round_id: BytesN<32>, nullifier: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::NullifierUsed(round_id, nullifier))
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, Ledger as _},
        token::{Client as TokenClient, StellarAssetClient},
        Env,
    };

    fn setup() -> (
        Env,
        GrantisSponsoredSeatClient<'static>,
        Address,
        Address,
        Address,
        Address,
        Address,
    ) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|li| {
            li.timestamp = 1_798_000_000;
        });

        let admin = Address::generate(&env);
        let sponsor = Address::generate(&env);
        let studio = Address::generate(&env);
        let student = Address::generate(&env);
        let sac_admin = Address::generate(&env);
        let token_addr = env
            .register_stellar_asset_contract_v2(sac_admin)
            .address();

        let contract_id = env.register(GrantisSponsoredSeat, ());
        let client = GrantisSponsoredSeatClient::new(&env, &contract_id);
        client.initialize(&admin);

        let sac = StellarAssetClient::new(&env, &token_addr);
        sac.mint(&sponsor, &50_000_000); // 5 USDC budget (1 seat)
        sac.mint(&student, &100_000_000); // 10 USDC

        (env, client, token_addr, sponsor, studio, student, admin)
    }

    #[test]
    fn funds_5_plus_5_seat_blocks_nullifier_reuse_and_completes_to_studio() {
        let (env, client, token_addr, sponsor, studio, student, _admin) = setup();
        let round_id = BytesN::from_array(&env, &[1u8; 32]);
        let cutoff = env.ledger().timestamp() + 3600;

        client.create_round(
            &round_id,
            &token_addr,
            &sponsor,
            &studio,
            &50_000_000, // 5 USDC student
            &50_000_000, // 5 USDC sponsor
            &50_000_000, // 5 USDC total budget
            &cutoff,
        );

        let k1 = BytesN::from_array(&env, &[0x01u8; 32]);
        let n1 = BytesN::from_array(&env, &[0xa1u8; 32]);
        let remaining = client.reserve_seat(&round_id, &k1, &n1, &student, &student);
        assert_eq!(remaining, 0);
        assert!(client.is_nullifier_used(&round_id, &n1));

        // Reusing nullifier in same round MUST revert
        let k2 = BytesN::from_array(&env, &[0x02u8; 32]);
        assert_eq!(
            client.try_reserve_seat(&round_id, &k2, &n1, &student, &student),
            Err(Ok(SponsoredError::NullifierAlreadyUsed))
        );

        // New nullifier with empty budget MUST revert
        let n2 = BytesN::from_array(&env, &[0xa2u8; 32]);
        assert_eq!(
            client.try_reserve_seat(&round_id, &k2, &n2, &student, &student),
            Err(Ok(SponsoredError::InsufficientSponsorBudget))
        );

        // Complete seat -> studio gets exact 10 USDC (5 + 5), contract empty
        assert_eq!(client.complete_seat(&round_id, &k1), 100_000_000);
        let tok = TokenClient::new(&env, &token_addr);
        assert_eq!(tok.balance(&studio), 100_000_000);
        assert_eq!(tok.balance(&student), 50_000_000);
        assert_eq!(tok.balance(&client.address), 0);

        // Cannot cancel completed seat
        assert_eq!(
            client.try_cancel_seat(&round_id, &k1),
            Err(Ok(SponsoredError::InvalidSeatStatus))
        );
    }

    #[test]
    fn cancel_refunds_5_to_student_and_restores_5_to_sponsor_budget() {
        let (env, client, token_addr, sponsor, studio, student, _admin) = setup();
        let round_id = BytesN::from_array(&env, &[2u8; 32]);
        let cutoff = env.ledger().timestamp() + 3600;

        client.create_round(
            &round_id,
            &token_addr,
            &sponsor,
            &studio,
            &50_000_000,
            &50_000_000,
            &50_000_000,
            &cutoff,
        );

        let k1 = BytesN::from_array(&env, &[0x11u8; 32]);
        let n1 = BytesN::from_array(&env, &[0xb1u8; 32]);
        assert_eq!(client.reserve_seat(&round_id, &k1, &n1, &student, &student), 0);

        let tok = TokenClient::new(&env, &token_addr);
        assert_eq!(tok.balance(&student), 50_000_000); // paid 5

        // Cancel -> student gets EXACT 5 back (NOT 10!), sponsor budget restored to 5
        assert_eq!(client.cancel_seat(&round_id, &k1), 50_000_000);
        assert_eq!(tok.balance(&student), 100_000_000);
        assert_eq!(tok.balance(&studio), 0);

        // Withdraw unused budget before cutoff reverts
        assert_eq!(
            client.try_withdraw_unused_budget(&round_id),
            Err(Ok(SponsoredError::BeforeCutoff))
        );

        // After cutoff sponsor withdraws exact 5; contract balance == 0
        env.ledger().with_mut(|li| {
            li.timestamp = cutoff + 1;
        });
        assert_eq!(client.withdraw_unused_budget(&round_id), 50_000_000);
        assert_eq!(tok.balance(&sponsor), 50_000_000);
        assert_eq!(tok.balance(&client.address), 0);
    }
}
