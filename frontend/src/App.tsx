import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  CHAIN_ID,
  CONTRACT_ADDRESS,
  IS_DEPLOYED,
  connectWallet,
  explorerAddress,
  getWallets,
  readableError,
  shorten,
  subscribeWallets,
  type Wallet,
  type WalletOption,
} from "./lib/chain";
import WalletPicker from "./components/WalletPicker";
import { SEAL } from "./lib/guilloche";
import VerifyPage from "./components/VerifyPage";
import MyCertificates from "./components/MyCertificates";
import IssuePage from "./components/IssuePage";
import AdminPage from "./components/AdminPage";
import { Rosette } from "./components/Guilloche";

type TabId = "verify" | "mine" | "issue" | "admin";

interface Roles {
  admin: boolean;
  issuer: { name: string; website: string } | null;
}

const NO_ROLES: Roles = { admin: false, issuer: null };

export default function App() {
  const [tab, setTab] = useState<TabId>("verify");
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [roles, setRoles] = useState<Roles>(NO_ROLES);
  const [error, setError] = useState("");

  const loadRoles = useCallback(async (w: Wallet | null) => {
    if (!w) return;
    const { contract, address } = w;
    const [adminRole, [name, website, active]] = await Promise.all([
      contract.DEFAULT_ADMIN_ROLE(),
      contract.issuerInfo(address),
    ]);
    const admin = await contract.hasRole(adminRole, address);
    setRoles({ admin, issuer: active ? { name, website } : null });
  }, []);

  const wallets = useSyncExternalStore(subscribeWallets, getWallets);
  const [pickerOpen, setPickerOpen] = useState(false);
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const connectRef = useRef<HTMLDivElement>(null);

  async function connectWith(option: WalletOption) {
    setPickerOpen(false);
    setError("");
    try {
      const w = await connectWallet(option);
      setWallet(w);
      await loadRoles(w);
    } catch (err) {
      setError(readableError(err));
    }
  }

  // One wallet installed: connect straight away. Several: let the user choose.
  function connect() {
    setError("");
    if (wallets.length === 0) setError("No wallet found. Install MetaMask or Rabby to continue.");
    else if (wallets.length === 1) void connectWith(wallets[0]);
    else setPickerOpen(true);
  }

  // Start over when the user switches account or network in the wallet they connected with.
  const provider = wallet?.provider;
  useEffect(() => {
    if (!provider) return;
    const reset = () => {
      setWallet(null);
      setRoles(NO_ROLES);
      setTab("verify");
    };
    provider.on?.("accountsChanged", reset);
    provider.on?.("chainChanged", reset);
    return () => {
      provider.removeListener?.("accountsChanged", reset);
      provider.removeListener?.("chainChanged", reset);
    };
  }, [provider]);

  const tabs: { id: TabId; label: string }[] = [
    { id: "verify", label: "Check a certificate" },
    { id: "mine", label: "My certificates" },
  ];
  if (roles.issuer) tabs.push({ id: "issue", label: "Issue" });
  if (roles.admin) tabs.push({ id: "admin", label: "Institutions" });

  const who = roles.admin ? "Admin" : roles.issuer ? roles.issuer.name : null;
  const contractLink = explorerAddress(CONTRACT_ADDRESS);

  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="masthead">
        <button className="wordmark" onClick={() => setTab("verify")} aria-label="CertChain home">
          <Rosette className="wordmark__mark" families={SEAL} strokeWidth={0.7} />
          <span>CertChain</span>
        </button>
        <nav className="nav" aria-label="Main">
          {tabs.map((t) => (
            <button
              key={t.id}
              className="nav__link"
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        {wallet ? (
          <div className="account">
            {who && <span className="account__role">{who}</span>}
            <span className="account__addr">{shorten(wallet.address)}</span>
          </div>
        ) : (
          <div className="connect" ref={connectRef}>
            <button
              className="btn btn--outline"
              aria-expanded={wallets.length > 1 ? pickerOpen : undefined}
              onClick={pickerOpen ? closePicker : connect}
            >
              Connect wallet
            </button>
            {pickerOpen && (
              <WalletPicker wallets={wallets} onPick={connectWith} onClose={closePicker} anchorRef={connectRef} />
            )}
          </div>
        )}
      </header>
      {!IS_DEPLOYED && (
        <p className="banner" role="alert">
          No CertChain deployment found for chain {CHAIN_ID}. Run <code>npm run deploy:local</code> (or{" "}
          <code>deploy:sepolia</code>) from the project root, then reload.
        </p>
      )}
      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}

      <main id="main" className="main">
        {tab === "verify" && <VerifyPage />}
        {tab === "mine" && <MyCertificates wallet={wallet} onConnect={connect} />}
        {tab === "issue" && wallet && roles.issuer && <IssuePage wallet={wallet} issuer={roles.issuer} />}
        {tab === "admin" && wallet && roles.admin && <AdminPage wallet={wallet} onChange={() => void loadRoles(wallet)} />}
      </main>

      <footer className="colophon">
        <p>
          Certificates are soulbound tokens onchain: they can't be sold, transferred or edited.{" "}
          {contractLink ? (
            <a href={contractLink} target="_blank" rel="noreferrer">
              See the contract on the block explorer
            </a>
          ) : (
            IS_DEPLOYED && <>Contract {shorten(CONTRACT_ADDRESS)}</>
          )}
        </p>
      </footer>
    </div>
  );
}
