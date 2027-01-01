// Keep a lesson for people who hold a pass. This is a tiny website with a door, and a buyer who tries it.
// Every wallet is made here, holds test money only, and is gone when the script ends.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Keypair } from "@stellar/stellar-sdk";
import { createStudioClient, createTestWallet } from "@grantis-stellar/sdk/studio";

/** What a Stellar wallet signs when a page asks it to sign a message (SEP-53). */
const toSign = (message) => createHash("sha256").update(`Stellar Signed Message:\n${message}`).digest();

/** An address is public, so typing one in proves nothing. A signature does. */
function signedBy(address, message, signature) {
  try {
    return Keypair.fromPublicKey(address).verify(toSign(message), Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

async function readJson(request) {
  let text = "";
  for await (const part of request) text += part;
  try {
    return JSON.parse(text) ?? {};
  } catch {
    return {};
  }
}

/** ---- Your website ---- */
function courseSite(passId, lesson) {
  const grantis = createStudioClient(); // reading needs no key and costs nothing
  const asked = new Set();
  const sessions = new Map();

  return createServer(async (request, response) => {
    const answer = (status, body) => {
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    };

    // 1. Hand out something to sign, then check who signed it. Each message works once.
    if (request.url === "/sign-in" && request.method === "GET") {
      const message = `Sign in to Maya's AI animation course: ${randomUUID()}`;
      asked.add(message);
      return answer(200, { message });
    }
    if (request.url === "/sign-in") {
      const { address, message, signature } = await readJson(request);
      if (!asked.delete(message) || !signedBy(address, message, signature)) {
        return answer(401, { error: "That wasn't signed by this wallet." });
      }
      const session = randomUUID();
      sessions.set(session, address);
      return answer(200, { session });
    }

    // 2. Ask the contract every time. When a pass ends, so does access, and there's nothing to clean up.
    const wallet = sessions.get(request.headers.authorization?.replace("Bearer ", ""));
    if (!wallet) return answer(401, { error: "Sign in first." });
    try {
      const { active } = await grantis.getAccess(passId, wallet);
      return active ? answer(200, lesson) : answer(403, { error: "You need a pass for this." });
    } catch {
      return answer(503, { error: "We can't check right now. Try again in a moment." }); // never guess
    }
  });
}

/** ---- The same thing from both sides, on Stellar testnet ---- */
const [maya, kemi] = await Promise.all([createTestWallet("0"), createTestWallet("20")]);
const studio = createStudioClient({ signer: maya });
const buyer = createStudioClient({ signer: kemi });

await studio.saveStudio({ handle: `course-${Date.now()}`, title: "Maya teaches AI animation" });
const { passId } = await studio.savePass({
  title: "AI animation, five weeks",
  about: "Two live classes a week, with feedback on your work.",
  includes: ["Ten live classes", "Every recording", "A review of your final film"],
  price: "10",
  days: 35,
  visits: 0,
  places: 30,
  minPeople: 0,
  joinBy: 0,
  startsAt: 0,
  shares: [],
});

const site = courseSite(passId, { lesson: "Week 1: your first AI short", classLink: "https://meet.example/week-1" });
await new Promise((ready) => site.listen(0, "127.0.0.1", ready));
const url = `http://127.0.0.1:${site.address().port}`;

const signIn = async (address, secret) => {
  const { message } = await (await fetch(`${url}/sign-in`)).json();
  const signature = Keypair.fromSecret(secret).sign(toSign(message)).toString("base64");
  const reply = await fetch(`${url}/sign-in`, { method: "POST", body: JSON.stringify({ address, message, signature }) });
  return (await reply.json()).session;
};
const open = async (session) => {
  const response = await fetch(`${url}/lessons/1`, { headers: { authorization: `Bearer ${session}` } });
  return `${response.status} ${JSON.stringify(await response.json())}`;
};

console.log("Not signed in:         ", await open("nobody"));
console.log("Pretending to be Kemi: ", await open(await signIn(kemi.address, maya.secret)));

const session = await signIn(kemi.address, kemi.secret);
console.log("Kemi, no pass:         ", await open(session));

const pass = await buyer.getPass(passId);
const { orderId } = await buyer.buy({ passId, version: pass.version });
console.log("Kemi, paid and waiting:", await open(session));

await studio.approve(orderId);
console.log("Kemi, approved:        ", await open(session));
site.close();
