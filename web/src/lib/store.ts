/**
 * Global app state as Preact signals (language, city, session, air data, toasts), with
 * per-browser preferences kept in localStorage.
 */
import { computed, effect, signal } from '@preact/signals';
import { api } from './api.ts';
import type { City, EnvironmentSnapshot, HouseholdView, Profile, SessionUser } from './types.ts';

/** localStorage, tolerant of private mode and blocked storage. */
export const local = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(`airwise:${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(`airwise:${key}`, JSON.stringify(value));
    } catch {
      /* storage unavailable: preferences simply won't persist */
    }
  },
};

export const DEFAULT_GUEST_PROFILE: Profile = {
  householdSize: 3,
  hasChildren: false,
  hasOlderAdults: false,
  hasSensitiveMember: false,
  commuteMode: 'car',
  commuteKm: 10,
  workStart: '09:30',
  workEnd: '18:00',
  schoolRun: false,
  budget: 'low',
  hasPurifier: false,
  cookingFuel: 'lpg',
  heating: 'none',
  language: 'en',
};

export const lang = signal<'en' | 'hi'>(local.get('lang', 'en'));
export const cityId = signal<string>(local.get('city', 'delhi'));
/** Featured cities for the picker's empty state. */
export const cities = signal<City[]>([]);
/** Names of cities the user has picked, so labels show without a request. */
export const cityCache = signal<Record<string, City>>(local.get('cityCache', {}));
export const user = signal<SessionUser | null>(null);
export const household = signal<HouseholdView | null>(null);
export const guestProfile = signal<Profile>({ ...DEFAULT_GUEST_PROFILE, ...local.get<Partial<Profile>>('profile', {}) });
export const env = signal<EnvironmentSnapshot | null>(null);
export const envError = signal<string | null>(null);
export const unread = signal(0);
export const toast = signal<string | null>(null);

/** The profile the server will use: the household's when signed in, otherwise the guest one. */
export const profile = computed<Profile>(() => household.value?.profile ?? guestProfile.value);
/** Only send a profile for guests; signed-in users' saved profile is used server-side. */
export const profilePayload = computed(() => (household.value ? undefined : guestProfile.value));

effect(() => local.set('lang', lang.value));
effect(() => local.set('city', cityId.value));
effect(() => local.set('cityCache', cityCache.value));

/** Caches a picked city's details so its name shows instantly on later visits. */
export function rememberCity(city: City): void {
  const { id, name, name_hi, state, state_hi, population } = city;
  // Keep the cache small: the current city plus the 20 most recent picks.
  const entries = Object.entries({ ...cityCache.value, [id]: { id, name, name_hi, state, state_hi, population } }).slice(-20);
  cityCache.value = Object.fromEntries(entries);
}

/** Display name for a city id in the current language. */
export function cityLabel(id: string): string {
  const c = cityCache.value[id] ?? cities.value.find((x) => x.id === id);
  if (!c) return id.startsWith('gn-') ? '…' : id;
  return lang.value === 'hi' ? c.name_hi : c.name;
}

/** Fetches details for a city id we have not seen (e.g. from a household on another device). */
effect(() => {
  const id = cityId.value;
  if (cityCache.value[id] || cities.value.some((c) => c.id === id)) return;
  api<{ city: City }>(`/cities/${encodeURIComponent(id)}`)
    .then((r) => rememberCity(r.city))
    .catch(() => {
      if (id !== 'delhi') cityId.value = 'delhi';
    });
});
effect(() => local.set('profile', guestProfile.value));
effect(() => {
  document.documentElement.lang = lang.value === 'hi' ? 'hi' : 'en';
});

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** Shows a short status message that disappears after about 3 seconds. */
export function showToast(message: string): void {
  toast.value = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 3200);
}

/** Loads the signed-in user and household, and applies their city and language. */
export async function loadSession(): Promise<void> {
  const me = await api<{ user: SessionUser | null; household: HouseholdView | null }>('/users/me');
  user.value = me.user;
  household.value = me.household;
  if (me.household) cityId.value = me.household.cityId;
  if (me.user) lang.value = me.user.language;
}

let envController: AbortController | undefined;
/** Loads air data for the selected city, cancelling any request still in flight. */
export async function loadEnvironment(): Promise<void> {
  envController?.abort();
  envController = new AbortController();
  envError.value = null;
  try {
    env.value = await api<EnvironmentSnapshot>(`/environment/current?city=${encodeURIComponent(cityId.value)}`, 'GET', undefined, envController.signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    env.value = null;
    envError.value = (e as Error).message;
  }
}
