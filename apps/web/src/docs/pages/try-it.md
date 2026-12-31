---
title: Try both sides in your browser
summary: Be the studio in one wallet and the buyer in another, and watch one order go through.
time: ~5 min
---
## Before you start

- A computer with Chrome, Brave, Edge or Firefox.
- The [Varial wallet extension](https://varialwallet.com). It used to be called Freighter.
- Two accounts in it. In the extension, open the account list and choose to add another one.
- The network set to **Test Net** in the extension.

The accounts can be empty. The site gives them test money when they need it.

## 1. Be the studio

1. Switch the extension to your first account.
2. Open [your orders](/app) and connect the Stellar wallet. Any wallet can be a studio.
3. If it offers to set the wallet up, say yes. That lets it receive USDC.
4. Choose **Copy checkout link**.

## 2. Be the buyer

1. Switch the extension to your second account.
2. Open the link you copied, and connect. The page shows which studio you're paying.
3. If the wallet has less than 10 test USDC, choose **Get test USDC**.
4. Choose **Pay 10 USDC** and approve it in the wallet.

You land on the receipt. It says the payment is held, and that there's no pass yet. Those are two separate facts, and the page keeps them apart on purpose.

## 3. Answer it

1. Switch back to your first account and return to [your orders](/app).
2. Your order is waiting. Choose **Approve** or **Decline**.
3. Look at the receipt again. It updates by itself, and so does **My passes** for the second account.

> [!NOTE]
> The buyer and the studio must be different accounts. The checkout stops you if they're the same.

## Pay from another chain instead

In step 2, choose Base Sepolia, Avalanche Fuji or Ethereum Sepolia under **Pay with**. You'll need an EVM wallet such as MetaMask, about 10.01 test USDC from [Circle's faucet](https://faucet.circle.com), and a little of that chain's test coin for its network fee.

Decline that order, and the receipt offers to put the money back in the same wallet, on the same chain.

## Nothing to install?

Press the buttons on [some sample orders](/app/sample). They work in any browser, with no wallet and no money.

Two orders have already been through all of this, and you can open them without a wallet: [an approved one](/r/esc_0f23d842ada7312fc1c0d7fe1826eae11ba3685526658c068a97851ae292ff3e) and [a declined one](/r/esc_de556577c355182427eb2cbd71456e4f8af8d4abbd345405e6f769fc578387f6). A third was [paid from Base and refunded there](/r/xesc_af91776853bb2d1c820a85729f9aec4b23866942c2d116f4820942d2dede612a).
