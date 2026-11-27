import { useEffect, useState } from 'preact/hooks';
import { CityPicker } from '../components/CityPicker.tsx';
import { api, errorText } from '../lib/api.ts';
import { showToast, user } from '../lib/store.ts';

type Tab = 'overview' | 'cities' | 'users' | 'reports' | 'agents' | 'audit';
const TABS: Array<[Tab, string]> = [
  ['overview', 'Overview'],
  ['cities', 'Cities'],
  ['users', 'Users'],
  ['reports', 'Reports'],
  ['agents', 'AI agents'],
  ['audit', 'Audit log'],
];

/** Admin portal. English only; it is used by platform staff. */
export function Admin() {
  const [tab, setTab] = useState<Tab>('overview');
  if (user.value?.role !== 'admin') {
    return (
      <div class="page">
        <h1 tabIndex={-1}>Admin</h1>
        <p>You need an administrator account to see this page.</p>
      </div>
    );
  }
  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>Admin portal</h1>
        <p>Manage cities, people, community reports and AI quality.</p>
      </header>
      <div class="tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" class="chip" aria-selected={tab === key} aria-pressed={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'overview' && <Overview />}
        {tab === 'cities' && <Cities />}
        {tab === 'users' && <Users />}
        {tab === 'reports' && <Reports />}
        {tab === 'agents' && <Agents />}
        {tab === 'audit' && <Audit />}
      </div>
    </div>
  );
}

function useLoad<T>(path: string, deps: unknown[] = []): [T | null, () => void] {
  const [data, setData] = useState<T | null>(null);
  const load = () => {
    api<T>(path)
      .then(setData)
      .catch((e) => showToast(errorText(e)));
  };
  useEffect(load, [path, ...deps]);
  return [data, load];
}

