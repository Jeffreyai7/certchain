import { useCallback, useEffect, useState } from "react";
import {
  CHAIN_ID,
  CONTRACT_ADDRESS,
  IS_DEPLOYED,
  connectWallet,
  explorerAddress,
  readableError,
  shorten,
  type Wallet,
} from "./lib/chain";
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

  async function connect() {
    setError("");
    try {
      const w = await connectWallet();
      setWallet(w);
      await loadRoles(w);
    } catch (err) {
      setError(readableError(err));
    }
  }

  // Start over when the user switches account or network in their wallet.
  useEffect(() => {
    const ethereum = window.ethereum;
    if (!ethereum) return;
    const reset = () => {
      setWallet(null);
      setRoles(NO_ROLES);
      setTab("verify");
    };
    ethereum.on?.("accountsChanged", reset);
    ethereum.on?.("chainChanged", reset);
    return () => {
      ethereum.removeListener?.("accountsChanged", reset);
      ethereum.removeListener?.("chainChanged", reset);
    };
  }, []);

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
          <button className="btn btn--outline" onClick={connect}>
            Connect wallet
          </button>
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
          Certificates are soulbound tokens on Ethereum: they can't be sold, transferred or edited.{" "}
          {contractLink ? (
            <a href={contractLink} target="_blank" rel="noreferrer">
              See the contract on Etherscan
            </a>
          ) : (
            IS_DEPLOYED && <>Contract {shorten(CONTRACT_ADDRESS)}</>
          )}
        </p>
      </footer>
    </div>
  );
}
