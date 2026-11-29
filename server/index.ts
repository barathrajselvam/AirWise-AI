/**
 * Server entry point: opens the database, builds the app and starts listening on PORT.
 * In production it also serves the built frontend from ./dist, so one process runs the whole app.
 */
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDatabase } from './db.ts';

const config = loadConfig();
const db = openDatabase(config.databasePath);
const { app, deps } = createApp({ db, config });

if (config.isProduction) {
  app.use('/assets/*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('/*', serveStatic({ root: './dist' }));
  app.get('*', serveStatic({ path: './dist/index.html' }));
}

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.info(`AirWise API on http://localhost:${info.port} (AI: ${deps.llm ? deps.llm.name : 'rules only, set GEMINI_API_KEY'})`);
});

// Periodically remove expired sessions and invites.
setInterval(() => {
  db.exec("DELETE FROM sessions WHERE expires_at <= datetime('now'); DELETE FROM household_invites WHERE expires_at <= datetime('now');");
}, 60 * 60 * 1000).unref();
