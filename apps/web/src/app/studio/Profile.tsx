import { useState } from "react";
import type { StudioBook } from "@grantis-stellar/sdk/studio";
import { Link } from "../../routing/router";
import { useDesk } from "../desk/Desk";
import { byteLength, fullDay, shortWallet } from "../desk/text";
import { ActButton, Card, CopyButton, Field, Head, Problem, Qr } from "../ui/bits";
import { NameField, useName } from "./NameField";

export function StudioProfile({ book }: { book: StudioBook }) {
  const { act, go, sample } = useDesk();
  const studio = book.studio!;
  const [handle, setHandle] = useState(studio.handle);
  const [title, setTitle] = useState(studio.title);
  const [about, setAbout] = useState(studio.about);
  const name = useName(handle);
  const same = handle === studio.handle;
  const changed = !same || title !== studio.title || about !== studio.about;
  const ready = changed && title.trim() && byteLength(title) <= 60 && byteLength(about) <= 500 && (same || ["free", "yours"].includes(name));
  const path = `/@${studio.handle}`;
  const url = `${window.location.origin}${path}`;

  return (
    <>
      <Head title="Studio page" note="What people see before they buy." >
        {!sample && (
          <Link to={path} onNavigate={go} className="lg-btn lg-btn-gold">
            Open your page
          </Link>
        )}
      </Head>
      <div className="ws-cols">
        <Card>
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault();
              void act("profile", (c) => c.saveStudio({ handle, title, about }), { sound: "approve" });
            }}
          >
            <Field label="Studio name">{(p) => <input {...p} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
            <NameField label="Studio ID" value={handle} onChange={setHandle} state={same ? "yours" : name} />
            <Field label="What you do" problem={byteLength(about) > 500 ? "Keep it under 500 characters." : null}>
              {(p) => <textarea {...p} value={about} onChange={(e) => setAbout(e.target.value)} />}
            </Field>
            <div className="ws-acts">
              <ActButton id="profile" type="submit" kind="gold" doing="Saving…" disabled={!ready}>
                Save
              </ActButton>
            </div>
            <Problem for="profile" />
          </form>
        </Card>
        <Card title="Your link">
          <div className="ws-form">
            <div className="ws-poster">
              <Qr text={url} label={`QR code for ${url}`} />
            </div>
            <code className="ws-code">{url.replace(/^https?:\/\//, "")}</code>
            <div className="ws-acts">
              <CopyButton text={url}>Copy link</CopyButton>
            </div>
            <p className="ws-dim">
              Open since {fullDay(studio.since)}. Payments go to <span title={studio.address}>{shortWallet(studio.address)}</span>.
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}
