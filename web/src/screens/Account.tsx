import { useEffect, useState } from 'preact/hooks';
import { CityPicker } from '../components/CityPicker.tsx';
import { ProfileForm } from '../components/ProfileForm.tsx';
import { api, errorText } from '../lib/api.ts';
import { catLabel, tr } from '../lib/i18n.ts';
import { cityId, guestProfile, household, lang, loadSession, local, showToast, unread, user } from '../lib/store.ts';
import type { AqiCategory, HouseholdView, Profile } from '../lib/types.ts';

const L = (en: string, hi: string) => (lang.value === 'hi' ? hi : en);

export function Account() {
  return user.value ? <SignedIn /> : <Auth />;
}

function Auth() {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div class="page" style={{ maxWidth: '520px' }}>
      <header class="page-head">
        <h1 tabIndex={-1}>{mode === 'signin' ? tr('signin') : tr('register')}</h1>
        <p>{tr('privacy_note')}</p>
      </header>
      <div class="tabs" role="group" aria-label={tr('account')}>
        <button type="button" class="chip" aria-pressed={mode === 'signin'} onClick={() => setMode('signin')}>
          {tr('signin')}
        </button>
        <button type="button" class="chip" aria-pressed={mode === 'register'} onClick={() => setMode('register')}>
          {tr('register')}
        </button>
      </div>
      <form
        class="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setBusy(true);
          try {
            if (mode === 'register') await api('/auth/register', 'POST', { email, password, name });
            else await api('/auth/login', 'POST', { email, password });
            await loadSession();
            if (mode === 'register') await api('/users/me', 'PATCH', { language: lang.value });
            showToast(mode === 'register' ? L('Account created', 'खाता बन गया') : L('Signed in', 'साइन इन हो गए'));
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        {mode === 'register' && (
          <div class="field">
            <label for="au-name">{tr('name')}</label>
            <input id="au-name" type="text" autoComplete="name" required maxLength={80} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </div>
        )}
        <div class="field">
          <label for="au-email">{tr('email')}</label>
          <input id="au-email" type="email" autoComplete="email" required value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="au-pw">{tr('password')}</label>
          <input
            id="au-pw"
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            required
            minLength={mode === 'register' ? 10 : 1}
            value={password}
            aria-describedby="au-pw-hint"
            onInput={(e) => setPassword((e.target as HTMLInputElement).value)}
          />
          {mode === 'register' && (
            <span id="au-pw-hint" class="hint">
              {L('At least 10 characters.', 'कम से कम 10 अक्षर।')}
            </span>
          )}
        </div>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        <div>
          <button class="btn" type="submit" disabled={busy}>
            {mode === 'signin' ? tr('signin') : tr('register')}
          </button>
        </div>
      </form>
    </div>
  );
}

const THRESHOLDS: Array<{ min: number; cat: AqiCategory }> = [
  { min: 101, cat: 'moderate' },
  { min: 201, cat: 'poor' },
  { min: 301, cat: 'very_poor' },
  { min: 401, cat: 'severe' },
];

function SignedIn() {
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

function HouseholdPanel() {
  const hh = household.value;
  const [hhName, setHhName] = useState(L('Our home', 'हमारा घर'));
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!hh) {
    return (
      <>
        <section class="panel" aria-labelledby="hh-create">
          <h2 id="hh-create">{tr('household_create')}</h2>
          <p class="small muted">{L('Your routine below is used to personalise every plan and answer.', 'नीचे दी गई दिनचर्या से हर योजना और जवाब आपके हिसाब से बनते हैं।')}</p>
          <div class="field">
            <label for="hh-name">{tr('household_name')}</label>
            <input id="hh-name" type="text" maxLength={80} value={hhName} onInput={(e) => setHhName((e.target as HTMLInputElement).value)} />
          </div>
          <CityPicker id="hh-city" label={tr('city')} value={cityId.value} onChange={(c) => (cityId.value = c.id)} />
          <ProfileForm
            value={guestProfile.value}
            onSave={async (p: Profile) => {
              try {
                const res = await api<{ household: HouseholdView }>('/households', 'POST', { name: hhName, cityId: cityId.value, profile: p });
                household.value = res.household;
              } catch (err) {
                setError(errorText(err));
              }
            }}
          />
          {error && <p class="error" role="alert">{error}</p>}
        </section>
        <form
          class="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const res = await api<{ household: HouseholdView }>('/households/join', 'POST', { code });
              household.value = res.household;
              cityId.value = res.household.cityId;
            } catch (err) {
              setError(errorText(err));
            }
          }}
        >
          <h2>{tr('join_household')}</h2>
          <div class="field">
            <label for="hh-code">{tr('invite_code')}</label>
            <input id="hh-code" type="text" required minLength={8} maxLength={8} autoComplete="off" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value.toUpperCase())} style={{ letterSpacing: '0.12em' }} />
          </div>
          <div>
            <button class="btn btn-ghost" type="submit">
              {tr('join')}
            </button>
          </div>
        </form>
      </>
    );
  }

  return (
    <section class="panel" aria-labelledby="hh">
      <h2 id="hh">
        {tr('household')}: {hh.name}
      </h2>
      <ul class="list">
        {hh.members.map((m) => (
          <li key={m.id} class="row" style={{ justifyContent: 'space-between' }}>
            <span>
              {m.name} <span class="muted small">{m.role === 'admin' ? L('Admin', 'एडमिन') : L('Member', 'सदस्य')}</span>
            </span>
            {hh.role === 'admin' && m.id !== user.value?.id && (
              <button
                type="button"
                class="btn btn-danger btn-small"
                onClick={async () => {
                  const res = await api<{ household: HouseholdView }>(`/households/mine/members/${m.id}`, 'DELETE');
                  household.value = res.household;
                }}
              >
                {tr('remove')}
              </button>
            )}
          </li>
        ))}
      </ul>
      {hh.role === 'admin' && (
        <div class="stack">
          <div>
            <button
              type="button"
              class="btn btn-ghost"
              onClick={async () => {
                const res = await api<{ code: string }>('/households/mine/invites', 'POST');
                setInvite(res.code);
              }}
            >
              {tr('invite')}
            </button>
          </div>
          {invite && (
            <p class="notice" role="status">
              {tr('invite_code')}: <strong style={{ letterSpacing: '0.12em' }}>{invite}</strong>. {L('Valid for 7 days and one use.', '7 दिन और एक बार के लिए मान्य।')}
            </p>
          )}
        </div>
      )}
      <p class="small">
        <a href="#/day">{L('Edit your routine on My day', '"मेरा दिन" में अपनी दिनचर्या बदलें')}</a>
      </p>
      <div>
        <button
          type="button"
          class="btn btn-danger btn-small"
          onClick={async () => {
            await api('/households/mine/leave', 'POST');
            household.value = null;
          }}
        >
          {tr('leave_household')}
        </button>
      </div>
    </section>
  );
}

interface Note {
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
    <div class="page" style={{ maxWidth: '720px' }}>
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
            <li key={n.id} style={{ opacity: n.read ? 0.7 : 1 }}>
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
