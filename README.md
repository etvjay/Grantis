# Grantis

[![CI](https://github.com/etvjay/Grantis/actions/workflows/ci.yml/badge.svg)](https://github.com/etvjay/Grantis/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@grantis-stellar/sdk?label=%40grantis-stellar%2Fsdk)](https://www.npmjs.com/package/@grantis-stellar/sdk)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

**Paid is not granted.**

Grantis is for places that need a yes: classes, workshops, cohorts and paid communities. The buyer's USDC waits in a contract on Stellar until the studio decides.

- **Yes:** one transaction pays the studio, pays its instructors their cut and starts the buyer's pass.
- **No:** the full amount goes back to the buyer.
- **No answer in 24 hours:** anyone can send the money back to the buyer.

After a yes, the pass does the gatekeeping. At a door, the buyer's phone shows a code that changes every 20 seconds, and the contract checks it came from that phone. Online, your website asks the contract one question before it opens a lesson or hands out a call link.

Buyers can pay from Stellar, Base, Avalanche or Ethereum. They need USDC and nothing else, because Grantis covers the network fees. Grantis takes no cut.

> Built for **Stellar Hacks: Full Orbit**. Everything runs on test networks with test money. Nothing here has had a security audit.

**[Live app](https://usegrantis.vercel.app)** · **[Docs](https://usegrantis.vercel.app/docs)** · **[npm package](https://www.npmjs.com/package/@grantis-stellar/sdk)** · **[Example studio](https://usegrantis.vercel.app/@northstar)**

![A studio's home screen](apps/web/public/app-studio.webp)

## Contents

**Start here:** [Try it in two minutes](#try-it-in-two-minutes-on-a-phone-or-a-computer) · [For judges](#for-judges) · [The problem](#the-problem) · [What's new here](#whats-new-here-and-what-isnt) · [Why now](#why-now-everyone-is-teaching-ai)

**When it goes wrong:** [Every way an order can end](#where-the-money-goes) · [A refund across chains, step by step](#how-it-works) · [Declined orders you can open](#verify-it-on-stellar-testnet) · [What's unfinished](#whats-unfinished-test-only-or-mocked)

**Use it:** [Who it's for](#who-its-for) · [What you could run](#what-you-could-run-and-how-to-set-it-up) · [One course, start to finish](#one-course-start-to-finish) · [How to use Grantis](#how-to-use-grantis) · [New to Stellar?](#new-to-stellar) · [Everything it does](#everything-it-does) · [Where the money goes](#where-the-money-goes)

**Build on it:** [Build on Grantis](#build-on-grantis) · [Gate a course](#gate-a-course-a-community-or-a-download) · [Payments from other chains](#take-payment-from-another-chain) · [HTTP API](#http-api) · [Ideas](#things-you-could-build)

**Look inside:** [How it works](#how-it-works) · [Why Stellar](#why-stellar) · [Who you're trusting](#who-youre-trusting) · [Costs and limits](#costs-and-limits) · [How to run](#how-to-run) · [Verify it](#verify-it-on-stellar-testnet)

**The honest part:** [What we built](#what-we-built-during-the-hackathon) · [What's unfinished](#whats-unfinished-test-only-or-mocked) · [What's next](#whats-next) · [Questions](#questions) · [Repository](#whats-in-this-repository)

## Try it in two minutes, on a phone or a computer

Nothing to install, no wallet and no sign-up:

1. Open [usegrantis.vercel.app/app](https://usegrantis.vercel.app/app), choose **I run a studio**, then **Make me a test wallet**.
2. Name your studio, choose **Open the studio**, then **Add example passes**.
3. Choose **Buy from myself**. The page switches you to a second test wallet, filled with test money. Pick a pass and pay.
4. Choose **Answer it as the studio**, then **Approve**. You see who got paid.
5. **Now try a no.** Buy from yourself again, and choose **Decline** this time. The full amount goes back to the buyer, no pass starts, and the receipt says both.

These are real transactions on Stellar testnet. The receipt links to each one.

Just looking? Walk around [a sample studio](https://usegrantis.vercel.app/app/sample/studio) with made-up people, or visit [Northstar](https://usegrantis.vercel.app/@northstar), our example studio on testnet.

## For judges

| You're scoring | Where to look |
|---|---|
| **Working product** | The [two-minute try](#try-it-in-two-minutes-on-a-phone-or-a-computer) above, [real orders, linked to their transactions](#verify-it-on-stellar-testnet), and `node scripts/verify-live.mjs`, which checks 50 on-chain facts in a few seconds with no keys |
| **Innovation** | [What's new here, and what isn't](#whats-new-here-and-what-isnt), next to other projects on Stellar, and [what we used from Stellar's 2026](#what-we-used-from-stellars-2026). Open [a receipt](https://usegrantis.vercel.app/r/9NQFZNRD) and press **Check on Stellar** to see Protocol 30 at work |
| **Market fit** | [Why now](#why-now-everyone-is-teaching-ai), with real classes on sale today, and [what you could run](#what-you-could-run-and-how-to-set-it-up) |
| **Code quality** | [More than 160 tests](#run-the-tests) on every pull request, a [published SDK](https://www.npmjs.com/package/@grantis-stellar/sdk) the app itself is built on, and [docs whose code samples are compiled by a test](https://usegrantis.vercel.app/docs/studio-sdk) |

And [what's unfinished](#whats-unfinished-test-only-or-mocked), just as plainly.

## The problem

Selling a place raises two questions: **did they pay?** and **are they in?** Most tools treat the first as the answer to the second. For plenty of places it isn't. You may want to check that someone has the basics, keep a beginners' class for beginners, balance a group, or hold a community to its rules.

**With cards, this is solved.** Payment can be held and only charged on a yes. Luma does it: approve someone and [the charge completes, decline them and the hold is released](https://help.luma.com/p/payment-require-approval).

**With crypto, it isn't.** A transfer is final, so there's nothing to hold:

- Luma says its crypto tickets ["can't use Require Approval or waitlists because blockchain payments can't be authorized and captured later"](https://help.luma.com/p/crypto-payments), and that crypto refunds "must be handled manually outside of Luma".
- Stripe lists [manual capture as "not supported"](https://docs.stripe.com/payments/stablecoin-payments) for stablecoin payments.

**So people do it by hand.** Here's how two schools pick their students right now, in their own steps:

| | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| [Mindgrid Academy](https://www.mindgrid.academy/academy/courses/prompt-engineering), Nigeria. Prompt engineering, 8 weeks | Apply | They review it | Admission letter, with the fee and a deadline | Pay to secure your seat |
| [OnMedia](https://onmedia.co.ke/search-mastery/), Kenya. Search and AI search, 16 weeks | Apply | They review and reply | Payment details arrive | Pay. "Seats go in the order payments arrive" |

Four steps, and a gap in the middle: after the yes, the school still doesn't know who'll pay, and the student still doesn't know if there's a seat. With Grantis it's two. The student asks and pays at once, and the seat is theirs the moment the school says yes.

**How the options compare**

| | Card through Luma | Crypto ticket on Luma | Ordinary escrow | Grantis |
|---|---|---|---|---|
| You decide before you're paid | Yes, a hold lasts [about a week](https://help.luma.com/p/payment-require-approval) | No | Yes | Yes, for 24 hours |
| Refund on a no | The hold is released | By hand | Yes | Yes, in the same transaction |
| If nobody answers | The hold runs out | Doesn't apply | Depends on the escrow | Anyone can return the money |
| Access is part of the payment | No, a separate record | No, a separate record | No, you build it | Yes, one transaction does both |
| Who keeps to the rules | The platform | The platform | The contract | The contract. Nobody owns it, including us |

### What's new here, and what isn't

Holding money in a contract on Stellar isn't new, and neither are tickets. What we haven't found elsewhere is a payment that waits for a person to say who gets in, where that one answer pays everyone and opens the door.

| On Stellar today | What it's good at | Where Grantis is different |
|---|---|---|
| [Trustless Work](https://docs.trustlesswork.com/trustless-work/v2-en/introduction/technology-overview) | Escrow for work and deliveries, with milestones, several approvers and someone to settle disputes. Other apps build on it | Made for letting people in, not for work delivered. There's one decision, silence has an answer too, and the yes creates the pass |
| [StellarKino](https://github.com/Smeagol1907/stellarkino), also in this hackathon | Tickets to online film nights. Viewers pay with a passkey, and can refund themselves until the show starts | Anyone who pays there gets a ticket. Here the host chooses, helpers are paid in the same transaction, and buyers can pay from other chains |
| [Tickie](https://github.com/tickie-io/soroban-ticket-registry) | Tickets for large live events, already used by organisers off-chain | Small groups where each person is chosen, and USDC that's refunded if they aren't |

We read their public pages on January 1, 2027. If we've got something wrong, [tell us](https://github.com/etvjay/Grantis/issues) and we'll fix it.

Four things we built for this that are harder than they look:

- **Approve, pay and admit in one transaction.** One yes pays up to six wallets, spends a sponsor's share and starts the pass.
- **A refund that finds its way home.** Pay from Base with one signature, and a no sends the money back to that wallet on Base, whoever sent the transaction for you.
- **A door that can't be fooled by a screenshot,** because the contract checks a signature made on the holder's phone seconds ago.
- **Minimums that protect both sides.** Until enough people join, the contract won't let the host take anyone's money.

## Why now: everyone is teaching AI

People are joining generative AI courses at more than 45 a minute across Coursera and Udemy, [up from 25 a minute in 2025](https://blog.coursera.org/global-skills-report-2026/). That's the recorded end of the market. Alongside it, a lot of people who are good at something have started teaching it live, to small groups, from wherever they are.

A few on sale as we wrote this, in January 2027. None of them use Grantis or have anything to do with us:

| Class | What it teaches | Shape | Price |
|---|---|---|---|
| [Nsibidi Fables](https://nsibidifablesng.com/courses), Lagos | AI animation | 5 weeks, 2 live classes a week | ₦50,000 early, ₦100,000 full |
| [Mindgrid Academy](https://www.mindgrid.academy/academy/courses/prompt-engineering), Abuja | Prompt engineering | 8 weeks live, admission only | ₦120,000 |
| [OnMedia](https://onmedia.co.ke/search-mastery/), Nairobi | SEO and AI search | 16 weeks, 24 seats | From KES 21,000 |
| [AI for Designers](https://ai-for-designers.com/bootcamp) | AI for product designers | 6 weeks, with guest experts | €1,899 plus VAT |
| [Transcend AI Academy](https://transcendaiacademy.com/ai-winter-term/), Canada | AI for children and teens | 10 Saturdays, 8 to a class | CA$399 |

Teaching a small group live, often across borders and often with help, brings the same four jobs each time:

| The job | What makes it hard | What Grantis does |
|---|---|---|
| **Choosing who's in** | Approving and charging are separate steps, and with crypto you can't do the first before the second | Holds the money while you decide, and counts the places |
| **Paying the people who help** | Some platforms split each sale. Others only track it: on Thinkific, payments to partners are ["made manually by you, outside of Thinkific"](https://support.thinkific.com/hc/en-us/articles/360030370454-Revenue-Partners) | Pays up to five people their cut in the same transaction as your yes |
| **Being paid from abroad** | Cards, currencies and payouts are different in every country | USDC is the same everywhere, and it lands in your own wallet |
| **Keeping it to the people who paid** | Online classes run on links: a call, a folder of recordings, a group chat. Links get forwarded | [A check your site makes each time](#gate-a-course-a-community-or-a-download), and a code at the door that can't be copied |

It isn't only AI. The same shape fits a pottery studio, a dance school, a language circle, a coworking space or a members' club.

## Who it's for

| | The problem today | With Grantis |
|---|---|---|
| **Studios, schools and hosts** | With crypto, anyone who pays is in, and refunds are done by hand | One link to share, the final say, and money, people and the door in one place |
| **People teaching on their own** | Applications in a form, payments in a chat, and a list kept by hand | A page, a queue and a pass that runs out by itself |
| **Students and members** | One green tick that doesn't say whether the money landed or the door is open | What they're paying for, where the money is, why they're in, and a refund that doesn't need anyone's permission after 24 hours |
| **Instructors and guest experts** | Invoice the studio and wait | Their cut lands in their wallet in the same transaction as the yes |
| **Sponsors** | Money handed over on trust | Cover part of someone's price, and get it back if the studio says no |
| **Developers** | Building escrow, splits, refunds and access checks from scratch | An SDK that does it in a few lines |

Grantis handles the payment, the decision and who's allowed in. It doesn't host your videos or run your calls. Keep Zoom, Notion, Discord or your own site, and let Grantis decide who gets the link.

## What you could run, and how to set it up

Each row is a pass. These are the settings you'd fill in, and why.

| You run | Set the pass up like this | What you get |
|---|---|---|
| **An AI design cohort** | 42 days, 20 places, a start date, 25% to a guest mentor | You see who's asking and whether they've been before, then decide. The mentor is paid with every yes |
| **A prompting workshop, one evening** | 1 day, 1 visit, a date, at least 8 people by the day before | It runs with 8 or everyone is refunded. You never teach to two people at a loss |
| **An AI animation course** | 35 days, no visit limit, and [your site checks the pass](#gate-a-course-a-community-or-a-download) | Lessons, recordings and the call link open for approved students, and close when the pass ends |
| **Coding with AI, for teenagers** | 8 places, and parents [pay for someone else](#buy-a-place) | The parent pays, the child holds the pass, and a refund goes to the parent |
| **A paid community** | 30 days, no visit limit | You choose who joins. Renewing early adds to the time left |
| **A bootcamp with scholarships** | A full price, plus [sponsored places](#sponsor-places) | A company covers part of each place. You still pick who gets one |
| **A free first class** | Price 0 | No money, and still a yes or no |
| **A class pack at a studio** | 60 days, 5 visits | Each visit is counted at the door, by the contract |
| **A members' space or coworking** | 30 days, 15 places | Two people can't buy the last place |
| **A curated event or dinner** | 1 day, 1 visit, a date, 12 places | Guests are chosen, and a screenshot of a ticket won't open the door |

Four of these, [Northstar's passes](https://usegrantis.vercel.app/@northstar), are on testnet now: a design systems cohort with an instructor's cut, a five-class pack, a portfolio night that needs six people, and a free first visit.

## One course, start to finish

An invented example, with the rules exactly as the contract applies them. Kemi makes short films with AI and wants to teach it. Tobi, an editor, will help.

| Kemi sets | To |
|---|---|
| Name | AI animation, first cohort |
| Price | 60 USDC |
| Length | 35 days, from February 1 |
| Places | 20 |
| Only if | 8 people join by January 28 |
| Who gets paid | 25% to Tobi, the rest to Kemi |

1. **She shares one link**, `usegrantis.vercel.app/@kemi`, in her bio and her group chat.
2. **Ada pays from Base.** She signs once in her wallet and pays no gas. Her 60 USDC is now held on Stellar. She isn't in yet, and her receipt says both things.
3. **By January 24, nine people have asked.** Until the eighth, the contract wouldn't let Kemi approve anyone. Now it will.
4. **Kemi says yes to eight.** Each yes sends 45 USDC to Kemi and 15 to Tobi and gives that student their pass.
5. **She says no to one,** who told her they were really after a coding course. The full 60 USDC goes back to the wallet and the chain it came from.
6. **From then on, her site checks the pass.** Approved students see the lessons and the call link. On March 8, the passes end and the lessons close. Kemi didn't have to remove anyone.

If only five people had joined by January 28, nobody could have been approved, and all five could have taken their money back that day.

## How to use Grantis

### Run a studio

1. **Open [Studio](https://usegrantis.vercel.app/app/studio)** and sign in with an email, connect a Stellar wallet, or choose **Make me a test wallet**.
2. **Say who you are:** a name, a short ID such as `@northstar`, and a sentence about what you do. Your page is `usegrantis.vercel.app/@northstar`.
3. **Create a pass.** The name, what they get, the price, how long it lasts, how many places. Dates, minimums and cuts are optional.
4. **Add your team**, if you have one. An instructor can have a cut, let people in, or answer orders for you up to a daily number you set.
5. **Share your link.** There's a QR code to print as well.
6. **Answer orders.** Each one shows who's asking, whether they've been before, how long you have and how the money will split. Approve or decline. If you ask applicants questions, keep using your own form and match them by their `@name`.
7. **Let people in.** Open **Door** on any phone with a camera and scan. Or [check the pass on your website](#gate-a-course-a-community-or-a-download).
8. **Keep an eye on things.** **People** shows who's in and when they last came. **Money** shows what came in, what you kept and what went to your team, and it downloads as a spreadsheet.

There's no balance to withdraw. Your part is in your wallet the moment you approve. [The full guide](https://usegrantis.vercel.app/docs/sell-a-place).

### Teach or help at a studio

The studio adds you by your `@name` or Stellar wallet, and there's nothing to accept. Connect that wallet and the studio appears under **Work and pay**, with your sales, your cut and whether it's been paid. If you've been given the job, you can scan people in or answer orders from there. You can leave whenever you like. [More on teams](https://usegrantis.vercel.app/docs/team).

### Buy a place

1. **Open the studio's link and pick a pass.** It says what you get, for how long, and who gets paid.
2. **Choose where you're paying from:** a Stellar wallet, or a wallet such as MetaMask on Base, Avalanche or Ethereum. Either way you sign, and Grantis covers the network fee.
3. **Keep the receipt link.** It answers two questions separately: where your money is, and whether you're in.
4. **Get your answer.** If it's yes, your pass is under [My passes](https://usegrantis.vercel.app/app/me). If it's no, the money is on its way back to the wallet that paid.
5. **At the door, open your pass.** It shows a code made on your phone. A screenshot of it is useless within two minutes.

Buying for someone else? Turn on **It's for someone else** and enter their Stellar wallet. They get the pass, and any refund comes to you.

**Your ID** brings your wallets together. Link the ones you pay with, from any of the four chains, and every pass shows up in one place with why you have it. [How IDs work](https://usegrantis.vercel.app/docs/your-id).

### Sponsor places

Open a pass and choose **Sponsor places for other people**. Say how much you'll cover per person and for how many. Students turn on **Use a sponsored place** when they pay. If the studio says no, your part returns to the pot for the next person. You can take back whatever hasn't been used at any time. [More on sponsoring](https://usegrantis.vercel.app/docs/classes#sponsored-places).

<p>
  <img src="apps/web/public/app-studio-phone.webp" width="24%" alt="A studio's home on a phone">
  <img src="apps/web/public/app-orders-phone.webp" width="24%" alt="Orders waiting for an answer">
  <img src="apps/web/public/app-pass-phone.webp" width="24%" alt="A buyer's pass with its entry code">
  <img src="apps/web/public/app-door-phone.webp" width="24%" alt="The door scanner letting someone in">
</p>

## New to Stellar?

You don't need to know anything about it to sell or buy here. This is what's different from what you may be used to:

- **Your account.** Signing in with email makes you a Stellar wallet behind the scenes. If you'd rather hold your own keys, use an extension such as [Varial](https://varialwallet.com), which used to be called Freighter.
- **Your money.** You're paid in USDC, a digital dollar issued by Circle, straight into that wallet. Grantis never holds it for you and can't pause your payouts.
- **Setting up.** A Stellar wallet has to say yes to USDC once before it can receive any. The page offers to do that for you.
- **Costs.** Each time you approve someone, your wallet pays a network fee. In our tests that was 0.09 XLM, worth about one US cent.
- **Your students** don't have to be on Stellar. They can pay from Base, Avalanche or Ethereum and never touch it.

On the main network you'd turn USDC into local money with an exchange or a cash-out service that supports Stellar where you live. Grantis doesn't do that part, and today everything here is test money.

**Moving a class you already run?** Keep your current checkout for people who pay by card, and add your Grantis link for people who have USDC. Use **Give one** to hand passes to students who've already paid you, and everyone goes through the same door.

## Everything it does

| Selling | |
|---|---|
| A page for each studio | One link, such as `/@northstar`, with every pass on it, and a QR code |
| Passes that fit the class | A price, 1 to 90 days, a number of visits, a number of places, a date |
| Classes that need enough people | The contract won't take a yes until they've joined. If they don't, everyone is refunded |
| Sponsored places | Someone else covers part of the price, for people the studio picks |
| Free passes, and passes as a gift | For first visits, guests and people who paid another way |
| The deal you saw is the deal you get | Each order keeps the exact version of the pass it was bought under |

| Deciding | |
|---|---|
| A queue to approve or decline | Who's asking, whether they've been before, and who gets paid what |
| 24 hours to answer | After that, the money can only go back |
| Helpers with a daily limit | Enforced by the contract, so a stolen phone can't approve the whole queue |
| Ending a pass early | Only with a full refund. The contract won't let a studio take the pass and keep the money |

| Paying and being paid | |
|---|---|
| USDC from four chains | Stellar, Base, Avalanche and Ethereum |
| No network fees for buyers | [How that works](#who-pays-the-gas) |
| One signature from another chain | Instead of two transactions and a balance of ETH or AVAX |
| Cuts for up to five people per pass | Paid in the same transaction as the yes |
| Refunds to where the money came from | The same wallet, on the same chain |

| Getting in | |
|---|---|
| A door scanner for any phone | No app to install |
| Codes a screenshot can't copy | Signed on the holder's phone, gone in two minutes, good for one entry |
| A check for your website | One call, free, with no account |
| A visit count and a history | For class packs, and for knowing who's gone quiet |

| Knowing | |
|---|---|
| One ID for all your wallets | For buyers: every pass, payment and job in one place |
| A receipt with its own link | Anyone can open it, without a wallet |
| Receipts you can keep | Signed twice, once with ML-DSA-65, which is designed to resist quantum computers. Your browser can check them, and so can Stellar itself |
| Records for the studio | Who's in, what came in, and a spreadsheet of every order |

## Where the money goes

Every way an order can end:

| What happens | The buyer | The studio and its team | A sponsor, if there is one | Who can do it |
|---|---|---|---|---|
| The studio says yes | Gets the pass | Paid in full, split as agreed | Their part is spent | The studio or a helper |
| The studio says no | Everything back | Nothing | Their part is free again | The studio or a helper |
| Nobody answers for 24 hours | Everything back | Nothing | Their part is free again | Anyone |
| Too few people join in time | Everything back | Nothing | Their part is free again | Anyone |
| The pass sells out or changes while a payment is on its way | Everything back | Nothing | | The contract, by itself |
| The studio ends a pass it had approved | Everything back | The studio pays it | Their part back | Only the studio |

Whoever presses the button, **a refund can only go to the wallet that paid**. The contract stored that address when the money arrived, and no function can change it. For a payment from another chain, it goes back to the same wallet on that chain.

### Who pays the gas

Grantis does, for buyers. How depends on the chain:

- **From Stellar,** the buyer signs their own payment, and our server wraps it in a second transaction that pays the fee. Stellar has this built in. The buyer is still the one paying, so they're the one who'd be refunded.
- **From Base, Avalanche or Ethereum,** the buyer signs a message that says exactly how much, for which pass and to which contract. Our server sends it and pays the gas. Change any of those and the signature stops working.
- **Refunds to other chains** need someone to collect them on arrival. Our server does, and checks every five minutes for any it missed.

The server never holds a buyer's USDC. If it runs out or goes down, nothing is stuck: buyers can pay their own fee, and anyone can deliver a refund.

## Build on Grantis

Everything the app does goes through a public package, [`@grantis-stellar/sdk`](https://www.npmjs.com/package/@grantis-stellar/sdk). There's no account to open and no API key. The contract is open to everyone, so a studio you create from your code shows up in the app, and the other way round.

```bash
npm install @grantis-stellar/sdk
```

It needs Node.js 22 or a browser. `npm` may mention a security notice in `toml`, a package that Stellar's own SDK brings in. Grantis never uses it to read anything.

### Sell a pass

```js
import { createStudioClient } from "@grantis-stellar/sdk/studio"; // from version 0.2.0

const studio = createStudioClient({ signer }); // any Stellar wallet or key
await studio.saveStudio({ handle: "maya", title: "Maya's Studio" });
const { passId } = await studio.savePass({
  title: "Monthly pass", about: "Every evening class.", includes: ["Every evening class"],
  price: "10", days: 30, visits: 0, places: 20, minPeople: 0, joinBy: 0, startsAt: 0, shares: [],
});
await studio.approve(orderId); // everyone is paid and the pass starts
```

A `signer` is an address and a function that signs, so any wallet library fits. For a server or a script, `keypairSigner(secret)` makes one. `createTestWallet()` makes one that's already filled with test money, which is how every example here runs without any setup.

[`examples/first-studio.mjs`](./examples/first-studio.mjs) runs the whole thing, from opening a studio to letting someone in at the door.

### Gate a course, a community or a download

The pass is the gate. Your site does two things: make sure the visitor owns the wallet they claim, then ask the contract about it.

```js
const grantis = createStudioClient(); // reading needs no key and costs nothing

async function openLesson(wallet) {       // a wallet that has signed in to your site
  try {
    const { active } = await grantis.getAccess(passId, wallet);
    return active ? { status: 200, lesson } : { status: 403, error: "You need a pass for this." };
  } catch {
    return { status: 503, error: "We can't check right now. Try again in a moment." };
  }
}
```

[`examples/gate-a-course.mjs`](./examples/gate-a-course.mjs) is a complete small site that does this, sign-in included, with a buyer trying the door at each stage. Run it with `pnpm example:course`:

```text
Not signed in:          401 {"error":"Sign in first."}
Pretending to be Kemi:  401 {"error":"Sign in first."}
Kemi, no pass:          403 {"error":"You need a pass for this."}
Kemi, paid and waiting: 403 {"error":"You need a pass for this."}
Kemi, approved:         200 {"lesson":"Week 1: your first AI short","classLink":"https://meet.example/week-1"}
```

The fourth line is the whole idea: paid, and still not granted.

What to know before you build on it:

- **Use it for anything you can hand out from a server:** lessons, recordings, call links, files, a Discord or Telegram invite.
- **Check on your server,** every time. A check in the browser can be skipped by anyone who opens the developer tools.
- **Access ends by itself.** When the pass runs out, or the studio ends it, the next check says no.
- **It works for buyers from any chain.** `getAccess` takes a Stellar address or a `0x` one.
- **It says yes from the moment the studio does,** even if the class starts next week. That's handy for welcome material. If something should wait for the first day, compare the date yourself.
- **Leave visits at 0 for online courses.** Visits are counted at the door, not on your site.
- **"Can't check" isn't "no".** If the network doesn't answer, the SDK throws. Say so and let them try again.

A pass stops people without one. It can't stop someone with one from sharing their screen.

### Take payment from another chain

The buyer signs once in a wallet such as MetaMask. They need USDC on Base, Avalanche or Ethereum, and no ETH or AVAX.

```js
import { openPaid, paymentToSign, paySigned, prepareSignedPayment } from "@grantis-stellar/sdk/studio";

const pass = await createStudioClient().getPass(passId);
const payment = prepareSignedPayment({ chain: "base-sepolia", buyer: account, pass });
const signature = await ethereum.request({
  method: "eth_signTypedData_v4",
  params: [account, JSON.stringify(paymentToSign(payment))],
});

const sent = await paySigned(payment, signature); // our server sends it and pays the gas
if (sent.state === "refused") throw new Error(sent.why); // nothing was sent
const arrived = await openPaid("base-sepolia", sent.txHash); // ask again until it says "opened"
```

If the studio says no, the money goes back to `account`, on the same chain. Don't want to depend on our server? `sendSignedPayment` gives you the transaction to send yourself, and `preparePayment` is the ordinary way, where the buyer pays gas.

### Let people in at a door

```js
const phone = createEntryKey();                                         // once, on the buyer's phone
await buyer.savePerson({ entryKey: phone.publicKey });
const code = makeEntryCode(phone.secret, buyer.contractId, orderId);    // a new one every 20 seconds

await door.checkIn(code);                                               // from the studio's side
```

The contract checks the signature, so a turnstile, a kiosk or your own scanner app can use it as it is.

### The rest of the SDK

| You want to | Use |
|---|---|
| Show what a studio sells, or a whole dashboard | `findStudio`, `getPasses`, `loadStudio` |
| Show everything a person holds, across their wallets | `getPerson`, `loadBuyer` |
| Approve, decline, give a pass or end one | `approve`, `decline`, `give`, `cancel` |
| Run a team with limits | `saveMember`, `removeMember` |
| Cover part of someone's price | `sponsor`, `takeBackSponsorship` |
| Return overdue money | `refund`. Anyone can call it, so a small script could look after every studio |
| Pay your buyers' Stellar fees | `feeSponsor`. Use `grantisPaysFees()` or your own function |
| Check a signed receipt, even offline | `getSignedReceipt`, `verifyEscrowReceipt` |
| Have Stellar check it instead | `verifyReceiptOnStellar`, from version 0.2.1 |

Every write is tried out first. If the contract would refuse, you get an error with a code, a reason such as `SoldOut` and a sentence you can show someone, before a wallet opens. [The full reference](https://usegrantis.vercel.app/docs/studio-sdk).

| Import | For |
|---|---|
| `@grantis-stellar/sdk/studio` | Studios, passes, teams, IDs, the door, payments from every chain |
| `@grantis-stellar/sdk/escrow` | [Plain escrow](https://usegrantis.vercel.app/docs/quickstart): hold, approve, refund, and nothing else. Also names and receipts |
| `@grantis-stellar/sdk`, `/user`, `/merchant`, `/settlement` | The first version, before escrow. Kept so older code still works |

### HTTP API

Selling, approving, refunding and checking passes all talk to the contract directly, so none of them need our API. It does the two jobs a contract can't: pay other people's gas, and sign receipts.

```bash
API=https://br-raspy-firefly-bo6ef3rf-api.compute.c-11.us-east-2.aws.neon.tech

curl "$API/v1/escrow-receipts/order_9NQFZNRD"   # a signed receipt for an order
curl "$API/v1/gasless"                          # the wallets that pay gas, and the chains they cover
curl -X POST "$API/v1/gasless/refund" -H 'content-type: application/json' -d '{"order":"9EKCF83N"}'
```

[Every route](https://usegrantis.vercel.app/docs/api). To run your own, start `services/api` with the two `GAS_` variables [below](#environment-variables), and point `feeSponsor` at it.

### Things you could build

- **A bot for your community** that gives the members' role to wallets with a pass, and takes it back when the pass ends.
- **A plugin for a course site** such as WordPress or Moodle, using the check above.
- **A directory of classes.** Anyone can open a studio, so there's room for a list somebody curates.
- **A scholarship fund** that sponsors places across many studios, with every place it paid for on public record.
- **Certificates.** An approved order and its visits already show who was let in, and how often they came.
- **A refund helper** that watches for overdue orders everywhere and returns the money, so no buyer has to press anything.
- **An agent that buys classes.** An AI assistant with a wallet can ask for a place, and a person still decides.

None of these exist yet. All of them can be built with what's published today. If you start one, [open an issue](https://github.com/etvjay/Grantis/issues) and tell us what's missing.

## How it works

```mermaid
flowchart LR
  S[Buyer on Stellar] -->|USDC| G[GrantisStudio holds the payment]
  O[Buyer on Base, Avalanche or Ethereum] -->|USDC through Circle CCTP| G
  P[Sponsor] -.->|part of the price| G
  G -->|Yes, in one transaction| Y[Studio and instructors are paid, and the pass starts]
  G -->|No, 24 hours pass, or too few people join| N[Full refund to whoever paid, on their own chain]
  Y --> D[The door checks a fresh code from the buyer's phone]
  Y --> W[Your website asks if the pass is active]
```

**Payment and access are two separate facts.** Every order has both, and every screen shows both. "Held, no access" is a normal state, not an error.

**A yes changes both at once.** Ordinary escrow answers where the money goes. If who gets in lives somewhere else, the two can disagree: someone is charged but locked out, or let in after a refund. Here it's one transaction, so there's never a moment when they don't match.

**The deal can't change.** An order remembers the exact version of the pass it was bought under. If a studio edits the price while you're paying, your payment is refused or returned, never charged differently.

**It never guesses.** If the network can't be reached, the app says it can't check. It doesn't say "yes" or "no".

Here's a payment from another chain, when the studio says no:

```mermaid
sequenceDiagram
  participant B as Buyer's wallet on Base
  participant T as GrantisTill on Base
  participant C as Circle CCTP
  participant G as GrantisStudio on Stellar
  B->>T: Signs once. Our server sends it and pays the gas
  T->>C: Burns the USDC, naming the buyer and the pass
  C->>G: Mints it on Stellar. The order is now held
  Note over G: The studio says no
  G->>C: Burns it again, addressed to the buyer
  C->>B: The full amount, back in the same wallet
```

`GrantisTill` is a small contract that takes signed payments. It has no owner and never keeps any money. The studio contract believes the buyer's name only when it comes from the till on that chain, and those three addresses were fixed when it was created. That's why a refund can't go to our server, or to anyone pretending to be the buyer.

[How an order works](https://usegrantis.vercel.app/docs/how-it-works) and [the studio contract](https://usegrantis.vercel.app/docs/studio-contract) go deeper.

## Why Stellar

- **Many people paid in one step.** One approval pays up to six wallets, spends the sponsorship if there is one, and writes the pass. All of it happens, or none of it does.
- **Cheap enough for small classes.** An approval costs about a cent, so a 5 USDC workshop makes sense.
- **Someone else can pay the fee.** Stellar lets a second wallet cover a transaction's fee without becoming the payer. On Ethereum-style chains that usually takes a special kind of wallet.
- **It can check other people's signatures.** The contract verifies a code made on a phone, and a message signed by an Ethereum wallet, by itself. That's how entry codes and linked wallets work with no server in between.
- **Real USDC, connected to other chains.** Circle issues USDC on Stellar, and its CCTP moves it to and from Base, Avalanche and Ethereum without a wrapped version in the middle.

### What we used from Stellar's 2026

| New this year | What Grantis does with it | In the app? |
|---|---|---|
| **Circle CCTP on Stellar,** [since May](https://stellar.org/blog/foundation-news/circle-cctp-is-live-on-stellar) | Brings in payments from Base, Avalanche and Ethereum, and takes refunds back | Yes |
| **Varial,** the new name for Freighter | Connects and signs, for studios and buyers | Yes |
| **Quantum-resistant signatures in contracts,** [Protocol 30](https://stellar.org/protocol-upgrades), November | Every receipt is signed with ML-DSA-65. **Check on Stellar** has the network check it, through `GrantisPqAttestor`, and **Try a changed copy** shows it refusing a fake. [Try it on a real order](https://usegrantis.vercel.app/r/9NQFZNRD) | Yes, on every receipt. Payments and passes still use Stellar's ordinary signatures |
| **Zero-knowledge checks in contracts,** [Protocol 25](https://stellar.org/blog/developers/announcing-stellar-x-ray-protocol-25), January | `GrantisSponsoredSeatZk` lets someone prove they're on a scholarship list without saying who they are | An experiment |
| **Axelar** | Sent the first version's passes to Avalanche. We replaced it, because the payment and the pass could briefly disagree | No longer |

## Who you're trusting

| Who | With what | And if they misbehave |
|---|---|---|
| **The studio contract** | Holding the money and keeping to the rules | It has no owner and can't be changed or paused. [Its code](./contracts/stellar-studio) has 43 tests. It hasn't been audited |
| **The studio** | Judging fairly, and turning up | Before a yes, they can only take your time: the money comes back. After a yes, they've been paid, so choose who you buy from |
| **Circle** | USDC itself, and moving it between chains | The same as anywhere else you use USDC |
| **Our server** | Paying gas and signing receipts | It never holds your money and can't change where it goes. Without it, you pay your own gas |
| **Our website** | Showing you the truth | Every receipt links to an explorer that has nothing to do with us |
| **Privy** | Email sign-in, if you use it | Use your own wallet instead |

What can't happen, each with [a test in the contract](./contracts/stellar-studio/src/test.rs):

- A studio can't take the money without the pass starting.
- An order can't be approved after its deadline.
- A studio can't end a pass and keep the money.
- One buyer's refund can't use another buyer's money, or a sponsor's.
- We can't touch anything.

Payments, passes, names and linked wallets are public, like everything on these networks. [What other people can see](https://usegrantis.vercel.app/docs/privacy).

## Costs and limits

**Grantis takes nothing.** There's no fee in the contract, and no way to add one.

| | Cost in our tests | Who pays |
|---|---|---|
| Asking for a place, from Stellar | About 0.21 XLM | Grantis |
| Paying from another chain | That chain's gas | Grantis |
| | Up to a tiny fraction of the payment, if Circle charges for the transfer | The buyer |
| Approving | About 0.09 XLM | The studio |
| Checking a pass | Free | |

| Limit | |
|---|---|
| Time to answer | 24 hours. For a class with a minimum, 24 hours after the last day to join |
| Length of a pass | 1 to 90 days |
| How far ahead a class can be | 60 days |
| People with a cut of one pass | 5, and the studio |
| People on a team | 50 |
| Wallets on one ID | 20 |
| Coming early | Up to 12 hours before a class starts |
| Payments we cover | 30 actions a day per wallet on Stellar, 10 payments a day per wallet from other chains, and a daily total for everyone |

## How to run

You need **Node.js 22 or newer** and **[pnpm](https://pnpm.io/installation)**. Nothing else: no keys, no database, no `.env` file.

```bash
git clone https://github.com/etvjay/Grantis.git
cd Grantis
pnpm install && pnpm dev:demo
```

Open **http://localhost:5173**. It talks to the real contract on Stellar testnet, so the steps above work there too. The API runs on port 4000 with a local database file.

**A whole studio from the terminal.** It opens one, sells a pass, pays an instructor and lets the buyer in:

```bash
pnpm example:studio
```

**A course only approved students can open,** with a small website and a buyer who tries the door at each stage:

```bash
pnpm example:course
```

Each takes about half a minute and uses real testnet transactions.

**Check our on-chain claims yourself**, with no keys. It reads 50 facts from public networks:

```bash
node scripts/verify-live.mjs
```

### Run the tests

```bash
pnpm test:all                                                # TypeScript, plus a production build
(cd contracts/stellar-studio && cargo test)                  # the contract behind the app
(cd contracts/evm-till && forge test)                        # one-signature payments, with Foundry
```

That's 113 TypeScript tests, 43 for the studio contract and 8 for the till. GitHub runs these and the older contracts' tests on every pull request. The contract tests need [Rust](https://rustup.rs) and [Foundry](https://getfoundry.sh).

### Environment variables

All optional. Without them you get the public testnet setup. Web variables go in `apps/web/.env.local`. The others are read from the shell that starts the API. [`.env.example`](./.env.example) lists every one.

| Variable | What it changes | Without it |
|---|---|---|
| `VITE_PRIVY_APP_ID` | Turns on email sign-in, with an app ID from [Privy](https://www.privy.io) | No email option |
| `VITE_API_BASE_URL` | Which API the website uses | The one on your machine |
| `DATABASE_URL` | Stores API data in Postgres | A local SQLite file |
| `OPERATOR_API_TOKEN` | The password for operator-only API routes | Those routes refuse everyone. `pnpm dev:demo` opens them locally |
| `ATTESTATION_SEED_HEX` | Keeps the key your API signs receipts with the same after a restart | A new key each time. The website always checks receipts from our public API |
| `GAS_STELLAR_SECRET`, `GAS_EVM_KEY` | Wallets that pay gas for buyers, filled with XLM, and with ETH or AVAX | Buyers pay their own gas |

Never put a secret in a variable that starts with `VITE_`. Those end up in the browser.

## Verify it on Stellar testnet

**Contracts the app uses**

| Contract | What it does | ID |
|---|---|---|
| `GrantisStudio` | Everything: studios, passes, orders, teams, IDs and the door. No owner, and it can't be changed | [`CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ`](https://stellar.expert/explorer/testnet/contract/CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ) |
| `GrantisTill` | Lets a buyer on another chain pay with one signature and no gas. No owner either | [Base Sepolia](https://sepolia.basescan.org/address/0xBdadE92cDbE194E638Dfb9271603AaaA75C1aE0E), [Avalanche Fuji](https://testnet.snowtrace.io/address/0x98a14b0841AE24546b36E42F95242Ee2b92622d2), [Ethereum Sepolia](https://sepolia.etherscan.io/address/0x71E0B792C3b64C63cF10856aC14AFeFaDf2A831A) |
| `GrantisHandleRegistry` | Turns a name such as `@northstar` into a wallet | [`CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) |

**Real orders on the contract the app uses now.** We control every wallet in these.

| Order | Transactions | Receipt |
|---|---|---|
| Sold, approved and used at the door | [Paid](https://stellar.expert/explorer/testnet/tx/ea3e4e61668db2591247271ca3747fc60cfdacff8fa8dc105811f55f81de5869) · [Approved, 7 to the studio and 3 to its instructor](https://stellar.expert/explorer/testnet/tx/b3023b7ab8a9f7a8e778b462f207e90d4a3425ad45c54ec9995054217630cd5e) · [Let in](https://stellar.expert/explorer/testnet/tx/06bc30d90d25f07b8c64bcdaddd3ebbbc26297f393a678fd3f8c09dc9b13b6d1) | [Open](https://usegrantis.vercel.app/r/9NQFZNRD) |
| Approved by a helper with a daily limit, paying two instructors | [Paid](https://stellar.expert/explorer/testnet/tx/ff6089bfa5c851a2bef3c3d14d247c6b6d51c9a68dac4981f7d259ed55dd80f7) · [Approved](https://stellar.expert/explorer/testnet/tx/8841172e3eb025db2b43d5e0fe2514a54ca4a306c0b2e186642f7c393144ff80) | [Open](https://usegrantis.vercel.app/r/0GKVTB32) |
| Declined, with a sponsor covering half | [Paid](https://stellar.expert/explorer/testnet/tx/f04829da23aa292282412229634a712b3a4ce1f529d4ce4dc81fa915300ecb6c) · [Each side refunded](https://stellar.expert/explorer/testnet/tx/f6b039084f1bbd3366139e737ebf5f1e35961a48555e610b378f5affa31f4b2a) | [Open](https://usegrantis.vercel.app/r/B1KEYTPJ) |
| Paid from Base Sepolia with one signature and no gas | [Paid](https://sepolia.basescan.org/tx/0x5b0fd9d3b1ac8c01a54256b4f8a8546671bb6020b8e6e6f1243be9e939173c2b) · [Approved](https://stellar.expert/explorer/testnet/tx/c543c13f3272cedc8e54ec3cda2ee00902237931d4e06909eeb2a4b1201ec019) | [Open](https://usegrantis.vercel.app/r/85RAV97Z) |
| Paid from Avalanche Fuji with one signature and no gas | [Paid](https://testnet.snowtrace.io/tx/0xd4476dbc7766096b9f8b7c22fb57a35e05a7c8522501c35439cc8a0ceee7b053) · [Approved](https://stellar.expert/explorer/testnet/tx/acf569d4e23f58e4d0daafe92727ad1ff4368fed62cce30efa4f91a2c6d0dff1) | [Open](https://usegrantis.vercel.app/r/MAEABKXV) |
| Paid from Ethereum Sepolia with one signature and no gas | [Paid](https://sepolia.etherscan.io/tx/0x4827ff4d2191bb846112fbcb5de535c4160fb105e739833db0a7cc296956b177) · [Approved](https://stellar.expert/explorer/testnet/tx/da0bfddd1d200390aaae65b819bebebdf30f581fb4282fc69f482155bdd471ff) | [Open](https://usegrantis.vercel.app/r/VCGS1RK7) |
| From Base Sepolia with one signature, declined | [Held on Stellar](https://stellar.expert/explorer/testnet/tx/b5731e791c4bd0b4159c8b898bf7af1c832130232cc0639d8a98a775816bef48) · [Sent back to Base](https://stellar.expert/explorer/testnet/tx/cf84940607390c91589bec0ede8df0e62f5a9880163a517e76b959c45d2bb678) | [Open](https://usegrantis.vercel.app/r/9EKCF83N) |
| From Avalanche Fuji with one signature, declined | [Held on Stellar](https://stellar.expert/explorer/testnet/tx/68affea00a26fcd160a993e1bd9a4f03177412486089a91cc40b708dcd4b0b20) · [Sent back to Avalanche](https://stellar.expert/explorer/testnet/tx/410491b70b7964e946cdf9aa1e8394e70a5339c9ce965f7559a0fbc3493130ba) | [Open](https://usegrantis.vercel.app/r/8XX00809) |
| From Ethereum Sepolia with one signature, declined | [Held on Stellar](https://stellar.expert/explorer/testnet/tx/14870f0cdec8c4168d4618c21f42762b5b1aa3b3231b8770a3652d0b3a26eee8) · [Sent back to Ethereum](https://stellar.expert/explorer/testnet/tx/9c169c6309836f5bc14cc731e654c13d845cc7bfc7c7f19df2004f751cd1592a) | [Open](https://usegrantis.vercel.app/r/XAPK24XP) |

<details>
<summary><b>Ten more orders, on the contract before this one,</b> with both halves of each payment from Base, Ethereum and Avalanche</summary>

These ran on [an earlier version of the same contract](https://stellar.expert/explorer/testnet/contract/CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO), from before one-signature payments. Their receipts still work.

| Order | Transactions | Receipt |
|---|---|---|
| Sold, approved and used at the door | [Paid](https://stellar.expert/explorer/testnet/tx/df83520039ae89ba192043cdec40eec23fc5224d21551526dee83e711caa38e2) · [Approved, 7 to the studio and 3 to its instructor](https://stellar.expert/explorer/testnet/tx/0cee746b1a54cd67f79d796951ae9f64900ff2bbcc821011dd75e35c28a88cda) · [Let in](https://stellar.expert/explorer/testnet/tx/5d8f706c8bad157ba61cb29a01e933c16acd5b17dc57e9b6498d533e269a8026) | [Open](https://usegrantis.vercel.app/r/NCYWFGDS) |
| Approved by a helper with a daily limit | [Paid](https://stellar.expert/explorer/testnet/tx/0d5d80c19d6ae305fc69a068d83c051ee98395a15950fc1b51db4cc673a0cadf) · [Approved](https://stellar.expert/explorer/testnet/tx/83f88011bd7199c037cf8c467921108affef17f66c3daf148d139204921204b1) | [Open](https://usegrantis.vercel.app/r/T0BB4CD9) |
| Declined | [Paid](https://stellar.expert/explorer/testnet/tx/75318b7087c4c4451ba6bf2ad847843f8738e931e5aefd1a191a56d09727df59) · [Refunded](https://stellar.expert/explorer/testnet/tx/ac8006bdec5aae3e74f2b0d9d39e6286cc5e245edcf385dbaf448701b00e64b8) | [Open](https://usegrantis.vercel.app/r/P3HQAF74) |
| Declined, with a sponsor covering half | [Paid](https://stellar.expert/explorer/testnet/tx/0d2702ea0f21f2515230a854f474f61d0ec8b4cd559b4cfbf5e68f49195794ea) · [Each side refunded](https://stellar.expert/explorer/testnet/tx/d688099ec8ea27d9599e666b13cc6786b2c6e48c520cc8e59c68d8c18684bf19) | [Open](https://usegrantis.vercel.app/r/W84VA4K9) |
| Paid from Base, approved | [Paid on Base](https://sepolia.basescan.org/tx/0xeacaf6457a93879223357eea0723f2f3acb9c7923303b2fc7bd02ee20c5292c3) · [Held on Stellar](https://stellar.expert/explorer/testnet/tx/ee43fc35a87ab6674b4d9c64127a6fe72eb022f17c18e8d27f5278d1c6c7e480) · [Approved](https://stellar.expert/explorer/testnet/tx/f55e4a3e60b2adff2d003746855e87b4477f40515765dcb1a9ad72e65a989b3d) | [Open](https://usegrantis.vercel.app/r/8MFCFMG4) |
| Paid from Base, declined | [Paid on Base](https://sepolia.basescan.org/tx/0xf52e80a5189e782fd49e837439fa802bb20244b15b5ba7bb10da51164cba99d8) · [Sent back from Stellar](https://stellar.expert/explorer/testnet/tx/0fece4cc9a9329a0dd536fc4d1a198059976db4062c981565366304eb3a46f2a) · [Back on Base](https://sepolia.basescan.org/tx/0xc79bde457491d24b641e2d877dabfcaa7b4b003a5d19c9bcfa1509e3495d6db5) | [Open](https://usegrantis.vercel.app/r/P0ZB3BME) |
| Paid from Ethereum, approved | [Paid on Ethereum](https://sepolia.etherscan.io/tx/0x4630df17fa0bf76adf6e1e5822046b69dab678fd5b0bbb8e80aa0a030ab6cbe5) · [Held on Stellar](https://stellar.expert/explorer/testnet/tx/1a20570de7215d3bbbaaeb14be40cca5ae29199fbd0cc0b368993254058c00fc) · [Approved](https://stellar.expert/explorer/testnet/tx/d999fd102b5836dc18335bbe8ce939896853595a4c9a1a47da79fe8904dac7bc) | [Open](https://usegrantis.vercel.app/r/DQJFVJ1Z) |
| Paid from Ethereum, declined | [Paid on Ethereum](https://sepolia.etherscan.io/tx/0xdc25329ce909f15c7d1512a71ff54151d2631d2c32188a797fc10be0c3d7c30e) · [Sent back from Stellar](https://stellar.expert/explorer/testnet/tx/8d24dd6a497542077e411697d106ab38c8ee54eabb7c3feec8e781521dd5f7a8) · [Back on Ethereum](https://sepolia.etherscan.io/tx/0x9e0f51a2f2001e229f4149b01d610b481160e7becdaa4814c4ac5ec00a0fed09) | [Open](https://usegrantis.vercel.app/r/8Q0RGMPC) |
| Paid from Avalanche, approved | [Paid on Avalanche](https://testnet.snowtrace.io/tx/0x87113871f014ad7b4952f088e5c13cb57a0bc48e9d451fa9fca4d169218b8127) · [Held on Stellar](https://stellar.expert/explorer/testnet/tx/5aeaaa5c94d2c6716e252063794616b79793ce3c18f729c787704eacbb7297dd) · [Approved](https://stellar.expert/explorer/testnet/tx/60c3d1602bf87e38571b251b1bc98eea2e5b9e9216e6a679fe807ebba1efbb0a) | [Open](https://usegrantis.vercel.app/r/3F68EXDQ) |
| Paid from Avalanche, declined | [Paid on Avalanche](https://testnet.snowtrace.io/tx/0xd492b3f96579afe1038dee0a223d8069193a01a8bdb06f3310d16a66c7646120) · [Sent back from Stellar](https://stellar.expert/explorer/testnet/tx/2f02200ba95e926d9d18a13b0ec4e30acac5b98207f11149db074d90a23fc856) · [Back on Avalanche](https://testnet.snowtrace.io/tx/0xb7477fae68dcc022da16ceaec199716c740a238d2b6b621de474c55a8a3b18b6) | [Open](https://usegrantis.vercel.app/r/6M7182AH) |

</details>

The plain escrow contracts came first and still work on their own: [`GrantisEscrowRouter`](https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6) and [`GrantisCrossChainEscrow`](https://stellar.expert/explorer/testnet/contract/CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV). `GrantisPqAttestor` checks the signatures on receipts: [`CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB`](https://stellar.expert/explorer/testnet/contract/CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB). Experiments and earlier versions have [their own list](https://usegrantis.vercel.app/docs/addresses#everything-else).

## What we built during the hackathon

Submissions opened on December 14, 2026. This repository starts on December 25, and our first contract went onto testnet the evening before. The commit history and the contracts' creation dates on the explorer show the same.

| When | What |
|---|---|
| Dec 24–26 | First version: pay USDC from Avalanche, Base or Ethereum, settle on Stellar through Circle CCTP, and issue the pass on Avalanche through Axelar. The API, the worker and the name registry |
| Dec 25–27 | Experiments on testnet: split seats, spending limits, a zero-knowledge eligibility proof, and a quantum-resistant signature checked by a Stellar contract |
| Dec 28–30 | `GrantisEscrowRouter`, which holds the money until the studio answers, with its checkout, receipts and approval queue. First npm packages |
| Dec 31 | `GrantisCrossChainEscrow`, so payments from other chains are held and refunded too. Signed receipts, browser test wallets, the escrow SDK, new docs and a new landing page |
| Jan 1 | `GrantisStudio`, one contract that any studio can use. It brings the earlier experiments together: split payments, limits for helpers, classes that need enough people and sponsored places. Studio and buyer dashboards, buyer IDs, entry codes, the door scanner and the studio SDK |
| Jan 1 | No gas for buyers: a server that pays Stellar fees and delivers refunds to other chains. Then `GrantisTill` on three chains, so a payment from another chain takes one signature, and a new version of `GrantisStudio` that knows who signed |

**What we didn't build:** Circle's CCTP contracts and USDC, Axelar, the Stellar and Soroban SDKs, Privy's email sign-in, the cryptography libraries (`@noble`, Circom and snarkjs), and the open-source packages listed in each `package.json`.

## What's unfinished, test-only or mocked

**Made up**
- Everyone and everything in [the sample studio](https://usegrantis.vercel.app/app/sample/studio) is invented and lives only in your browser. The page says so.

**Simplified because it's a test network**
- Test wallets keep their key in the browser. That's only acceptable for test money.
- Our server opens payments from other chains and delivers refunds to them. If it's down, or a Stellar refund is overdue, the web page sends that transaction itself from a throwaway test wallet.

**Unfinished**
- No security audit, and no main network.
- Grantis pays buyers' network fees on every chain, and the gas to deliver refunds, from a wallet with a daily limit. When it runs out, buyers can pay their own.
- The studio contract was replaced on January 1 so buyers could pay with one signature. Older orders keep working, but studios opened before then have to be opened again.
- The 24-hour refund is covered by contract tests. We haven't waited out a real 24 hours on testnet.
- A buyer can't cancel while the studio is deciding.
- An order shows a name and a history, not answers to questions. There's no application form yet.
- Nobody gets an email or a notification when an order arrives or is answered.
- Records that nobody has used for 45 days are archived by Stellar. Nothing is lost, but lists in the app leave them out until someone uses them.
- Email sign-in is new, and has had the least testing.
- Payments, passes, names and linked wallets are public, like everything on these networks.

**Experiments the app doesn't use**
- Proving you're on a list with a zero-knowledge proof. It has [a real transaction](https://usegrantis.vercel.app/docs/experiments).
- Private memberships, in `services/api/src/privateCredential.ts`, are tested but not connected to anything.

## What's next

Not promises, and in the order we think matters:

1. **A security audit,** and then the main network. Nothing else matters for real money until that's done.
2. **Messages.** An email or a notification when someone asks for a place, and when they get an answer. With 24 hours to reply, this is the first thing a real studio would miss.
3. **Questions before the yes.** Let a studio ask two or three things, and show the answers next to the order, without putting them on a public network.
4. **More time when it's needed.** Let a studio choose how long it has to answer, and let a buyer cancel while they wait.
5. **Courses without code.** A ready-made page that shows lessons and call links to people with a pass, for hosts who don't have a website.
6. **Memberships that renew.** Today a member buys again. They could agree once to a monthly amount.
7. **Private memberships.** We've built and tested a kind that keeps your wallet off a public list. It isn't connected to the app yet.

## Questions

**Do my students need crypto?** They need USDC, in a wallet on Stellar, Base, Avalanche or Ethereum. Grantis doesn't take cards. If most of your students pay by card, keep your card checkout and add Grantis next to it.

**Do I need to know anything about Stellar?** No. Sign in with an email and you have a wallet. [What's different](#new-to-stellar).

**What if I forget to answer?** After 24 hours the money can only go back. That's on purpose, so a buyer is never stuck waiting for you. They'd have to ask again.

**Can I change a pass after people have bought it?** Yes. Everyone who's already paid keeps the version they paid for.

**Can someone resell or share their pass?** A pass is a line in the contract, not a token, so it can't be sold or sent. At a door, only the holder's own phone can make the code. Online, a visitor has to sign with the wallet. Nothing stops a person from sharing their screen.

**What if a student wants their money back after I've said yes?** That's your decision, as it is today. Ending a pass pays them back in full, from your wallet. There are no chargebacks.

**What if Grantis disappears?** The contract stays on Stellar and nobody can switch it off. Anyone can run [this website](#how-to-run) or use the SDK to approve, refund and check passes. Buyers would pay their own gas.

**Is a pass an NFT? Is there a Grantis token?** No, and no.

**Can I use it for something that isn't a class?** Yes. If there's a price and someone has to say yes, it fits: a table at a dinner, a residency, a place on a trip, a waiting list for a small product.

**Is this live with real money?** No. Everything is on test networks, and it hasn't been audited.

## What's in this repository

| Folder | What it holds |
|---|---|
| `contracts/stellar-studio` | The contract behind the app, in Rust |
| `contracts/evm-till` | Takes a signed payment on Base, Avalanche or Ethereum, in Solidity |
| `contracts/stellar-escrow-router`, `contracts/stellar-crosschain-escrow` | Plain escrow |
| `contracts/stellar-handle-registry` | Names |
| `contracts/*` | Experiments, and the Solidity pass from the first version |
| `packages/sdk` | The TypeScript SDK. Studios are in `src/studio`, plain escrow in `src/escrow` |
| `packages/protocol` | Shared formats, and the receipt signatures |
| `apps/web` | The website, app and docs |
| `services/api`, `services/workers` | The API that signs receipts, and the worker behind the first version |
| `examples` | A whole studio, a course only approved students can open, and a plain escrow order, in one script each |
| `docs` | Notes and transaction records from along the way |


## Found a problem, or building something?

[Open an issue](https://github.com/etvjay/Grantis/issues). If it could put someone's money at risk, say only that you've found a security problem and ask for a private way to share it.

## License

[MIT](./LICENSE). The zero-knowledge experiment in `circuits/` uses circomlib and snarkjs, which are under GPL-3.0. Nothing in the app, the API or the npm packages uses them.
