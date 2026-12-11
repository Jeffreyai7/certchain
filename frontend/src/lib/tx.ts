import type { BaseContract, ContractTransactionReceipt, ContractTransactionResponse } from "ethers";
import { readableError } from "./chain";

/** Progress of one transaction, as shown by <TxStatus>. null means nothing to show. */
export type TxState = { done?: boolean; hash?: string; message?: string; error?: string } | null;

/** Sends a transaction and reports progress through setTx. Returns the receipt, or null on failure. */
export async function sendTx(
  setTx: (tx: TxState) => void,
  fn: () => Promise<ContractTransactionResponse>,
  successMessage: string,
  contract?: BaseContract
): Promise<ContractTransactionReceipt | null> {
  setTx({ done: false });
  try {
    const tx = await fn();
    setTx({ done: false, hash: tx.hash });
    const receipt = await tx.wait();
    setTx({ done: true, hash: tx.hash, message: successMessage });
    return receipt;
  } catch (err) {
    setTx({ error: readableError(err, contract) });
    return null;
  }
}

/** True while a transaction is waiting for the wallet or the network. */
export const isPending = (tx: TxState): boolean => !!tx && !tx.done && !tx.error;
