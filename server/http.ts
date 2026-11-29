/**
 * Shared request helpers for route handlers: typed errors, validated JSON bodies, auth and role checks,
 * rate limiting and city lookup.
 */
import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { z } from 'zod';
import type { LlmClient } from './agents/llm.ts';
import type { AppConfig } from './config.ts';
import type { Db } from './db.ts';
import type { CityDirectory } from './lib/cities.ts';
import type { City, EnvironmentService } from './lib/environment.ts';
import type { RateLimiter } from './lib/security.ts';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: 'user' | 'coordinator' | 'admin';
  language: 'en' | 'hi';
  alert_threshold: number;
}

export interface Deps {
  db: Db;
  config: AppConfig;
  environment: EnvironmentService;
  cities: CityDirectory;
  llm: LlmClient | null;
  fetchImpl: typeof fetch;
  limiters: { general: RateLimiter; auth: RateLimiter; assistant: RateLimiter; routing: RateLimiter; citySearch: RateLimiter };
}

export type AppEnv = { Variables: { user: SessionUser | null; deps: Deps; clientIp: string } };
export type Ctx = Context<AppEnv>;

/** Stops the request with an HTTP error whose message is safe to show to users. */
export function fail(status: 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503, message: string): never {
  throw new HTTPException(status, { message });
}

/** Parses the JSON body and validates it with a zod schema; responds 400 with the first problem if invalid. */
export async function body<S extends z.ZodType>(c: Ctx, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    fail(400, 'Request body must be valid JSON.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    fail(400, issue ? `${issue.path.join('.') || 'body'}: ${issue.message}` : 'Invalid request.');
  }
  return parsed.data;
}

/** Returns the signed-in user, or responds 401. */
export function requireUser(c: Ctx): SessionUser {
  const user = c.get('user');
  if (!user) fail(401, 'Sign in to use this feature.');
  return user;
}

/** Returns the signed-in user if they have one of `roles`, or responds 403. */
export function requireRole(c: Ctx, ...roles: SessionUser['role'][]): SessionUser {
  const user = requireUser(c);
  if (!roles.includes(user.role)) fail(403, 'You do not have permission to do this.');
  return user;
}

/** Middleware that limits requests per client IP for one scope, responding 429 with Retry-After. */
export function rateLimit(pick: (d: Deps) => RateLimiter, scope: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const wait = pick(c.get('deps')).check(`${scope}:${c.get('clientIp')}`);
    if (wait > 0) {
      c.header('Retry-After', String(wait));
      fail(429, `Too many requests. Try again in ${wait} seconds.`);
    }
    await next();
  };
}

/** Finds an enabled city, fetching it from the city directory the first time it is used. */
export async function getCity(c: Ctx, id: string | undefined): Promise<City> {
  const city = await c.get('deps').cities.resolve(id);
  if (!city) fail(404, 'We could not find that city. Search for it again in the city picker.');
  return city;
}

export const idParam = (c: Ctx, name = 'id'): number => {
  const n = Number(c.req.param(name));
  if (!Number.isInteger(n) || n <= 0) fail(400, 'Invalid id.');
  return n;
};
