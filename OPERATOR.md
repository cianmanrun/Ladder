# BurnOne on Solana

## Launch

The public site is an unsigned transaction builder and reader. Use a Solana Wallet Standard wallet supporting version 0 transactions, or a supported injected provider. The connected wallet pays. Supply a different, dedicated public address you control for the coin reserve. Back it up before launch. The site cannot recover this wallet or verify that you control it.

1. Enter artwork, name, ticker, optional first buy and the reserve address. Review the draft before publishing.
2. Publishing uploads the image and JSON through the ArDrive Turbo free tier. The browser uses a temporary data-item signer unrelated to your wallet. Publishing may be permanent even when you abandon the launch. If the service declines an upload, launch stops. Never submit confidential materials.
3. If needed, approve a Solana address lookup table first. Its rent and fee are separate even if you cancel the second step. The browser caches the table address. Losing the browser cache may mean creating a new one. Check the wallet simulation.
4. In one transaction the wallet creates the Pump mint, initializes and locks the 80/20 creator split, transfers 0.01 SOL to the designated coin reserve and optionally performs the first buy. The buy amount is a maximum. The protocol address is a read-only reference in the deposit instruction. It receives no part of the deposit. The creation simulation must show an active sharing configuration with revoked administrator rights. Nothing guarantees trading demand, creator income, execution or price.
5. Wait for finality. Reopen the review if disconnected. A pending transaction is stored locally before submission. Check the signature on Solscan before clearing an expired receipt. A duplicate launch creates a different mint.
6. Open Coins and the launch receipt. The coin page offers fee distribution when accrued rewards can cover destination costs. The person triggering distribution pays fees. The recipients are determined by the on-chain configuration. Pump may require a minimum balance for a new address. The registry scans finalized reserve references in the browser. Public RPC rate limits and history retention can delay or omit records. It identifies transactions matching the BurnOne pattern, not a cryptographic proof of which website was used.

## Strategy operator

The official wallet is the public key in tools/asset.json. Only fund that wallet after making an independent encrypted backup. The official project receives manual transfers, and may also receive the protocol share of other launches. There is no automatic withdrawal from a developer wallet. A separate coin reserve is controlled by that launch's operator. Launching a coin cannot start a daemon on another person's computer.

Install Node 24 and Python 3.11+ on a trusted computer. Review the source and lockfile. Use npm ci --ignore-scripts. Install solders 0.29 and pyzipper in a dedicated Python environment. The official Windows wallet also requires pywin32. Never put key files or real environment variables in the repository. For a separate coin reserve use an encrypted AES ZIP containing solana-keypair.json, a Solana 64-byte keypair JSON array. Keep independent offline backups. Do not upload the ZIP.

For the official reserve before launch on Windows, use `python -B worker/start.py --standby`. The operator must authorize in the foreground. This ongoing mode includes all current and future SOL above the sizing allowance, regardless of source, without a cumulative cap. Fees and rent are additional. It uses the lesser of confirmed and finalized balances. Deposits alone do not trigger orders. Stop or close cancels the session. Never run on a machine with untrusted local users or programs.

Only after the owner supplies the exact official mint, run `python -B tools/publish_ca.py MINT --activate` locally in the same Windows account. This publishes the verified mint and sends a single-use request to the waiting window. The next revision must follow the approved empty revision. The operator independently reads back the official config, checks finalized Token-2022 metadata for BURNONE and checks the SOL Pump market on mainnet before unlocking. A ticker is not proof of identity. Compare the full mint to the owner's original message. A normal web update alone never activates a session. If publishing completed without delivery, retry the same command for the exact same mint. After delivery, watch the console for market checks. The first observation only establishes a high. Stop does not reverse transactions already submitted. After shutdown use the manual console for a published mint. For an existing official reserve journal, run `python -B worker/start.py --standby --resume MINT` after closing the previous session. Review the address and authorize the new rolling session in the foreground. The journal, remote config, mainnet mint and pool must match. Pending receipts are reconciled before any further orders.

For fixed budgets, run python worker/start.py and enter the exact mint, public wallet and your maximum additional SOL purchase budget for this session. Watch only requires public addresses. The live button shows a confirmation, checks the local key, and passes it to the local signer over a private process pipe. Never activate live mode on a shared or untrusted machine. Windows account protection is local protection, not hardware isolation. The operator never follows a website CA change. Closing the window stops new submissions. Prevent computer sleep and keep the process running. No automatic restart after shutdown. A new session requires a fresh budget authorization. Network fees and account costs are extra. A fee distribution can cost fees even if another party distributes first.

