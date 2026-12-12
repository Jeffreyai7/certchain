import {
  BaseContract,
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  isAddress,
  type BigNumberish,
  type ContractTransactionResponse,
  type Eip1193Provider,
  type JsonRpcSigner,
} from "ethers";
import { certChainAbi } from "../contracts/certChainAbi";
import addresses from "../contracts/addresses.json";

// ───────── Deployment ─────────
// scripts/deploy.ts writes one entry per chain into addresses.json.
// VITE_CHAIN_ID picks one; otherwise the first deployment listed is used.

interface Deployment {
  CertChain: string;
  deployBlock: number;
  network: string;
  deployedAt: string;
}

const deployments = addresses as unknown as Record<string, Deployment>;
const envChainId = Number(import.meta.env.VITE_CHAIN_ID);

export const CHAIN_ID: number = envChainId || Number(Object.keys(deployments)[0] ?? 31337);
export const CONTRACT_ADDRESS: string = deployments[String(CHAIN_ID)]?.CertChain ?? "";
export const IS_DEPLOYED = isAddress(CONTRACT_ADDRESS);
export const ABI = certChainAbi;

// ───────── Contract types ─────────

/** Mirrors CertChain.Status. */
export const Status = {
  NotFound: 0,
  Valid: 1,
  Revoked: 2,
  Expired: 3,
} as const;
export type Status = (typeof Status)[keyof typeof Status];

export const STATUS = ["Not found", "Valid", "Revoked", "Expired"] as const;

export interface CertificateData {
  recipient: string;
  issuer: string;
  recipientName: string;
  title: string;
  metadataURI: string;
  issuedAt: bigint;
  expiresAt: bigint;
  revoked: boolean;
  revokeReason: string;
}

/** One row from contract.verify(id), plus the ID it was looked up by. */
export interface CertRecord {
  id: bigint | string;
  status: bigint | number;
  cert: CertificateData;
  issuerName: string;
}

type Tx = Promise<ContractTransactionResponse>;

/** The CertChain methods this frontend calls. */
export type CertChainContract = BaseContract & {
  DEFAULT_ADMIN_ROLE(): Promise<string>;
  hasRole(role: string, account: string): Promise<boolean>;
  issuerInfo(account: string): Promise<[name: string, website: string, active: boolean]>;
  verify(tokenId: BigNumberish): Promise<[status: bigint, cert: CertificateData, issuerName: string]>;
  certificatesOf(recipient: string): Promise<bigint[]>;
  certificatesIssuedBy(issuer: string): Promise<bigint[]>;
  addIssuer(account: string, name: string, website: string): Tx;
  removeIssuer(account: string): Tx;
  issue(recipient: string, recipientName: string, title: string, metadataURI: string, expiresAt: BigNumberish): Tx;
  batchIssue(
    recipients: string[],
    recipientNames: string[],
    titles: string[],
    metadataURIs: string[],
    expiresAt: BigNumberish
  ): Tx;
  revoke(tokenId: BigNumberish, reason: string): Tx;
};

export type CertListMethod = "certificatesOf" | "certificatesIssuedBy";

export interface Wallet {
  signer: JsonRpcSigner;
  address: string;
  contract: CertChainContract;
  /** The wallet extension the user connected with; listen on it for account and network changes. */
  provider: InjectedProvider;
}

// ───────── Injected wallets ─────────

