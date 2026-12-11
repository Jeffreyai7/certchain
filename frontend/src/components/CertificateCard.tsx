import type { ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { STATUS, certNo, explorerAddress, formatDate, shorten, type CertRecord } from "../lib/chain";
import { SEAL } from "../lib/guilloche";
import { Band, Rosette } from "./Guilloche";
import Stamp from "./Stamp";

type CertificateCardProps = CertRecord & {
  compact?: boolean;
  actions?: ReactNode;
};

const toGateway = (uri: string) => (uri.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${uri.slice(7)}` : uri);

/**
 * The certificate, drawn as a security document.
 * Props come from contract.verify(id): { id, status, cert, issuerName }.
 */
export default function CertificateCard({ id, status, cert, issuerName, compact = false, actions }: CertificateCardProps) {
  const statusName = STATUS[Number(status)].toLowerCase().replace(" ", "-");
  const verifyUrl = `${window.location.origin}${window.location.pathname}?id=${id}`;
  const holderLink = explorerAddress(cert.recipient);

  return (
    <article className={`doc doc--${statusName} ${compact ? "doc--compact" : ""}`}>
      <Band className="doc__band doc__band--top" />
      <div className="doc__body">
        <header className="doc__head">
          <div className="doc__issuer">
            <Rosette className="doc__seal" families={SEAL} strokeWidth={0.7} />
            <span>{issuerName || shorten(cert.issuer)}</span>
          </div>
          <span className="doc__number">No. {certNo(id)}</span>
        </header>

        <p className="doc__intro">This certifies that</p>
        <p className="doc__holder">{cert.recipientName}</p>
        <p className="doc__intro">has completed</p>
        <h3 className="doc__title">{cert.title}</h3>

        <dl className="doc__facts">
          <div>
            <dt>Issued</dt>
            <dd>{formatDate(cert.issuedAt)}</dd>
          </div>
          <div>
            <dt>Valid until</dt>
            <dd>{Number(cert.expiresAt) === 0 ? "No expiry" : formatDate(cert.expiresAt)}</dd>
          </div>
          <div>
            <dt>Held by</dt>
            <dd>
              {holderLink ? (
                <a href={holderLink} target="_blank" rel="noreferrer">
                  {shorten(cert.recipient)}
                </a>
              ) : (
                shorten(cert.recipient)
              )}
            </dd>
          </div>
        </dl>

        {cert.revoked && (
          <p className="doc__revoked">
            Revoked by the issuer{cert.revokeReason ? `. Reason given: ${cert.revokeReason}` : "."}
          </p>
        )}

        {(cert.metadataURI || !compact) && (
          <footer className="doc__foot">
            {!compact && (
              <div className="doc__qr">
                <QRCodeSVG value={verifyUrl} size={76} bgColor="transparent" fgColor="#172033" />
                <span>Scan to check this certificate on Ethereum</span>
              </div>
            )}
            {cert.metadataURI && (
              <a className="doc__attachment" href={toGateway(cert.metadataURI)} target="_blank" rel="noreferrer">
                Open attached document
              </a>
            )}
          </footer>
        )}

        <Stamp status={status} />
      </div>
      <Band className="doc__band doc__band--bottom" />
      {actions && <div className="doc__actions">{actions}</div>}
    </article>
  );
}
