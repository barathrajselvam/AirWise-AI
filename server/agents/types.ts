/** Types shared by the agents and the orchestrator: agent names, findings, evidence and recommendations. */
import type { EnvironmentSnapshot } from '../lib/environment.ts';
import type { ImpactResult } from '../lib/impact.ts';
import type { Profile } from '../lib/profile.ts';
import type { Bilingual } from '../lib/text.ts';

export type AgentName =
  | 'environmental'
  | 'forecast'
  | 'exposure'
  | 'lifestyle'
  | 'mobility'
  | 'indoor'
  | 'sustainability'
  | 'impact'
  | 'community';

export type RecCategory = 'outdoor' | 'indoor' | 'travel' | 'sustainability' | 'community' | 'safety';

export interface Recommendation {
  id: string;
  category: RecCategory;
  /** 1 = do this first. */
  priority: 1 | 2 | 3;
  title: Bilingual;
  why: Bilingual;
  tradeoff?: Bilingual;
  impact?: ImpactResult;
}

export interface Evidence {
  label: string;
  value: string;
  source: string;
  observedAt: string | null;
  kind: 'model_estimate' | 'measurement' | 'forecast' | 'guidance' | 'user_input';
}

export interface AgentFinding {
  agent: AgentName;
  status: 'success' | 'partial' | 'no_data';
  summary: Bilingual;
  recommendations: Recommendation[];
  evidence: Evidence[];
  limitations: string[];
}

export interface IndoorReading {
  room: string;
  pm25: number;
  co2: number | null;
  humidity: number | null;
  source: 'sensor' | 'manual';
  observedAt: string;
}

export interface AgentContext {
  env: EnvironmentSnapshot | null;
  profile: Profile;
  indoor: IndoorReading | null;
  /** Optional totals for the impact agent. */
  impactTotals?: { co2eKg: number; savingsInr: number; actions: number };
}
