import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { isMainThread } from 'node:worker_threads';
import { api } from './server.js';
import { startAutomationScheduleLoop, startBackgroundBotDaemon } from './server/wa-gateway.js';

const browserDistFolder = join(import.meta.dirname, '../browser');
const app = express();
const angularApp = new AngularNodeAppEngine();

let backgroundDaemonsStarted = false;
function ensureBackgroundDaemonsStarted(): void {
  if (backgroundDaemonsStarted) return;
  if (!isMainThread || process.argv.includes('build')) return;
  backgroundDaemonsStarted = true;
  startBackgroundBotDaemon();
  startAutomationScheduleLoop();
}

if (isMainThread && process.argv.includes('serve') && !process.argv.includes('build')) {
  const devBootTimer = setTimeout(ensureBackgroundDaemonsStarted, 8000);
  devBootTimer.unref?.();
}

app.use((_req, _res, next) => {
  if (!backgroundDaemonsStarted && isMainThread && !process.argv.includes('build')) {
    const reqBootTimer = setTimeout(ensureBackgroundDaemonsStarted, 50);
    reqBootTimer.unref?.();
  }
  next();
});

app.use(api);
app.use(express.static(browserDistFolder, { maxAge: '1y', index: false, redirect: false }));
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) throw error;
    ensureBackgroundDaemonsStarted();
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
