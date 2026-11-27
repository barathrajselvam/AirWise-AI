import { useEffect, useState } from 'preact/hooks';
import { RecList } from '../components/RecList.tsx';
import { WindowViz } from '../components/WindowViz.tsx';
import { api, errorText } from '../lib/api.ts';
import { catColor, hazeLevel, pm25Category } from '../lib/aqi.ts';
import { catLabel, formatIst, tr } from '../lib/i18n.ts';
import { cityId, env, lang, profilePayload, showToast, user } from '../lib/store.ts';
import type { AqiCategory, IndoorReading, LocalisedRecommendation } from '../lib/types.ts';

interface Guidance {
  indoor: IndoorReading | null;
  outdoorPm25: number | null;
  outdoorCategory: AqiCategory | null;
  recommendations: LocalisedRecommendation[];
  limitations: string[];
  filter: { installedOn: string; intervalDays: number } | null;
}

interface Sensor {
  id: number;
  name: string;
  room: string;
  created_at: string;
}

const L = (en: string, hi: string) => (lang.value === 'hi' ? hi : en);

export function Home() {
  const [guidance, setGuidance] = useState<Guidance | null>(null);
  const [guestReading, setGuestReading] = useState<{ room: string; pm25: number } | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    api<Guidance>('/indoor/guidance', 'POST', { cityId: cityId.value, lang: lang.value, profile: profilePayload.value, reading: user.value ? undefined : guestReading ?? undefined })
      .then(setGuidance)
      .catch(() => setGuidance(null));
  }, [cityId.value, lang.value, profilePayload.value, guestReading, version, env.value?.fetchedAt]);

  const outdoorLevel = hazeLevel(env.value?.aqi.aqi ?? null);
  const vent = guidance?.recommendations.find((r) => r.id.startsWith('vent-'));
  const caption = open
    ? L('Open: smog drifts in, cooking fumes drift out.', 'खुली: स्मॉग अंदर आता है, खाना पकाने का धुआँ बाहर जाता है।')
    : L('Closed: smog stays out, but cooking fumes build up inside.', 'बंद: स्मॉग बाहर रहता है, लेकिन खाना पकाने का धुआँ अंदर जमा होता है।');

  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>{tr('home_title')}</h1>
        <p>{tr('home_intro')}</p>
      </header>

      <div class="two-col">
        <section class="section" aria-labelledby="vent-head">
          <div class="panel">
            <h2 id="vent-head">{vent ? vent.title : L('Should you open the windows?', 'क्या खिड़कियाँ खोलें?')}</h2>
            {vent && <p class="small">{vent.why}</p>}
            <WindowViz outdoorLevel={outdoorLevel} open={open} onToggle={setOpen} caption={caption} />
          </div>
          <Compare guidance={guidance} />
          {guidance && (
            <div class="panel">
              <h2>{tr('sources_check')}</h2>
              <RecList items={guidance.recommendations.filter((r) => !r.id.startsWith('vent-'))} />
              {guidance.limitations.map((l) => (
                <p key={l} class="xs muted">
                  {l}
                </p>
              ))}
            </div>
          )}
        </section>

        <div class="section">
          <ReadingForm
            onAdded={(r) => {
              if (user.value) setVersion((v) => v + 1);
              else setGuestReading(r);
            }}
          />
          {user.value ? (
            <>
              <Sensors />
              <FilterReminder current={guidance?.filter ?? null} />
            </>
          ) : (
            <p class="panel-quiet small">
              {L('Sign in to connect a sensor and get filter reminders.', 'सेंसर जोड़ने और फ़िल्टर रिमाइंडर के लिए साइन इन करें।')} <a href="#/account">{tr('signin')}</a>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Compare({ guidance }: { guidance: Guidance | null }) {
  if (!guidance) return null;
  const indoor = guidance.indoor;
  const outdoor = guidance.outdoorPm25;
  const max = Math.max(indoor?.pm25 ?? 0, outdoor ?? 0, 60);
  const row = (label: string, v: number | null, note?: string) => {
    const cat = v === null ? null : pm25Category(v);
    return (
      <div class="meter" style={{ gap: '4px' }}>
        <span class="row" style={{ justifyContent: 'space-between' }}>
          <strong>{label}</strong>
          <span>{v === null ? tr('no_indoor') : `${v} µg/m³`}</span>
        </span>
        <span class="meter-track" aria-hidden="true">
          {v !== null && <span class="meter-fill grow-x" style={{ display: 'block', '--pct': `${Math.min(100, (v / max) * 100)}%`, '--c': catColor(cat) }} />}
        </span>
        {cat && <span class="cat xs" style={{ '--c': catColor(cat) }}>{catLabel(cat)}</span>}
        {note && <span class="xs muted">{note}</span>}
      </div>
    );
  };
  return (
    <div class="panel">
      <h2>PM2.5: {tr('indoor')} / {tr('outdoor')}</h2>
      {row(tr('indoor'), indoor?.pm25 ?? null, indoor ? `${indoor.room}, ${formatIst(indoor.observedAt)} IST` : undefined)}
      {row(tr('outdoor'), outdoor, L('Latest hour, model estimate', 'पिछला घंटा, मॉडल अनुमान'))}
    </div>
  );
}

function ReadingForm({ onAdded }: { onAdded: (r: { room: string; pm25: number }) => void }) {
  const [room, setRoom] = useState('Living room');
  const [pm25, setPm25] = useState('');
  const [co2, setCo2] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      class="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const value = Number(pm25);
        if (!Number.isFinite(value) || value < 0 || value > 2000) {
          setError(L('Enter PM2.5 between 0 and 2000.', 'PM2.5 0 से 2000 के बीच डालें।'));
          return;
        }
        try {
          if (user.value) await api('/indoor/readings', 'POST', { room, pm25: value, co2: co2 ? Number(co2) : null });
          onAdded({ room, pm25: value });
          showToast(L('Reading added', 'रीडिंग जोड़ी गई'));
          setPm25('');
        } catch (err) {
          setError(errorText(err));
        }
      }}
    >
      <h2>{tr('indoor_reading')}</h2>
      <p class="xs muted">{tr('indoor_reading_hint')}</p>
      <div class="grid-2">
        <div class="field">
          <label for="rd-room">{tr('room')}</label>
          <input id="rd-room" type="text" maxLength={40} value={room} onInput={(e) => setRoom((e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="rd-pm">PM2.5 (µg/m³)</label>
          <input id="rd-pm" type="number" inputMode="decimal" min={0} max={2000} required value={pm25} onInput={(e) => setPm25((e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="rd-co2">CO₂ (ppm, {L('optional', 'वैकल्पिक')})</label>
          <input id="rd-co2" type="number" min={200} max={10000} value={co2} onInput={(e) => setCo2((e.target as HTMLInputElement).value)} />
        </div>
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <div>
        <button class="btn" type="submit">
          {tr('add_reading')}
        </button>
      </div>
    </form>
  );
}

function Sensors() {
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [name, setName] = useState('');
  const [room, setRoom] = useState('Bedroom');
  const [token, setToken] = useState<string | null>(null);
  const load = () => api<{ sensors: Sensor[] }>('/indoor/sensors').then((r) => setSensors(r.sensors)).catch(() => undefined);
  useEffect(() => {
    load();
  }, []);
  return (
    <section class="panel" aria-labelledby="sensors">
      <h2 id="sensors">{tr('sensors')}</h2>
      {sensors.length > 0 && (
        <ul class="list">
          {sensors.map((s) => (
            <li key={s.id} class="row" style={{ justifyContent: 'space-between' }}>
              <span>
                <strong>{s.name}</strong> <span class="muted small">{s.room}</span>
              </span>
              <button
                type="button"
                class="btn btn-danger btn-small"
                onClick={async () => {
                  await api(`/indoor/sensors/${s.id}`, 'DELETE');
                  load();
                }}
              >
                {tr('remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        class="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const res = await api<{ token: string }>('/indoor/sensors', 'POST', { name, room });
            setToken(res.token);
            setName('');
            load();
          } catch (err) {
            showToast(errorText(err));
          }
        }}
      >
        <div class="grid-2">
          <div class="field">
            <label for="sn-name">{tr('sensor_name')}</label>
            <input id="sn-name" type="text" required maxLength={60} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </div>
          <div class="field">
            <label for="sn-room">{tr('room')}</label>
            <input id="sn-room" type="text" required maxLength={40} value={room} onInput={(e) => setRoom((e.target as HTMLInputElement).value)} />
          </div>
        </div>
        <div>
          <button class="btn btn-ghost" type="submit">
            {tr('sensor_add')}
          </button>
        </div>
      </form>
      {token && (
        <div class="notice" role="status">
          <p>{tr('sensor_token_once')}</p>
          <code style={{ wordBreak: 'break-all' }}>{token}</code>
          <p class="xs" style={{ marginTop: '6px' }}>
            POST /api/v1/indoor/sensor-readings, header Authorization: Bearer &lt;token&gt;, body {'{"pm25": 42, "co2": 800, "humidity": 55}'}
          </p>
        </div>
      )}
    </section>
  );
}

function FilterReminder({ current }: { current: { installedOn: string; intervalDays: number } | null }) {
  const [installedOn, setInstalledOn] = useState(current?.installedOn ?? new Date().toISOString().slice(0, 10));
  const [interval, setIntervalDays] = useState(current?.intervalDays ?? 180);
  useEffect(() => {
    if (current) {
      setInstalledOn(current.installedOn);
      setIntervalDays(current.intervalDays);
    }
  }, [current?.installedOn, current?.intervalDays]);
  const due = new Date(new Date(installedOn).getTime() + interval * 86400000);
  return (
    <form
      class="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api('/indoor/filter', 'PUT', { installedOn, intervalDays: interval });
          showToast(tr('saved'));
        } catch (err) {
          showToast(errorText(err));
        }
      }}
    >
      <h2>{tr('filter_title')}</h2>
      <div class="grid-2">
        <div class="field">
          <label for="ft-date">{tr('filter_installed')}</label>
          <input id="ft-date" type="date" required value={installedOn} onInput={(e) => setInstalledOn((e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="ft-int">{tr('filter_every')}</label>
          <input id="ft-int" type="number" min={14} max={730} required value={interval} onInput={(e) => setIntervalDays(Number((e.target as HTMLInputElement).value) || 180)} />
        </div>
      </div>
      {!Number.isNaN(due.getTime()) && (
        <p class="small">
          {tr('filter_due')}: <strong>{due.toLocaleDateString(lang.value === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
        </p>
      )}
      <div>
        <button class="btn" type="submit">
          {tr('save')}
        </button>
      </div>
    </form>
  );
}
