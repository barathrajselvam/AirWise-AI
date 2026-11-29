/** Admin overview: platform totals, the active AI engine and AQI method, and the impact factor table. */

import { useLoad } from './useLoad.ts';

export function Overview() {
  const [d] = useLoad<Record<string, unknown> & { aqiMethodology: { name: string; version: string; severeBandUpperBounds: string } }>('/admin/overview');
  const [f] = useLoad<{ methodVersion: string; modes: Record<string, { co2ePerKm: number; costPerKm: number; source: string }>; grid: { kgPerKwh: number; source: string }; lpg: { kgCo2PerKg: number; source: string } }>('/admin/factors');
  if (!d) return <div class="skeleton skeleton-card" />;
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
