/**
 * Impact screen: log cleaner actions and see the estimated CO₂e and money saved, with the method,
 * factors and uncertainty for every estimate. These are climate estimates, not a change in local AQI.
 */
import { useEffect, useState } from 'preact/hooks';
import { ImpactJar, useCountUp } from '../components/ImpactJar.tsx';
import { RecList } from '../components/RecList.tsx';
import { api, errorText } from '../lib/api.ts';
import { L, modeLabel, tr } from '../lib/i18n.ts';
import { lang, profile, profilePayload, user } from '../lib/store.ts';
import type { ImpactAction, ImpactResult, LocalisedRecommendation, TravelMode } from '../lib/types.ts';

interface Summary {
  totals: { co2eKg: number; savingsInr: number; actions: number };
  actions: Array<ImpactResult & { id: number; createdAt: string }>;
  note: string;
}

const ACTION_NAME: Record<ImpactAction['key'], [string, string]> = {
  switch_trip: ['Took a cleaner mode', 'साफ़ साधन से सफ़र'],
  carpool: ['Shared a car', 'कार साझा की'],
  save_electricity: ['Saved electricity', 'बिजली बचाई'],
  pressure_cooker: ['Cooked with a pressure cooker', 'प्रेशर कुकर में पकाया'],
  no_burning: ['Did not burn leaves or waste', 'पत्ते या कचरा नहीं जलाया'],
};
const MODES: TravelMode[] = ['car', 'two_wheeler', 'auto', 'bus', 'metro', 'cycle', 'walk'];

