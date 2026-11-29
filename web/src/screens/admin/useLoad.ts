/** Small data hook for admin tabs: loads `path` and returns the data plus a function to reload it. */

import { useEffect, useState } from 'preact/hooks';
import { api, errorText } from '../../lib/api.ts';
import { showToast } from '../../lib/store.ts';

export function useLoad<T>(path: string, deps: unknown[] = []): [T | null, () => void] {
  const [data, setData] = useState<T | null>(null);
  const load = () => {
    api<T>(path)
      .then(setData)
      .catch((e) => showToast(errorText(e)));
  };
  useEffect(load, [path, ...deps]);
  return [data, load];
}
