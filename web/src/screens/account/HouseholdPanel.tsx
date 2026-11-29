/**
 * Household set-up and membership. A household shares one city and routine profile, which
 * personalises plans and answers for everyone in it. Invite codes are single-use and expire in 7 days.
 */

import { useState } from 'preact/hooks';
import { CityPicker } from '../../components/CityPicker.tsx';
import { ProfileForm } from '../../components/ProfileForm.tsx';
import { api, errorText } from '../../lib/api.ts';
import { L, tr } from '../../lib/i18n.ts';
import { cityId, guestProfile, household, user } from '../../lib/store.ts';
import type { HouseholdView, Profile } from '../../lib/types.ts';

export function HouseholdPanel() {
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
            <input id="hh-code" type="text" required minLength={8} maxLength={8} autoComplete="off" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value.toUpperCase())} class="code-text" />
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
          <li key={m.id} class="row row-between">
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
              {tr('invite_code')}: <strong class="code-text">{invite}</strong>. {L('Valid for 7 days and one use.', '7 दिन और एक बार के लिए मान्य।')}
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
