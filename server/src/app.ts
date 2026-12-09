import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import type { DatabaseSync } from 'node:sqlite';
import { loadEnv, type AppEnv } from './config/env.js';
import { createDatabase } from './db/database.js';
import { PocketService } from './services/pocketService.js';
import { PaymentService } from './services/paymentService.js';
import { ProfileService } from './services/profileService.js';
import { InsightsService } from './services/insightsService.js';
import { ReportService } from './services/reportService.js';
import { createApiRouter } from './routes/api.js';

export interface AppContext {
  app: Express;
  db: DatabaseSync;
  env: AppEnv;
  reportService: ReportService;
  profileService: ProfileService;
}

export function createApp(customEnv?: Partial<AppEnv>): AppContext {
  const env: AppEnv = { ...loadEnv(), ...customEnv };
  const db = createDatabase(env.databasePath);

  const pocketService = new PocketService(db);
  const profileService = new ProfileService(db);
  const paymentService = new PaymentService(db, pocketService, profileService);
  const insightsService = new InsightsService(db, pocketService);
  const reportService = new ReportService(db, env, insightsService, profileService);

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
      paymentMode: env.paymentMode,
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

  return { app, db, env, reportService, profileService };
}
