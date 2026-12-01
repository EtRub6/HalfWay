import { useEffect, useId, useRef, useState } from 'react';
import type React from 'react';
import type { AddressSuggestion } from '../types';
import { suggestAddresses } from '../api/geocode';
import { wait } from '../api/http';

type Props = {
  id: string;
  value: string;
  pinned: boolean;
  invalid: boolean;
  describedBy?: string;
  onType: (text: string) => void;
  onPick: (suggestion: AddressSuggestion) => void;
};

/**
 * An address box that suggests real addresses as you type (like Google Maps).
 * Picking a suggestion pins the exact spot, so the search never guesses the wrong building.
 * Typing freely still works: unpinned text is looked up when you search.
 */
export default function AddressInput({ id, value, pinned, invalid, describedBy, onType, onPick }: Props) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const typedRef = useRef(false); // only suggest after the user types, not for prefilled text

  // Fetch suggestions 250 ms after the user stops typing; cancel if they keep typing.
  useEffect(() => {
    if (!typedRef.current || pinned || value.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    (async () => {
      try {
        await wait(250, controller.signal);
        const results = await suggestAddresses(value, controller.signal);
        setSuggestions(results);
        setActive(-1);
        setOpen(true);
      } catch {
        /* cancelled or the service is down: just show no suggestions */
      }
    })();
    return () => controller.abort();
  }, [value, pinned]);

  function pick(s: AddressSuggestion) {
    onPick(s);
    setOpen(false);
    setSuggestions([]);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(i => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(i => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault(); // pick the suggestion instead of submitting the form
      pick(suggestions[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && suggestions.length > 0;

  return (
    <div className="address-box">
      <input
        id={id}
        value={value}
        placeholder="Street address, place, or town"
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={e => { typedRef.current = true; onType(e.target.value); }}
        onKeyDown={handleKeyDown}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)} /* let a click on a suggestion land first */
      />
      {pinned && <span className="pin-mark" title="Exact address picked">✓</span>}
      {showList && (
        <ul className="suggestions" id={listId} role="listbox">
          {suggestions.map((s, i) => (
            <li key={`${s.lat},${s.lon},${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={i === active ? 'active' : undefined}
              onMouseDown={e => { e.preventDefault(); pick(s); }}>
              <span className="sg-title">{s.title}</span>
              <span className="sg-detail">{s.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
