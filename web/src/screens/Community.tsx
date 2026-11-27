import { useEffect, useState } from 'preact/hooks';
import { RecList } from '../components/RecList.tsx';
import { api, errorText } from '../lib/api.ts';
import { tr } from '../lib/i18n.ts';
import { cityId, lang, showToast, user } from '../lib/store.ts';
import type { LocalisedRecommendation } from '../lib/types.ts';

interface CommunitySummary {
  id: number;
  name: string;
  area: string;
  members: number;
  myRole: 'coordinator' | 'member' | null;
}

interface Report {
  id: number;
  category: string;
  description: string;
  locationText: string;
  status: 'unverified' | 'verified' | 'rejected';
  createdAt: string;
  mine: number;
}

interface Activity {
  id: number;
  title: string;
  description: string;
  happensOn: string;
  participants: number;
  joined: number;
}

interface Detail {
  community: { id: number; name: string; area: string };
  myRole: 'coordinator' | 'member' | null;
  canModerate: boolean;
  stats: { members: number; actions: number; co2eKg: number; participants: number };
  reportsByCategory: Array<{ category: string; n: number }>;
  reports: Report[];
  activities: Activity[];
  note: string;
}

const L = (en: string, hi: string) => (lang.value === 'hi' ? hi : en);
const CATEGORY: Record<string, [string, string]> = {
  open_burning: ['Open burning', 'खुले में जलाना'],
  construction_dust: ['Construction dust', 'निर्माण की धूल'],
  vehicle_smoke: ['Smoky vehicle', 'धुआँ छोड़ता वाहन'],
  industrial_smoke: ['Industrial smoke', 'औद्योगिक धुआँ'],
  garbage_dump: ['Garbage dump', 'कचरे का ढेर'],
  other: ['Other', 'अन्य'],
};
const catName = (c: string) => CATEGORY[c]?.[lang.value === 'hi' ? 1 : 0] ?? c;

export function Community({ id }: { id: number | null }) {
  return id ? <CommunityDetail id={id} /> : <CommunityList />;
}

