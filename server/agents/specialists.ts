/**
 * Specialist agents. Each is a deterministic function of verified context that returns
 * structured findings with evidence. The language model never invents these facts; it
 * only phrases them (see orchestrator.ts).
 *
 * One agent per file in ./specialists/; this module re-exports them so callers have a single import.
 */
export { bestHour, envEvidence } from './specialists/shared.ts';
export { environmentalAgent } from './specialists/environmental.ts';
export { forecastAgent } from './specialists/forecast.ts';
export { exposureAgent } from './specialists/exposure.ts';
export { lifestyleAgent } from './specialists/lifestyle.ts';
export { indoorAgent } from './specialists/indoor.ts';
export { EFFORT_FACTOR, EXPOSURE_FACTOR, mobilityAgent } from './specialists/mobility.ts';
export { sustainabilityAgent } from './specialists/sustainability.ts';
export { impactAgent } from './specialists/impact.ts';
export { communityAgent } from './specialists/community.ts';
