import type { Wallet } from "../lib/chain";
import useCertificates from "../lib/useCertificates";
import CertificateCard from "./CertificateCard";

interface MyCertificatesProps {
  wallet: Wallet | null;
  onConnect: () => void;
}

export default function MyCertificates({ wallet, onConnect }: MyCertificatesProps) {
  const { items, loading, error } = useCertificates(wallet?.contract, "certificatesOf", wallet?.address);

  if (!wallet) {
    return (
      <section className="page">
        <h1 className="page__title">Your certificates</h1>
        <div className="empty">
          <p>Connect the wallet your certificates were issued to, and they'll appear here ready to share.</p>
          <button className="btn btn--ink" onClick={onConnect}>
            Connect wallet
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page">
      <h1 className="page__title">Your certificates</h1>
      <p className="page__lede">
        Share a certificate by sending its link or QR code. Whoever opens it sees the record on Ethereum, not a copy.
      </p>
      {loading && <p className="muted">Loading your certificates</p>}
      {error && <p className="field-error">{error}</p>}
      {!loading && !items.length && !error && (
        <div className="empty">
          <p>This wallet doesn't hold any certificates yet. When an institution issues you one, it will show up here.</p>
        </div>
      )}
      <div className="doc-list">
        {items.map((c) => (
          <CertificateCard key={String(c.id)} {...c} />
        ))}
      </div>
    </section>
  );
}
