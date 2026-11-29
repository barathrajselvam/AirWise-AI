/** Signed-in account page: preferences, alert threshold, household, data export, sign-out and account deletion. */

import { useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { catLabel, L, tr } from '../../lib/i18n.ts';
import { household, lang, loadSession, local, showToast, unread, user } from '../../lib/store.ts';
import type { AqiCategory } from '../../lib/types.ts';
import { HouseholdPanel } from './HouseholdPanel.tsx';

export const THRESHOLDS: Array<{ min: number; cat: AqiCategory }> = [
  { min: 101, cat: 'moderate' },
  { min: 201, cat: 'poor' },
  { min: 301, cat: 'very_poor' },
  { min: 401, cat: 'severe' },
];

export function SignedIn() {
  const u = user.value!;
  const [name, setName] = useState(u.name);
  const [threshold, setThreshold] = useState(u.alert_threshold);
  const [browserAlerts, setBrowserAlerts] = useState<boolean>(local.get('browserAlerts', false));

  const savePrefs = async (e: Event) => {
    e.preventDefault();
    try {
      await api('/users/me', 'PATCH', { name, language: lang.value, alertThreshold: threshold });
      if (browserAlerts && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
      local.set('browserAlerts', browserAlerts);
      await loadSession();
      showToast(tr('saved'));
    } catch (err) {
      showToast(errorText(err));
    }
  };

  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>{u.name}</h1>
        <p class="muted">{u.email}</p>
      </header>
      <div class="two-col">
        <div class="section">
          <HouseholdPanel />
        </div>
        <div class="section">
          <form class="panel" onSubmit={savePrefs}>
            <h2>{tr('preferences')}</h2>
            <div class="field">
              <label for="ac-name">{tr('name')}</label>
              <input id="ac-name" type="text" maxLength={80} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
            </div>
            <fieldset class="field">
              <legend>{tr('alert_at')}</legend>
              <div class="chips">
                {THRESHOLDS.map((t) => (
                  <button key={t.min} type="button" class="chip" aria-pressed={threshold === t.min} onClick={() => setThreshold(t.min)}>
                    {catLabel(t.cat)} ({t.min}+)
                  </button>
                ))}
              </div>
            </fieldset>
            <label class="check">
              <input type="checkbox" checked={browserAlerts} onChange={(e) => setBrowserAlerts((e.target as HTMLInputElement).checked)} />
              {tr('browser_alerts')}
            </label>
            <div>
              <button class="btn" type="submit">
                {tr('save')}
              </button>
            </div>
          </form>

          <section class="panel" aria-labelledby="data">
            <h2 id="data">{tr('your_data')}</h2>
            <p class="small">{tr('privacy_note')}</p>
            <div class="row">
              <a class="btn btn-ghost" href="/api/v1/users/me/export" download>
                {tr('export_data')}
              </a>
              <button
                type="button"
                class="btn btn-ghost"
                onClick={async () => {
                  await api('/auth/logout', 'POST');
                  user.value = null;
                  household.value = null;
                  unread.value = 0;
                }}
              >
                {tr('signout')}
              </button>
            </div>
            <div>
              <button
                type="button"
                class="btn btn-danger"
                onClick={async () => {
                  if (!confirm(tr('delete_confirm'))) return;
                  await api('/users/me', 'DELETE');
                  user.value = null;
                  household.value = null;
                  showToast(L('Account deleted', 'खाता हटाया गया'));
                }}
              >
                {tr('delete_account')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
