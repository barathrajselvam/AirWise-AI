/**
 * Sign-in and registration form. Passwords are checked for length here for quick feedback;
 * the server enforces the real rules and hashes the password with scrypt.
 */

import { useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { L, tr } from '../../lib/i18n.ts';
import { lang, loadSession, showToast } from '../../lib/store.ts';

export function AuthForm() {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div class="page page-sm">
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
