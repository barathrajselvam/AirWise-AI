/**
 * Admin portal (#/admin), shown only to users with the admin role. The server enforces the role on
 * every /admin endpoint; hiding the screen here is only for convenience.
 */

import { useState } from 'preact/hooks';
import { user } from '../lib/store.ts';
import { Agents } from './admin/Agents.tsx';
import { Audit } from './admin/Audit.tsx';
import { Cities } from './admin/Cities.tsx';
import { Overview } from './admin/Overview.tsx';
import { Reports } from './admin/Reports.tsx';
import { Users } from './admin/Users.tsx';

type Tab = 'overview' | 'cities' | 'users' | 'reports' | 'agents' | 'audit';

const TABS: Array<[Tab, string]> = [
  ['overview', 'Overview'],
  ['cities', 'Cities'],
  ['users', 'Users'],
  ['reports', 'Reports'],
  ['agents', 'AI agents'],
  ['audit', 'Audit log'],
];

/** Admin portal. English only; it is used by platform staff. */
export function Admin() {
  const [tab, setTab] = useState<Tab>('overview');
  if (user.value?.role !== 'admin') {
    return (
      <div class="page">
        <h1 tabIndex={-1}>Admin</h1>
        <p>You need an administrator account to see this page.</p>
      </div>
    );
  }
  return (
    <div class="page">
      <header class="page-head">
        <h1 tabIndex={-1}>Admin portal</h1>
        <p>Manage cities, people, community reports and AI quality.</p>
      </header>
      <div class="tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" class="chip" aria-selected={tab === key} aria-pressed={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'overview' && <Overview />}
        {tab === 'cities' && <Cities />}
        {tab === 'users' && <Users />}
        {tab === 'reports' && <Reports />}
        {tab === 'agents' && <Agents />}
        {tab === 'audit' && <Audit />}
      </div>
    </div>
  );
}
