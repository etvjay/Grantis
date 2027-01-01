//! Everything a studio needs to sell places it gets to say yes or no to.
//!
//! A studio takes a name, describes its passes and adds its team. Buyers pay from a Stellar wallet
//! (`buy`) or from another chain through Circle CCTP V2 (`open`). Either way the money waits here.
//! `approve` pays the studio and each team member their cut, and starts the pass, in one step.
//! `decline`, or `refund` once time has run out, sends the money back to the wallet that paid.
//! At the door, `check_in` accepts a code that only the holder's own device can make.
//!
//! Nobody runs this contract. There is no admin, no fee and no way to change it. A studio can only
//! touch its own orders, and money only ever goes to the studio, its team, the payer or the sponsor.
#![no_std]

mod cctp;
mod ethereum;
mod names;
#[cfg(test)]
mod test;
mod types;

use cctp::{BurnMessage, MessageTransmitterClient, Request, TokenMessengerClient};
use names::NamesClient;
use soroban_sdk::{
    address_payload::AddressPayload, contract, contractimpl, token, vec, xdr::ToXdr, Address,
    Bytes, BytesN, Env, IntoVal, Map, String, TryFromVal, Val, Vec,
};
pub use types::*;

const DAY: u64 = 86_400;
/// How long a studio has to answer before anyone can send the money back.
pub const ANSWER_WINDOW: u64 = DAY;
/// The door lets people in this long before their pass starts.
pub const EARLY_ENTRY: u64 = DAY / 2;
/// How far an entry code's time may be from the network's.
pub const CODE_LIFE: u64 = 120;
pub const MAX_DAYS: u32 = 90;
pub const MAX_TEAM: u32 = 50;
pub const MAX_SHARES: u32 = 5;
pub const MAX_WALLETS: u32 = 20;
pub const PAGE: u32 = 50;
/// The latest a pass may start or close for joining, from when it's saved.
const MAX_AHEAD: u64 = 60 * DAY;
const WHOLE: i128 = 10_000;

/// Stellar charges rent for storage, paid by whoever writes. Records are kept for 45 days and
/// topped up when they have under 20 left, and an approved order for as long as its pass lasts.
/// After that Stellar archives them, and brings them back when someone uses them.
const LEDGERS_PER_DAY: u32 = 17_280;
const KEEP_BELOW: u32 = 20 * LEDGERS_PER_DAY;
const KEEP_FOR: u32 = 45 * LEDGERS_PER_DAY;

#[contract]
pub struct GrantisStudio;

#[contractimpl]
impl GrantisStudio {
    pub fn __constructor(
        env: Env,
        usdc: Address,
        names: Address,
        token_messenger: Address,
        message_transmitter: Address,
        tills: Map<u32, BytesN<32>>,
    ) {
        env.storage().instance().set(
            &Key::Config,
            &Config {
                usdc,
                names,
                token_messenger,
                message_transmitter,
                tills,
            },
        );
        env.storage().instance().set(&Key::TotalHeld, &0i128);
    }

    /// Pay to keep the contract itself from being archived. Anyone can. It's separate because its
    /// code is large, and nobody should find that bill inside their own purchase.
    pub fn keep_contract(env: Env, days: u32) {
        let most = env.storage().max_ttl();
        let ledgers = days.saturating_mul(LEDGERS_PER_DAY).min(most);
        env.storage().instance().extend_ttl(ledgers, ledgers);
    }

    // ---- The studio

    /// Open a studio, or change what its page says. Takes the name if it's free.
    pub fn save_studio(
        env: Env,
        owner: Address,
        handle: String,
        title: String,
        about: String,
    ) -> Result<(), Error> {
        owner.require_auth();
        text(&title, 1, 60)?;
        text(&about, 0, 500)?;
        take_name(&env, &owner, &handle)?;
        let key = Key::Studio(owner);
        let since = get::<Studio>(&env, &key).map_or(now(&env), |s| s.since);
        set(
            &env,
            &key,
            &Studio {
                handle,
                title,
                about,
                since,
            },
        );
        Ok(())
    }

    /// Create a pass with `pass_id` 0, or save new terms for one. Orders already made keep theirs.
    pub fn save_pass(env: Env, studio: Address, pass_id: u32, terms: Terms) -> Result<u32, Error> {
        studio.require_auth();
        if !has(&env, &Key::Studio(studio.clone())) {
            return Err(Error::NoStudio);
        }
        check_terms(&env, &studio, &terms)?;

        let (id, pass) = if pass_id == 0 {
            let list = List::StudioPasses(studio.clone());
            let mut seed = studio.clone().to_xdr(&env);
            seed.extend_from_array(&count(&env, &list).to_be_bytes());
            let id = new_id(&env, seed, 4, |id| has(&env, &Key::Pass(id as u32))) as u32;
            push(&env, list, id);
            let pass = Pass {
                studio: studio.clone(),
                terms: 1,
                on_sale: true,
                taken: 0,
                most_taken: 0,
            };
            (id, pass)
        } else {
            let mut pass = studio_pass(&env, &studio, pass_id)?;
            pass.terms += 1;
            (pass_id, pass)
        };
        set(&env, &Key::Terms(id, pass.terms), &terms);
        set(&env, &Key::Pass(id), &pass);
        Ok(id)
    }

