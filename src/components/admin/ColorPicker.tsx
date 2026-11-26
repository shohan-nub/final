"use client";

import { validHex } from "@/lib/portfolio/theme";
import styles from "./admin.module.css";

export default function ColorPicker({ name, label, hex, preview, onChange, disabled }: {
  name: string; label: string; hex: string; preview: string; onChange: (value: string) => void; disabled: boolean;
}) {
  return <div className={styles.colorRow}>
    <label htmlFor={"hex-" + name}>{label}</label>
    <input type="color" aria-label={label + " color picker"} value={preview} disabled={disabled} onInput={event => onChange(event.currentTarget.value)}
      onChange={event => onChange(event.target.value)} />
    <input id={"hex-" + name} className={styles.hex} aria-label={label + " hex color"} value={hex} maxLength={7} spellCheck={false}
      aria-invalid={!validHex(hex)} disabled={disabled} onChange={event => onChange(event.target.value)} />
  </div>;
}
