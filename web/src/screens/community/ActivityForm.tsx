/** Form for coordinators and members to plan a clean-air activity, such as a composting drive. */

import { useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { L, tr } from '../../lib/i18n.ts';

export function ActivityForm({ communityId, onDone }: { communityId: number; onDone: () => void }) {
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
