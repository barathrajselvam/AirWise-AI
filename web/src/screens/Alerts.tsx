/** Notifications screen (#/alerts): air-quality alerts and household or community updates. */

import { useEffect, useState } from 'preact/hooks';
import { api } from '../lib/api.ts';
import { tr } from '../lib/i18n.ts';
import { lang, unread, user } from '../lib/store.ts';

export interface Note {
  id: number;
  kind: string;
  title: string;
  body: string;
  read: number;
  created_at: string;
}

export function Alerts() {
  const [items, setItems] = useState<Note[] | null>(null);
  useEffect(() => {
    if (!user.value) return;
    api<{ notifications: Note[] }>('/notifications').then((r) => setItems(r.notifications)).catch(() => setItems([]));
  }, [user.value?.id]);

  if (!user.value) {
    return (
      <div class="page">
        <h1 tabIndex={-1}>{tr('notifications')}</h1>
        <p>
          {tr('signin_needed')} <a href="#/account">{tr('signin')}</a>
        </p>
      </div>
    );
  }
  return (
    <div class="page page-md">
      <header class="section-head">
        <h1 tabIndex={-1}>{tr('notifications')}</h1>
        {items?.some((n) => !n.read) && (
          <button
            type="button"
            class="btn btn-ghost btn-small"
            onClick={async () => {
              await api('/notifications/read-all', 'POST');
              setItems((all) => all?.map((n) => ({ ...n, read: 1 })) ?? null);
              unread.value = 0;
            }}
          >
            {tr('mark_all_read')}
          </button>
        )}
      </header>
      <div class="panel">
        {items?.length === 0 && <p class="muted">{tr('no_notifications')}</p>}
        <ul class="list">
          {items?.map((n) => (
            <li key={n.id} class={n.read ? 'is-read' : undefined}>
              <strong>{n.title}</strong>
              <p class="small">{n.body}</p>
              <span class="xs muted">{new Date(`${n.created_at.replace(' ', 'T')}Z`).toLocaleString(lang.value === 'hi' ? 'hi-IN' : 'en-IN', { timeZone: 'Asia/Kolkata' })}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
