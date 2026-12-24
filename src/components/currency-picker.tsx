"use client";

import { useId, useState, type KeyboardEvent } from "react";
import type { Currency } from "@/domain/market";
import styles from "./currency-picker.module.css";

type Props = { label: string; currencies: Currency[]; value: Currency | null; onChange: (currency: Currency) => void };

const LIMIT = 50;

/** 名前の一部で絞り込める通貨の選択欄（WAI-ARIA の combobox）。 */
export function CurrencyPicker({ label, currencies, value, onChange }: Props) {
  const id = useId();
  // null は選択中の通貨を表示しているだけの状態。文字列なら絞り込みの途中。
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const open = query !== null;
  const terms = (query ?? "").normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
  const matches = open ? currencies.filter((c) => terms.every((t) => c.name.toLowerCase().includes(t))) : [];
  const shown = matches.slice(0, LIMIT);

  const search = (text: string) => {
    setQuery(text);
    setActive(0);
  };
  const choose = (currency: Currency) => {
    onChange(currency);
    setQuery(null);
  };
  const move = (position: number) => {
    const next = Math.max(0, Math.min(position, shown.length - 1));
    setActive(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (open) move(active + (e.key === "ArrowDown" ? 1 : -1));
      else search("");
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const currency = shown[active];
      if (currency) choose(currency);
    } else if (e.key === "Escape") {
      setQuery(null);
    }
  };

  return (
    <div className={styles.picker}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && shown.length > 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query ?? value?.name ?? ""}
        placeholder={value?.name ?? "英語名の一部で探す"}
        onClick={() => !open && search("")}
        onChange={(e) => search(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setQuery(null)}
      />
      {open && (
        <div className={styles.popup}>
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {shown.map((c, i) => (
              <li
                key={c.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                // 押した瞬間に入力欄からフォーカスが外れると、選ぶ前に一覧が閉じてしまう。
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(c)}
              >
                {c.name}
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p>見つかりません。英語名の一部で探してください。</p>}
          {matches.length > LIMIT && <p>ほか {matches.length - LIMIT} 種類。文字を入れると絞り込めます。</p>}
        </div>
      )}
    </div>
  );
}
