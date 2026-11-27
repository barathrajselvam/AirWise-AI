import { useEffect, useRef, useState } from 'preact/hooks';
import { api } from '../lib/api.ts';
import { cities, cityLabel, lang, rememberCity } from '../lib/store.ts';
import type { City } from '../lib/types.ts';

interface Props {
  id: string;
  value: string;
  onChange: (city: City) => void;
  label: string;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
}

const L = (en: string, hi: string) => (lang.value === 'hi' ? hi : en);
const formatPop = (n: number | null | undefined) =>
  n ? new Intl.NumberFormat(lang.value === 'hi' ? 'hi-IN' : 'en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : null;

/**
 * Search-as-you-type city picker (ARIA 1.2 combobox with a listbox popup).
 * Empty input shows featured cities; typing searches all Indian cities via the API.
 */
export function CityPicker({ id, value, onChange, label, hideLabel }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<City[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `${id}-list`;

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults(cities.value);
      setActive(0);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      api<{ cities: City[]; directoryAvailable: boolean }>(`/cities/search?q=${encodeURIComponent(q)}`, 'GET', undefined, controller.signal)
        .then((r) => {
          setResults(r.cities);
          setUnavailable(!r.directoryAvailable);
          setActive(0);
        })
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query, open, cities.value]);

  const choose = (city: City) => {
    rememberCity(city);
    onChange(city);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && open && results[active]) {
      e.preventDefault();
      choose(results[active]!);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  const shown = open ? query : cityLabel(value);
  const activeId = open && results[active] ? `${id}-opt-${active}` : undefined;

  return (
    <div class="city-picker">
      <label for={id} class={hideLabel ? 'sr-only' : 'field-label'}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellcheck={false}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={activeId}
        placeholder={open ? L('Search any city in India', 'भारत का कोई भी शहर खोजें') : undefined}
        value={shown}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onInput={(e) => {
          setQuery((e.target as HTMLInputElement).value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div class="city-popup">
          <ul id={listId} role="listbox" aria-label={label}>
            {results.map((c, i) => (
              <li
                key={c.id}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                data-current={String(c.id === value)}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(c)}
              >
                <span class="city-name">{lang.value === 'hi' ? c.name_hi : c.name}</span>
                <span class="city-meta">
                  {lang.value === 'hi' ? c.state_hi ?? c.state : c.state}
                  {formatPop(c.population) ? `, ${formatPop(c.population)} ${L('people', 'लोग')}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p class="city-status" role="status">
            {loading
              ? L('Searching…', 'खोज रहे हैं…')
              : query.trim().length < 2
                ? L('Pilot cities. Type to search all of India.', 'पायलट शहर। पूरे भारत में खोजने के लिए टाइप करें।')
                : results.length === 0
                  ? L('No city found. Check the spelling or try a nearby larger city.', 'कोई शहर नहीं मिला। वर्तनी जाँचें या पास का बड़ा शहर आज़माएँ।')
                  : unavailable
                    ? L('City search is offline. Showing saved cities only.', 'शहर खोज अभी बंद है। केवल सहेजे गए शहर दिख रहे हैं।')
                    : L(`${results.length} cities. City data from GeoNames via Open-Meteo.`, `${results.length} शहर। शहर डेटा GeoNames (Open-Meteo के ज़रिए)।`)}
          </p>
        </div>
      )}
    </div>
  );
}
