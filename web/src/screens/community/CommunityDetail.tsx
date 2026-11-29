/**
 * One community's page: collective impact, pollution reports (which coordinators verify or reject)
 * and upcoming activities. Reports never show who filed them, except to the reporter ("your report").
 */

import { useEffect, useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { L, tr } from '../../lib/i18n.ts';
import { lang, user } from '../../lib/store.ts';
import { ActivityForm } from './ActivityForm.tsx';
import { ReportForm } from './ReportForm.tsx';
import { type Detail, catName } from './types.ts';

export function CommunityDetail({ id }: { id: number }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () =>
    api<Detail>(`/community/communities/${id}`)
      .then(setD)
      .catch((e) => setError(errorText(e)));
  useEffect(() => {
    load();
  }, [id, user.value?.id]);

  if (error) return <div class="page"><p class="error">{error}</p></div>;
  if (!d) return <div class="page"><div class="skeleton skeleton-block" /></div>;

  const maxCat = Math.max(1, ...d.reportsByCategory.map((c) => c.n));

  return (
    <div class="page">
      <header class="page-head">
        <a href="#/community" class="small">
          {tr('community_title')}
        </a>
        <h1 tabIndex={-1}>{d.community.name}</h1>
        <p>{d.community.area}</p>
        <div class="row">
          {user.value && !d.myRole && (
            <button
              type="button"
              class="btn"
              onClick={async () => {
                await api(`/community/communities/${id}/join`, 'POST');
                load();
              }}
            >
              {tr('join')}
            </button>
          )}
          {d.myRole === 'member' && (
            <button
              type="button"
              class="btn btn-ghost btn-small"
              onClick={async () => {
                await api(`/community/communities/${id}/leave`, 'POST');
                load();
              }}
            >
              {tr('leave')}
            </button>
          )}
        </div>
      </header>

      <section class="panel" aria-labelledby="collective">
        <h2 id="collective">{tr('collective')}</h2>
        <div class="stats">
          <div class="stat">
            <strong>{d.stats.members}</strong>
            <span class="small muted">{tr('members')}</span>
          </div>
          <div class="stat">
            <strong>{d.stats.participants}</strong>
            <span class="small muted">{L('Households taking action', 'काम करने वाले परिवार')}</span>
          </div>
          <div class="stat">
            <strong>{d.stats.actions}</strong>
            <span class="small muted">{tr('actions_logged')}</span>
          </div>
          <div class="stat">
            <strong>{d.stats.co2eKg} kg</strong>
            <span class="small muted">{tr('co2_avoided')}</span>
          </div>
        </div>
        <p class="xs muted">{d.note}</p>
      </section>

      <div class="two-col">
        <section class="section" aria-labelledby="reports">
          <h2 id="reports">{L('Reports', 'शिकायतें')}</h2>
          {d.reportsByCategory.length > 0 && (
            <div class="panel">
              {d.reportsByCategory.map((c) => (
                <div class="meter" key={c.category}>
                  <span class="row row-between">
                    <span>{catName(c.category)}</span>
                    <span>{c.n}</span>
                  </span>
                  <span class="meter-track" aria-hidden="true">
                    <span class="meter-fill grow-x" style={{ display: 'block', '--pct': `${(c.n / maxCat) * 100}%`, '--c': 'var(--aqi-poor)' }} />
                  </span>
                </div>
              ))}
            </div>
          )}
          <div class="panel">
            {d.reports.length === 0 && <p class="muted">{L('No reports yet.', 'अभी कोई शिकायत नहीं।')}</p>}
            <ul class="list">
              {d.reports.map((r) => (
                <li key={r.id}>
                  <span class="row row-between">
                    <strong>{catName(r.category)}</strong>
                    <span class={`pill ${r.status === 'verified' ? 'pill-ok' : 'pill-warn'}`}>{tr(r.status)}</span>
                  </span>
                  <p class="small">{r.description}</p>
                  <span class="xs muted">
                    {r.locationText}
                    {r.mine ? `, ${L('your report', 'आपकी शिकायत')}` : ''}
                  </span>
                  {d.canModerate && (
                    <div class="row">
                      {(['verified', 'rejected'] as const).map((s) =>
                        r.status === s ? null : (
                          <button
                            key={s}
                            type="button"
                            class={`btn btn-small ${s === 'rejected' ? 'btn-danger' : 'btn-ghost'}`}
                            onClick={async () => {
                              await api(`/community/reports/${r.id}`, 'PATCH', { status: s });
                              load();
                            }}
                          >
                            {s === 'verified' ? tr('verify') : tr('reject_report')}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {d.myRole && <ReportForm communityId={id} onDone={load} />}
        </section>

        <section class="section" aria-labelledby="activities">
          <h2 id="activities">{tr('activities')}</h2>
          <div class="panel">
            {d.activities.length === 0 && <p class="muted">{L('Nothing planned yet.', 'अभी कुछ तय नहीं।')}</p>}
            <ul class="list">
              {d.activities.map((a) => (
                <li key={a.id}>
                  <strong>{a.title}</strong>
                  <span class="small muted">
                    {new Date(a.happensOn).toLocaleDateString(lang.value === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, {a.participants} {L('going', 'आ रहे हैं')}
                  </span>
                  {a.description && <p class="small">{a.description}</p>}
                  {d.myRole && (
                    <div>
                      <button
                        type="button"
                        class={`btn btn-small ${a.joined ? 'btn-ghost' : ''}`}
                        onClick={async () => {
                          await api(`/community/activities/${a.id}/join`, 'POST');
                          load();
                        }}
                      >
                        {a.joined ? tr('not_going') : tr('going')}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {d.canModerate && <ActivityForm communityId={id} onDone={load} />}
        </section>
      </div>
    </div>
  );
}
