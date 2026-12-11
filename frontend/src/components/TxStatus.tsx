import { explorerTx } from "../lib/chain";
import type { TxState } from "../lib/tx";

/** Shows pending / success / error state for a transaction. */
export default function TxStatus({ tx }: { tx: TxState }) {
  if (!tx) return null;
  if (tx.error)
    return (
      <p className="tx tx--error" role="alert">
        {tx.error}
      </p>
    );
  const link = tx.hash ? explorerTx(tx.hash) : null;
  const pending = tx.hash ? "Sent. Waiting for the network to confirm it." : "Confirm the transaction in your wallet.";
  return (
    <p className={`tx ${tx.done ? "tx--done" : "tx--pending"}`} role="status">
      {tx.done ? tx.message || "Done." : pending}{" "}
      {link && (
        <a href={link} target="_blank" rel="noreferrer">
          View on Etherscan
        </a>
      )}
    </p>
  );
}
