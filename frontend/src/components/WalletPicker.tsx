import { useEffect, useRef, type RefObject } from "react";
import type { WalletOption } from "../lib/chain";

interface WalletPickerProps {
  wallets: WalletOption[];
  onPick: (wallet: WalletOption) => void;
  onClose: () => void;
  /** The element the menu hangs from; clicks inside it don't count as "outside". */
  anchorRef: RefObject<HTMLElement | null>;
}

/** Menu of installed wallets, shown when more than one is available. */
export default function WalletPicker({ wallets, onPick, onClose, anchorRef }: WalletPickerProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Move focus into the menu when it opens.
  useEffect(() => {
    menuRef.current?.querySelector("button")?.focus();
  }, []);

  // Close on Escape or a click outside.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onClose();
      anchorRef.current?.querySelector("button")?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!anchorRef.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [onClose, anchorRef]);

  return (
    <div className="wallet-picker" ref={menuRef} role="dialog" aria-label="Choose a wallet">
      <p className="wallet-picker__title">Choose a wallet</p>
      <ul className="wallet-picker__list">
        {wallets.map((w) => (
          <li key={w.id}>
            <button className="wallet-picker__option" onClick={() => onPick(w)}>
              {w.icon ? (
                <img className="wallet-picker__icon" src={w.icon} alt="" width={24} height={24} />
              ) : (
                <span className="wallet-picker__icon" aria-hidden="true" />
              )}
              {w.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
