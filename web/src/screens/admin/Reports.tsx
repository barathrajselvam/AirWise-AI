/** Admin moderation queue for community pollution reports. */

import { useState } from 'preact/hooks';
import { api } from '../../lib/api.ts';
import { useLoad } from './useLoad.ts';

export function Reports() {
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
