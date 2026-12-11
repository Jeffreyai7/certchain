/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Read-only RPC used by the Verify page when the visitor has no wallet. */
  readonly VITE_RPC_URL?: string;
  /** Which deployment in src/contracts/addresses.json to use. Defaults to the first one. */
  readonly VITE_CHAIN_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
