import { useId } from "react";
import { Status } from "../lib/chain";

const WORDING: Partial<Record<Status, { ring: string; center: string }>> = {
  [Status.Valid]: { ring: "Verified on Ethereum", center: "Valid" },
  [Status.Revoked]: { ring: "Withdrawn by issuer", center: "Revoked" },
  [Status.Expired]: { ring: "No longer in force", center: "Expired" },
};

/** An ink stamp that presses onto the certificate once a check completes. */
export default function Stamp({ status }: { status: bigint | number }) {
  const id = useId();
  const words = WORDING[Number(status) as Status];
  if (!words) return null;
  const ring = `${words.ring}  ✦  ${words.ring}  ✦  `;
  return (
    <svg className={`stamp stamp--${words.center.toLowerCase()}`} viewBox="0 0 120 120" role="img" aria-label={words.center}>
      <defs>
        <path id={id} d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" />
      </defs>
      <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="60" cy="60" r="34" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <text className="stamp__ring">
        <textPath href={`#${id}`} textLength="272">
          {ring}
        </textPath>
      </text>
      <text className="stamp__center" x="60" y="65" textAnchor="middle">
        {words.center}
      </text>
    </svg>
  );
}
