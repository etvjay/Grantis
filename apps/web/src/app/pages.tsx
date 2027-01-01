import type { ReactNode } from "react";
import { useDesk } from "./desk/Desk";
import { canApprove, canOpenDoor } from "./desk/stats";
import { Empty, Head, Loaded } from "./ui/bits";
import { Link } from "../routing/router";
import { FindStudio } from "./me/Find";
import { MyPass, MyPasses } from "./me/Passes";
import { Payments } from "./me/Payments";
import { Sponsoring } from "./me/Sponsoring";
import { Work } from "./me/Work";
import { YourId } from "./me/YourId";
import { StudioDoor } from "./studio/Door";
import { StudioHome } from "./studio/Home";
import { StudioMoney } from "./studio/Money";
import { OpenStudio } from "./studio/OpenStudio";
import { StudioOrders } from "./studio/Orders";
import { PassForm } from "./studio/PassForm";
import { StudioPasses } from "./studio/Passes";
import { StudioPeople } from "./studio/People";
import { StudioProfile } from "./studio/Profile";
import { StudioTeam } from "./studio/Team";

const Lost = () => {
  const { go, to } = useDesk();
  return (
    <>
      <Head title="There’s nothing here" />
      <Empty title="The link may be old, or missing a piece">
        <Link to={to("/app/studio")} onNavigate={go} className="lg-btn lg-btn-gold">
          Go to the studio
        </Link>
      </Empty>
    </>
  );
};

export function StudioArea({ page, id }: { page: string; id: string | null }) {
  const { book, owner, mine, at } = useDesk();
  const job = mine.data?.work.find((w) => w.studio === at);
  return (
    <Loaded live={book} what="your studio">
      {(data): ReactNode => {
        if (!owner) {
          const allowed = job && (page === "orders" ? canApprove(job) : canOpenDoor(job));
          if (!mine.data) return null;
          if (!allowed) {
            return (
              <>
                <Head title="You’re not on this team" />
                <Empty title="This needs the studio’s permission">
                  <p>Ask {data.studio?.title ?? "the studio"} to add the wallet you’re connected with, or connect the one they added.</p>
                </Empty>
              </>
            );
          }
        } else if (!data.studio) return <OpenStudio />;
        switch (page) {
          case "":
            return <StudioHome book={data} />;
          case "orders":
            return <StudioOrders key={id ?? "all"} book={data} picked={id} />;
          case "passes": {
            if (!id) return <StudioPasses book={data} />;
            const pass = data.passes.find((p) => String(p.id) === id);
            return id === "new" || pass ? <PassForm key={id} book={data} pass={pass} /> : <Lost />;
          }
          case "people":
            return <StudioPeople book={data} />;
          case "team":
            return <StudioTeam book={data} />;
          case "money":
            return <StudioMoney book={data} />;
          case "door":
            return <StudioDoor book={data} />;
          case "profile":
            return <StudioProfile book={data} />;
          default:
            return <Lost />;
        }
      }}
    </Loaded>
  );
}

export function MyArea({ page, id }: { page: string; id: string | null }) {
  const { mine } = useDesk();
  if (page === "find") return <FindStudio />;
  return (
    <Loaded live={mine} what="your passes">
      {(book): ReactNode => {
        switch (page) {
          case "":
            return <MyPasses book={book} />;
          case "pass":
            return id ? <MyPass key={id} book={book} code={id} /> : <MyPasses book={book} />;
          case "payments":
            return <Payments book={book} />;
          case "work":
            return <Work book={book} />;
          case "sponsor":
            return <Sponsoring book={book} />;
          case "id":
            return <YourId book={book} />;
          default:
            return <Lost />;
        }
      }}
    </Loaded>
  );
}
