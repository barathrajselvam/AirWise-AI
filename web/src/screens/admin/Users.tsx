/** Admin user list: search people by name or email and change their role (you cannot change your own). */

import { useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { showToast, user } from '../../lib/store.ts';
import { useLoad } from './useLoad.ts';

export function Users() {
  const [q, setQ] = useState('');
  const [d, load] = useLoad<{ users: Array<{ id: number; email: string; name: string; role: string; created_at: string }> }>(`/admin/users?q=${encodeURIComponent(q)}`);
  return (
    <div class="panel">
      <div class="field">
        <label for="usr-q">Search by name or email</label>
        <input id="usr-q" type="text" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
            </tr>
          </thead>
          <tbody>
            {d?.users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  <label class="sr-only" for={`role-${u.id}`}>
                    Role for {u.name}
                  </label>
                  <select
                    id={`role-${u.id}`}
                    value={u.role}
                    disabled={u.id === user.value?.id}
                    onChange={async (e) => {
                      try {
                        await api(`/admin/users/${u.id}`, 'PATCH', { role: (e.target as HTMLSelectElement).value });
                        showToast('Role updated');
                      } catch (err) {
                        showToast(errorText(err));
                      }
                      load();
                    }}
                  >
                    <option value="user">User</option>
                    <option value="coordinator">Coordinator</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
