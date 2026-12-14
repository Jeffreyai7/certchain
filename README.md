# CertChain

Tamper-proof academic certificates on the blockchain. Approved institutions issue certificates as soulbound (non-transferable) tokens, graduates keep them in their wallet, and anyone can check a certificate by its number or QR code, with no account and no wallet.

**Live on Base Sepolia (testnet):** [`0xf521fD97C3E1985C10e02B7b66d1750B7Dd66845`](https://sepolia.basescan.org/address/0xf521fD97C3E1985C10e02B7b66d1750B7Dd66845)

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Quick start (local)](#quick-start-local)
- [Deploying to Base Sepolia](#deploying-to-base-sepolia)
- [Deploying the frontend](#deploying-the-frontend)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Security notes](#security-notes)
- [License](#license)

## Features

- **Public verification.** Anyone can look up a certificate by number or scan its QR code and see whether it is Valid, Expired or Revoked. No wallet needed.
- **Soulbound certificates.** Certificates are ERC-721 tokens locked to the graduate's wallet ([ERC-5192](https://eips.ethereum.org/EIPS/eip-5192)). They can't be sold, transferred or edited.
- **Batch issuing.** Institutions can issue one certificate at a time or upload a CSV of up to 100 graduates in a single transaction. If any row is invalid, none are issued.
- **Transparent revocation.** A revoked certificate isn't deleted. Verifiers see that it was revoked, by whom and why.
- **Optional expiry** and an optional link to a supporting document (IPFS or HTTPS).

## How it works

The app shows different tabs depending on the role of the connected wallet. The smart contract enforces every permission, so hiding tabs in the UI is only a convenience.

| Role | Who | Can |
|---|---|---|
| **Anyone** | No wallet needed | Verify any certificate |
| **Graduate** | Any connected wallet | See certificates issued to their wallet |
| **Institution** (`ISSUER_ROLE`) | Wallets approved by an admin | Issue certificates (single or CSV batch) and revoke their own |
| **Admin** (`DEFAULT_ADMIN_ROLE`) | The deployer, by default | Approve and remove institutions, revoke any certificate |

Removing an institution stops it from issuing new certificates. Certificates it already issued stay valid unless revoked individually.

Writing to the chain (issuing, revoking, approving) costs gas, which the connected wallet pays. Viewing and verifying are free.

## Requirements

| Tool | Version | Notes |
|---|---|---|
| [Node.js](https://nodejs.org/) | 22 or newer | npm comes with it |
| Browser wallet | Any EIP-1193 wallet | Tested with [Rabby](https://rabby.io/) and MetaMask |
| Testnet ETH | A small amount on Base Sepolia | Only needed to deploy or write to the testnet. The deploy uses about 2.7M gas. |
| RPC endpoint | Optional | The public `https://sepolia.base.org` works. A provider such as Alchemy is more reliable. |
| Etherscan API key | Optional | Only needed to verify the contract source on Basescan |

Main dependencies: Hardhat 2, Solidity 0.8.24, OpenZeppelin Contracts 5, React 19, Vite, ethers 6.

## Quick start (local)

Run everything on a local Hardhat chain. No testnet ETH needed.

```bash
git clone https://github.com/Jeffreyai7/certchain.git
cd certchain

# 1. Install dependencies (contracts and frontend)
npm install
npm install --prefix frontend

# 2. Start a local chain (leave this terminal running)
npm run node

# 3. In a second terminal: deploy, then seed two demo certificates (IDs 1 and 2)
npm run deploy:local

# 4. Point the frontend at the local chain and start it
cp frontend/.env.example frontend/.env     # keeps VITE_CHAIN_ID=31337
npm run dev --prefix frontend
```

Open the URL Vite prints, usually http://localhost:5173. To act as the admin locally, import Hardhat's account #0 into your wallet. `npm run node` prints its private key. That key is public, so never send real funds to it.

The deploy script writes the contract address and ABI to `frontend/src/contracts/`, so the frontend picks up each new deployment automatically.

## Deploying to Base Sepolia

1. Copy `.env.example` to `.env` and set at least `PRIVATE_KEY`. See [Configuration](#configuration).
2. Fund that account with Base Sepolia ETH from a faucet, or bridge Sepolia ETH at [bridge.base.org](https://bridge.base.org).
3. Deploy:

   ```bash
   npm run deploy:base-sepolia
   ```

   The deployer becomes the admin. If `FIRST_ISSUER_NAME` is set, it's also registered as the first institution. The new address is added to `frontend/src/contracts/addresses.json` under chain ID `84532`.

4. Optionally, publish the source on Basescan using the command the deploy prints:

   ```bash
   npx hardhat verify --network baseSepolia <contract-address> <deployer-address>
   ```

5. Commit `frontend/src/contracts/addresses.json` so the hosted frontend can find the contract.

> [!WARNING]
> Each deploy creates a new, empty contract and replaces the address the frontend uses. Certificates on the previous contract remain onchain, but the app no longer shows them. Deployed contracts can't be edited, so only redeploy if you change the contract.

Ethereum Sepolia is also configured (`npm run deploy:sepolia`, chain ID `11155111`).

## Deploying the frontend

The frontend is a static Vite app. On Vercel or a similar host:

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework preset | Vite (build `npm run build`, output `dist`) |
| Environment variables | `VITE_CHAIN_ID=84532` and `VITE_RPC_URL=https://sepolia.base.org` |

Vite builds these variables into the app, so redeploy after changing them. No rewrite rules are needed, because verification links use a query string (`?id=42`).

## Configuration

### Contracts: `.env` in the project root

Copy [`.env.example`](.env.example) to `.env`.

| Variable | Required | Purpose |
|---|---|---|
| `PRIVATE_KEY` | To deploy | Deployer key. This account pays gas and becomes the admin. |
| `BASE_SEPOLIA_RPC_URL` | No | Base Sepolia RPC. Defaults to `https://sepolia.base.org`. |
| `SEPOLIA_RPC_URL` | For Sepolia | Ethereum Sepolia RPC |
| `ETHERSCAN_API_KEY` | To verify | Etherscan v2 key, which also works for Basescan |
| `FIRST_ISSUER_NAME` | No | Registers the deployer as an institution with this name |
| `FIRST_ISSUER_WEBSITE` | No | Website shown for that institution |
| `REPORT_GAS` | No | Set to `true` to print a gas report during tests |

### Frontend: `frontend/.env`

Copy [`frontend/.env.example`](frontend/.env.example) to `frontend/.env`.

| Variable | Purpose |
|---|---|
| `VITE_CHAIN_ID` | The deployment in `addresses.json` to use: `31337` (local), `84532` (Base Sepolia) or `11155111` (Sepolia) |
| `VITE_RPC_URL` | Read-only RPC that lets visitors without a wallet verify certificates |

## Project structure

```text
.
├── contracts/
│   └── certchain.sol          # CertChain contract (ERC-721 + AccessControl + ERC-5192)
├── scripts/
│   └── deploy.ts              # Deploys, registers the first issuer, exports address + ABI to the frontend
├── test/
│   └── certchain.test.ts      # Contract tests
├── hardhat.config.ts          # Compiler settings and networks
└── frontend/
    └── src/
        ├── App.tsx            # Wallet connection, role detection, tabs
        ├── components/        # Verify, My certificates, Issue, Institutions (admin) pages
        ├── contracts/         # Generated by deploy.ts: ABI + addresses.json
        └── lib/chain.ts       # Network config, contract access, error messages
```

## Testing

```bash
npm test                     # run the contract test suite
REPORT_GAS=true npm test     # with a gas report (macOS/Linux/Git Bash)
```

The tests cover deployment, issuer management, single and batch issuing, soulbound behaviour, revocation and verification.

To check the frontend:

```bash
npm run lint --prefix frontend
npm run build --prefix frontend
```

## Security notes

- **Never commit `.env`.** Both `.env` files are ignored by git. Use a testnet-only key for deployment.
- **The admin key controls the registry.** Whoever holds it can approve institutions and revoke any certificate. If it's lost, nobody can approve new institutions. For production, transfer `DEFAULT_ADMIN_ROLE` to a multisig such as [Safe](https://safe.global/) and renounce it from the deployer account.
- **Onchain data is public and permanent.** Graduate names, course titles and revocation reasons are readable by anyone and can't be deleted. Make sure graduates consent to this.
- The contract hasn't been audited. This deployment is on a testnet.

## License

[MIT](https://opensource.org/licenses/MIT), as declared in the contract's SPDX header.
