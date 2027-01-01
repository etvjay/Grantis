// A whole studio in one script: open it, sell a pass, pay an instructor and let the buyer in.
// Every wallet is made here, holds test money only, and is gone when the script ends.
import {
  createEntryKey,
  createStudioClient,
  createTestWallet,
  makeEntryCode,
  orderCode,
  usdcText,
} from "@grantis-stellar/sdk/studio";

const [owner, ada, maya] = await Promise.all([createTestWallet("0"), createTestWallet("0"), createTestWallet("20")]);
const studio = createStudioClient({ signer: owner });
const buyer = createStudioClient({ signer: maya });

const handle = `demo-${Date.now()}`;
await studio.saveStudio({ handle, title: "Demo Studio", about: "Evening classes." });
await studio.saveMember({ wallet: ada.address, name: "Ada", role: "Instructor", checksIn: true });
const { passId } = await studio.savePass({
  title: "Monthly pass",
  about: "Every evening class for a month.",
  includes: ["Every evening class", "Materials"],
  price: "10",
  days: 30,
  visits: 0, // as often as they like
  places: 20,
  minPeople: 0,
  joinBy: 0,
  startsAt: 0,
  shares: [{ to: ada.address, percent: 30 }],
});
console.log(`Studio:          https://usegrantis.vercel.app/@${handle}`);

const pass = await buyer.getPass(passId);
const { orderId } = await buyer.buy({ passId, version: pass.version });
console.log("After paying:   ", (await buyer.getOrder(orderId)).status, await buyer.getAccess(passId, maya.address));

await studio.approve(orderId);
const order = await buyer.getOrder(orderId);
console.log("After a yes:    ", order.status, await buyer.getAccess(passId, maya.address));
console.log("Ada was paid:   ", usdcText(order.cuts[0].amount), "USDC");

// Maya's phone makes a code, and Ada scans it at the door.
const phone = createEntryKey();
await buyer.savePerson({ entryKey: phone.publicKey });
const code = makeEntryCode(phone.secret, buyer.contractId, orderId);
const { visited } = await createStudioClient({ signer: ada }).checkIn(code);
console.log("At the door:    ", `visit number ${visited}`);
console.log(`Receipt:         https://usegrantis.vercel.app/r/${orderCode(orderId)}`);
