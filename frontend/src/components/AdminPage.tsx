import { useState, type FormEvent } from "react";
import { isAddress } from "ethers";
import { certNo, type Wallet } from "../lib/chain";
import { isPending, sendTx, type TxState } from "../lib/tx";
import TxStatus from "./TxStatus";

interface AdminPageProps {
  wallet: Wallet;
  onChange?: () => void;
}

interface IssuerLookup {
  name: string;
  website: string;
  active: boolean;
}

const EMPTY_FORM = { address: "", name: "", website: "" };

export default function AdminPage({ wallet, onChange }: AdminPageProps) {
  const { contract } = wallet;
  const [form, setForm] = useState(EMPTY_FORM);
  const [addTx, setAddTx] = useState<TxState>(null);
  const [removeAddr, setRemoveAddr] = useState("");
  const [removeTx, setRemoveTx] = useState<TxState>(null);
  const [revoke, setRevoke] = useState({ id: "", reason: "" });
  const [revokeTx, setRevokeTx] = useState<TxState>(null);
  const [lookup, setLookup] = useState<IssuerLookup | null>(null);

  async function addIssuer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isAddress(form.address)) {
      setAddTx({ error: "That wallet address isn't valid." });
      return;
    }
    const name = form.name.trim();
    const ok = await sendTx(
      setAddTx,
      () => contract.addIssuer(form.address, name, form.website.trim()),
      `${name} is approved and can issue certificates.`,
      contract
    );
    if (ok) {
      setForm(EMPTY_FORM);
      onChange?.();
    }
  }

  async function removeIssuer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isAddress(removeAddr)) {
      setRemoveTx({ error: "That wallet address isn't valid." });
      return;
    }
    const ok = await sendTx(
      setRemoveTx,
      () => contract.removeIssuer(removeAddr),
      "Institution removed. Certificates it already issued stay valid.",
      contract
    );
    if (ok) {
      setRemoveAddr("");
      setLookup(null);
      onChange?.();
    }
  }

  async function checkIssuer(addr: string) {
    if (!isAddress(addr)) {
      setLookup(null);
      return;
    }
    try {
      const [name, website, active] = await contract.issuerInfo(addr);
      setLookup({ name, website, active });
    } catch {
      setLookup(null);
    }
  }

  async function revokeAny(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await sendTx(
      setRevokeTx,
      () => contract.revoke(revoke.id, revoke.reason.trim()),
      `Certificate ${certNo(revoke.id)} revoked.`,
      contract
    );
  }

  return (
    <section className="page">
      <h1 className="page__title">Institutions</h1>
      <p className="page__lede">
        Only institutions you approve here can issue certificates. Removing one stops new certificates, and the ones it
        already issued stay valid.
      </p>
      <div className="admin-grid">
        <form className="sheet" onSubmit={addIssuer}>
          <h2 className="sheet__title">Approve an institution</h2>
          <label>
            Institution wallet
            <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="0x…" />
          </label>
          <label>
            Institution name
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            <span>
              Website <span className="optional">optional</span>
            </span>
            <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </label>
          <button className="btn btn--ink" disabled={isPending(addTx)}>
            Approve institution
          </button>
          <TxStatus tx={addTx} />
        </form>

        <div className="stack">
          <form className="sheet" onSubmit={removeIssuer}>
            <h2 className="sheet__title">Remove an institution</h2>
            <label>
              Institution wallet
              <input
                value={removeAddr}
                onChange={(e) => {
                  setRemoveAddr(e.target.value);
                  void checkIssuer(e.target.value);
                }}
                placeholder="0x…"
              />
            </label>
            {lookup && (
              <p className="hint">
                {lookup.name ? (
                  <>
                    {lookup.name}, {lookup.active ? "currently approved" : "no longer approved"}
                  </>
                ) : (
                  "This wallet isn't a registered institution."
                )}
              </p>
            )}
            <button className="btn btn--danger" disabled={isPending(removeTx)}>
              Remove institution
            </button>
            <TxStatus tx={removeTx} />
          </form>

          <form className="sheet" onSubmit={revokeAny}>
            <h2 className="sheet__title">Revoke any certificate</h2>
            <label>
              Certificate number
              <input
                required
                inputMode="numeric"
                pattern="\d+"
                value={revoke.id}
                onChange={(e) => setRevoke({ ...revoke, id: e.target.value })}
              />
            </label>
            <label>
              Reason, shown publicly
              <input required value={revoke.reason} onChange={(e) => setRevoke({ ...revoke, reason: e.target.value })} />
            </label>
            <button className="btn btn--danger" disabled={isPending(revokeTx)}>
              Revoke certificate
            </button>
            <TxStatus tx={revokeTx} />
          </form>
        </div>
      </div>
    </section>
  );
}