    /// Stop or restart selling a pass. People who have one keep it.
    pub fn set_on_sale(
        env: Env,
        studio: Address,
        pass_id: u32,
        on_sale: bool,
    ) -> Result<(), Error> {
        studio.require_auth();
        let mut pass = studio_pass(&env, &studio, pass_id)?;
        pass.on_sale = on_sale;
        set(&env, &Key::Pass(pass_id), &pass);
        Ok(())
    }

    /// Add someone to the team, or change what they can do.
    pub fn save_member(
        env: Env,
        studio: Address,
        wallet: Address,
        name: String,
        role: String,
        approvals_per_day: u32,
        checks_in: bool,
    ) -> Result<(), Error> {
        studio.require_auth();
        if !has(&env, &Key::Studio(studio.clone())) {
            return Err(Error::NoStudio);
        }
        text(&name, 1, 40)?;
        text(&role, 0, 40)?;
        let key = Key::Member(studio.clone(), wallet.clone());
        let before = get::<Member>(&env, &key);
        if before.is_none() {
            if count(&env, &List::Team(studio.clone())) >= MAX_TEAM {
                return Err(Error::TeamFull);
            }
            push(&env, List::Team(studio.clone()), wallet.clone());
            push(&env, List::Workplaces(wallet), studio);
        }
        set(
            &env,
            &key,
            &Member {
                name,
                role,
                approvals_per_day,
                checks_in,
                active: true,
                since: before.map_or(now(&env), |m| m.since),
            },
        );
        Ok(())
    }

    /// Take someone off the team. The studio can, and so can they. Cuts of earlier sales still go
    /// to them; new sales no longer do.
    pub fn remove_member(
        env: Env,
        studio: Address,
        wallet: Address,
        by: Address,
    ) -> Result<(), Error> {
        by.require_auth();
        if by != studio && by != wallet {
            return Err(Error::NotAllowed);
        }
        let key = Key::Member(studio, wallet);
        let mut member: Member = get(&env, &key).ok_or(Error::NoMember)?;
        member.active = false;
        set(&env, &key, &member);
        Ok(())
    }

    // ---- Sponsors

    /// Set money aside to cover part of a pass. Each sponsored buyer pays `each` less.
    pub fn sponsor(
        env: Env,
        sponsor: Address,
        pass_id: u32,
        each: i128,
        amount: i128,
    ) -> Result<(), Error> {
        sponsor.require_auth();
        let pass: Pass = get(&env, &Key::Pass(pass_id)).ok_or(Error::NoPass)?;
        let price = terms(&env, pass_id, pass.terms).price;
        if each <= 0 || each > price || amount < each {
            return Err(Error::BadSponsorship);
        }
        let key = Key::Pot(pass_id);
        let pot = match get::<Pot>(&env, &key) {
            Some(pot) if pot.sponsor == sponsor => Pot {
                each,
                left: pot.left + amount,
                ..pot
            },
            Some(pot) if pot.left + pot.reserved > 0 => return Err(Error::AlreadySponsored),
            _ => {
                push(&env, List::SponsorPasses(sponsor.clone()), pass_id);
                Pot {
                    sponsor: sponsor.clone(),
                    each,
                    left: amount,
                    reserved: 0,
                    helped: 0,
                }
            }
        };
        set(&env, &key, &pot);
        change_total(&env, amount);
        usdc(&env).transfer(&sponsor, env.current_contract_address(), &amount);
        Ok(())
    }

    /// Give the sponsor back whatever isn't set aside for an order.
    pub fn take_back_sponsorship(env: Env, pass_id: u32) -> Result<i128, Error> {
        let key = Key::Pot(pass_id);
        let mut pot: Pot = get(&env, &key).ok_or(Error::NoSponsorMoney)?;
        pot.sponsor.require_auth();
        let amount = pot.left;
        if amount == 0 {
            return Err(Error::NoSponsorMoney);
        }
        pot.left = 0;
        set(&env, &key, &pot);
        change_total(&env, -amount);
        usdc(&env).transfer(&env.current_contract_address(), &pot.sponsor, &amount);
        Ok(amount)
    }

    // ---- Buying

    /// Pay for a pass from a Stellar wallet. `holder` gets the pass, and any refund goes to `payer`.
    /// `seen_terms` is the version the buyer was shown, so the deal can't change under them. `salt` is
    /// any number this wallet hasn't used, and decides the order's number.
    #[allow(clippy::too_many_arguments)]
    pub fn buy(
        env: Env,
        payer: Address,
        holder: Address,
        pass_id: u32,
        seen_terms: u32,
        with_help: bool,
        salt: u64,
    ) -> Result<u64, Error> {
        payer.require_auth();
        let holder = Wallet::Stellar(holder);
        let mut pass: Pass = get(&env, &Key::Pass(pass_id)).ok_or(Error::NoPass)?;
        let deal = terms(&env, pass_id, pass.terms);
        can_join(&env, &pass, &deal, seen_terms)?;

        let mut sponsored = 0;
        if with_help {
            let pot_key = Key::Pot(pass_id);
            let mut pot: Pot = get(&env, &pot_key).ok_or(Error::NoSponsorMoney)?;
            sponsored = pot.each.min(deal.price);
            if pot.left < sponsored || sponsored == 0 {
                return Err(Error::NoSponsorMoney);
            }
            let helped = Key::Helped(pass_id, holder.clone());
            if has(&env, &helped) {
                return Err(Error::AlreadyHelped);
            }
            set(&env, &helped, &true);
            pot.left -= sponsored;
            pot.reserved += sponsored;
            set(&env, &pot_key, &pot);
        }

        let paid = deal.price - sponsored;
        let id = order_number(&env, &payer, salt);
        hold(
            &env,
            id,
            pass_id,
            &mut pass,
            &deal,
            Payer::Stellar(payer.clone()),
            holder,
            paid,
            sponsored,
        );
        change_total(&env, paid);
        if paid > 0 {
            usdc(&env).transfer(&payer, env.current_contract_address(), &paid);
        }
        Ok(id)
    }

