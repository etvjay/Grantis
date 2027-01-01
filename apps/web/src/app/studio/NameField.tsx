import { useEffect, useState } from "react";
import { cleanName } from "@grantis-stellar/sdk/escrow";
import { useDesk } from "../desk/Desk";
import { Field } from "../ui/bits";

export type NameState = "empty" | "bad" | "looking" | "free" | "yours" | "taken" | "unknown";

/** Looks a name up as it's typed, so nobody signs for one that's gone. */
export function useName(text: string): NameState {
  const { read, me, sample } = useDesk();
  const [state, setState] = useState<NameState>("empty");
  useEffect(() => {
    if (!text) return setState("empty");
    let name: string;
    try {
      name = cleanName(text);
    } catch {
      return setState("bad");
    }
    let live = true;
    setState("looking");
    const timer = window.setTimeout(() => {
      read
        .findStudio(name)
        .then((found) => live && setState(!found ? "free" : found.owner === me ? "yours" : "taken"))
        .catch(() => live && setState("unknown"));
    }, 350);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [text, read, me, sample]);
  return state;
}

const SAYS: Record<NameState, string> = {
  empty: "2 to 32 small letters, numbers or dashes. It’s public, and first come, first served.",
  bad: "Use 2 to 32 small letters, numbers, dashes or underscores.",
  looking: "Checking…",
  free: "It’s free.",
  yours: "This one is already yours.",
  taken: "Someone already has that name. Try another.",
  unknown: "Couldn’t check if it’s free. You can still try.",
};

export function NameField({
  label,
  value,
  onChange,
  state,
  optional,
}: {
  label: string;
  value: string;
  onChange: (name: string) => void;
  state: NameState;
  optional?: boolean;
}) {
  const wrong = state === "bad" || state === "taken";
  return (
    <Field label={label} hint={optional && state === "empty" ? "Optional. It’s public, so a nickname is fine." : SAYS[state]} problem={wrong ? SAYS[state] : null}>
      {(props) => (
        <span className="ws-at">
          <span aria-hidden="true">@</span>
          <input
            {...props}
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/^@/, "").toLowerCase())}
            placeholder="northstar"
            maxLength={32}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </span>
      )}
    </Field>
  );
}