The public, read-only CLI is node worker/run.mjs --check MINT WALLET or --watch instead of --check. For unattended operation deploy only on a trusted host with a managed signer and the same persistent database. GitHub Pages does not host workers.

- About every 15 seconds, read the SOL-denominated spot quote from the Pump curve or canonical PumpSwap pool. The chart uses USD and a selectable time range. The operator uses its own observed cycle high. It cannot see moves between observations or while offline.
- Each 10/20/30/40 percent drop unlocks one corresponding percentage of remaining spendable SOL, net of a 0.01 SOL allowance and limited by the session purchase budget when fixed. Network fees and account rent can consume some of the allowance. A gap may trigger multiple levels over successive observations. Each needs final settlement and a still-qualifying quote.
- A 100 to 60 fall gives a halfway recovery price of 80. There the operator burns half the acquired units, rounded down. At 100 it burns all tracked units left, including any new purchases. A jump straight to 100 burns the entire tracked balance. A new low changes the midpoint without repeating a completed burn. There are no sells. Burned units cannot be recovered. External deposits do not increase the recorded inventory.
- Positive SOL and SOL-paired Pump markets only. A buy requires 0.0001 SOL minimum, at most 1% of quote depth, a bounded quote, fresh RPC data and a successful simulation. Stale prices, insufficient funds, existing WSOL on the dedicated swap wallet and unsupported pools can prevent submission. At most one pending signature is allowed. The coin operator checks for a locked 80/20 distribution once a minute when no trade is pending. It requires a simulated net credit of at least 0.0001 SOL and does not sweep arbitrary wallets. The official reserve skips this distribution step.
- The local SQLite journal under .state is authoritative for execution, including exact inventory, tiers and pending signatures. Never start a duplicate worker on another machine or discard the journal. An unresolved signature pauses execution. Reconcile the signature on Solscan and finalized RPC before attempting recovery. Stop and take a database backup before maintenance. A failed finalized transaction sets a blocking flag to prevent repeated fees. Do not clear it until the failure and inventory have been reviewed. Stop immediately on any discrepancy.

## Build and verification

Use npm run bundle, python tools/build.py and serve site over HTTP. The generated wallet and Arweave bundles are loaded on demand. Only the site tree belongs on Pages. Source changes and regenerated assets must be committed together.

Run npm test and python tools/verify.py. Use Chrome and Playwright for tools/test.py, tools/wallet.test.py, tools/approval.test.py and tools/hot.test.py. Browser tests use isolated wallet and upload responses for the signing path. No real wallet approves those tests.

For a public-account snapshot test use solders 0.29 with LiteSVM in an isolated environment. Run these from the repository root with a writable scratch folder outside the repository. These tools read public program binaries and accounts and sign disposable transactions exclusively for LiteSVM. The binaries are cached in the scratch directory for 30 minutes. Run with a clean scratch directory when testing an upgrade.

    node tools/isolated.mjs 0 ../zero.json
    python tools/isolated.py ../zero.json
    node tools/isolated.mjs 100000000 ../first.json
    python tools/isolated.py ../first.json
    node tools/isolated.mjs 5000000000 ../split.json
    python tools/isolated.py ../split.json
    node tools/swap-case.mjs ../swap.json GRADUATED_PUMP_MINT
    python tools/isolated.py ../swap.json

The last two tests check a fee distribution and a PumpSwap purchase followed by two irreversible SPL burns in the local VM only. These checks are not evidence of a live mainnet trade or an independent security audit. A paid end-to-end mainnet launch, an actual metadata upload and live wallet-extension approvals require separate operator testing.

## Creator reward pilot

The public checker at /rewards/ is read-only. A matching receipt proves the instructions, not the website or team identity. Exclude test launches and check for repeat teams before selection. This release supports one curated round. In site/rewards.json set sponsor to a separate public wallet, amountLamports to the approved integer SOL amount in lamports, fromSlot and toSlot to the inclusive window, selected to an array of approved launch signatures and open to true. Each award goes to the original signer. Both tracked wallets are excluded as sponsors. Freeze the list, amount and wallet once payments start. Pause by setting open to false.

Visit /rewards/?operator=1, review each payout and approve individually in the sponsor wallet. Allow for fees and rent on a zero-data receipt account per mint. A memo references the launch signature. Creating the marker and paying the creator are atomic. Never drain the marker or change sponsors to retry. Verify uncertain transactions before proceeding. No participant approval or fee is required. Run python tools/reward_vm.py with solders 0.29 and python tools/reward_browser.py for checks.

The ledger-data workflow indexes both standard token accounts, including history before account closure. Rebuild the fallback using node tools/index-ledger.mjs /path/to/token.json site/ledger-seed.json. Other accounts or unsupported routes may need manual review.
