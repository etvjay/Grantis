import { useEffect, useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { ArrowLeftIcon, CheckIcon } from "@phosphor-icons/react";
import { burnAmounts } from "@grantis-stellar/sdk/escrow";
import { SOURCE_CHAINS, orderCode, paymentToSign, prepareSignedPayment, priceFor, type SourceChain, type StudioPass } from "@grantis-stellar/sdk/studio";
import { TestMoney } from "../../components/TestMoney";
import { Segmented } from "../../landing/Segmented";
import { play } from "../../landing/sound";
import { Link } from "../../routing/router";
import { readUsdcBalance, sendEvmCall, signEvmPayment, waitForEvmReceipt } from "../../wallets/evmWallet";
import { problemText, reader } from "../desk/client";
import { sendForBuyer, useGasCover } from "../desk/gasless";
import { useDesk } from "../desk/Desk";
import { isWalletCancellationError } from "../../state/escrowRules";
import { closedBecause, condition, count, isActive, money, passFromSlug, placesLeft, priceText, promise, shortWallet, usdc } from "../desk/text";
import { ActButton, Field, Problem, Sheet, Toggle } from "../ui/bits";
import { PassArt } from "../ui/PassArt";
import { NoFront, Quiet } from "./StudioPage";
import { keepUnsure, rememberTravel, unsurePayment, type Unsure } from "./travels";
import { useFront } from "./useFront";

type Rail = "stellar" | "chain";
const CHAINS = Object.values(SOURCE_CHAINS);

function SponsorSheet({ pass, onClose }: { pass: StudioPass; onClose: () => void }) {
  const { act } = useDesk();
  const price = Number(pass.terms.price);
  const [each, setEach] = useState(String(Math.max(1, Math.round(price / 2))));
  const [places, setPlaces] = useState(3);
  const wrong = !(Number(each) > 0) || Number(each) > price ? `Between 0 and ${pass.terms.price} USDC.` : null;
  const all = Number(each) * places;
  return (
    <Sheet
      title="Sponsor places"
      onClose={onClose}
      onSubmit={() => void act("sponsor", (c) => c.sponsor(pass.id, { each, places }), { sound: "approve" }).then((ok) => ok && onClose())}
    >
      <p className="ws-dim">
        You set money aside, and people who need it pay less for {pass.terms.title}. The studio still says yes or no. You can take back whatever hasn’t been used.
      </p>
      <div className="ws-two">
        <Field label="Cover, in USDC each" problem={wrong}>
          {(p) => <input {...p} inputMode="decimal" value={each} onChange={(e) => setEach(e.target.value.replace(",", "."))} />}
        </Field>
        <Field label="For how many people">
          {(p) => <input {...p} inputMode="numeric" value={places || ""} onChange={(e) => setPlaces(Math.min(1_000, Math.max(0, Math.floor(Number(e.target.value) || 0))))} />}
        </Field>
      </div>
      <div className="ws-acts">
        <ActButton id="sponsor" type="submit" kind="gold" doing="Setting it aside…" disabled={Boolean(wrong) || !places}>
          {wrong || !places ? "Set money aside" : `Set aside ${all} USDC`}
        </ActButton>
      </div>
      <Problem for="sponsor" />
    </Sheet>
  );
}

function Pay({ pass, handle, studio, onChanged }: { pass: StudioPass; handle: string; studio: string; onChanged: () => void }) {
  const desk = useDesk();
  const { me, evm, wallets, act, go, mine, now, wallet, problem: failed } = desk;
  const [rail, setRail] = useState<Rail>(!me && evm ? "chain" : "stellar");
  const [chain, setChain] = useState<SourceChain>("base-sepolia");
  const [other, setOther] = useState(false);
  const [friend, setFriend] = useState("");
  const [help, setHelp] = useState(false);
  const [topping, setTopping] = useState(() => wallets.stellar?.kind === "test" && Number(pass.terms.price) > 0);
  const [again, setAgain] = useState(false);
  /** We couldn't cover the gas, so the buyer's wallet pays it. */
  const [ownGas, setOwnGas] = useState(false);
  const covered = useGasCover();
  const [step, setStep] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const pot = pass.sponsorship;
  const person = mine.data?.person ?? null;
  const free = Number(pass.terms.price) === 0;
  const mineHere = (mine.data?.orders ?? []).filter((o) => o.passId === pass.id && wallet.includes(o.holder.address));
  const waiting = mineHere.find((o) => o.status === "held");
  const active = mineHere.find((o) => isActive(o, now));
  const canHelp = Boolean(pot && pot.left >= pot.each) && rail === "stellar" && !mineHere.some((o) => o.sponsored > 0n && o.status !== "refunded");
  const { pays, sponsored } = priceFor(pass, help && canHelp);
  const own = pass.studio === me;
  const badFriend = other && friend.trim() && !StrKey.isValidEd25519PublicKey(friend.trim()) ? "That isn’t a Stellar wallet address. It starts with G and has 56 characters." : null;
  const friendReady = !other || (friend.trim() && !badFriend);
  const holder = other ? friend.trim() : rail === "chain" ? (person?.address ?? me ?? undefined) : undefined;

  // The studio changed the pass in between. Show the new one before anyone pays again.
  const changed = failed?.key === "buy" && /just changed|sold|sale|taken/i.test(failed.text);
  useEffect(() => {
    if (changed) onChanged();
  }, [changed, onChanged]);

  const payStellar = async () => {
    const done = await act("buy", (c) => c.buy({ passId: pass.id, version: pass.version, holder, withHelp: help && canHelp }), { sound: "checkout" });
    if (done) go(`/r/${orderCode(done.orderId)}`);
  };

  const coversChain = covered.payments.includes(chain) && !ownGas;

  /** One signature, and we send it. */
  const payBySigning = async (buyer: string) => {
    const name = SOURCE_CHAINS[chain].name;
    const send = async (signed: Unsure) => {
      keepUnsure(signed);
      const answer = await sendForBuyer(signed.payment, signed.signature);
      keepUnsure(null);
      return { answer, chain: signed.payment.chain };
    };
    // If we never heard back about the last one, ask about that before signing another.
    const last = unsurePayment(buyer, pass.id);
    if (last) setStep("Checking on your last payment…");
    let sent = last && (await send(last));
    if (sent?.answer.state !== "sent") {
      const payment = prepareSignedPayment({ chain, buyer, pass, holder });
      setStep("Sign in your wallet. It’s free, and nothing moves until you do…");
      const signature = await signEvmPayment(buyer, chain, paymentToSign(payment)).catch((error: unknown) => {
        if (isWalletCancellationError(error)) throw error;
        // Some wallets can't sign this kind of message. They can still pay the way they always have.
        setOwnGas(true);
        throw new Error("This wallet couldn’t sign that, and nothing has left it. Press Pay again to pay from the wallet itself.");
      });
      setStep(`Sending it on ${name} for you…`);
      sent = await send({ payment, signature });
    }
    if (sent.answer.state === "sent") return { chain: sent.chain, hash: sent.answer.txHash };
    if (["daily_limit", "gasless_off", "could_not_send"].includes(sent.answer.why)) {
      setOwnGas(true);
      throw new Error(`We can’t cover the fee on ${name} right now, and nothing has left your wallet. Press Pay again to cover it yourself.`);
    }
    onChanged();
    throw new Error("That couldn’t go through, and nothing has left your wallet. The studio may have just changed this pass, so have another look.");
  };

  const payChain = async () => {
    if (!evm) return;
    setProblem(null);
    const name = SOURCE_CHAINS[chain].name;
    try {
      const payment = reader.preparePayment({ chain, pass, holder });
      setStep(`Checking your USDC on ${name}…`);
      const balance = await readUsdcBalance(evm as `0x${string}`, chain);
      if (balance < payment.total) {
        throw new Error(`This wallet has ${Number(balance) / 1e6} test USDC on ${name}, and this needs ${Number(payment.total) / 1e6}. Get some free at faucet.circle.com.`);
      }
      if (coversChain) {
        const paid = await payBySigning(evm);
        rememberTravel({ ...paid, title: pass.terms.title });
        play("checkout");
        go(`/pay/${paid.chain}/${paid.hash}`);
        return;
      }
      setStep("Step 1 of 2: allow the amount in your wallet…");
      const allowed = await sendEvmCall(evm as `0x${string}`, chain, payment.approve);
      setStep("Waiting for that to confirm…");
      await waitForEvmReceipt(allowed);
      setStep("Step 2 of 2: confirm the payment in your wallet…");
      const hash = await sendEvmCall(evm as `0x${string}`, chain, payment.pay);
      rememberTravel({ chain, hash, title: pass.terms.title });
      play("checkout");
      go(`/pay/${chain}/${hash}`);
    } catch (error) {
      setProblem(problemText(error));
      setStep(null);
    }
  };

  // A pass with no date or visit limit gets longer. Any other kind is a separate pass.
  const { days, visits, startsAt } = pass.terms;
  const more = startsAt
    ? { text: "You can still get one for someone else.", button: "Get one for someone else" }
    : visits
      ? { text: `Another one gives you ${count(visits, "more visit")}.`, button: "Get another" }
      : { text: `Buying it again adds ${count(days, "more day")} to the time you have left.`, button: "Add more time" };

  if ((waiting || active) && !again) {
    const order = (active ?? waiting)!;
    return (
      <div className="ws-form">
        <h2>{active ? "You already have this pass" : "You’ve already asked"}</h2>
        <p className="ws-dim">{active ? more.text : `${studio} hasn’t answered yet. Your money is held until they do.`}</p>
        <div className="ws-acts">
          <Link to={`/app/me/pass/${orderCode(order.id)}`} onNavigate={go} className="lg-btn lg-btn-gold">
            {active ? "Open my pass" : "See my order"}
          </Link>
          {active && !waiting && !closedBecause(pass, now) && (
            <button
              type="button"
              className="lg-btn"
              onClick={() => {
                setOther(startsAt > 0);
                setAgain(true);
              }}
            >
              {more.button}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="ws-form">
      <div className="ws-sum">
        <span>{free ? "Free" : usdc(pays)}</span>
        {sponsored > 0n && <small>A sponsor covers the other {usdc(sponsored)}</small>}
      </div>

      {!free && (
        <Segmented
          label="How to pay"
          options={[
            { id: "stellar", label: "From Stellar" },
            { id: "chain", label: "From another chain" },
          ]}
          value={rail}
          onChange={(r) => {
            setRail(r);
            setHelp(false);
          }}
        />
      )}

      {rail === "stellar" && !me && (
        <div className="ws-form">
          <p className="ws-dim">Nothing to install: make a test wallet and we’ll put test money in it.</p>
          <div className="ws-acts">
            <button type="button" className="lg-btn lg-btn-gold" onClick={wallets.takeTestWallet}>
              Use a test wallet
            </button>
            <button type="button" className="lg-btn" onClick={() => void wallets.connectStellar()}>
              Connect Stellar
            </button>
            {wallets.signIn && (
              <button type="button" className="lg-btn" onClick={wallets.signIn}>
                Use email
              </button>
            )}
          </div>
        </div>
      )}
      {rail === "chain" && (
        <Field label="Pay from">
          {(p) => (
            <select {...p} value={chain} onChange={(e) => setChain(e.target.value as SourceChain)}>
              {CHAINS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      {rail === "chain" && !evm && (
        <div className="ws-acts">
          <button type="button" className="lg-btn lg-btn-gold" onClick={() => void wallets.connectEvm()}>
            Connect a wallet
          </button>
        </div>
      )}

      {(rail === "stellar" ? me : evm) && (
        <>
          {canHelp && pot && (
            <Toggle
              checked={help}
              onChange={setHelp}
              label={`Use a sponsored place and pay ${usdc(priceFor(pass, true).pays)}`}
              hint={`For people who can’t pay all of it. Enough for ${count(Number(pot.left / pot.each), "more person", "more people")}.`}
            />
          )}
          <Toggle checked={other} onChange={setOther} label="It’s for someone else" hint="They get the pass. Any refund still comes to you." />
          {other && (
            <Field label="Their Stellar wallet" problem={badFriend}>
              {(p) => <input {...p} value={friend} onChange={(e) => setFriend(e.target.value)} placeholder="G…" autoComplete="off" autoCapitalize="none" spellCheck={false} />}
            </Field>
          )}
          {!other && rail === "chain" && (
            <p className="ws-dim">
              {holder
                ? `The pass goes to your ID${person?.handle ? `, @${person.handle}` : ` on ${shortWallet(holder)}`}. Any refund goes back to ${shortWallet(evm ?? "")}.`
                : "The pass goes to the wallet that pays. You can link it to a Grantis ID later to get your entry code."}
            </p>
          )}
          {!own && (
            <p className="ws-dim">
              This will be public. Anyone who knows your wallet can see {free ? "that you asked this studio" : "what you paid, to which studio"}, and your pass.{" "}
              <Link to="/docs/privacy" onNavigate={go}>
                What’s public
              </Link>
            </p>
          )}
          {own ? (
            <p className="ws-dim">
              This is your own studio. {wallets.stellar?.kind === "test" ? "Switch to your other test wallet to buy from yourself." : "Use another wallet to try buying from it."}
              {wallets.stellar?.kind === "test" && (
                <button type="button" className="lg-link" onClick={() => wallets.switchTestWallet()}>
                  Switch wallet
                </button>
              )}
            </p>
          ) : rail === "stellar" && me ? (
            <>
              {!free && <TestMoney key={`${me}-${pays}`} address={me} needs="to-pay" price={Number(pays) / 1e7} onBusy={setTopping} />}
              <ActButton id="buy" kind="gold" doing="Holding your payment…" disabled={topping || !friendReady} onClick={() => void payStellar()}>
                {topping ? "Getting test money…" : pays === 0n ? "Ask for a place" : `Pay ${money(pays)} USDC`}
              </ActButton>
              <Problem for="buy" />
            </>
          ) : (
            <>
              <button type="button" className="lg-btn lg-btn-gold" data-quiet disabled={step !== null || !friendReady} onClick={() => void payChain()}>
                {step ? "Working…" : `Pay ${money(pays)} USDC`}
              </button>
              {step && (
                <p className="ws-dim" role="status">
                  {step}
                </p>
              )}
              {problem && (
                <p className="ws-problem" role="alert">
                  {problem}
                </p>
              )}
            </>
          )}
        </>
      )}
      <ol className="ws-after">
        <li>{free ? `You ask @${handle} for a place.` : "Your money is held by a contract on Stellar. The studio can’t touch it yet."}</li>
        <li>{pass.terms.minPeople ? "The studio answers once enough people have joined." : "The studio has 24 hours to answer."}</li>
        <li>{free ? "If it’s a yes, your pass starts." : "Yes: they’re paid and your pass starts. No, or no answer: you get it all back."}</li>
      </ol>
      {rail === "stellar" && covered.stellar && <p className="ws-dim">We pay the network fee. You pay {free ? "nothing" : `${usdc(pays)} and nothing else`}.</p>}
      {rail === "chain" && coversChain && (
        <p className="ws-dim">
          You sign once, and we pay the network fee. Your wallet will show {Number(burnAmounts(pass.terms.price).total) / 1e6} USDC, because Circle can take a tiny fee for moving it.
        </p>
      )}
      {rail === "chain" && !coversChain && covered.refunds && (
        <p className="ws-dim">Your wallet pays a small network fee on {SOURCE_CHAINS[chain].name}. If the money comes back, we pay that one.</p>
      )}
    </div>
  );
}

export function PassPage({ handle, slug }: { handle: string; slug: string }) {
  const { go, now, me } = useDesk();
  const front = useFront(handle);
  const [sponsoring, setSponsoring] = useState(false);
  const { refresh } = front;
  if (front.phase !== "open") return <NoFront front={front} handle={handle} />;
  const { studio, passes, names } = front;
  const pass = passFromSlug(passes, slug);
  if (!pass) {
    return (
      <Quiet title="That pass isn’t here any more">
        <p>{studio.title} may have renamed it.</p>
        <Link to={`/@${handle}`} onNavigate={go} className="lg-btn lg-btn-gold">
          See what {studio.title} offers
        </Link>
      </Quiet>
    );
  }
  const { terms } = pass;
  const closed = closedBecause(pass, now);
  const left = placesLeft(pass);
  const rule = condition(terms);
  const teachers = terms.shares.filter((s) => names[s.to]);
  const pot = pass.sponsorship;
  const canSponsor = Number(terms.price) > 0 && me && me !== pass.studio && (!pot || pot.sponsor === me || pot.left + pot.reserved === 0n);

  return (
    <main className="ws-public">
      <Link to={`/@${handle}`} onNavigate={go} className="ws-back">
        <ArrowLeftIcon size={15} aria-hidden="true" /> {studio.title}
      </Link>
      <div className="ws-cols ws-buy">
        <article className="ws-pass">
          <div className="ws-pass-art">
            <PassArt id={pass.id} />
          </div>
          <div className="ws-pass-body ws-full">
            <h1 className="ws-h1">{terms.title}</h1>
            {terms.about && <p className="ws-lead">{terms.about}</p>}
            {terms.includes.length > 0 && (
              <>
                <h2>What you get</h2>
                <ul className="ws-gets">
                  {terms.includes.map((line) => (
                    <li key={line}>
                      <CheckIcon size={16} weight="bold" aria-hidden="true" />
                      {line}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h2>How long it lasts</h2>
            <p>{promise(terms)}</p>
            {rule && <p>{rule}</p>}
            {left !== null && !closed && <p>{count(left, "place")} left of {terms.places}.</p>}
            {terms.minPeople > 0 && !closed && (
              <p>{pass.mostTaken >= terms.minPeople ? "Enough people have joined, so it’s going ahead." : `${count(terms.minPeople - pass.mostTaken, "more person", "more people")} needed.`}</p>
            )}
            {teachers.length > 0 && (
              <>
                <h2>Who you’re paying</h2>
                <p>
                  {teachers.map((s) => `${names[s.to]} gets ${s.percent}%`).join(", ")}, and {studio.title} gets the rest. They’re paid together, when the studio says yes.
                </p>
              </>
            )}
          </div>
        </article>
        <aside className="ws-card ws-pay">
          {closed ? (
            <div className="ws-form">
              <h2>{closed}</h2>
              <p className="ws-dim">{priceText(terms.price)} when it was open.</p>
              <Link to={`/@${handle}`} onNavigate={go} className="lg-btn">
                See the other passes
              </Link>
            </div>
          ) : (
            <Pay key={`${pass.id}-${pass.version}`} pass={pass} handle={handle} studio={studio.title} onChanged={refresh} />
          )}
          {canSponsor && !closed && (
            <button type="button" className="lg-link ws-sponsor" onClick={() => setSponsoring(true)}>
              Sponsor places for other people
            </button>
          )}
        </aside>
      </div>
      {sponsoring && <SponsorSheet pass={pass} onClose={() => setSponsoring(false)} />}
    </main>
  );
}
