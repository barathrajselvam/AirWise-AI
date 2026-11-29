import { z } from 'zod';

/**
 * Household profile. Deliberately avoids medical diagnoses: we only ask whether someone
 * in the household is more sensitive to smoke and smog, which the user may skip.
 */
export const ProfileSchema = z.object({
  householdSize: z.number().int().min(1).max(20).default(3),
  hasChildren: z.boolean().default(false),
  hasOlderAdults: z.boolean().default(false),
  hasSensitiveMember: z.boolean().default(false),
  commuteMode: z.enum(['car', 'two_wheeler', 'bus', 'metro', 'auto', 'walk', 'cycle', 'none']).default('car'),
  commuteKm: z.number().min(0).max(200).default(10),
  workStart: z.string().regex(/^\d{2}:\d{2}$/).default('09:30'),
  workEnd: z.string().regex(/^\d{2}:\d{2}$/).default('18:00'),
  schoolRun: z.boolean().default(false),
  budget: z.enum(['none', 'low', 'medium', 'high']).default('low'),
  hasPurifier: z.boolean().default(false),
  cookingFuel: z.enum(['lpg', 'png', 'induction', 'biomass', 'kerosene']).default('lpg'),
  heating: z.enum(['none', 'electric', 'gas', 'coal_wood']).default('none'),
  language: z.enum(['en', 'hi']).default('en'),
});

export type Profile = z.infer<typeof ProfileSchema>;

export const DEFAULT_PROFILE: Profile = ProfileSchema.parse({});

/** Validates a stored or submitted profile, falling back to the default profile if it is invalid. */
export function parseProfile(input: unknown): Profile {
  const result = ProfileSchema.safeParse(input ?? {});
  return result.success ? result.data : DEFAULT_PROFILE;
}
