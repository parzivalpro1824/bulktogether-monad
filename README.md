# BulkTogether — testnet prototype

**Try the public presentation demo:** https://parzivalpro1824.github.io/bulktogether-monad/

**Watch the 20-second demo video:** https://parzivalpro1824.github.io/bulktogether-monad/BulkTogether-20s-launch-demo.mp4

The public site's interactive demo uses simulated coins. Monad Testnet payments require MetaMask, free test MON, and a deployed contract.

People join a fixed-price group purchase. If every slot fills before the deadline, the fixed supplier can withdraw the funds. If the deadline arrives before the target fills, each buyer can claim their own contribution back.

## What works now

The website opens in an **interactive presentation demo** every time it loads. Anyone can join an example group, see the seller collect when its target is reached, and claim an example refund when another group misses its deadline. Visitors can also create a group, add example buyers, end its deadline, and test either outcome. A demo wallet shows coins available and held. These buttons use simulated coins and need no wallet or network. The demo resets on reload or with **Reset the presentation**.

The **Use free test coins** screen explains MetaMask, the Monad faucet, and wallet approval in plain language. It can deploy the contract, create groups, join them, release the payment to the seller, and claim refunds on Monad Testnet after a MetaMask wallet is connected. A wallet must approve each transaction. No contract has yet been deployed on Monad Testnet, so that screen has no live offers yet. The app does not create a wallet or handle a recovery phrase.

The Solidity contract implements multiple campaigns, fixed supplier and terms, exact payment, one unit per address, target completion, supplier withdrawal, and individual refunds. It uses OpenZeppelin's reentrancy protection and emits public events. One person may control multiple addresses. All amounts are native MON; no rupees or stablecoins are integrated.

This is an unaudited testnet prototype. The supplier can withdraw once the target is reached, before shipping; the contract does not verify goods, delivery, supplier identity, a real discount, or resolve disputes. Buyer funds remain locked until success or deadline; users pay network fees for transactions and refunds. Only put public information in the title.

## Run locally on Windows

Install Node.js, open PowerShell here, and run:

```powershell
npm.cmd install
npm.cmd run build
npm.cmd test
npm.cmd run demo
```

The demo uses a temporary local blockchain, local test accounts, and pretend MON. It does not reach Monad Testnet. It runs both the funded supplier-withdrawal flow and the failed-campaign refund flow. Test cases exercise fixed terms, price and one-join restrictions, supplier-only payouts, full campaigns, deadline, and refund ownership/duplication.

## Web app and MetaMask deployment

The `web/` app uses MetaMask directly. Alchemy and Para accounts are not required for this path. Install MetaMask in your browser, create or import a wallet **inside MetaMask** (never paste a secret into this project), and fund its public address with test MON at https://faucet.monad.xyz. The app requests Monad Testnet, chain ID 10143, through MetaMask. The network RPC is https://testnet-rpc.monad.xyz; its explorer is https://testnet.monadscan.com.

Run the web app locally:

```powershell
cd web
npm.cmd install
npm.cmd run dev
```

Open the printed local URL and click **Start the 60-second demo**. For live testnet actions, use a browser with MetaMask, get free test MON from the faucet, click **Monad Testnet setup**, then **Connect MetaMask**. The organizer can open **For organizers: set up the shared rules**, click **Publish rules with MetaMask**, and approve in MetaMask. The app estimates deployment gas against Monad Testnet, adds a 10% buffer, waits for the receipt, and saves the contract address in this browser's local storage. Check the address on the testnet explorer before creating an offer. This deployment has not yet been signed or sent.

Create a campaign with a public title, fixed supplier wallet, amount in test MON, target number of buyer addresses, and deadline. The connected wallet can join and claim an eligible refund; the designated supplier wallet can withdraw after the target fills. Every write is simulated, estimated on Monad Testnet, and confirmed in MetaMask. The app waits for a successful receipt before refreshing campaign state.

Reopening the same browser retains the contract address. Another browser can paste the address into **For organizers: set up the shared rules**. The app checks that code exists at that address on Monad Testnet. Contract source still needs explorer verification after deployment; until that is done, treat this as a testnet demo.

Sources: https://docs.monad.xyz/developer-essentials/testnet, https://docs.monad.xyz/developer-essentials/gas-pricing. Monad charges for the transaction gas limit, so the app stops if estimation fails instead of choosing an oversized fallback.
