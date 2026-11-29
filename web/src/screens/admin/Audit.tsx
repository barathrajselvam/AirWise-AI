/** Audit log of administrative actions (who changed what, and when). */

import { useLoad } from './useLoad.ts';

export function Audit() {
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
