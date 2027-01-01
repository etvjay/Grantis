import { useEffect, useState } from "react";
import { cleanName } from "@grantis-stellar/sdk/escrow";
import { TestMoney } from "../../components/TestMoney";
import { useDesk } from "../desk/Desk";
import { byteLength, nameFrom } from "../desk/text";
import { ActButton, Card, Field, Head, Note, Problem, Steps } from "../ui/bits";
import { NameField, useName } from "./NameField";

/** The merchant ID. Everything else a studio does starts from here. */
export function OpenStudio() {
  const { act, me, quiet, sample } = useDesk();
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  // Until they type an ID, suggest one from the studio's name, and count up if it's gone.
  const [typed, setTyped] = useState<string | null>(null);
  const [turn, setTurn] = useState(1);
  const handle = typed ?? nameFrom(title, turn);
  const name = useName(handle);
  useEffect(() => {
    if (typed === null && name === "taken" && turn < 20) setTurn(turn + 1);
  }, [typed, name, turn]);
  const tooLong = byteLength(title) > 60 ? "That’s a little long. Keep it under 60 characters." : null;
  const aboutLong = byteLength(about) > 500 ? "Keep it under 500 characters." : null;
  const ready = title.trim() && !tooLong && !aboutLong && ["free", "yours", "unknown"].includes(name);

  const missing = !title.trim() ? "Give your studio a name first." : !handle ? "Pick an ID for your studio." : null;

  return (
    <>
      <Head title="Open your studio" note="Pick a name and say what you do. Then you can add passes, bring in your team and share one link." />
      <div className="ws-cols">
        <Card>
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault();
              void act("open", (c) => c.saveStudio({ handle: cleanName(handle), title, about }), { sound: "approve" });
            }}
          >
            <Field label="Studio name" problem={tooLong} hint="What people call it.">
              {(p) => (
                <input
                  {...p}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTurn(1);
                  }}
                  placeholder="Northstar Design Studio"
                  autoComplete="organization"
                />
              )}
            </Field>
            <NameField label="Your studio ID" value={handle} onChange={setTyped} state={name} />
            <Field label="What you do" problem={aboutLong} hint="One or two sentences. Buyers see this at the top of your page.">
              {(p) => <textarea {...p} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Small classes for working designers." />}
            </Field>
            {!quiet && !sample && me && <TestMoney key={me} address={me} needs="to-receive" />}
            <div className="ws-acts">
              <ActButton id="open" type="submit" kind="gold" doing="Opening your studio…" disabled={!ready}>
                Open the studio
              </ActButton>
              {missing && <span className="ws-missing">{missing}</span>}
            </div>
            <Problem for="open" />
            <Note>This is saved on Stellar’s test network, so anyone can read it. No Grantis account is involved, and nobody can take your name back.</Note>
          </form>
        </Card>
        <Card title="What happens next">
          <Steps
            steps={[
              { done: false, title: "Create a pass", body: "What it is, what you get, the price and how many places." },
              { done: false, title: "Add your team", body: "Give instructors a cut of each sale, or let someone approve for you." },
              { done: false, title: "Share your link", body: "People ask to join and their money waits." },
              { done: false, title: "Say yes or no", body: "Yes pays everyone and starts the pass. No sends the money back." },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
