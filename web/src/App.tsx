/**
 * App shell: top bar (city, language, alerts, account), main navigation, hash-based routing,
 * and background refresh of air data and notifications.
 */
import { useEffect, useState } from 'preact/hooks';
import { CityPicker } from './components/CityPicker.tsx';
import { Icon, Logo, type IconName } from './components/Icon.tsx';
import { api } from './lib/api.ts';
import { tr, type MsgKey } from './lib/i18n.ts';
import { cities, cityId, household, lang, loadEnvironment, loadSession, local, toast, unread, user } from './lib/store.ts';
import type { City } from './lib/types.ts';
import { Account } from './screens/Account.tsx';
import { Alerts } from './screens/Alerts.tsx';
import { Admin } from './screens/Admin.tsx';
import { Ask } from './screens/Ask.tsx';
import { Community } from './screens/Community.tsx';
import { Day } from './screens/Day.tsx';
import { Home } from './screens/Home.tsx';
import { Impact } from './screens/Impact.tsx';
import { Today } from './screens/Today.tsx';

const NAV: Array<{ path: string; key: MsgKey; icon: IconName }> = [
  { path: '/', key: 'nav_today', icon: 'sun' },
  { path: '/day', key: 'nav_day', icon: 'route' },
  { path: '/home', key: 'nav_home', icon: 'home' },
  { path: '/ask', key: 'nav_ask', icon: 'chat' },
  { path: '/impact', key: 'nav_impact', icon: 'leaf' },
  { path: '/community', key: 'nav_community', icon: 'people' },
];

function useHashRoute(): string {
  const read = () => location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

function Screen({ route }: { route: string }) {
  if (route === '/') return <Today />;
  if (route === '/day') return <Day />;
  if (route === '/home') return <Home />;
  if (route === '/ask') return <Ask />;
  if (route === '/impact') return <Impact />;
  if (route === '/account') return <Account />;
  if (route === '/alerts') return <Alerts />;
  if (route === '/admin') return <Admin />;
  const community = route.match(/^\/community(?:\/(\d+))?$/);
  if (community) return <Community id={community[1] ? Number(community[1]) : null} />;
  return (
    <div class="page">
      <h1 tabIndex={-1}>{lang.value === 'hi' ? 'पेज नहीं मिला' : 'Page not found'}</h1>
      <p>
        <a href="#/">{tr('nav_today')}</a>
      </p>
    </div>
  );
}

/** Polls for alerts and, if the user opted in, mirrors new ones as browser notifications. */
function useNotifications() {
  useEffect(() => {
    if (!user.value) return;
    const poll = async () => {
      try {
        const r = await api<{ notifications: Array<{ id: number; title: string; body: string; read: number }> }>('/notifications');
        const fresh = r.notifications.filter((n) => !n.read);
        unread.value = fresh.length;
        const shown = new Set(local.get<number[]>('shownNotifications', []));
        if (local.get('browserAlerts', false) && 'Notification' in window && Notification.permission === 'granted') {
          for (const n of fresh) if (!shown.has(n.id)) new Notification(n.title, { body: n.body, icon: '/favicon.svg', tag: `airwise-${n.id}` });
        }
        fresh.forEach((n) => shown.add(n.id));
        local.set('shownNotifications', [...shown].slice(-100));
      } catch {
        /* offline: try again on the next tick */
      }
    };
    poll();
    const id = setInterval(poll, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [user.value?.id, household.value?.cityId]);
}

/** Root component. Navigation uses the URL hash, so the app works from any static host. */
export function App() {
  const route = useHashRoute();
  useNotifications();

  useEffect(() => {
    api<{ cities: City[] }>('/cities').then((r) => (cities.value = r.cities)).catch(() => undefined);
    loadSession().catch(() => undefined);
  }, []);

  useEffect(() => {
    loadEnvironment();
    const id = setInterval(loadEnvironment, 15 * 60 * 1000);
    return () => clearInterval(id);
  }, [cityId.value]);

  // Move focus to the new page's heading so screen readers announce navigation.
  useEffect(() => {
    window.scrollTo(0, 0);
    const t = setTimeout(() => (document.querySelector('main h1') as HTMLElement | null)?.focus({ preventScroll: true }), 50);
    return () => clearTimeout(t);
  }, [route]);

  const active = (path: string) => (path === '/' ? route === '/' : route.startsWith(path));

  return (
    <>
      <header class="topbar">
        <a class="brand" href="#/" aria-label="AirWise AI">
          <Logo />
          <span>AirWise</span>
        </a>
        <CityPicker id="city-select" label={tr('city')} hideLabel value={cityId.value} onChange={(c) => (cityId.value = c.id)} />
        <div class="lang-toggle" role="group" aria-label="Language / भाषा">
          <button type="button" aria-pressed={lang.value === 'en'} onClick={() => (lang.value = 'en')}>
            EN
          </button>
          <button type="button" aria-pressed={lang.value === 'hi'} lang="hi" onClick={() => (lang.value = 'hi')}>
            हिं
          </button>
        </div>
        {user.value && (
          <a class="icon-btn" href="#/alerts" aria-label={`${tr('notifications')}${unread.value ? ` (${unread.value})` : ''}`}>
            <Icon name="bell" />
            {unread.value > 0 && <span class="badge" aria-hidden="true">{unread.value}</span>}
          </a>
        )}
        {user.value?.role === 'admin' && (
          <a class="icon-btn" href="#/admin" aria-label={tr('admin')}>
            <Icon name="shield" />
          </a>
        )}
        <a class="icon-btn" href="#/account" aria-label={user.value ? tr('account') : tr('signin')}>
          <Icon name="user" />
        </a>
      </header>

      <nav class="nav" aria-label="Main">
        {NAV.map((n) => (
          <a key={n.path} href={`#${n.path}`} aria-current={active(n.path) ? 'page' : undefined}>
            <Icon name={n.icon} />
            <span>{tr(n.key)}</span>
          </a>
        ))}
      </nav>

      <main id="main">
        <Screen route={route} />
      </main>

      {toast.value && (
        <div class="toast" role="status">
          {toast.value}
        </div>
      )}
    </>
  );
}
