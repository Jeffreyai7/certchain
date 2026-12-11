import { Fragment, useState, type ChangeEvent, type FormEvent } from "react";
import { isAddress, type ContractTransactionReceipt } from "ethers";
import {
  STATUS,
  certNo,
  formatDate,
  parseCertificateCsv,
  shorten,
  type CertChainContract,
  type CsvResult,
  type Wallet,
} from "../lib/chain";
import { isPending, sendTx, type TxState } from "../lib/tx";
import useCertificates from "../lib/useCertificates";
import TxStatus from "./TxStatus";

const TEMPLATE = "wallet,name,title,link\n0x0000000000000000000000000000000000000000,Ada Eze,Ethereum Developer Bootcamp,\n";

/** End of the chosen day, local time, as a unix timestamp. 0 means no expiry. */
const toExpiry = (dateStr: string): number =>
  dateStr ? Math.floor(new Date(dateStr + "T23:59:59").getTime() / 1000) : 0;

/** Token IDs from the CertificateIssued events in a receipt. */
function issuedIds(receipt: ContractTransactionReceipt, contract: CertChainContract): string[] {
  return receipt.logs
    .map((log) => {
      try {
        return contract.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .filter((e) => e?.name === "CertificateIssued")
    .map((e) => e!.args.tokenId.toString());
}

interface SingleForm {
  wallet: string;
  name: string;
  title: string;
  link: string;
  expiry: string;
}

type CsvState = CsvResult & { fileName: string };
const EMPTY_CSV: CsvState = { rows: [], errors: [], fileName: "" };

interface IssuePageProps {
  wallet: Wallet;
  issuer: { name: string; website: string };
}

export default function IssuePage({ wallet, issuer }: IssuePageProps) {
  const { contract, address } = wallet;
  const issued = useCertificates(contract, "certificatesIssuedBy", address);
  const [mode, setMode] = useState<"single" | "batch">("single");

  // One certificate
  const [form, setForm] = useState<SingleForm>({ wallet: "", name: "", title: "", link: "", expiry: "" });
  const [singleTx, setSingleTx] = useState<TxState>(null);
  const update = (k: keyof SingleForm) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function issueOne(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isAddress(form.wallet)) {
      setSingleTx({ error: "That wallet address isn't valid. It should start with 0x and be 42 characters long." });
      return;
    }
    const name = form.name.trim();
    const receipt = await sendTx(
      setSingleTx,
      () => contract.issue(form.wallet, name, form.title.trim(), form.link.trim(), toExpiry(form.expiry)),
      "Certificate issued.",
      contract
    );
    if (receipt) {
      const [id] = issuedIds(receipt, contract);
      setSingleTx({ done: true, hash: receipt.hash, message: `Certificate ${certNo(id)} issued to ${name}.` });
      setForm({ wallet: "", name: "", title: form.title, link: "", expiry: form.expiry });
      issued.reload();
    }
  }

  // A cohort from CSV
  const [csv, setCsv] = useState<CsvState>(EMPTY_CSV);
  const [bulkExpiry, setBulkExpiry] = useState("");
  const [bulkTx, setBulkTx] = useState<TxState>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsv({ ...parseCertificateCsv(await file.text()), fileName: file.name });
    setBulkTx(null);
  }

  async function issueBatch() {
    const r = csv.rows;
    const receipt = await sendTx(
      setBulkTx,
      () =>
        contract.batchIssue(
          r.map((x) => x.wallet),
          r.map((x) => x.name),
          r.map((x) => x.title),
          r.map((x) => x.link),
          toExpiry(bulkExpiry)
        ),
      "Certificates issued.",
      contract
    );
    if (receipt) {
      const ids = issuedIds(receipt, contract);
      setBulkTx({
        done: true,
        hash: receipt.hash,
        message: `${ids.length} certificates issued, numbers ${certNo(ids[0])} to ${certNo(ids[ids.length - 1])}.`,
      });
      setCsv(EMPTY_CSV);
      issued.reload();
    }
  }

  // Revoke, with the reason typed inline
  const [revoking, setRevoking] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [revokeTx, setRevokeTx] = useState<TxState>(null);

  async function revoke(id: bigint | string) {
    const receipt = await sendTx(setRevokeTx, () => contract.revoke(id, reason.trim()), `Certificate ${certNo(id)} revoked.`, contract);
    if (receipt) {
      setRevoking(null);
      setReason("");
      issued.reload();
    }
  }

  const downloadTemplate = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" }));
    a.download = "certchain-template.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="page">
      <h1 className="page__title">Issue certificates</h1>
      <p className="page__lede">
        You're issuing as <strong>{issuer.name}</strong>. Your name appears on every certificate you issue, and the record
        can't be edited afterwards. You can only revoke it.
      </p>

      <div className="switch" role="tablist" aria-label="How many certificates">
        <button role="tab" aria-selected={mode === "single"} className={mode === "single" ? "is-on" : ""} onClick={() => setMode("single")}>
          One graduate
        </button>
        <button role="tab" aria-selected={mode === "batch"} className={mode === "batch" ? "is-on" : ""} onClick={() => setMode("batch")}>
          A whole cohort
        </button>
      </div>

      {mode === "single" ? (
        <form className="sheet form-grid" onSubmit={issueOne}>
          <label className="span-2">
            Graduate's wallet address
            <input required value={form.wallet} onChange={update("wallet")} placeholder="0x…" spellCheck={false} />
          </label>
          <label>
            Graduate's full name
            <input required value={form.name} onChange={update("name")} placeholder="As it should appear on the certificate" />
          </label>
          <label>
            Course or award
            <input required value={form.title} onChange={update("title")} placeholder="Ethereum Developer Bootcamp" />
          </label>
          <label>
            <span>
              Link to a document <span className="optional">optional</span>
            </span>
            <input value={form.link} onChange={update("link")} placeholder="ipfs:// or https://" />
          </label>
          <label>
            <span>
              Expiry date <span className="optional">optional</span>
            </span>
            <input type="date" value={form.expiry} onChange={update("expiry")} />
          </label>
          <div className="span-2 form-actions">
            <button className="btn btn--ink" disabled={isPending(singleTx)}>
              Issue certificate
            </button>
            <TxStatus tx={singleTx} />
          </div>
        </form>
      ) : (
        <div className="sheet">
          <p className="sheet__intro">
            Upload a CSV with the columns <code>wallet</code>, <code>name</code>, <code>title</code> and an optional{" "}
            <code>link</code>. Up to 100 graduates go out in one transaction, and if any row is wrong, none are issued.
          </p>
          <div className="upload-row">
            <label className="dropzone">
              <input type="file" accept=".csv,text/csv" onChange={onFile} />
              <span>{csv.fileName || "Choose a CSV file"}</span>
            </label>
            <button type="button" className="btn btn--quiet" onClick={downloadTemplate}>
              Download a template
            </button>
          </div>
          {csv.errors.length > 0 && (
            <div className="field-error">
              <p>Fix these rows in your file, then upload it again:</p>
              <ul>
                {csv.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          {csv.rows.length > 0 && (
            <>
              <div className="ledger ledger--preview">
                <table>
                  <thead>
                    <tr>
                      <th>Graduate</th>
                      <th>Course</th>
                      <th>Wallet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csv.rows.map((r, i) => (
                      <tr key={i}>
                        <td>{r.name}</td>
                        <td>{r.title}</td>
                        <td className="addr">{shorten(r.wallet)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="form-actions">
                <label className="inline">
                  Expiry date for all <span className="optional">optional</span>
                  <input type="date" value={bulkExpiry} onChange={(e) => setBulkExpiry(e.target.value)} />
                </label>
                <button className="btn btn--ink" disabled={csv.errors.length > 0 || isPending(bulkTx)} onClick={issueBatch}>
                  Issue {csv.rows.length} certificates
                </button>
              </div>
            </>
          )}
          <TxStatus tx={bulkTx} />
        </div>
      )}

      <h2 className="section-title">Issued by {issuer.name}</h2>
      <TxStatus tx={revokeTx} />
      {issued.loading && <p className="muted">Loading the register</p>}
      {issued.error && <p className="field-error">{issued.error}</p>}
      {!issued.loading && !issued.error && !issued.items.length && (
        <div className="empty">
          <p>Nothing issued yet. Certificates you issue will be listed here, newest first.</p>
        </div>
      )}
      {issued.items.length > 0 && (
        <div className="ledger">
          <table>
            <thead>
              <tr>
                <th>No.</th>
                <th>Graduate</th>
                <th>Course</th>
                <th>Issued</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {issued.items.map(({ id, status, cert }) => {
                const s = STATUS[Number(status)];
                const open = revoking === String(id);
                return (
                  <Fragment key={String(id)}>
                    <tr>
                      <td className="num">
                        <a href={`?id=${id}`}>{certNo(id)}</a>
                      </td>
                      <td>{cert.recipientName}</td>
                      <td>{cert.title}</td>
                      <td>{formatDate(cert.issuedAt)}</td>
                      <td>
                        <span className={`status status--${s.toLowerCase()}`}>{s}</span>
                      </td>
                      <td className="row-action">
                        {!cert.revoked && !open && (
                          <button
                            className="btn btn--text-danger"
                            onClick={() => {
                              setRevoking(String(id));
                              setReason("");
                            }}
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                    {open && (
                      <tr className="revoke-row">
                        <td colSpan={6}>
                          <label className="inline">
                            Why are you revoking certificate {certNo(id)}?
                            <input
                              autoFocus
                              value={reason}
                              onChange={(e) => setReason(e.target.value)}
                              placeholder="This reason is public and permanent"
                            />
                          </label>
                          <button className="btn btn--danger" disabled={!reason.trim() || isPending(revokeTx)} onClick={() => revoke(id)}>
                            Revoke certificate
                          </button>
                          <button className="btn btn--quiet" onClick={() => setRevoking(null)}>
                            Keep it
                          </button>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
