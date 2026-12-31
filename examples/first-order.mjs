import { createEscrowClient, createTestWallet } from "@grantis-stellar/sdk/escrow";

// Two brand-new test wallets. The buyer starts with 20 test USDC, the studio with none.
const buyer = await createTestWallet("20");
const studio = await createTestWallet("0");

// The buyer pays 10 USDC into escrow. Nobody has it yet, and nobody is let in yet.
const shop = createEscrowClient({ signer: buyer });
const { orderKey, receiptId } = await shop.pay({ studio: studio.address, amount: "10" });
console.log("After paying: ", (await shop.getOrder(orderKey)).status, await shop.getPass(buyer.address));

// The studio says yes. One transaction pays it and starts the buyer's 30-day pass.
const desk = createEscrowClient({ signer: studio });
await desk.approve(orderKey);
console.log("After approval:", (await shop.getOrder(orderKey)).status, await shop.getPass(buyer.address));

console.log(`Receipt: https://usegrantis.vercel.app/r/${receiptId}`);