    /// Receive a payment from another chain that Circle has attested. Anyone can call this: the
    /// message decides everything, never the caller.
    ///
    /// A payment that can't become an order, because the pass sold out or changed on the way, is
    /// sent straight back instead of being left stuck.
    pub fn open(env: Env, message: Bytes, attestation: Bytes) -> Result<u64, Error> {
        let config = config(&env);
        let me = env.current_contract_address();
        let burn = BurnMessage::read(&env, &message, &me, &config.token_messenger)
            .ok_or(Error::NotAPayment)?;

        // Trust the balance rather than the message, so a transfer fee can never leave us short.
        let usdc = usdc(&env);
        let before = usdc.balance(&me);
        MessageTransmitterClient::new(&env, &config.message_transmitter).receive_message(
            &me,
            &message,
            &attestation,
        );
        let paid = usdc.balance(&me) - before;
        if paid <= 0 {
            return Err(Error::NothingReceived);
        }
        change_total(&env, paid);

        let (domain, nonce) = (burn.source_domain, burn.nonce.clone());
        let (wallet, request) = burn.payer(&config.tills);
        let payer = Payer::Chain(domain, wallet.clone());
        let holder = match &request {
            Some(Request {
                holder: Some(account),
                ..
            }) => Wallet::Stellar(account.clone()),
            _ => Wallet::Evm(wallet),
        };
        let mut seed = Bytes::from_array(&env, &domain.to_be_bytes());
        seed.append(&nonce.clone().into());
        let id = new_id(&env, seed, 5, |id| has(&env, &Key::Order(id)));

        // Studio, pass and version to put on a payment that has to go back.
        let mut about = (me, 0, 0);
        let mut problem = Some(Reason::Unreadable);
        if let Some(request) = request {
            if let Some(mut pass) = get::<Pass>(&env, &Key::Pass(request.pass_id)) {
                let deal = terms(&env, request.pass_id, pass.terms);
                about = (pass.studio.clone(), request.pass_id, pass.terms);
                problem = match can_join(&env, &pass, &deal, request.terms) {
                    Ok(()) if paid < deal.price => Some(Reason::Underpaid),
                    Ok(()) => {
                        let (payer, holder) = (payer.clone(), holder.clone());
                        let pass_id = request.pass_id;
                        hold(&env, id, pass_id, &mut pass, &deal, payer, holder, paid, 0);
                        None
                    }
                    Err(Error::SoldOut) => Some(Reason::SoldOut),
                    Err(Error::TermsChanged) => Some(Reason::TermsChanged),
                    Err(_) => Some(Reason::NotOnSale),
                };
            }
        }
        if let Some(reason) = problem {
            let (studio, pass_id, version) = about;
            let order = new_order(&env, pass_id, version, studio, payer, holder, paid, 0);
            list_for_buyer(&env, &order, id);
            send_back(&env, id, order, reason);
        }
        set(&env, &Key::Payment(domain, nonce), &id);
        Ok(id)
    }

    // ---- Answering

    /// Say yes. The team gets its cuts, the studio gets the rest and the pass starts, together.
    /// `by` is the studio, or a team member with approvals left today.
    pub fn approve(env: Env, order_id: u64, by: Address) -> Result<u64, Error> {
        by.require_auth();
        let mut order = held_order(&env, order_id)?;
        if by != order.studio {
            use_approval(&env, &order.studio, &by)?;
        }
        let now = now(&env);
        if now > order.answer_by {
            return Err(Error::PastDeadline);
        }
        let pass: Pass = get(&env, &Key::Pass(order.pass_id)).ok_or(Error::NoPass)?;
        let deal = terms(&env, order.pass_id, order.terms);
        if pass.most_taken < deal.min_people {
            return Err(Error::TooFewPeople);
        }

        start_pass(&env, &mut order, &deal, by);
        if order.sponsored > 0 {
            change_pot(&env, order.pass_id, |pot| {
                pot.reserved -= order.sponsored;
                pot.helped += 1;
            });
        }
        let total = order.paid + order.sponsored;
        change_total(&env, -total);

        let me = env.current_contract_address();
        let usdc = usdc(&env);
        let mut to_team = 0;
        for (i, mut cut) in order.cuts.clone().iter().enumerate() {
            // A team member whose wallet can't take USDC must not block the sale. Their part goes
            // to the studio, and the order says so.
            cut.paid = matches!(usdc.try_transfer(&me, &cut.to, &cut.amount), Ok(Ok(())));
            if cut.paid {
                to_team += cut.amount;
            }
            push(&env, List::TeamOrders(cut.to.clone()), order_id);
            order.cuts.set(i as u32, cut);
        }
        set(&env, &Key::Order(order_id), &order);
        keep_past(&env, &Key::Order(order_id), order.expires_at);
        if total > to_team {
            usdc.transfer(&me, &order.studio, &(total - to_team));
        }
        OrderApproved {
            order_id,
            studio: order.studio,
            to_studio: total - to_team,
            to_team,
            expires_at: order.expires_at,
        }
        .publish(&env);
        Ok(order.expires_at)
    }