export type InjectedProvider = Eip1193Provider & {
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

/** A wallet extension the user can connect with. */
export interface WalletOption {
  id: string;
  name: string;
  /** Data URI supplied by the wallet. */
  icon?: string;
  provider: InjectedProvider;
}

// EIP-6963: each installed wallet announces itself, so MetaMask, Rabby, etc. can all be offered
// instead of whichever one won the race for window.ethereum.
interface Eip6963Announcement {
  info: { uuid: string; name: string; icon: string; rdns: string };
  provider: InjectedProvider;
}

const NO_WALLETS: WalletOption[] = [];
let announced: WalletOption[] = NO_WALLETS;
let legacy: WalletOption[] | null = null;
const walletListeners = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (event) => {
    const { info, provider } = (event as CustomEvent<Eip6963Announcement>).detail;
    const id = info.rdns || info.uuid;
    if (announced.some((w) => w.id === id)) return;
    announced = [...announced, { id, name: info.name, icon: info.icon, provider }];
    walletListeners.forEach((listener) => listener());
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

/** Installed wallets. Falls back to window.ethereum for wallets that don't support EIP-6963. */
export function getWallets(): WalletOption[] {
  if (announced.length) return announced;
  if (!window.ethereum) return NO_WALLETS;
  legacy ??= [{ id: "injected", name: "Browser wallet", provider: window.ethereum }];
  return legacy;
}

/** Subscribe to wallets announcing themselves (they can load after the page). For useSyncExternalStore. */
export function subscribeWallets(listener: () => void): () => void {
  walletListeners.add(listener);
  return () => walletListeners.delete(listener);
}

// ───────── Networks ─────────

interface ChainParams {
  chainName: string;
  rpcUrls: string[];
  nativeCurrency: { name: string; symbol: string; decimals: number };
  blockExplorerUrls: string[];
}

const CHAINS: Record<number, ChainParams> = {
  11155111: {
    chainName: "Sepolia",
    rpcUrls: ["https://rpc.sepolia.org"],
    nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
  },
  84532: {
    chainName: "Base Sepolia",
    rpcUrls: ["https://sepolia.base.org"],
    nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    blockExplorerUrls: ["https://sepolia.basescan.org"],
  },
  31337: {
    chainName: "Hardhat Local",
    rpcUrls: ["http://127.0.0.1:8545"],
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
    blockExplorerUrls: [],
  },
};

export function explorerTx(hash: string): string | null {
  const base = CHAINS[CHAIN_ID]?.blockExplorerUrls[0];
  return base ? `${base}/tx/${hash}` : null;
}

export function explorerAddress(addr: string): string | null {
  const base = CHAINS[CHAIN_ID]?.blockExplorerUrls[0];
  return base ? `${base}/address/${addr}` : null;
}

const asCertChain = (c: Contract) => c as unknown as CertChainContract;

/** Read-only contract: uses the public RPC if there is one, otherwise the wallet. */
export function getReadContract(): CertChainContract {
  const rpc = import.meta.env.VITE_RPC_URL || CHAINS[CHAIN_ID]?.rpcUrls[0];
  if (rpc) return asCertChain(new Contract(CONTRACT_ADDRESS, ABI, new JsonRpcProvider(rpc, CHAIN_ID)));
  if (!window.ethereum) throw new Error("No RPC endpoint configured and no wallet found.");
  return asCertChain(new Contract(CONTRACT_ADDRESS, ABI, new BrowserProvider(window.ethereum)));
}

export async function connectWallet(option: WalletOption): Promise<Wallet> {
  const ethereum = option.provider;
  const provider = new BrowserProvider(ethereum);
  await provider.send("eth_requestAccounts", []);
  await ensureChain(ethereum);
  const signer = await provider.getSigner();
  return {
    signer,
    address: await signer.getAddress(),
    contract: asCertChain(new Contract(CONTRACT_ADDRESS, ABI, signer)),
    provider: ethereum,
  };
}

async function ensureChain(ethereum: InjectedProvider): Promise<void> {
  const hexId = "0x" + CHAIN_ID.toString(16);
  const current = await ethereum.request({ method: "eth_chainId" });
  if (current === hexId) return;
  try {
    await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
  } catch (err) {
    const params = CHAINS[CHAIN_ID];
    if (!isUnknownChain(err) || !params) throw err;
    const { blockExplorerUrls, ...rest } = params;
    await ethereum.request({
      method: "wallet_addEthereumChain",
      // An empty blockExplorerUrls list is rejected by some wallets, so leave it out.
      params: [{ chainId: hexId, ...rest, ...(blockExplorerUrls.length ? { blockExplorerUrls } : {}) }],
    });
  }
}

/** MetaMask reports an unknown chain as code 4902; Rabby and others nest that code or only say so in the message. */
function isUnknownChain(err: unknown): boolean {
  const e = err as { code?: number; message?: string; data?: { originalError?: { code?: number } } };
  return (
    e?.code === 4902 ||
    e?.data?.originalError?.code === 4902 ||
    /unrecognized chain|unknown chain|try adding the chain/i.test(e?.message ?? "")
  );
}

// ───────── Errors ─────────

const FRIENDLY: Record<string, string> = {
  Soulbound: "Certificates are soulbound and cannot be transferred.",
  InvalidAddress: "One of the wallet addresses is invalid.",
  EmptyField: "Recipient name and certificate title are required.",
  InvalidExpiry: "The expiry date must be in the future.",
  BatchTooLarge: "A batch must have between 1 and 100 certificates.",
  LengthMismatch: "Every row needs a wallet, name, title and (optional) link.",
  NonexistentCertificate: "No certificate exists with that ID.",
  NotAuthorizedToRevoke: "Only the issuing institution or an admin can revoke this certificate.",
  AlreadyRevoked: "This certificate is already revoked.",
  AccessControlUnauthorizedAccount: "Your wallet doesn't have permission to do that.",
};

interface ErrorLike {
  code?: string | number;
  data?: unknown;
  info?: { error?: { data?: unknown } };
  error?: { data?: unknown };
  revert?: { name?: string };
  shortMessage?: string;
  reason?: string;
  message?: string;
}

/** Turns contract reverts and wallet errors into readable messages. */
export function readableError(err: unknown, contract?: BaseContract): string {
  const e = (err ?? {}) as ErrorLike;
  if (e.code === "ACTION_REJECTED" || e.code === 4001) return "Transaction cancelled in your wallet.";
  const data = e.data || e.info?.error?.data || e.error?.data;
  if (data && contract) {
    try {
      const raw = typeof data === "string" ? data : (data as { data?: string }).data;
      const parsed = raw ? contract.interface.parseError(raw) : null;
      if (parsed) return FRIENDLY[parsed.name] || parsed.name;
    } catch {
      /* not a custom error */
    }
  }
  if (e.revert?.name) return FRIENDLY[e.revert.name] || e.revert.name;
  return e.shortMessage || e.reason || e.message || "Something went wrong.";
}

// ───────── Formatting ─────────

export const shorten = (a?: string | null): string => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

export const certNo = (id: BigNumberish): string => String(id).padStart(6, "0");

export const formatDate = (ts: BigNumberish): string =>
  Number(ts) === 0
    ? "Never"
    : new Date(Number(ts) * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

// ───────── CSV ─────────

export interface CsvRow {
  wallet: string;
  name: string;
  title: string;
  link: string;
}

export interface CsvResult {
  rows: CsvRow[];
  errors: string[];
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses a CSV with a header row: wallet,name,title,link (link optional).
 * Handles quoted fields with commas.
 */
export function parseCertificateCsv(text: string): CsvResult {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], errors: ["The CSV needs a header row and at least one certificate."] };

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const [w, n, t, l] = [col("wallet"), col("name"), col("title"), col("link")];
  if (w < 0 || n < 0 || t < 0) {
    return { rows: [], errors: ['Header must include "wallet", "name" and "title" columns.'] };
  }

  const rows: CsvRow[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((line, i) => {
    const cells = splitCsvLine(line);
    const row: CsvRow = {
      wallet: cells[w] || "",
      name: cells[n] || "",
      title: cells[t] || "",
      link: l >= 0 ? cells[l] || "" : "",
    };
    const problems: string[] = [];
    if (!isAddress(row.wallet)) problems.push("invalid wallet");
    if (!row.name) problems.push("missing name");
    if (!row.title) problems.push("missing title");
    if (problems.length) errors.push(`Row ${i + 2}: ${problems.join(", ")}`);
    rows.push(row);
  });
  if (rows.length > 100) errors.push(`Found ${rows.length} rows; the limit is 100 per batch.`);
  return { rows, errors };
}