export function Impact() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [ideas, setIdeas] = useState<LocalisedRecommendation[]>([]);
  const [last, setLast] = useState<ImpactResult | null>(null);
  const [pulse, setPulse] = useState(0);

  const load = () => {
    if (user.value) api<Summary>('/impact/summary').then(setSummary).catch(() => undefined);
  };
  useEffect(load, [user.value?.id]);
  useEffect(() => {
    api<{ recommendations: LocalisedRecommendation[] }>('/sustainability/suggestions', 'POST', { lang: lang.value, profile: profilePayload.value })
      .then((r) => setIdeas(r.recommendations))
      .catch(() => undefined);
  }, [lang.value, profilePayload.value]);

  const totals = summary?.totals ?? { co2eKg: last?.co2eKg ?? 0, savingsInr: last?.savingsInr ?? 0, actions: last ? 1 : 0 };
  const co2 = useCountUp(totals.co2eKg);
  const money = useCountUp(totals.savingsInr);

  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>{tr('impact_title')}</h1>
        <p>{tr('impact_intro')}</p>
      </header>

      <section class="panel impact-hero" aria-label={tr('impact_title')}>
        <ImpactJar co2eKg={totals.co2eKg} pulseKey={pulse} />
        <div class="stack">
          <div class="impact-figure">
            <strong>{co2.toFixed(1)} kg</strong>
            <span class="muted small">{tr('co2_avoided')}</span>
          </div>
          <div class="impact-figure">
            <strong>₹{Math.round(money).toLocaleString('en-IN')}</strong>
            <span class="muted small">{tr('money_saved')}</span>
          </div>
          <div class="impact-figure">
            <strong>{totals.actions}</strong>
            <span class="muted small">{tr('actions_logged')}</span>
          </div>
          <p class="xs muted">{L('Dashed line: a 50 kg monthly goal.', 'डैश लाइन: 50 किग्रा का मासिक लक्ष्य।')}</p>
        </div>
      </section>

      <div class="two-col">
        <section class="section">
          <ActionForm
            onResult={(r) => {
              setLast(r);
              setPulse((p) => p + 1);
              load();
            }}
          />
          {last && <Method result={last} />}
          {summary && summary.actions.length > 0 && (
            <section class="panel" aria-labelledby="history">
              <h2 id="history">{tr('history')}</h2>
              <ul class="list">
                {summary.actions.slice(0, 20).map((a) => (
                  <li key={a.id}>
                    <span class="row row-between">
                      <strong>{ACTION_NAME[a.actionKey][lang.value === 'hi' ? 1 : 0]}</strong>
                      <span class="small">{a.co2eKg === null ? L('Not quantified', 'गिना नहीं गया') : `${a.co2eKg} kg CO₂e`}</span>
                    </span>
                    <span class="xs muted">{new Date(`${a.createdAt.replace(' ', 'T')}Z`).toLocaleDateString(lang.value === 'hi' ? 'hi-IN' : 'en-IN')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
        <section class="section" aria-labelledby="ideas">
          <h2 id="ideas">{tr('sustain_ideas')}</h2>
          <div class="panel">
            <RecList items={ideas} />
          </div>
        </section>
      </div>
    </div>
  );
}

function ActionForm({ onResult }: { onResult: (r: ImpactResult) => void }) {
  const usual = profile.value.commuteMode;
  const [key, setKey] = useState<ImpactAction['key']>('switch_trip');
  const [from, setFrom] = useState<TravelMode>(usual === 'none' ? 'car' : (usual as TravelMode));
  const [to, setTo] = useState<TravelMode>('metro');
  const [km, setKm] = useState(profile.value.commuteKm || 10);
  const [trips, setTrips] = useState(2);
  const [kwh, setKwh] = useState(1);
  const [meals, setMeals] = useState(2);
  const [people, setPeople] = useState(3);
  const [error, setError] = useState<string | null>(null);

  const action = (): ImpactAction => {
    switch (key) {
      case 'switch_trip':
        return { key, from, to, km, trips };
      case 'carpool':
        return { key, km, trips, people };
      case 'save_electricity':
        return { key, kwh };
      case 'pressure_cooker':
        return { key, meals };
      case 'no_burning':
        return { key, occasions: 1 };
    }
  };

  const num = (setter: (n: number) => void) => (e: Event) => setter(Number((e.target as HTMLInputElement).value) || 0);

  return (
    <form
      class="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          onResult(await api<ImpactResult>(user.value ? '/impact/actions' : '/impact/estimate', 'POST', action()));
        } catch (err) {
          setError(errorText(err));
        }
      }}
    >
      <h2>{tr('log_action')}</h2>
      {!user.value && <p class="xs muted">{L('Not signed in: we will calculate the estimate but not save it.', 'साइन इन नहीं: हम अनुमान दिखाएँगे लेकिन सहेजेंगे नहीं।')}</p>}
      <div class="field">
        <label for="ia-key">{tr('action')}</label>
        <select id="ia-key" value={key} onChange={(e) => setKey((e.target as HTMLSelectElement).value as ImpactAction['key'])}>
          {(Object.keys(ACTION_NAME) as Array<ImpactAction['key']>).map((k) => (
            <option key={k} value={k}>
              {ACTION_NAME[k][lang.value === 'hi' ? 1 : 0]}
            </option>
          ))}
        </select>
      </div>
      <div class="grid-2">
        {key === 'switch_trip' && (
          <>
            <div class="field">
              <label for="ia-from">{L('Instead of', 'इसकी जगह')}</label>
              <select id="ia-from" value={from} onChange={(e) => setFrom((e.target as HTMLSelectElement).value as TravelMode)}>
                {MODES.map((m) => <option key={m} value={m}>{modeLabel(m)}</option>)}
              </select>
            </div>
            <div class="field">
              <label for="ia-to">{L('I used', 'मैंने इस्तेमाल किया')}</label>
              <select id="ia-to" value={to} onChange={(e) => setTo((e.target as HTMLSelectElement).value as TravelMode)}>
                {MODES.map((m) => <option key={m} value={m}>{modeLabel(m)}</option>)}
              </select>
            </div>
          </>
        )}
        {(key === 'switch_trip' || key === 'carpool') && (
          <>
            <div class="field">
              <label for="ia-km">{L('Distance per trip (km)', 'हर सफ़र की दूरी (किमी)')}</label>
              <input id="ia-km" type="number" min={0.1} max={500} step={0.1} value={km} onInput={num(setKm)} />
            </div>
            <div class="field">
              <label for="ia-trips">{L('Trips', 'सफ़र')}</label>
              <input id="ia-trips" type="number" min={1} max={60} value={trips} onInput={num(setTrips)} />
            </div>
          </>
        )}
        {key === 'carpool' && (
          <div class="field">
            <label for="ia-people">{L('People in the car', 'कार में लोग')}</label>
            <input id="ia-people" type="number" min={2} max={8} value={people} onInput={num(setPeople)} />
          </div>
        )}
        {key === 'save_electricity' && (
          <div class="field">
            <label for="ia-kwh">{L('kWh saved', 'बचाई गई kWh')}</label>
            <input id="ia-kwh" type="number" min={0.1} max={2000} step={0.1} value={kwh} onInput={num(setKwh)} />
          </div>
        )}
        {key === 'pressure_cooker' && (
          <div class="field">
            <label for="ia-meals">{L('Meals', 'बार खाना पकाया')}</label>
            <input id="ia-meals" type="number" min={1} max={200} value={meals} onInput={num(setMeals)} />
          </div>
        )}
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <div>
        <button class="btn" type="submit">
          {user.value ? tr('log') : L('Calculate', 'गणना करें')}
        </button>
      </div>
    </form>
  );
}

function Method({ result }: { result: ImpactResult }) {
  return (
    <section class="panel-quiet small" aria-live="polite">
      <strong>{result.co2eKg === null ? L('Not quantified', 'गिना नहीं गया') : `≈ ${result.co2eKg} kg CO₂e, ₹${result.savingsInr ?? 0}`}</strong>
      <p>
        <strong>{tr('method')}:</strong> {result.method}
      </p>
      {result.factors.length > 0 && (
        <p>
          <strong>{tr('factors')}:</strong> {result.factors.join('; ')}
        </p>
      )}
      <p>
        <strong>{tr('uncertainty')}:</strong> ±{Math.round(result.uncertainty * 100)}%. {result.methodVersion}
      </p>
      <p class="xs muted">{result.note}</p>
    </section>
  );
}
