/** Runtime configuration, read once from the environment. */
export interface AppConfig {
  port: number;
  isProduction: boolean;
  databasePath: string;
  geminiApiKey: string | undefined;
  geminiModel: string;
  adminEmail: string | undefined;
  /** Set to false in tests so no network calls leave the process. */
  allowNetwork: boolean;
  /** Extra origins allowed to send unsafe requests (besides the server's own host). */
  allowedOrigins: string[];
}

/** Reads configuration from environment variables, with safe defaults for local development. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.PORT ?? 8787),
    isProduction: env.NODE_ENV === 'production',
    databasePath: env.DATABASE_PATH ?? 'server/data/airwise.db',
    geminiApiKey: env.GEMINI_API_KEY?.trim() || undefined,
    geminiModel: env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
    adminEmail: env.ADMIN_EMAIL?.trim().toLowerCase() || undefined,
    allowNetwork: env.AIRWISE_OFFLINE !== '1',
    allowedOrigins: [
      ...(env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
      ...(env.NODE_ENV === 'production' ? [] : ['http://localhost:5173']),
    ],
  };
}
