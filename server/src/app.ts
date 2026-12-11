import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import type { DatabaseSync } from 'node:sqlite';
import { loadEnv, type AppEnv } from './config/env.js';
import { createDatabase } from './db/database.js';
import { SqliteStore } from './db/sqliteStore.js';
import { SupabaseStore } from './db/supabaseStore.js';
import type { AppStore } from './db/store.js';
import { PocketService } from './services/pocketService.js';
import { PaymentService } from './services/paymentService.js';
import { ProfileService } from './services/profileService.js';
import { InsightsService } from './services/insightsService.js';
import { ReportService } from './services/reportService.js';
import {
  GeminiAdvisorService,
  type GeminiAdviceGenerator,
} from './services/geminiAdvisorService.js';
import { createApiRouter } from './routes/api.js';

export interface AppContext {
  app: Express;
  store: AppStore;
  db?: DatabaseSync;
  env: AppEnv;
  reportService: ReportService;
  profileService: ProfileService;
}

export function createApp(
  customEnv?: Partial<AppEnv>,
  options?: { geminiGenerator?: GeminiAdviceGenerator }
): AppContext {
  const env: AppEnv = { ...loadEnv(), ...customEnv };

  const forceSqlite = customEnv?.databasePath === ':memory:' && !customEnv?.supabaseUrl;
  const useSupabase = !forceSqlite && Boolean(env.supabaseUrl && env.supabaseSecretKey);

  let db: DatabaseSync | undefined;
  let store: AppStore;
  if (useSupabase) {
    store = new SupabaseStore(env.supabaseUrl, env.supabaseSecretKey);
  } else {
    db = createDatabase(env.databasePath);
    store = new SqliteStore(db);
  }

  const pocketService = new PocketService(store);
  const profileService = new ProfileService(store);
  const paymentService = new PaymentService(store, pocketService, profileService);
  const insightsService = new InsightsService(store, pocketService);
  const reportService = new ReportService(store, env, insightsService, profileService);
  const geminiAdvisorService = new GeminiAdvisorService(env, options?.geminiGenerator);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  app.use(
    '/api',
    createApiRouter({
      pocketService,
      paymentService,
      profileService,
      insightsService,
      reportService,
      geminiAdvisorService,
      paymentMode: env.paymentMode,
      databaseBackend: store.kind,
    })
  );

  // Serve built React client when present (single-server production / preview mode)
  const candidateDistDirs = [
    path.resolve(import.meta.dirname, '..', '..', '..', 'client', 'dist'),
    path.resolve(process.cwd(), 'client', 'dist'),
    path.resolve(process.cwd(), '..', 'client', 'dist'),
  ];
  const clientDistDir = candidateDistDirs.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    app.get(/^(?!\/api).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, store, db, env, reportService, profileService };
}
