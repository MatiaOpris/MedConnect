import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/**
 * Servește frontend-ul construit (apps/web/dist) din același proces cu API-ul.
 * Folosit în mediul de test (Render): un singur URL public HTTPS, fără CORS între web și API,
 * iar cookie-urile httpOnly rămân pe același origin.
 *
 * - fișierele statice sunt servite direct (cu index.html la rădăcină);
 * - orice GET în afara prefixului API, fără extensie de fișier, primește index.html
 *   (rutele client-side ale aplicației React);
 * - cererile către API și fișierele inexistente (ex. /assets/lipsa.js) ajung la Nest (404 JSON).
 *
 * Trebuie apelată înainte de `app.listen`. Returnează false și nu face nimic dacă lipsește index.html.
 */
export function configureWebStatic(
  app: NestExpressApplication,
  webDir: string,
  apiPrefix = 'api',
): boolean {
  const logger = new Logger('WebStatic');
  const indexFile = join(webDir, 'index.html');

  if (!existsSync(indexFile)) {
    logger.warn(`Frontend-ul nu a fost găsit în ${webDir} (lipsește index.html); nu este servit.`);
    return false;
  }

  app.useStaticAssets(webDir);

  const apiBase = `/${apiPrefix}`;
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isApiRequest = req.path === apiBase || req.path.startsWith(`${apiBase}/`);
    if (req.method !== 'GET' || isApiRequest || extname(req.path) !== '') {
      return next();
    }
    // index.html nu se pune în cache, ca un deploy nou să fie văzut imediat
    return res.sendFile(indexFile, { headers: { 'Cache-Control': 'no-cache' } });
  });

  logger.log(`Frontend servit din ${webDir}`);
  return true;
}
