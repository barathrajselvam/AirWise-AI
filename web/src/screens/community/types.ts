/** Shapes returned by the community API, plus the report category labels. */

import { lang } from '../../lib/store.ts';

export interface CommunitySummary {
  id: number;
  name: string;
  area: string;
  members: number;
  myRole: 'coordinator' | 'member' | null;
}

export interface Report {
  id: number;
  category: string;
  description: string;
  locationText: string;
  status: 'unverified' | 'verified' | 'rejected';
  createdAt: string;
  mine: number;
}

export interface Activity {
  id: number;
  title: string;
  description: string;
  happensOn: string;
  participants: number;
  joined: number;
}

export interface Detail {
  community: { id: number; name: string; area: string };
  myRole: 'coordinator' | 'member' | null;
  canModerate: boolean;
  stats: { members: number; actions: number; co2eKg: number; participants: number };
  reportsByCategory: Array<{ category: string; n: number }>;
  reports: Report[];
  activities: Activity[];
  note: string;
}

export const CATEGORY: Record<string, [string, string]> = {
  open_burning: ['Open burning', 'खुले में जलाना'],
  construction_dust: ['Construction dust', 'निर्माण की धूल'],
  vehicle_smoke: ['Smoky vehicle', 'धुआँ छोड़ता वाहन'],
  industrial_smoke: ['Industrial smoke', 'औद्योगिक धुआँ'],
  garbage_dump: ['Garbage dump', 'कचरे का ढेर'],
  other: ['Other', 'अन्य'],
};

export const catName = (c: string) => CATEGORY[c]?.[lang.value === 'hi' ? 1 : 0] ?? c;
