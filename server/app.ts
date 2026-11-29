/**
 * Builds the Hono app: security headers and CSP, session loading, CSRF and body-size guards,
 * rate limiting, the /api/v1 routes and JSON error handling. Dependencies are injected so tests run offline.
 */
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { GeminiClient, type LlmClient } from './agents/llm.ts';
import type { AppConfig } from './config.ts';
import type { Db } from './db.ts';
import { rateLimit, type AppEnv, type Deps } from './http.ts';
import { CityDirectory } from './lib/cities.ts';
import { EnvironmentService, OpenMeteoProvider, type EnvironmentProvider } from './lib/environment.ts';
import { RateLimiter } from './lib/security.ts';
import { account, loadSessionUser, SESSION_COOKIE } from './routes/account.ts';
import { admin } from './routes/admin.ts';
import { assist } from './routes/assist.ts';
import { community } from './routes/community.ts';

export interface CreateAppOptions {
  db: Db;
  config: AppConfig;
  provider?: EnvironmentProvider;
  llm?: LlmClient | null;
  fetchImpl?: typeof fetch;
}

/** Creates the app and its dependencies. Pass `provider`, `llm` or `fetchImpl` to replace network services in tests. */
export function createApp(opts: CreateAppOptions): { app: Hono<AppEnv>; deps: Deps } {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const deps: Deps = {
    db: opts.db,
    config: opts.config,
    environment: new EnvironmentService(opts.provider ?? new OpenMeteoProvider(fetchImpl)),
    cities: new CityDirectory(opts.db, fetchImpl, opts.config.allowNetwork),
    llm: opts.llm !== undefined ? opts.llm : opts.config.geminiApiKey ? new GeminiClient(opts.config.geminiApiKey, opts.config.geminiModel, fetchImpl) : null,
    fetchImpl,
    limiters: {
      general: new RateLimiter(240, 60_000),
      auth: new RateLimiter(10, 60_000),
      assistant: new RateLimiter(20, 60_000),
      routing: new RateLimiter(10, 60_000),
      citySearch: new RateLimiter(60, 60_000),
    },
  };

  const app = new Hono<AppEnv>();

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
      },
      strictTransportSecurity: opts.config.isProduction ? 'max-age=31536000; includeSubDomains' : false,
      permissionsPolicy: { geolocation: ['self'], camera: [], microphone: [] },
    }),
  );

  app.use('/api/*', async (c, next) => {
    c.set('deps', deps);
    const forwarded = opts.config.isProduction ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() : undefined;
    const socketIp = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket?.remoteAddress;
    c.set('clientIp', forwarded || socketIp || 'local');
    c.set('user', loadSessionUser(deps.db, getCookie(c, SESSION_COOKIE)));
    await next();
    c.header('Cache-Control', c.res.headers.get('Cache-Control') ?? 'no-store');
  });

  // Unsafe methods must send JSON. Browsers cannot send cross-site JSON without a CORS
  // preflight, which we never approve, so this plus SameSite cookies blocks CSRF.
  app.use('/api/*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const type = c.req.header('content-type') ?? '';
      const hasBody = c.req.header('content-length') !== '0' && c.req.method !== 'DELETE';
      if (hasBody && !type.startsWith('application/json')) throw new HTTPException(415, { message: 'Send requests as application/json.' });
      const origin = c.req.header('origin');
      if (origin && origin !== new URL(c.req.url).origin && !opts.config.allowedOrigins.includes(origin)) {
        throw new HTTPException(403, { message: 'Cross-site request blocked.' });
      }
    }
    await next();
  });

  app.use('/api/*', bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: 'Request is too large.' }, 413) }));
  app.use('/api/*', rateLimit((d) => d.limiters.general, 'general'));

  app.get('/api/health', (c) => c.json({ ok: true, ai: deps.llm ? deps.llm.name : 'rules' }));
  app.route('/api/v1', account);
  app.route('/api/v1', assist);
  app.route('/api/v1', community);
  app.route('/api/v1', admin);

  app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'Not found.' }, 404) : c.text('Not found', 404)));
  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  });

  return { app, deps };
}
