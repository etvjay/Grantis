---
title: Try both sides in your browser
summary: Be the studio in one wallet and the buyer in another, and watch one order go through. Works on a phone.
time: ~1 min
---
## With nothing installed

This works on a phone too. The page makes two test wallets for you, and fills them with test money.

1. Open [the app](/app) and choose **Make me a test wallet**. You're now a studio.
2. Choose **Pay it as a test buyer**. That's your second wallet, on your own checkout.
3. Choose **Pay 10 USDC**. You land on the receipt. It says the payment is held, and that there's no pass yet. Those are two separate facts, and the page keeps them apart on purpose.
4. Choose **Answer it as the studio**, then **Approve** or **Decline**.

Open **My passes** to see the buyer's side. You can switch between the two wallets in the wallet menu at the top.

> [!NOTE]
> Test wallets live in your browser, so clearing its data deletes them. They can only hold test money.

## With your own wallet

You need a computer with Chrome, Brave, Edge or Firefox, and the [Varial extension](https://varialwallet.com), which used to be called Freighter. Add two accounts to it and set the network to **Test Net**. They can be empty.

1. With your first account, open [your orders](/app) and connect the Stellar wallet. If the page offers to set it up, say yes.
2. Choose **Copy checkout link**.
3. Switch the extension to your second account, open the link, and pay.
4. Switch back to the first account and answer the order.

The buyer and the studio must be different accounts. The checkout stops you if they're the same.

## Pay from another chain instead

On the checkout, choose Base Sepolia, Avalanche Fuji or Ethereum Sepolia under **Pay with**. You'll need an EVM wallet such as MetaMask, about 10.01 test USDC from [Circle's faucet](https://faucet.circle.com), and a little of that chain's test coin for its network fee.

Decline that order, and the receipt offers to put the money back in the same wallet, on the same chain.

## Only looking?

Press the buttons on [some sample orders](/app/sample). They work in any browser, with no wallet and no money.

Two real orders have already been through all of this, and you can open them without a wallet: [an approved one](/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e) and [a declined one](/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6). A third was [paid from Base and refunded there](/r/xesc_af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a).
