import { useEffect, useRef, useState, type FormEvent } from "react";
import { Status, certNo, getReadContract, readableError, type CertChainContract, type CertRecord } from "../lib/chain";
import CertificateCard from "./CertificateCard";
import { Rosette } from "./Guilloche";

const VERDICT: Partial<Record<Status, string>> = {
  [Status.Valid]: "This certificate is genuine and still valid.",
  [Status.Revoked]: "This certificate was real, but the issuer has revoked it.",
  [Status.Expired]: "This certificate was real, but it has expired.",
};

const BAD_ID = "Certificate numbers are digits only, for example 000012.";

/** Accepts "12", "000012" or "No. 000012"; returns the bare number, or null if it isn't one. */
function parseCertId(raw: string): string | null {
  const certId = raw.trim().replace(/^no\.?\s*/i, "").replace(/^0+(?=\d)/, "");
  return /^\d+$/.test(certId) ? certId : null;
}

const idFromUrl = () => new URLSearchParams(window.location.search).get("id") || "";

export default function VerifyPage() {
  // A certificate link or QR code opens this page with ?id=…, so the check starts straight away.
  const [initialId] = useState(idFromUrl);
  const [id, setId] = useState(initialId);
  const [result, setResult] = useState<CertRecord | null>(null);
  const [error, setError] = useState(() => (initialId && !parseCertId(initialId) ? BAD_ID : ""));
  const [loading, setLoading] = useState(() => !!parseCertId(initialId));
  const resultRef = useRef<HTMLDivElement>(null);

  // Bring the answer into view once it arrives.
  useEffect(() => {
    if (!result || !resultRef.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [result]);

  // Initial check for ?id=…; loading/error were already set by the state initialisers above.
  useEffect(() => {
    const certId = parseCertId(initialId);
    if (certId) void check(certId);
  }, [initialId]);

  /** Asks the contract about one certificate. Only sets state after the network answers. */
  async function check(certId: string) {
    let contract: CertChainContract | undefined;
    try {
      contract = getReadContract();
      const [status, cert, issuerName] = await contract.verify(certId);
      setResult({ id: certId, status, cert, issuerName });
      const url = new URL(window.location.href);
      url.searchParams.set("id", certId);
      window.history.replaceState({}, "", url);
    } catch (err) {
      setError(`Couldn't reach Ethereum to check this. ${readableError(err, contract)}`);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const certId = parseCertId(id);
    if (!certId) {
      setError(BAD_ID);
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    void check(certId);
  }

  const status = result ? (Number(result.status) as Status) : null;
  const found = result !== null && status !== Status.NotFound;

  return (
    <section className="verify">
      <div className="verify__hero">
        <div className="verify__copy">
          <h1>Check a certificate before you trust it.</h1>
          <p className="lede">
            Enter the number printed on the certificate, or scan its QR code. The answer comes straight from Ethereum,
            so nobody can edit it, including us.
          </p>
          <form className="lookup" onSubmit={onSubmit}>
            <label htmlFor="cert-id" className="lookup__label">
              Certificate number
            </label>
            <div className="lookup__row">
              <input
                id="cert-id"
                inputMode="numeric"
                autoComplete="off"
                placeholder="000001"
                value={id}
                onChange={(e) => setId(e.target.value)}
              />
              <button className="btn btn--ink" disabled={loading}>
                {loading ? "Checking" : "Check certificate"}
              </button>
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
          </form>
        </div>
        <Rosette className={`verify__rosette ${loading ? "is-spinning" : ""}`} />
      </div>

      <div aria-live="polite" ref={resultRef} className="answer">
        {result && status === Status.NotFound && (
          <div className="verdict verdict--missing">
            <h2>No certificate {certNo(result.id)} exists.</h2>
            <p>
              No institution has issued a certificate with this number. If someone gave it to you as proof, treat the
              certificate as fake and contact the school it claims to come from.
            </p>
          </div>
        )}
        {found && status !== null && (
          <div className="result">
            <p className={`verdict-line verdict-line--${status}`}>{VERDICT[status]}</p>
            <CertificateCard {...result} />
          </div>
        )}
      </div>
    </section>
  );
}