    /// Give someone a pass without a payment.
    pub fn give(
        env: Env,
        studio: Address,
        pass_id: u32,
        holder: Address,
        salt: u64,
    ) -> Result<u64, Error> {
        studio.require_auth();
        let mut pass = studio_pass(&env, &studio, pass_id)?;
        let deal = terms(&env, pass_id, pass.terms);
        if deal.places > 0 && pass.taken >= deal.places {
            return Err(Error::SoldOut);
        }
        let (payer, holder) = (Payer::Stellar(studio.clone()), Wallet::Stellar(holder));
        let id = order_number(&env, &studio, salt);
        hold(&env, id, pass_id, &mut pass, &deal, payer, holder, 0, 0);
        let mut order = order(&env, id)?;
        start_pass(&env, &mut order, &deal, studio);
        set(&env, &Key::Order(id), &order);
        keep_past(&env, &Key::Order(id), order.expires_at);
        OrderApproved {
            order_id: id,
            studio: order.studio,
            to_studio: 0,
            to_team: 0,
            expires_at: order.expires_at,
        }
        .publish(&env);
        Ok(id)
    }

    /// End a pass that was approved and give all the money back, such as when a class is called
    /// off. The studio pays from its own wallet, the team's cuts included.
    pub fn cancel(env: Env, order_id: u64) -> Result<(), Error> {
        let order = order(&env, order_id)?;
        order.studio.require_auth();
        if order.status != Status::Approved {
            return Err(Error::NotApproved);
        }
        let now = now(&env);
        if now >= order.expires_at {
            return Err(Error::PassExpired);
        }
        let access = Key::Access(order.pass_id, order.holder.clone());
        if get::<u64>(&env, &access) == Some(order.expires_at) {
            // If another order comes before this one, its time stays.
            set(&env, &access, &order.begins_at.max(now));
        }
        let total = order.paid + order.sponsored;
        if total > 0 {
            usdc(&env).transfer(&order.studio, env.current_contract_address(), &total);
        }
        change_total(&env, total);
        if order.sponsored > 0 {
            change_pot(&env, order.pass_id, |pot| {
                pot.reserved += order.sponsored;
                pot.helped -= 1;
            });
        }
        send_back(&env, order_id, order, Reason::Cancelled);
        Ok(())
    }

    /// Say no. The full payment goes back to the wallet that paid, on the chain it came from.
    pub fn decline(env: Env, order_id: u64, by: Address) -> Result<(), Error> {
        by.require_auth();
        let mut order = held_order(&env, order_id)?;
        if by != order.studio {
            let member = active_member(&env, &order.studio, &by)?;
            if member.approvals_per_day == 0 {
                return Err(Error::NotAllowed);
            }
        }
        order.closed_by = Some(by);
        send_back(&env, order_id, order, Reason::Declined);
        Ok(())
    }

    /// Send the money back when the studio never answered, or when too few people joined in time.
    /// Anyone can do this, and it can only go to the wallet that paid.
    pub fn refund(env: Env, order_id: u64) -> Result<(), Error> {
        let order = held_order(&env, order_id)?;
        let now = now(&env);
        let deal = terms(&env, order.pass_id, order.terms);
        let pass: Pass = get(&env, &Key::Pass(order.pass_id)).ok_or(Error::NoPass)?;
        let reason = if deal.min_people > pass.most_taken && now > deal.join_by {
            Reason::TooFewPeople
        } else if now > order.answer_by {
            Reason::Expired
        } else {
            return Err(Error::BeforeDeadline);
        };
        send_back(&env, order_id, order, reason);
        Ok(())
    }

    // ---- Buyers

    /// Create an ID, or change its name. `handle` can be empty for someone who'd rather not have
    /// one. `entry_key` belongs to the one device that shows their entry codes.
    pub fn save_person(
        env: Env,
        person: Address,
        handle: String,
        entry_key: BytesN<32>,
    ) -> Result<(), Error> {
        person.require_auth();
        if !handle.is_empty() {
            take_name(&env, &person, &handle)?;
        }
        let key = Key::Person(person);
        let before = get::<Person>(&env, &key);
        set(
            &env,
            &key,
            &Person {
                handle,
                entry_key,
                wallets: before.as_ref().map_or(vec![&env], |p| p.wallets.clone()),
                since: before.map_or(now(&env), |p| p.since),
            },
        );
        Ok(())
    }

    /// Show entry codes on this device from now on, and stop any other. `by` is the ID itself or a
    /// Stellar wallet linked to it.
    pub fn set_entry_key(
        env: Env,
        person: Address,
        by: Address,
        entry_key: BytesN<32>,
    ) -> Result<(), Error> {
        by.require_auth();
        if by != person && linked_to(&env, &Wallet::Stellar(by)) != Some(person.clone()) {
            return Err(Error::NotAllowed);
        }
        let mut id = person_record(&env, &person)?;
        id.entry_key = entry_key;
        set(&env, &Key::Person(person), &id);
        Ok(())
    }

