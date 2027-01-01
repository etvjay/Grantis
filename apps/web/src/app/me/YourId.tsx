import { useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { linkMessage, type BuyerBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { problemText } from "../desk/client";
import { shortWallet } from "../desk/text";
import { NameField, useName } from "../studio/NameField";
import { signEvmMessage } from "../../wallets/evmWallet";
import { ActButton, Card, CopyButton, Empty, Field, Freshness, Head, Note, Problem } from "../ui/bits";
import { deviceKey, entrySecret } from "./entryKeys";

/** An ID asking the connected wallet to join it. */
function Invitation({ from }: { from: string }) {
  const { act } = useDesk();
  return (
    <section className="ws-card ws-form ws-invite">
      <div>
        <h2>{shortWallet(from)} wants to add this wallet to their ID</h2>
        <p className="ws-dim">Only say yes if that’s your own wallet. Whoever has that ID will see this wallet’s passes and can use them at the door. They can’t touch its money.</p>
      </div>
      <div className="ws-acts">
        <ActButton id="accept" kind="gold" doing="Joining…" onClick={() => void act("accept", (c) => c.acceptInvite(from), { sound: "approve" })}>
          Yes, that’s mine
        </ActButton>
      </div>
      <Problem for="accept" />
    </section>
  );
}

function CreateId() {
  const { act, me } = useDesk();
  const [handle, setHandle] = useState("");
  const name = useName(handle);
  const ok = ["empty", "free", "yours", "unknown"].includes(name);
  return (
    <Card title="Create your ID">
      <form
        className="ws-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (me) void act("id", (c) => c.savePerson({ handle, entryKey: deviceKey(me) }), { sound: "approve" });
        }}
      >
        <NameField label="Pick a name" value={handle} onChange={setHandle} state={name} optional />
        <div className="ws-acts">
          <ActButton id="id" type="submit" kind="gold" doing="Creating it…" disabled={!ok}>
            Create my ID
          </ActButton>
        </div>
        <Problem for="id" />
        <Note>
          One signature. It also lets this device show your entry codes. Your ID, its name and the wallets you link are public on Stellar. <Link to="/docs/privacy">What’s public</Link>
        </Note>
      </form>
    </Card>
  );
}

