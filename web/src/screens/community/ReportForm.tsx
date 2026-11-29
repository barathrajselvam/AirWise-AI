/** Form for reporting a local pollution source. New reports stay "unverified" until a coordinator reviews them. */

import { useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { L, tr } from '../../lib/i18n.ts';
import { showToast } from '../../lib/store.ts';
import { CATEGORY, catName } from './types.ts';

export function ReportForm({ communityId, onDone }: { communityId: number; onDone: () => void }) {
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