    /// Link a wallet from Ethereum, Base or Avalanche, which proves itself by signing a message.
    pub fn link_evm(
        env: Env,
        person: Address,
        wallet: BytesN<32>,
        signature: BytesN<64>,
        recovery_id: u32,
    ) -> Result<(), Error> {
        person.require_auth();
        if recovery_id > 1
            || ethereum::linking_wallet(&env, &person, &signature, recovery_id) != wallet
        {
            return Err(Error::BadSignature);
        }
        link(&env, person, Wallet::Evm(wallet))
    }

    /// Ask another Stellar wallet to join this ID. It has to say yes itself.
    pub fn invite_wallet(env: Env, person: Address, wallet: Address) -> Result<(), Error> {
        person.require_auth();
        person_record(&env, &person)?;
        if wallet == person {
            return Err(Error::NotAllowed);
        }
        set(&env, &Key::Invite(wallet), &person);
        Ok(())
    }

    /// Say yes, signed by the wallet that was asked.
    pub fn accept_invite(env: Env, wallet: Address, person: Address) -> Result<(), Error> {
        wallet.require_auth();
        let key = Key::Invite(wallet.clone());
        if get::<Address>(&env, &key) != Some(person.clone()) {
            return Err(Error::NotInvited);
        }
        env.storage().persistent().remove(&key);
        link(&env, person, Wallet::Stellar(wallet))
    }

    /// Take a wallet off an ID. The ID can, and so can the wallet if it's on Stellar.
    pub fn unlink(env: Env, person: Address, wallet: Wallet, by: Address) -> Result<(), Error> {
        by.require_auth();
        if by != person && Wallet::Stellar(by) != wallet {
            return Err(Error::NotAllowed);
        }
        if linked_to(&env, &wallet) != Some(person.clone()) {
            return Err(Error::NotInvited);
        }
        forget_wallet(&env, &person, &wallet);
        Ok(())
    }

    // ---- The door

    /// Let a holder in. `code_time` and `signature` come from the code on their device. `by` is the
    /// studio, or a team member who checks people in.
    pub fn check_in(
        env: Env,
        order_id: u64,
        by: Address,
        code_time: u64,
        signature: BytesN<64>,
    ) -> Result<u32, Error> {
        by.require_auth();
        let mut order = order(&env, order_id)?;
        if by != order.studio {
            let member = active_member(&env, &order.studio, &by)?;
            if !member.checks_in && member.approvals_per_day == 0 {
                return Err(Error::NotAllowed);
            }
        }
        if order.status != Status::Approved {
            return Err(Error::NotApproved);
        }
        let now = now(&env);
        if now >= order.expires_at {
            return Err(Error::PassExpired);
        }
        if now + EARLY_ENTRY < order.begins_at {
            return Err(Error::NotStarted);
        }
        let visits = terms(&env, order.pass_id, order.terms).visits;
        if visits > 0 && order.visited >= visits {
            return Err(Error::NoVisitsLeft);
        }
        if now.abs_diff(code_time) > CODE_LIFE || code_time <= order.last_code {
            return Err(Error::OldCode);
        }
        let holder = match (linked_to(&env, &order.holder), &order.holder) {
            (Some(person), _) => person,
            (None, Wallet::Stellar(account)) => account.clone(),
            (None, Wallet::Evm(_)) => return Err(Error::NoId),
        };
        let key = person_record(&env, &holder)?.entry_key;
        keep(&env, &Key::Person(holder));
        env.crypto()
            .ed25519_verify(&key, &entry_message(&env, order_id, code_time), &signature);

        order.visited += 1;
        order.last_visit = now;
        order.last_code = code_time;
        set(&env, &Key::Order(order_id), &order);
        CheckedIn {
            order_id,
            studio: order.studio,
            by,
            visited: order.visited,
        }
        .publish(&env);
        Ok(order.visited)
    }

    // ---- Reading. Apps read storage directly when they need a lot at once.

    pub fn get_studio(env: Env, owner: Address) -> Option<Studio> {
        get(&env, &Key::Studio(owner))
    }

    pub fn get_pass(env: Env, pass_id: u32) -> Option<Pass> {
        get(&env, &Key::Pass(pass_id))
    }

    pub fn get_terms(env: Env, pass_id: u32, version: u32) -> Option<Terms> {
        get(&env, &Key::Terms(pass_id, version))
    }

    pub fn get_order(env: Env, order_id: u64) -> Option<Order> {
        get(&env, &Key::Order(order_id))
    }

    /// The order a payment from another chain became, or None if it hasn't arrived.
    pub fn get_payment(env: Env, domain: u32, nonce: BytesN<32>) -> Option<u64> {
        get(&env, &Key::Payment(domain, nonce))
    }

    pub fn get_member(env: Env, studio: Address, wallet: Address) -> Option<Member> {
        get(&env, &Key::Member(studio, wallet))
    }

    pub fn get_pot(env: Env, pass_id: u32) -> Option<Pot> {
        get(&env, &Key::Pot(pass_id))
    }

    pub fn get_person(env: Env, person: Address) -> Option<Person> {
        get(&env, &Key::Person(person))
    }

    /// Whether this wallet has this pass right now.
    pub fn get_access(env: Env, pass_id: u32, wallet: Wallet) -> Access {
        let expires_at: u64 = get(&env, &Key::Access(pass_id, wallet)).unwrap_or(0);
        Access {
            active: expires_at > now(&env),
            expires_at,
        }
    }

