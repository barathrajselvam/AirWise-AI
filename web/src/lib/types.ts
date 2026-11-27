// Types shared with the server. `import type` is erased at build time, so no server code ships.
export type { EnvironmentSnapshot, HourPoint, PollutantReading } from '../../../server/lib/environment.ts';
export type { AqiCategory, Pollutant } from '../../../server/lib/aqi.ts';
export type { Profile } from '../../../server/lib/profile.ts';
export type { AssistantAnswer, LocalisedRecommendation, AssistantStep } from '../../../server/agents/orchestrator.ts';
export type { DailyPlan, PlanItem } from '../../../server/lib/planner.ts';
export type { ImpactResult, TravelMode, ImpactAction } from '../../../server/lib/impact.ts';
export type { RouteComparison, ModeOption } from '../../../server/lib/routing.ts';
export type { IndoorReading, Evidence } from '../../../server/agents/types.ts';
export type { HouseholdView } from '../../../server/routes/account.ts';
export type { SessionUser } from '../../../server/http.ts';

export interface City {
  id: string;
  name: string;
  name_hi: string;
  state: string;
  state_hi?: string;
  population?: number | null;
}
