---
title: Networks and addresses
summary: Every contract Grantis uses, on which network, and what each one is for.
---
All of these are test networks. There is no Grantis contract on any main network. Addresses checked on January 1, 2027.

## Stellar testnet

| Setting | Value |
|---|---|
| Network passphrase | `Test SDF Network ; September 2015` |
| RPC | `https://soroban-testnet.stellar.org` |
| Explorer | [stellar.expert](https://stellar.expert/explorer/testnet) |
| Free test XLM | [Stellar's Friendbot](https://developers.stellar.org/docs/learn/fundamentals/networks#friendbot) |

### Studios

| Contract | What it does | Address |
|---|---|---|
| [GrantisStudio](/docs/studio-contract) | Everything in the app: studios, passes, orders, teams, IDs and the door | [`CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ`](https://stellar.expert/explorer/testnet/contract/CD4NF6ZQKFMKNKZLTM5Z3GVOWRTPSTDIWIV3N2ZOWUJK55SJVIOP4DNQ) |
| GrantisStudio, earlier | Orders made before one-signature payments. Nothing new is sold on it | [`CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO`](https://stellar.expert/explorer/testnet/contract/CD2DWMOJE7TRJZ6UUEIUX4O425H7EHUBL7QMBEVDJTMOAOXB65WT3FFO) |
| GrantisTill on Base Sepolia | Takes a payment its buyer signed | [`0xBdadE92cDbE194E638Dfb9271603AaaA75C1aE0E`](https://sepolia.basescan.org/address/0xBdadE92cDbE194E638Dfb9271603AaaA75C1aE0E) |
| GrantisTill on Avalanche Fuji | Takes a payment its buyer signed | [`0x98a14b0841AE24546b36E42F95242Ee2b92622d2`](https://testnet.snowtrace.io/address/0x98a14b0841AE24546b36E42F95242Ee2b92622d2) |
| GrantisTill on Ethereum Sepolia | Takes a payment its buyer signed | [`0x71E0B792C3b64C63cF10856aC14AFeFaDf2A831A`](https://sepolia.etherscan.io/address/0x71E0B792C3b64C63cF10856aC14AFeFaDf2A831A) |

### Receipts

| Contract | What it does | Address |
|---|---|---|
| [GrantisPqAttestor](/docs/signed-receipts#have-stellar-check-it) | Checks a receipt's two signatures on Stellar, one of them quantum-resistant | [`CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB`](https://stellar.expert/explorer/testnet/contract/CAEPHGAX3BFX37TU4YHUEXAXBDF5MKVPU72SYWEDJJNHDPHXRFQNV5XB) |

### Plain escrow

| Contract | Holds payments from | Address |
|---|---|---|
| [GrantisEscrowRouter](/docs/escrow-contract) | Stellar wallets | [`CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6`](https://stellar.expert/explorer/testnet/contract/CBYOGABKOR7V7WRWGMGW2K5LETW2YAIXLVMDR75JZYTIH3LT355MFYI6) |
| [GrantisCrossChainEscrow](/docs/cross-chain-contract) | Other chains | [`CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV`](https://stellar.expert/explorer/testnet/contract/CBQ6PR75SH4SOY3U3GCS5PCAKEWZMSAPLLUAS3W2GOINJQWEKLNIOWDV) |

### Names

| Contract | What it does | Address |
|---|---|---|
| [GrantisHandleRegistry](/docs/names) | Turns a name such as `@maya` into a wallet | [`CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`](https://stellar.expert/explorer/testnet/contract/CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ) |

### Our wallets

| Wallet | Address |
|---|---|
| [@northstar](/@northstar), our example studio | `GATXGA55JXHZDNQKHJAS4RVKNYPASJWNE4UIWIFFK7YBIK6HFNWEBB3O` |
| The studio in the plain escrow examples | `GDSDPL5YMTERBMFQIPU5RO77N3A4TYAKUSW75WX4GVUXHQ4TZEKHRHMW` |
| The operator of GrantisEscrowRouter | `GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR` |

### USDC

The name "USDC" isn't enough to know a token is real. The issuer has to match too.

| | Value |
|---|---|
| Issuer | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| Token contract | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

## Chains buyers can pay from

| Chain | Chain ID | Circle's number | USDC |
|---|---|---|---|
| Avalanche Fuji | 43113 | 1 | [`0x5425890298aed601595a70AB815c96711a31Bc65`](https://testnet.snowtrace.io/address/0x5425890298aed601595a70AB815c96711a31Bc65) |
| Base Sepolia | 84532 | 6 | [`0x036CbD53842c5426634e7929541eC2318f3dCF7e`](https://sepolia.basescan.org/address/0x036CbD53842c5426634e7929541eC2318f3dCF7e) |
| Ethereum Sepolia | 11155111 | 0 | [`0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238`](https://sepolia.etherscan.io/address/0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238) |

Test USDC for all three comes from [Circle's faucet](https://faucet.circle.com).

## Circle's contracts

These belong to Circle, not to us. [Circle publishes them](https://developers.circle.com/cctp/references/contract-addresses).

| Contract | Where | Address |
|---|---|---|
| TokenMessengerV2 | All three chains above | `0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA` |
| MessageTransmitterV2 | All three chains above | `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275` |
| TokenMessengerMinter | Stellar testnet | `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` |
| MessageTransmitter | Stellar testnet | `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY` |

## Everything else

Contracts from [the experiments](/docs/experiments) and earlier versions. The app doesn't use them.

| Contract | Network | Address |
|---|---|---|
| GrantisMultiChainRouter | Stellar testnet | `CCRFM5ENUV5EB4G6JYHRUTZHCGF4T5T5QOJIPCA3KM3L3HBFNROYKNIO` |
| GrantisSponsoredSeatZk | Stellar testnet | `CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG` |
| GrantisSponsoredSeat | Stellar testnet | `CDUGUE2KBMY55656WJOT4RFEH3ZCSWQI3YNNDI4J7NUMQZBNILM3P4QO` |
| GrantisSponsoredCohort | Stellar testnet | `CCJOVJ2NRUHDYDNKLCQGCRXKSJW4UIM2XYEXZ2P7GU4JTVHU7XC6BYTY` |
| GrantisPayoutPolicy | Stellar testnet | `CAVA4KKDZ4BKYCX55NH7IG32OQHFOPU5UMNGDPY4RP6HZMGMDL25HUUQ` |
| GrantisWorkshopEscrow | Stellar testnet | `CCUCYINDTIPGBZGIBVFYL7ZK24DDXMYERENOPYPQHI3CGFHVPGERUVBG` |
| PaidGrantedRouter | Stellar testnet | `CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD` |
| PaidGrantedPass | Avalanche Fuji | `0x9Cae918A2325121C141df0dA2C698f49Ce4C16B5` |
| PaidGrantedPass, single chain | Avalanche Fuji | `0x580347826406e936213645e79E71434EF7C0593e` |
| PaidGrantedPass | Base Sepolia | `0xaeeE2dDB5C01538230D6ef359EC9cF56Bd473BCc` |
| PaidGrantedPass | Ethereum Sepolia | `0x8A8bB605e14128E7c5Ad3DBb4877874444f602a4` |

Two first prototypes are still on the networks but nothing uses them: `CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD` on Stellar and `0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389` on Fuji.