    /// Everything held for orders without an answer and for sponsors. Never more than the
    /// contract's USDC balance.
    pub fn get_total_held(env: Env) -> i128 {
        env.storage().instance().get(&Key::TotalHeld).unwrap_or(0)
    }

    pub fn get_config(env: Env) -> Config {
        env.storage().instance().get(&Key::Config).unwrap()
    }
}

fn now(env: &Env) -> u64 {
    env.ledger().timestamp()
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn usdc(env: &Env) -> token::Client<'_> {
    token::Client::new(env, &config(env).usdc)
}

fn text(value: &String, least: u32, most: u32) -> Result<(), Error> {
    if (least..=most).contains(&value.len()) {
        Ok(())
    } else {
        Err(Error::BadText)
    }
}

/// Takes a free name for this wallet, or accepts one it already owns.
fn take_name(env: &Env, owner: &Address, handle: &String) -> Result<(), Error> {
    if !names::is_plain(handle) {
        return Err(Error::BadName);
    }
    let names = NamesClient::new(env, &config(env).names);
    match names.resolve_handle(handle) {
        Some(record) if record.owner == *owner => Ok(()),
        Some(_) => Err(Error::NameTaken),
        None => {
            let unused = String::from_str(env, "");
            names.claim_handle(handle, owner, owner, &unused, &unused);
            Ok(())
        }
    }
}

fn check_terms(env: &Env, studio: &Address, terms: &Terms) -> Result<(), Error> {
    text(&terms.title, 1, 60)?;
    text(&terms.about, 0, 500)?;
    if terms.includes.len() > 8 {
        return Err(Error::BadText);
    }
    for line in terms.includes.iter() {
        text(&line, 1, 80)?;
    }

    let now = now(env);
    let soon = |at: u64| at == 0 || (at > now && at <= now + MAX_AHEAD);
    let needs_people = terms.min_people > 0;
    if terms.price < 0
        || !(1..=MAX_DAYS).contains(&terms.days)
        || !soon(terms.join_by)
        || !soon(terms.starts_at)
        || (needs_people && terms.join_by == 0)
        || (terms.places > 0 && terms.min_people > terms.places)
    {
        return Err(Error::BadTerms);
    }

    if terms.shares.len() > MAX_SHARES {
        return Err(Error::BadShares);
    }
    let mut total = 0u32;
    for share in terms.shares.iter() {
        active_member(env, studio, &share.to).map_err(|_| Error::BadShares)?;
        total = total.saturating_add(share.bps);
        if share.bps == 0 || total > WHOLE as u32 {
            return Err(Error::BadShares);
        }
    }
    Ok(())
}

fn studio_pass(env: &Env, studio: &Address, pass_id: u32) -> Result<Pass, Error> {
    let pass: Pass = get(env, &Key::Pass(pass_id)).ok_or(Error::NoPass)?;
    if pass.studio == *studio {
        Ok(pass)
    } else {
        Err(Error::NotAllowed)
    }
}

/// Terms exist for every version a pass or an order points at.
fn terms(env: &Env, pass_id: u32, version: u32) -> Terms {
    get(env, &Key::Terms(pass_id, version)).unwrap()
}

