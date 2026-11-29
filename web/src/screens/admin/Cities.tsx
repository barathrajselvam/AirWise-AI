/** Admin city management: add cities to the directory, feature them as pilot cities on the picker, or disable them. */

import { useState } from 'preact/hooks';
import { CityPicker } from '../../components/CityPicker.tsx';
import { api, errorText } from '../../lib/api.ts';
import { showToast } from '../../lib/store.ts';
import { useLoad } from './useLoad.ts';

export interface CityRow {
  id: string;
  name: string;
  name_hi: string;
  state: string;
  population: number | null;
  enabled: number;
  featured: number;
  source: string;
}

export function Cities() {
  const [d, load] = useLoad<{ cities: CityRow[] }>('/admin/cities');
  const [pick, setPick] = useState('');
  const toggle = async (id: string, patch: { enabled?: boolean; featured?: boolean }) => {
    try {
      await api(`/admin/cities/${encodeURIComponent(id)}`, 'PATCH', patch);
      load();
    } catch (err) {
      showToast(errorText(err));
    }
  };
  return (
    <div class="stack">
      <div class="panel">
        <h2>Feature a city</h2>
        <p class="small muted">
          Search any Indian city (GeoNames data via the Open-Meteo Geocoding API). Featured cities appear in everyone&apos;s city picker before they type. People can still use any city without it being featured.
        </p>
        <CityPicker
          id="admin-city"
          label="City"
          value={pick}
          onChange={async (c) => {
            setPick(c.id);
            try {
              await api('/admin/cities', 'POST', { id: c.id });
              showToast(`${c.name} is now featured`);
              load();
            } catch (err) {
              showToast(errorText(err));
            }
          }}
        />
      </div>
      <div class="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">City</th>
              <th scope="col">State</th>
              <th scope="col">Population</th>
              <th scope="col">Source</th>
              <th scope="col">Featured</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {d?.cities.map((c) => (
              <tr key={c.id}>
                <td>
                  {c.name} <span class="muted">({c.name_hi})</span>
                </td>
                <td>{c.state}</td>
                <td>{c.population ? c.population.toLocaleString('en-IN') : '—'}</td>
                <td>{c.source === 'seed' ? 'Pilot' : 'Directory'}</td>
                <td>
                  <label class="check">
                    <input type="checkbox" checked={!!c.featured} onChange={(e) => toggle(c.id, { featured: (e.target as HTMLInputElement).checked })} />
                    <span class="sr-only">Feature {c.name}</span>
                  </label>
                </td>
                <td>
                  <button type="button" class={`btn btn-small ${c.enabled ? 'btn-ghost' : ''}`} onClick={() => toggle(c.id, { enabled: !c.enabled })}>
                    {c.enabled ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
