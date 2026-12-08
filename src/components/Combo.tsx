import { useEffect, useMemo, useRef, useState } from 'react';

export interface ComboOption {
  value: string;
  hint?: string;   // shown in grey after the value
  key?: string;    // unique key when the same value appears twice
}

interface Props {
  value: string;
  options: ComboOption[];
  onChange: (text: string) => void;          // every keystroke
  onPick?: (o: ComboOption) => void;         // an option chosen from the list
  onBlur?: () => void;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  ariaLabel?: string;
}

const MAX_RENDER = 80; // keep the list light; typing narrows it further

/** A small text box with a compact, scrollable suggestion list (replaces the browser's full-screen one). */
export default function Combo({ value, options, onChange, onPick, onBlur, placeholder, inputMode, ariaLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const shown = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options.slice(0, MAX_RENDER);
    const starts: ComboOption[] = [], has: ComboOption[] = [];
    for (const o of options) {
      const v = o.value.toLowerCase(), h = (o.hint ?? '').toLowerCase();
      if (v.startsWith(q)) starts.push(o);
      else if (v.includes(q) || h.includes(q)) has.push(o);
    }
    return [...starts, ...has].slice(0, MAX_RENDER);
  }, [value, options]);

  // hide when the only suggestion is exactly what's typed
  const exact = shown.length === 1 && shown[0].value.toLowerCase() === value.trim().toLowerCase();
  const visible = open && shown.length > 0 && !exact;

  useEffect(() => { setHi(0); }, [value]);
  useEffect(() => {
    if (!visible) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hi, visible]);
  useEffect(() => {
    if (visible) listRef.current?.scrollIntoView({ block: 'nearest' });
  }, [visible]);

  function pick(o: ComboOption) {
    onChange(o.value);
    onPick?.(o);
    setOpen(false);
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && visible) { e.preventDefault(); if (shown[hi]) pick(shown[hi]); }
    else if (e.key === 'Escape') setOpen(false);
  }

  return (
    <div className="combo">
      <input
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-label={ariaLabel}
        autoComplete="off"
        role="combobox"
        aria-expanded={visible}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => { setOpen(false); onBlur?.(); }}
        onKeyDown={onKey}
      />
      {visible && (
        <ul className="combo-list" ref={listRef} role="listbox">
          {shown.map((o, i) => (
            <li
              key={o.key ?? o.value}
              data-i={i}
              role="option"
              aria-selected={i === hi}
              className={i === hi ? 'on' : ''}
              // mousedown (not click) so the input doesn't lose focus first
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}
              // stop the surrounding <label> from re-clicking the input (which would reopen the list)
              onClick={(e) => e.preventDefault()}
              onMouseEnter={() => setHi(i)}
            >
              <span>{o.value}</span>
              {o.hint && <small>{o.hint}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
