---
title: Claim a name
summary: Swap a long wallet address for a checkout link people can remember.
time: ~1 min
---
## In short

A name such as `@maya` points to your wallet. Your checkout becomes `usegrantis.vercel.app/@maya`, and anyone who opens it pays you.

## Claim yours

1. Open [your orders](/app) and connect a Stellar wallet, or let the page make you a test one.
2. Under **Claim a name for a shorter link**, type the name you want.
3. Choose **Claim** and sign. **Copy checkout link** now gives you the short one.

Names are 2 to 32 letters, numbers, dashes or underscores. The first wallet to claim one keeps it.

> [!WARNING]
> Anyone can claim any free name, including yours. A name proves who gets paid, not who someone is. Before you pay a studio you don't know, check the wallet address on its checkout.

## In code

```ts
import { createNamesClient, createTestWallet } from "@grantis-stellar/sdk/escrow";

const maya = await createTestWallet("0");
const names = createNamesClient({ signer: maya });

await names.claim(`maya-${Date.now()}`);
const studio = await createNamesClient().resolve("studio"); // { name, owner, payTo, updatedAt }, or null
```

To be paid somewhere else, call `update(name, payTo)`. Only the wallet that owns the name can. The wallet it points to is also the one that approves orders.

## Good to know

- Names live in the [GrantisHandleRegistry contract](/docs/addresses#everything-else) on Stellar. Nobody can take yours back, including us.
- `@studio` is ours, and this site sets where it pays.
- There's no way to look up a name from a wallet. This browser remembers yours. On another device, enter it again and it's recognised.
