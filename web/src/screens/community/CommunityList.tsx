/**
 * Groups in the selected city: join one, start a new one, and see ideas for neighbourhood action.
 */

import { useEffect, useState } from 'preact/hooks';
import { RecList } from '../../components/RecList.tsx';
import { api, errorText } from '../../lib/api.ts';
import { L, tr } from '../../lib/i18n.ts';
import { cityId, lang, user } from '../../lib/store.ts';
import type { LocalisedRecommendation } from '../../lib/types.ts';
import { type CommunitySummary } from './types.ts';

export function CommunityList() {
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
            {items === null && <div class="skeleton skeleton-row" />}
            {items?.length === 0 && <p class="muted">{L('No communities in this city yet. Start the first one.', 'इस शहर में अभी कोई समुदाय नहीं है। पहला शुरू करें।')}</p>}
            <ul class="list">
              {items?.map((c) => (
                <li key={c.id} class="row row-between">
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