function Overview() {
  const [d] = useLoad<Record<string, unknown> & { aqiMethodology: { name: string; version: string; severeBandUpperBounds: string } }>('/admin/overview');
  const [f] = useLoad<{ methodVersion: string; modes: Record<string, { co2ePerKm: number; costPerKm: number; source: string }>; grid: { kgPerKwh: number; source: string }; lpg: { kgCo2PerKg: number; source: string } }>('/admin/factors');
  if (!d) return <div class="skeleton" style={{ height: '120px' }} />;
  const stats: Array<[string, unknown]> = [
    ['Users', d.users],
    ['Households', d.households],
    ['Communities', d.communities],
    ['Reports to review', d.pendingReports],
    ['Actions logged', d.actions],
    ['Sensors', d.sensors],
  ];
  return (
    <div class="stack">
      <div class="panel">
        <div class="stats">
          {stats.map(([k, v]) => (
            <div class="stat" key={k}>
              <strong>{String(v)}</strong>
              <span class="small muted">{k}</span>
            </div>
          ))}
        </div>
        <p class="small">
          AI engine: <strong>{String(d.aiEngine)}</strong>. AQI: {d.aqiMethodology.name} ({d.aqiMethodology.version}). Severe band closed at {d.aqiMethodology.severeBandUpperBounds}.
        </p>
      </div>
      {f && (
        <div class="panel">
          <h2>Impact factors ({f.methodVersion})</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Mode</th>
                  <th scope="col">kg CO₂e / pkm</th>
                  <th scope="col">₹ / km</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(f.modes).map(([m, v]) => (
                  <tr key={m}>
                    <td>{m}</td>
                    <td>{v.co2ePerKm}</td>
                    <td>{v.costPerKm}</td>
                    <td>{v.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="small">Grid: {f.grid.kgPerKwh} kg/kWh ({f.grid.source}). LPG: {f.lpg.kgCo2PerKg} kg CO₂/kg ({f.lpg.source}).</p>
        </div>
      )}
    </div>
  );
}

interface CityRow {
  id: string;
  name: string;
  name_hi: string;
  state: string;
  population: number | null;
  enabled: number;
  featured: number;
  source: string;
}

function Cities() {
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

function Users() {
  const [q, setQ] = useState('');
  const [d, load] = useLoad<{ users: Array<{ id: number; email: string; name: string; role: string; created_at: string }> }>(`/admin/users?q=${encodeURIComponent(q)}`);
  return (
    <div class="panel">
      <div class="field">
        <label for="usr-q">Search by name or email</label>
        <input id="usr-q" type="text" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
            </tr>
          </thead>
          <tbody>
            {d?.users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  <label class="sr-only" for={`role-${u.id}`}>
                    Role for {u.name}
                  </label>
                  <select
                    id={`role-${u.id}`}
                    value={u.role}
                    disabled={u.id === user.value?.id}
                    onChange={async (e) => {
                      try {
                        await api(`/admin/users/${u.id}`, 'PATCH', { role: (e.target as HTMLSelectElement).value });
                        showToast('Role updated');
                      } catch (err) {
                        showToast(errorText(err));
                      }
                      load();
                    }}
                  >
                    <option value="user">User</option>
                    <option value="coordinator">Coordinator</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Reports() {
  const [status, setStatus] = useState('unverified');
  const [d, load] = useLoad<{ reports: Array<{ id: number; category: string; description: string; locationText: string; community: string; createdAt: string }> }>(`/admin/reports?status=${status}`);
  return (
    <div class="stack">
      <div class="chips" role="group" aria-label="Report status">
        {['unverified', 'verified', 'rejected'].map((s) => (
          <button key={s} type="button" class="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
            {s[0]!.toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>
      <div class="panel">
        {d?.reports.length === 0 && <p class="muted">No reports with this status.</p>}
        <ul class="list">
          {d?.reports.map((r) => (
            <li key={r.id}>
              <strong>
                {r.category.replace('_', ' ')} in {r.community}
              </strong>
              <p class="small">{r.description}</p>
              <span class="xs muted">{r.locationText}</span>
              <div class="row">
                {status !== 'verified' && (
                  <button
                    type="button"
                    class="btn btn-ghost btn-small"
                    onClick={async () => {
                      await api(`/community/reports/${r.id}`, 'PATCH', { status: 'verified' });
                      load();
                    }}
                  >
                    Verify
                  </button>
                )}
                {status !== 'rejected' && (
                  <button
                    type="button"
                    class="btn btn-danger btn-small"
                    onClick={async () => {
                      await api(`/community/reports/${r.id}`, 'PATCH', { status: 'rejected' });
                      load();
                    }}
                  >
                    Reject
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Agents() {
  const [d] = useLoad<{
    window: string;
    totals: { runs: number; avgLatencyMs: number; llmRuns: number; revised: number };
    byIntent: Array<{ intent: string; n: number; avgMs: number }>;
    feedback: Array<{ action: string; n: number }>;
  }>('/admin/agents/metrics');
  if (!d) return <div class="skeleton" style={{ height: '120px' }} />;
  const max = Math.max(1, ...d.byIntent.map((i) => i.n));
  return (
    <div class="stack">
      <div class="panel">
        <div class="stats">
          <div class="stat">
            <strong>{d.totals.runs}</strong>
            <span class="small muted">Questions ({d.window})</span>
          </div>
          <div class="stat">
            <strong>{d.totals.avgLatencyMs} ms</strong>
            <span class="small muted">Average response</span>
          </div>
          <div class="stat">
            <strong>{d.totals.llmRuns}</strong>
            <span class="small muted">Answered by Gemini</span>
          </div>
          <div class="stat">
            <strong>{d.totals.revised}</strong>
            <span class="small muted">Drafts replaced by safety check</span>
          </div>
        </div>
      </div>
      <div class="panel">
        <h2>Questions by intent</h2>
        {d.byIntent.map((i) => (
          <div class="meter" key={i.intent}>
            <span class="row" style={{ justifyContent: 'space-between' }}>
              <span>{i.intent.replace('_', ' ')}</span>
              <span>
                {i.n}, {i.avgMs} ms
              </span>
            </span>
            <span class="meter-track" aria-hidden="true">
              <span class="meter-fill grow-x" style={{ display: 'block', '--pct': `${(i.n / max) * 100}%` }} />
            </span>
          </div>
        ))}
        {d.feedback.length > 0 && (
          <p class="small">
            Recommendation feedback: {d.feedback.map((f) => `${f.action.replace('recommendation.', '')} ${f.n}`).join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}

function Audit() {
  const [d] = useLoad<{ entries: Array<{ id: number; action: string; resource: string; detail: string; createdAt: string; actor: string | null }> }>('/admin/audit');
  return (
    <div class="panel table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">When (UTC)</th>
            <th scope="col">Who</th>
            <th scope="col">Action</th>
            <th scope="col">Resource</th>
          </tr>
        </thead>
        <tbody>
          {d?.entries.map((e) => (
            <tr key={e.id}>
              <td>{e.createdAt}</td>
              <td>{e.actor ?? 'system'}</td>
              <td>{e.action}</td>
              <td>
                {e.resource} {e.detail && <span class="muted">({e.detail})</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
