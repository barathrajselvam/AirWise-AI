/**
 * My day screen: a timeline of actions timed to the cleanest forecast hours, with accept / not for me /
 * log-done controls, the household routine form, and the travel comparison.
 */
import { useEffect, useState } from 'preact/hooks';
import { ModeCompare } from '../components/ModeCompare.tsx';
import { ProfileForm } from '../components/ProfileForm.tsx';
import { ImpactPills } from '../components/RecList.tsx';
import { api, errorText } from '../lib/api.ts';
import { catColor } from '../lib/aqi.ts';
import { modeLabel, tr } from '../lib/i18n.ts';
import { cityId, env, guestProfile, household, lang, local, profile, profilePayload, showToast, user } from '../lib/store.ts';
import type { DailyPlan, HouseholdView, PlanItem, Profile, RouteComparison, TravelMode } from '../lib/types.ts';

type Status = 'accepted' | 'rejected';

export function Day() {
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [logged, setLogged] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setError(null);
    api<DailyPlan>('/planner/daily', 'POST', { cityId: cityId.value, lang: lang.value, profile: profilePayload.value })
      .then((p) => {
        setPlan(p);
        setStatuses(local.get(`plan:${p.date}`, {}));
      })
      .catch((e) => setError(errorText(e)));
  }, [cityId.value, lang.value, profilePayload.value, env.value?.fetchedAt, household.value?.profile]);

  const mark = (item: PlanItem, status: Status | null) => {
    if (!plan) return;
    const next = { ...statuses };
    if (status) next[item.id] = status;
    else delete next[item.id];
    setStatuses(next);
    local.set(`plan:${plan.date}`, next);
    if (status) api(`/recommendations/${item.id}/feedback`, 'POST', { verdict: status }).catch(() => undefined);
  };

  const logDone = async (item: PlanItem) => {
    const inputs = item.recommendation.impact?.inputs;
    if (!inputs) return;
    if (!user.value) {
      showToast(tr('signin_needed'));
      return;
    }
    try {
      await api('/impact/actions', 'POST', inputs);
      setLogged({ ...logged, [item.id]: true });
      showToast(lang.value === 'hi' ? 'प्रभाव में जोड़ा गया' : 'Added to your impact');
    } catch (e) {
      showToast(errorText(e));
    }
  };

  const saveProfile = async (p: Profile) => {
    if (household.value) {
      const res = await api<{ household: HouseholdView }>('/households/mine', 'PATCH', { profile: p });
      household.value = res.household;
    } else {
      guestProfile.value = p;
    }
  };

  const readOnly = !!household.value && household.value.role !== 'admin';

  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>{tr('day_title')}</h1>
        <p>{tr('day_intro')}</p>
      </header>

      <div class="two-col">
        <section class="section" aria-label={tr('day_title')}>
          {error && <p class="error">{error}</p>}
          {plan && <p class="panel-quiet">{plan.briefing}</p>}
          {!plan && !error && <div class="skeleton skeleton-block" aria-busy="true" />}
          {plan && (
            <ol class="timeline">
              {plan.items.map((item) => {
                const status = statuses[item.id];
                return (
                  <li key={item.id} class="tl-item" data-status={status ?? 'open'}>
                    <span class="tl-time">{item.time}</span>
                    <span class="tl-dot" style={{ '--c': catColor(item.forecastCategory as never) }} aria-hidden="true" />
                    <div class="tl-body">
                      <p class="rec-title">{item.recommendation.title}</p>
                      <p class="rec-why">{item.recommendation.why}</p>
                      {item.recommendation.tradeoff && <p class="rec-trade">{item.recommendation.tradeoff}</p>}
                      {item.forecastPm25 !== null && (
                        <p class="xs muted">
                          {lang.value === 'hi' ? 'उस समय का अनुमानित PM2.5' : 'Forecast PM2.5 then'}: {item.forecastPm25} µg/m³
                        </p>
                      )}
                      <ImpactPills rec={item.recommendation} />
                      <div class="tl-actions">
                        {status ? (
                          <button type="button" class="btn btn-ghost btn-small" onClick={() => mark(item, null)}>
                            {tr('undo')}
                          </button>
                        ) : (
                          <>
                            <button type="button" class="btn btn-small" onClick={() => mark(item, 'accepted')}>
                              {tr('accept')}
                            </button>
                            <button type="button" class="btn btn-ghost btn-small" onClick={() => mark(item, 'rejected')}>
                              {tr('reject')}
                            </button>
                          </>
                        )}
                        {status === 'accepted' && item.recommendation.impact?.co2eKg ? (
                          <button type="button" class="btn btn-ghost btn-small" disabled={logged[item.id]} onClick={() => logDone(item)}>
                            {logged[item.id] ? tr('logged') : tr('done_log')}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {plan && (
            <ul class="xs muted m-0 bullets">
              {plan.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
        </section>

        <div class="section">
          <section class="panel" aria-labelledby="routine">
            <h2 id="routine">{tr('plan_profile')}</h2>
            {!household.value && <p class="xs muted">{tr('guest_profile_note')}</p>}
            {readOnly && <p class="xs muted">{lang.value === 'hi' ? 'केवल परिवार एडमिन इसे बदल सकते हैं।' : 'Only the household admin can change this.'}</p>}
            <ProfileForm key={JSON.stringify(profile.value)} value={profile.value} onSave={saveProfile} readOnly={readOnly} />
          </section>
        </div>
      </div>

      <TravelCompare />
    </div>
  );
}

function TravelCompare() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState<TravelMode>(profile.value.commuteMode === 'none' ? 'car' : (profile.value.commuteMode as TravelMode));
  const [result, setResult] = useState<RouteComparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await api<RouteComparison>('/mobility/routes', 'POST', { cityId: cityId.value, from, to, usualMode: mode }));
    } catch (err) {
      setError(errorText(err));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="section" aria-labelledby="travel">
      <div class="page-head">
        <h2 id="travel">{tr('travel_title')}</h2>
        <p>{tr('travel_intro')}</p>
      </div>
      <form class="panel" onSubmit={submit}>
        <div class="grid-2">
          <div class="field">
            <label for="tr-from">{tr('from')}</label>
            <input id="tr-from" type="text" required minLength={3} maxLength={120} value={from} placeholder="Lajpat Nagar" onInput={(e) => setFrom((e.target as HTMLInputElement).value)} />
          </div>
          <div class="field">
            <label for="tr-to">{tr('to')}</label>
            <input id="tr-to" type="text" required minLength={3} maxLength={120} value={to} placeholder="Connaught Place" onInput={(e) => setTo((e.target as HTMLInputElement).value)} />
          </div>
          <div class="field">
            <label for="tr-mode">{tr('usual_mode')}</label>
            <select id="tr-mode" value={mode} onChange={(e) => setMode((e.target as HTMLSelectElement).value as TravelMode)}>
              {(['car', 'two_wheeler', 'auto', 'bus', 'metro', 'cycle', 'walk'] as const).map((m) => (
                <option key={m} value={m}>
                  {modeLabel(m)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p class="xs muted">
          {lang.value === 'hi'
            ? 'जगह खोजने के लिए आपके डाले गए नाम OpenStreetMap को भेजे जाते हैं।'
            : 'The place names you enter are sent to OpenStreetMap to find them.'}
        </p>
        <div class="row">
          <button class="btn" type="submit" disabled={busy}>
            {busy && <span class="spinner" aria-hidden="true" />}
            {tr('compare')}
          </button>
        </div>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
      </form>

      {result && (
        <div class="panel" aria-live="polite">
          <p class="small">
            <strong>{result.from.name}</strong> → <strong>{result.to.name}</strong>
          </p>
          <ModeCompare key={`${result.from.name}-${result.to.name}`} options={result.options} />
          <details>
            <summary>{tr('how_calc')}</summary>
            <ul class="small bullets">
              {[...result.methodology, ...result.limitations].map((m) => (
                <li key={m}>{m}</li>
              ))}
              <li>{lang.value === 'hi' ? '* अनुमानित समय, लाइव रूटिंग नहीं।' : '* Estimated time, not from live routing.'}</li>
            </ul>
          </details>
        </div>
      )}
    </section>
  );
}