fn can_join(env: &Env, pass: &Pass, deal: &Terms, seen_terms: u32) -> Result<(), Error> {
    if !pass.on_sale {
        return Err(Error::NotOnSale);
    }
    if pass.terms != seen_terms {
        return Err(Error::TermsChanged);
    }
    if deal.join_by > 0 && now(env) > deal.join_by {
        return Err(Error::JoiningClosed);
    }
    if deal.places > 0 && pass.taken >= deal.places {
        return Err(Error::SoldOut);
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn new_order(
    env: &Env,
    pass_id: u32,
    terms: u32,
    studio: Address,
    payer: Payer,
    holder: Wallet,
    paid: i128,
    sponsored: i128,
) -> Order {
    let now = now(env);
    Order {
        pass_id,
        terms,
        studio,
        payer,
        holder,
        paid,
        sponsored,
        cuts: vec![env],
        status: Status::Held,
        reason: Reason::None,
        opened_at: now,
        answer_by: now + ANSWER_WINDOW,
        closed_at: 0,
        closed_by: None,
        begins_at: 0,
        expires_at: 0,
        visited: 0,
        last_visit: 0,
        last_code: 0,
    }
}

/// Takes a place and records the order under everyone it concerns.
#[allow(clippy::too_many_arguments)]
fn hold(
    env: &Env,
    id: u64,
    pass_id: u32,
    pass: &mut Pass,
    deal: &Terms,
    payer: Payer,
    holder: Wallet,
    paid: i128,
    sponsored: i128,
) {
    let studio = pass.studio.clone();
    let mut order = new_order(
        env,
        pass_id,
        pass.terms,
        studio.clone(),
        payer,
        holder,
        paid,
        sponsored,
    );
    if deal.min_people > 0 {
        // Nobody can answer until joining closes, so the clock starts then.
        order.answer_by = order.opened_at.max(deal.join_by) + ANSWER_WINDOW;
    }
    for share in deal.shares.iter() {
        let amount = (paid + sponsored) * share.bps as i128 / WHOLE;
        if amount > 0 && active_member(env, &studio, &share.to).is_ok() {
            order.cuts.push_back(Cut {
                to: share.to,
                amount,
                paid: false,
            });
        }
    }
    keep(env, &Key::Terms(pass_id, pass.terms));
    keep(env, &Key::Studio(studio.clone()));
    pass.taken += 1;
    pass.most_taken = pass.most_taken.max(pass.taken);
    set(env, &Key::Pass(pass_id), pass);
    set(env, &Key::Order(id), &order);
    push(env, List::StudioOrders(studio.clone()), id);
    list_for_buyer(env, &order, id);
    PaymentHeld {
        order_id: id,
        studio,
        pass_id,
        paid,
        sponsored,
    }
    .publish(env);
}

fn start_pass(env: &Env, order: &mut Order, deal: &Terms, by: Address) {
    let now = now(env);
    let access = Key::Access(order.pass_id, order.holder.clone());
    let current: u64 = get(env, &access).unwrap_or(0);
    order.begins_at = if deal.starts_at == 0 && deal.visits == 0 {
        // Another of an open-ended pass adds to the time that's left.
        now.max(current)
    } else {
        now.max(deal.starts_at)
    };
    order.expires_at = order.begins_at + deal.days as u64 * DAY;
    order.status = Status::Approved;
    order.closed_at = now;
    order.closed_by = Some(by);
    set(env, &access, &order.expires_at.max(current));
    keep_past(env, &access, order.expires_at);
    keep_past(
        env,
        &Key::Terms(order.pass_id, order.terms),
        order.expires_at,
    );
}

/// Listed for whoever holds the pass, and for whoever paid if that's someone else.
fn list_for_buyer(env: &Env, order: &Order, id: u64) {
    let payer = match &order.payer {
        Payer::Stellar(account) => Wallet::Stellar(account.clone()),
        Payer::Chain(_, wallet) => Wallet::Evm(wallet.clone()),
    };
    if payer != order.holder {
        push(env, List::WalletOrders(payer), id);
    }
    push(env, List::WalletOrders(order.holder.clone()), id);
}

fn order(env: &Env, id: u64) -> Result<Order, Error> {
    get(env, &Key::Order(id)).ok_or(Error::NoOrder)
}

fn held_order(env: &Env, id: u64) -> Result<Order, Error> {
    let order = order(env, id)?;
    if order.status == Status::Held {
        Ok(order)
    } else {
        Err(Error::OrderClosed)
    }
}

/// Returns a payment to where it came from. Everything is written down before any money moves, so
/// a payment can only leave once.
fn send_back(env: &Env, id: u64, mut order: Order, reason: Reason) {
    order.status = Status::Refunded;
    order.reason = reason;
    order.closed_at = now(env);
    set(env, &Key::Order(id), &order);
    change_total(env, -order.paid);
    // Only these had a place to give up. The others never got one.
    if matches!(
        reason,
        Reason::Declined | Reason::Expired | Reason::TooFewPeople | Reason::Cancelled
    ) {
        let key = Key::Pass(order.pass_id);
        let mut pass: Pass = get(env, &key).unwrap();
        pass.taken -= 1;
        set(env, &key, &pass);
    }
    if order.sponsored > 0 {
        change_pot(env, order.pass_id, |pot| {
            pot.reserved -= order.sponsored;
            pot.left += order.sponsored;
        });
        env.storage()
            .persistent()
            .remove(&Key::Helped(order.pass_id, order.holder.clone()));
    }

    let me = env.current_contract_address();
    match &order.payer {
        _ if order.paid == 0 => {}
        Payer::Stellar(account) => usdc(env).transfer(&me, account, &order.paid),
        Payer::Chain(domain, wallet) => burn_back(env, &me, *domain, wallet, order.paid),
    }
    OrderRefunded {
        order_id: id,
        studio: order.studio,
        paid: order.paid,
        reason,
    }
    .publish(env);
}

/// Burns USDC through CCTP towards a wallet on another chain. Circle attests the burn, and then
/// anyone can deliver it there.
fn burn_back(env: &Env, me: &Address, domain: u32, wallet: &BytesN<32>, amount: i128) {
    let config = config(env);
    let messenger = TokenMessengerClient::new(env, &config.token_messenger);
    // Free today. If Circle ever adds a minimum fee, offer it rather than block the refund.
    let fee = messenger.get_min_fee_amount(&config.usdc, &amount);
    let max_fee = if fee > 0 { fee + cctp::DUST } else { 0 };
    usdc(env).approve(
        me,
        &config.token_messenger,
        &amount,
        &env.ledger().sequence(),
    );
    messenger.deposit_for_burn(
        me,
        &amount,
        &domain,
        wallet,
        &config.usdc,
        &BytesN::from_array(env, &[0; 32]),
        &max_fee,
        &cctp::FINALIZED,
    );
}

fn change_pot(env: &Env, pass_id: u32, change: impl FnOnce(&mut Pot)) {
    let key = Key::Pot(pass_id);
    let mut pot: Pot = get(env, &key).unwrap();
    change(&mut pot);
    set(env, &key, &pot);
}

fn active_member(env: &Env, studio: &Address, wallet: &Address) -> Result<Member, Error> {
    match get::<Member>(env, &Key::Member(studio.clone(), wallet.clone())) {
        Some(member) if member.active => Ok(member),
        _ => Err(Error::NotAllowed),
    }
}

/// Counts an approval against a team member's limit for the day.
fn use_approval(env: &Env, studio: &Address, by: &Address) -> Result<(), Error> {
    let limit = active_member(env, studio, by)?.approvals_per_day;
    if limit == 0 {
        return Err(Error::NotAllowed);
    }
    let key = Key::Approvals(studio.clone(), by.clone(), now(env) / DAY);
    let used: u32 = env.storage().temporary().get(&key).unwrap_or(0);
    if used >= limit {
        return Err(Error::DailyLimit);
    }
    env.storage().temporary().set(&key, &(used + 1));
    // A little over a day of ledgers.
    env.storage().temporary().extend_ttl(&key, 20_000, 20_000);
    Ok(())
}

fn person_record(env: &Env, person: &Address) -> Result<Person, Error> {
    get(env, &Key::Person(person.clone())).ok_or(Error::NoId)
}

fn linked_to(env: &Env, wallet: &Wallet) -> Option<Address> {
    get(env, &Key::LinkedTo(wallet.clone()))
}

fn link(env: &Env, person: Address, wallet: Wallet) -> Result<(), Error> {
    let mut id = person_record(env, &person)?;
    match linked_to(env, &wallet) {
        Some(before) if before == person => return Ok(()),
        // The wallet signed for this ID, so it leaves the one it was on.
        Some(before) => forget_wallet(env, &before, &wallet),
        None => {}
    }
    if id.wallets.len() >= MAX_WALLETS {
        return Err(Error::TooManyWallets);
    }
    id.wallets.push_back(wallet.clone());
    set(env, &Key::LinkedTo(wallet), &person);
    set(env, &Key::Person(person), &id);
    Ok(())
}

fn forget_wallet(env: &Env, person: &Address, wallet: &Wallet) {
    env.storage()
        .persistent()
        .remove(&Key::LinkedTo(wallet.clone()));
    let key = Key::Person(person.clone());
    if let Some(mut id) = get::<Person>(env, &key) {
        if let Some(i) = id.wallets.first_index_of(wallet) {
            id.wallets.remove(i);
            set(env, &key, &id);
        }
    }
}

/// What a device signs to make an entry code. Names this contract, so a code can't be reused on
/// another one.
fn entry_message(env: &Env, order_id: u64, code_time: u64) -> Bytes {
    let mut message = Bytes::from_slice(env, b"grantis entry");
    if let Some(AddressPayload::ContractIdHash(id)) = env.current_contract_address().to_payload() {
        message.append(&id.into());
    }
    message.extend_from_array(&order_id.to_be_bytes());
    message.extend_from_array(&code_time.to_be_bytes());
    message
}

// ---- Storage

fn has(env: &Env, key: &Key) -> bool {
    env.storage().persistent().has(key)
}

fn get<T: TryFromVal<Env, Val>>(env: &Env, key: &Key) -> Option<T> {
    env.storage().persistent().get(key)
}

fn set<T: IntoVal<Env, Val>>(env: &Env, key: &Key, value: &T) {
    env.storage().persistent().set(key, value);
    keep(env, key);
}

fn keep(env: &Env, key: &Key) {
    env.storage()
        .persistent()
        .extend_ttl(key, KEEP_BELOW, KEEP_FOR);
}

/// Keeps a record until a week after `time`, if that's longer than usual.
fn keep_past(env: &Env, key: &Key, time: u64) {
    let days = (time.saturating_sub(now(env)) / DAY) as u32 + 7;
    let ledgers = (days * LEDGERS_PER_DAY).min(env.storage().max_ttl());
    if ledgers > KEEP_FOR {
        env.storage().persistent().extend_ttl(key, ledgers, ledgers);
    }
}

/// Picks a number for something new out of `size` bytes of a hash. Counting up instead would make
/// everyone who buys at the same moment want the same number, and all but one would fail.
fn new_id(env: &Env, mut seed: Bytes, size: usize, is_taken: impl Fn(u64) -> bool) -> u64 {
    loop {
        let hash = env.crypto().sha256(&seed).to_array();
        let id = hash[..size].iter().fold(0, |id, b| id << 8 | *b as u64);
        if id != 0 && !is_taken(id) {
            return id;
        }
        seed = Bytes::from_array(env, &hash);
    }
}

fn order_number(env: &Env, payer: &Address, salt: u64) -> u64 {
    let mut seed = payer.clone().to_xdr(env);
    seed.extend_from_array(&salt.to_be_bytes());
    new_id(env, seed, 5, |id| has(env, &Key::Order(id)))
}

fn count(env: &Env, list: &List) -> u32 {
    get(env, &Key::Count(list.clone())).unwrap_or(0)
}

/// Adds to a list kept in pages, so a busy studio's orders never outgrow one storage entry.
fn push<T: IntoVal<Env, Val> + TryFromVal<Env, Val>>(env: &Env, list: List, item: T) {
    let count = count(env, &list);
    let page = Key::Page(list.clone(), count / PAGE);
    let mut items: Vec<T> = get(env, &page).unwrap_or(vec![env]);
    items.push_back(item);
    set(env, &page, &items);
    set(env, &Key::Count(list), &(count + 1));
}

fn change_total(env: &Env, by: i128) {
    let total: i128 = env.storage().instance().get(&Key::TotalHeld).unwrap_or(0);
    env.storage().instance().set(&Key::TotalHeld, &(total + by));
}