function Wallets({ book }: { book: BuyerBook }) {
  const { me, evm, act, wallets, sample, busy } = useDesk();
  const person = book.person!;
  const isId = me === person.address;
  const [other, setOther] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const linkable = evm && !person.wallets.some((w) => w.address === evm.toLowerCase());

  const linkEvm = async () => {
    if (!evm) return;
    setProblem(null);
    let signature: string;
    try {
      signature = await signEvmMessage(evm, linkMessage(person.address));
    } catch (error) {
      return setProblem(problemText(error));
    }
    await act("link", (c) => c.linkEvm(evm, signature), { sound: "approve" });
  };
  const invite = async () => {
    const wallet = other.trim();
    setProblem(null);
    if (!StrKey.isValidEd25519PublicKey(wallet)) return setProblem("That isn’t a Stellar wallet address. It starts with G and has 56 characters.");
    if (await act("invite", (c) => c.inviteWallet(wallet))) {
      setAsked(wallet);
      setOther("");
    }
  };

  return (
    <Card title="Your wallets">
      <ul className="ws-rows">
        <li>
          <span className="ws-grow">
            <strong>{shortWallet(person.address)}</strong>
            <small>Stellar. This one is the ID itself.</small>
          </span>
          {me === person.address && <span className="ws-dim">In use</span>}
        </li>
        {person.wallets.map((w) => {
          const key = `unlink-${w.address}`;
          return (
            <li key={w.address}>
              <span className="ws-grow">
                <strong>{shortWallet(w.address)}</strong>
                <small>{w.kind === "evm" ? "Ethereum, Base and Avalanche" : "Stellar"}</small>
                <Problem for={key} />
              </span>
              <ActButton id={key} kind="small" doing="Removing…" disabled={!isId && me !== w.address} onClick={() => void act(key, (c) => c.unlink(person.address, w.address))}>
                Remove
              </ActButton>
            </li>
          );
        })}
      </ul>
      {isId && (
        <div className="ws-form ws-add">
          <div>
            <h3>Add a wallet from Base, Avalanche or Ethereum</h3>
            <p className="ws-dim">It signs one message to prove it’s yours. That’s free and moves no money.</p>
            <div className="ws-acts">
              {linkable ? (
                <button type="button" className="lg-btn lg-btn-sm lg-btn-gold" disabled={busy !== null} onClick={() => void linkEvm()}>
                  {busy === "link" ? "Linking…" : `Link ${shortWallet(evm)}`}
                </button>
              ) : (
                <button type="button" className="lg-btn lg-btn-sm" disabled={sample} onClick={() => void wallets.connectEvm()}>
                  {evm ? "Connect a different one" : "Connect one"}
                </button>
              )}
            </div>
            <Problem for="link" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void invite();
            }}
          >
            <Field label="Add another Stellar wallet" hint="We’ll ask it to confirm. Connect with it afterwards and say yes.">
              {(p) => (
                <span className="ws-line">
                  <input {...p} value={other} onChange={(e) => setOther(e.target.value)} placeholder="G…" autoComplete="off" autoCapitalize="none" spellCheck={false} />
                  <ActButton id="invite" type="submit" doing="Asking…" disabled={!other.trim()}>
                    Ask it
                  </ActButton>
                </span>
              )}
            </Field>
            <Problem for="invite" />
          </form>
          {asked && <Note>Asked {shortWallet(asked)}. Now connect with that wallet, open Your ID, and say yes.</Note>}
          {problem && (
            <p className="ws-problem" role="alert">
              {problem}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

export function YourId({ book }: { book: BuyerBook }) {
  const desk = useDesk();
  const { me, evm, wallets, act, sample } = desk;
  const person = book.person;
  const here = sample || (person && entrySecret(person.address, person.entryKey));

  if (!me) {
    return (
      <>
        <Head title="Your ID" note="One place for every pass, whichever wallet you paid with." />
        <Empty title="Start with a Stellar wallet">
          <p>
            Your ID lives on Stellar. {evm ? `Once you have one, link ${shortWallet(evm)} to it and its passes show up with the rest.` : "Email sign-in makes you one, or use a test wallet to look around."}
          </p>
          <div className="ws-acts">
            {wallets.signIn && (
              <button type="button" className="lg-btn lg-btn-gold" onClick={wallets.signIn}>
                Use email or a passkey
              </button>
            )}
            <button type="button" className="lg-btn" onClick={() => void wallets.connectStellar()}>
              Connect a Stellar wallet
            </button>
            <button type="button" className="lg-btn" onClick={wallets.takeTestWallet}>
              Make me a test wallet
            </button>
          </div>
        </Empty>
      </>
    );
  }

  return (
    <>
      <Head
        title={person?.handle ? `@${person.handle}` : person ? "Your ID" : "One ID for everything"}
        note={person ? "Your passes follow this ID, whichever of its wallets you paid with." : "Link your wallets, see every pass in one place, and get codes that open doors."}
      >
        {person && <CopyButton text={person.handle ? `@${person.handle}` : person.address}>{person.handle ? "Copy your name" : "Copy your address"}</CopyButton>}
      </Head>
      {book.invitedBy && <Invitation from={book.invitedBy} />}
      {person ? (
        <div className="ws-cols">
          <Wallets book={book} />
          <div className="ws-stack">
            <Card title="Entry codes">
              <div className="ws-form">
                <p className="ws-dim">{here ? "This device shows your codes at the door." : "Your codes are on another device. Move them here and that one stops working."}</p>
                {!here && (
                  <div className="ws-acts">
                    <ActButton id="device" kind="gold" doing="Moving them…" onClick={() => void act("device", (c) => c.setEntryKey(person.address, deviceKey(person.address)), { sound: "approve" })}>
                      Use this device
                    </ActButton>
                  </div>
                )}
                <Problem for="device" />
              </div>
            </Card>
            {book.linkedTo && <Note>You’re connected with a wallet that belongs to this ID. To change the ID itself, connect {shortWallet(person.address)}.</Note>}
          </div>
        </div>
      ) : (
        <div className="ws-cols">
          <CreateId />
          <Card title="What it’s for">
            <ul className="ws-gets">
              <li>1. <span>Studios see your name instead of a long address.</span></li>
              <li>2. <span>Passes from all your wallets sit in one place.</span></li>
              <li>3. <span>Your phone makes a fresh code for the door every 20 seconds.</span></li>
            </ul>
          </Card>
        </div>
      )}
      <Freshness live={desk.mine} />
    </>
  );
}