function CommunityList() {
  const [items, setItems] = useState<CommunitySummary[] | null>(null);
  const [ideas, setIdeas] = useState<LocalisedRecommendation[]>([]);
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = () => api<{ communities: CommunitySummary[] }>(`/community/communities?city=${cityId.value}`).then((r) => setItems(r.communities)).catch(() => setItems([]));
  useEffect(() => {
    load();
    api<{ recommendations: LocalisedRecommendation[] }>('/community/suggestions', 'POST', { cityId: cityId.value, lang: lang.value }).then((r) => setIdeas(r.recommendations)).catch(() => undefined);
  }, [cityId.value, lang.value, user.value?.id]);

  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>{tr('community_title')}</h1>
        <p>{tr('community_intro')}</p>
      </header>
      <div class="two-col">
        <section class="section" aria-label={tr('community_title')}>
          <div class="panel">
            {items === null && <div class="skeleton" style={{ height: '80px' }} />}
            {items?.length === 0 && <p class="muted">{L('No communities in this city yet. Start the first one.', 'इस शहर में अभी कोई समुदाय नहीं है। पहला शुरू करें।')}</p>}
            <ul class="list">
              {items?.map((c) => (
                <li key={c.id} class="row" style={{ justifyContent: 'space-between' }}>
                  <span>
                    <a href={`#/community/${c.id}`}>
                      <strong>{c.name}</strong>
                    </a>
                    <span class="muted small">
                      {' '}
                      {c.area}, {c.members} {tr('members').toLowerCase()}
                    </span>
                  </span>
                  {c.myRole ? (
                    <span class="pill pill-ok">{c.myRole === 'coordinator' ? L('Coordinator', 'समन्वयक') : L('Member', 'सदस्य')}</span>
                  ) : user.value ? (
                    <button
                      type="button"
                      class="btn btn-ghost btn-small"
                      onClick={async () => {
                        await api(`/community/communities/${c.id}/join`, 'POST');
                        load();
                      }}
                    >
                      {tr('join')}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
          {user.value ? (
            <form
              class="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                try {
                  const r = await api<{ id: number }>('/community/communities', 'POST', { name, area, cityId: cityId.value });
                  location.hash = `#/community/${r.id}`;
                } catch (err) {
                  setError(errorText(err));
                }
              }}
            >
              <h2>{tr('create_community')}</h2>
              <div class="grid-2">
                <div class="field">
                  <label for="cm-name">{tr('community_name')}</label>
                  <input id="cm-name" type="text" required minLength={3} maxLength={80} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
                </div>
                <div class="field">
                  <label for="cm-area">{tr('area')}</label>
                  <input id="cm-area" type="text" required minLength={2} maxLength={80} value={area} onInput={(e) => setArea((e.target as HTMLInputElement).value)} />
                </div>
              </div>
              {error && <p class="error" role="alert">{error}</p>}
              <div>
                <button class="btn" type="submit">
                  {tr('create_community')}
                </button>
              </div>
            </form>
          ) : (
            <p class="panel-quiet small">
              {L('Sign in to join or start a community.', 'समुदाय से जुड़ने या शुरू करने के लिए साइन इन करें।')} <a href="#/account">{tr('signin')}</a>
            </p>
          )}
        </section>
        <section class="section" aria-labelledby="ideas">
          <h2 id="ideas">{tr('ideas')}</h2>
          <div class="panel">
            <RecList items={ideas} />
          </div>
        </section>
      </div>
    </div>
  );
}

function CommunityDetail({ id }: { id: number }) {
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
  if (!d) return <div class="page"><div class="skeleton" style={{ height: '200px' }} /></div>;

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
                  <span class="row" style={{ justifyContent: 'space-between' }}>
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
                  <span class="row" style={{ justifyContent: 'space-between' }}>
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

function ReportForm({ communityId, onDone }: { communityId: number; onDone: () => void }) {
  const [category, setCategory] = useState('open_burning');
  const [description, setDescription] = useState('');
  const [locationText, setLocationText] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      class="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          await api(`/community/communities/${communityId}/reports`, 'POST', { category, description, locationText });
          setDescription('');
          setLocationText('');
          showToast(L('Report submitted. It shows as unverified until a coordinator reviews it.', 'शिकायत भेजी गई। समन्वयक की जाँच तक यह असत्यापित दिखेगी।'));
          onDone();
        } catch (err) {
          setError(errorText(err));
        }
      }}
    >
      <h3>{tr('report_issue')}</h3>
      <div class="field">
        <label for="rp-cat">{tr('category')}</label>
        <select id="rp-cat" value={category} onChange={(e) => setCategory((e.target as HTMLSelectElement).value)}>
          {Object.keys(CATEGORY).map((c) => (
            <option key={c} value={c}>
              {catName(c)}
            </option>
          ))}
        </select>
      </div>
      <div class="field">
        <label for="rp-desc">{tr('description')}</label>
        <textarea id="rp-desc" required minLength={10} maxLength={600} value={description} onInput={(e) => setDescription((e.target as HTMLTextAreaElement).value)} />
        <span class="hint">{L('Describe what you saw. Do not name or accuse individuals.', 'जो देखा उसका वर्णन करें। किसी व्यक्ति का नाम न लें या आरोप न लगाएँ।')}</span>
      </div>
      <div class="field">
        <label for="rp-loc">{tr('where')}</label>
        <input id="rp-loc" type="text" required minLength={3} maxLength={120} value={locationText} onInput={(e) => setLocationText((e.target as HTMLInputElement).value)} />
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <div>
        <button class="btn" type="submit">
          {tr('submit_report')}
        </button>
      </div>
    </form>
  );
}

function ActivityForm({ communityId, onDone }: { communityId: number; onDone: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [happensOn, setHappensOn] = useState(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      class="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          await api(`/community/communities/${communityId}/activities`, 'POST', { title, description, happensOn });
          setTitle('');
          setDescription('');
          onDone();
        } catch (err) {
          setError(errorText(err));
        }
      }}
    >
      <h3>{tr('add_activity')}</h3>
      <div class="grid-2">
        <div class="field">
          <label for="ac-title">{tr('title')}</label>
          <input id="ac-title" type="text" required minLength={3} maxLength={100} value={title} placeholder={L('Leaf composting drive', 'पत्तों से खाद बनाने का अभियान')} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="ac-date">{tr('date')}</label>
          <input id="ac-date" type="date" required value={happensOn} onInput={(e) => setHappensOn((e.target as HTMLInputElement).value)} />
        </div>
      </div>
      <div class="field">
        <label for="ac-desc">{tr('description')}</label>
        <textarea id="ac-desc" maxLength={600} value={description} onInput={(e) => setDescription((e.target as HTMLTextAreaElement).value)} />
      </div>
      {error && <p class="error" role="alert">{error}</p>}
      <div>
        <button class="btn" type="submit">
          {tr('add_activity')}
        </button>
      </div>
    </form>
  );
}
