import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../../server/db.ts';
import { CityDirectory } from '../../server/lib/cities.ts';
import { geoFetch } from '../fixtures.ts';

const directory = (log: string[] = []) => new CityDirectory(openDatabase(':memory:'), geoFetch(log), true);

describe('CityDirectory', () => {
  it('merges English and Hindi names and drops small same-name villages', async () => {
    const { results } = await directory().search('jaipur');
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ id: 'gn-1269515', name: 'Jaipur', name_hi: 'जयपुर', state: 'Rajasthan', state_hi: 'राजस्थान', population: 3046163 });
  });

  it('keeps only populated places in India', async () => {
    const { results } = await directory().search('la');
    expect(results.some((c) => c.name === 'Lahore')).toBe(false);
    const india = await directory().search('india');
    expect(india.results.some((c) => c.id === 'gn-1269750')).toBe(false);
  });

  it('shows a stored pilot city instead of a nearby directory duplicate', async () => {
    const { results } = await directory().search('delhi');
    expect(results.map((c) => c.id)).toEqual(['delhi']);
  });

  it('caches searches', async () => {
    const log: string[] = [];
    const d = directory(log);
    await d.search('jaipur');
    await d.search('Jaipur');
    expect(log.filter((p) => p.endsWith('/search'))).toHaveLength(2); // en + hi, once
  });

  it('returns featured cities for short queries without calling the API', async () => {
    const log: string[] = [];
    const { results } = await directory(log).search('j');
    expect(results.every((c) => c.featured)).toBe(true);
    expect(log).toHaveLength(0);
  });

  it('degrades to stored cities when the API fails', async () => {
    const failing = (async () => new Response('down', { status: 503 })) as typeof fetch;
    const d = new CityDirectory(openDatabase(':memory:'), failing, true);
    const r = await d.search('mumbai');
    expect(r.directoryAvailable).toBe(false);
    expect(r.results[0]!.id).toBe('mumbai');
    expect(await d.resolve('gn-1269515')).toBeNull();
  });

  it('does not touch the network when offline', async () => {
    const log: string[] = [];
    const d = new CityDirectory(openDatabase(':memory:'), geoFetch(log), false);
    expect(await d.resolve('gn-1269515')).toBeNull();
    await d.search('jaipur');
    expect(log).toHaveLength(0);
  });
});

describe('database migration', () => {
  it('features the pilot cities and keeps admin choices on restart', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'airwise-')), 'test.db');
    const first = openDatabase(file);
    const featured = first.prepare('SELECT id FROM cities WHERE featured = 1 ORDER BY id').all() as Array<{ id: string }>;
    expect(featured.map((r) => r.id)).toEqual(['bengaluru', 'delhi', 'lucknow', 'mumbai']);
    first.prepare("UPDATE cities SET featured = 0 WHERE id = 'lucknow'").run();
    first.close();

    const second = openDatabase(file);
    expect((second.prepare("SELECT featured FROM cities WHERE id = 'lucknow'").get() as { featured: number }).featured).toBe(0);
    second.close();
  });

  it('upgrades a database created before the city columns existed', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'airwise-')), 'old.db');
    const old = new DatabaseSync(file);
    old.exec("CREATE TABLE cities (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_hi TEXT NOT NULL, state TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, enabled INTEGER NOT NULL DEFAULT 1); INSERT INTO cities VALUES ('delhi', 'Delhi NCR', 'दिल्ली', 'Delhi', 28.6, 77.2, 1);");
    old.close();
    const db = openDatabase(file);
    const row = db.prepare("SELECT featured, population, source FROM cities WHERE id = 'delhi'").get() as { featured: number; population: number; source: string };
    expect(row).toEqual({ featured: 1, population: 10927986, source: 'seed' });
    db.close();
  });
});
