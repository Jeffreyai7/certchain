import { useEffect, useState } from "react";
import type { CertChainContract, CertListMethod, CertRecord } from "./chain";

export interface CertificateList {
  items: CertRecord[];
  loading: boolean;
  error: string;
  reload: () => void;
}

interface Loaded {
  key: string; // which request these results belong to
  items: CertRecord[];
  error: string;
}

async function fetchCertificates(contract: CertChainContract, method: CertListMethod, address: string) {
  const ids = await contract[method](address);
  return Promise.all(
    [...ids].reverse().map(async (id): Promise<CertRecord> => {
      const [status, cert, issuerName] = await contract.verify(id);
      return { id, status, cert, issuerName };
    })
  );
}

/** Loads the certificates for a list-returning view (certificatesOf / certificatesIssuedBy), newest first. */
export default function useCertificates(
  contract: CertChainContract | undefined,
  method: CertListMethod,
  address: string | undefined
): CertificateList {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ key: "", items: [], error: "" });
  const key = contract && address ? `${method}:${address}:${version}` : "";

  useEffect(() => {
    if (!contract || !address) return;
    let cancelled = false;
    fetchCertificates(contract, method, address).then(
      (items) => !cancelled && setLoaded({ key, items, error: "" }),
      (err: { shortMessage?: string; message?: string }) =>
        !cancelled &&
        setLoaded((prev) => ({ key, items: prev.items, error: err?.shortMessage || err?.message || "Could not load certificates." }))
    );
    return () => {
      cancelled = true;
    };
  }, [contract, method, address, key]);

  // Keep showing the previous list while a reload is in flight.
  const current = loaded.key === key;
  return {
    items: key ? loaded.items : [],
    loading: !!key && !current,
    error: current ? loaded.error : "",
    reload: () => setVersion((v) => v + 1),
  };
}
