import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Controller, Get } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HealthController } from './health.controller';
import { configureWebStatic } from './web-static';

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { pong: true };
  }
}

async function createApp(webDir: string | null) {
  const moduleRef = await Test.createTestingModule({
    controllers: [PingController, HealthController],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.setGlobalPrefix('api');
  const served = webDir ? configureWebStatic(app, webDir) : false;
  await app.init();
  return { app, served };
}

describe('configureWebStatic', () => {
  let webDir: string;

  beforeAll(() => {
    webDir = mkdtempSync(join(tmpdir(), 'medconnect-web-'));
    writeFileSync(join(webDir, 'index.html'), '<html><body>MedConnect SPA</body></html>');
    mkdirSync(join(webDir, 'assets'));
    writeFileSync(join(webDir, 'assets', 'app.js'), 'console.log("app");');
  });

  afterAll(() => {
    rmSync(webDir, { recursive: true, force: true });
  });

  describe('cu frontend construit', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      const created = await createApp(webDir);
      app = created.app;
      expect(created.served).toBe(true);
    });

    afterAll(async () => {
      await app.close();
    });

    it('servește index.html la rădăcină', async () => {
      const res = await request(app.getHttpServer()).get('/');

      expect(res.status).toBe(200);
      expect(res.text).toContain('MedConnect SPA');
    });

    it('servește fișierele statice', async () => {
      const res = await request(app.getHttpServer()).get('/assets/app.js');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/javascript/);
      expect(res.text).toContain('console.log');
    });

    it('rutele client-side primesc index.html, fără cache', async () => {
      const res = await request(app.getHttpServer()).get('/doctors/search');

      expect(res.status).toBe(200);
      expect(res.text).toContain('MedConnect SPA');
      expect(res.headers['cache-control']).toBe('no-cache');
    });

    it('cererile către API ajung la Nest, nu la index.html', async () => {
      const res = await request(app.getHttpServer()).get('/api/ping');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ pong: true });
    });

    it('un endpoint API inexistent returnează 404 JSON, nu pagina aplicației', async () => {
      const res = await request(app.getHttpServer()).get('/api/nu-exista');

      expect(res.status).toBe(404);
      expect(res.text).not.toContain('MedConnect SPA');
    });

    it('un fișier inexistent returnează 404, nu index.html', async () => {
      const res = await request(app.getHttpServer()).get('/assets/lipsa.js');

      expect(res.status).toBe(404);
      expect(res.text).not.toContain('MedConnect SPA');
    });

    it('cererile non-GET nu sunt interceptate', async () => {
      const res = await request(app.getHttpServer()).post('/doctors/search');

      expect(res.status).toBe(404);
      expect(res.text).not.toContain('MedConnect SPA');
    });

    it('health check-ul răspunde 200 fără a depinde de baza de date', async () => {
      const res = await request(app.getHttpServer()).get('/api/health');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
    });
  });

  describe('fără frontend construit', () => {
    it('nu face nimic și returnează false dacă lipsește index.html', async () => {
      const emptyDir = mkdtempSync(join(tmpdir(), 'medconnect-empty-'));
      const { app, served } = await createApp(emptyDir);

      expect(served).toBe(false);
      const res = await request(app.getHttpServer()).get('/');
      expect(res.status).toBe(404);

      await app.close();
      rmSync(emptyDir, { recursive: true, force: true });
    });
  });
});
