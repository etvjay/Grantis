---
title: Studio IDs and names
summary: What an @name is, who can have one, and what it does and doesn't prove.
time: ~1 min
---
## In short

A name such as `@maya` points to a wallet. A studio's name is its ID and its link: `usegrantis.vercel.app/@northstar`. A buyer's name is what studios see instead of a long address.

One wallet can use the same name for both.

## Get one

- **For a studio**, it's part of [opening one](/docs/sell-a-place#open-your-studio).
- **For yourself**, it's part of [your ID](/docs/your-id), and it's optional.

Names are 2 to 32 small letters, numbers, dashes or underscores, and start with a letter or a number. The first wallet to claim one keeps it. Nobody can take it back, including us.

> [!WARNING]
> A name proves which wallet you're dealing with, not who someone is. Anyone can claim a free name, including one that looks like yours. If you don't know a studio, check its wallet address with them before you pay.

## In code

```ts
import { createNamesClient, createTestWallet } from "@grantis-stellar/sdk/escrow";

const maya = await createTestWallet("0");
const names = createNamesClient({ signer: maya });

await names.claim(`maya-${Date.now()}`);
const studio = await createNamesClient().resolve("northstar"); // { name, owner, payTo, updatedAt }, or null
```

`saveStudio` and `savePerson` in [the studio SDK](/docs/studio-sdk) claim the name for you if it's free.

## Good to know

- Names live in the [GrantisHandleRegistry contract](/docs/addresses#names) on Stellar, which is older than the studio contract.
- A name can exist without a studio. `@studio` and `@pilot` are ours from earlier versions, and neither has opened one.
