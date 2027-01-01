import type { ReactNode } from "react";
import { CheckIcon } from "@phosphor-icons/react";
import type { PassTerms } from "@grantis-stellar/sdk/studio";
import { condition, priceText, promise } from "../desk/text";
import { PassArt } from "./PassArt";

/** What a pass is, the way buyers see it. */
export function PassCard({
  id,
  terms,
  tag,
  children,
  brief,
  heading: Heading = "h2",
}: {
  id: number;
  terms: PassTerms;
  tag?: ReactNode;
  children?: ReactNode;
  /** Leave out the longer parts. */
  brief?: boolean;
  heading?: "h2" | "h3";
}) {
  const rule = condition(terms);
  return (
    <article className="ws-pass">
      <div className="ws-pass-art">
        <PassArt id={id} />
        {tag}
      </div>
      <div className="ws-pass-body">
        <header>
          <Heading>{terms.title || "Your pass"}</Heading>
          <span className="ws-price">{priceText(terms.price)}</span>
        </header>
        {!brief && terms.about && <p>{terms.about}</p>}
        <p>{promise(terms)}</p>
        {!brief && terms.includes.some((line) => line.trim()) && (
          <ul className="ws-gets">
            {terms.includes.filter((line) => line.trim()).map((line, i) => (
              <li key={i}>
                <CheckIcon size={15} weight="bold" aria-hidden="true" />
                {line}
              </li>
            ))}
          </ul>
        )}
        {!brief && rule && <p>{rule}</p>}
        {children}
      </div>
    </article>
  );
}
