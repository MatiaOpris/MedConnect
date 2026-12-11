import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { configureWebStatic } from './common/web-static';
import { AUTH_COOKIE_NAME } from './modules/auth/auth.cookie';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const isProduction = process.env.NODE_ENV === 'production';

  // În producție nu pornim cu secretul JWT implicit din cod (este public în repository).
  if (isProduction && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET trebuie setat când NODE_ENV=production.');
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // În spatele proxy-ului platformei de hosting (TLS se termină acolo): IP-ul și protocolul corecte
  if (isProduction) {
    app.set('trust proxy', 1);
  }

  // Global prefix
  app.setGlobalPrefix('api');

  // Cookies
  app.use(cookieParser());

  // Mediu de test: același proces servește și frontend-ul construit (SERVE_WEB=true)
  if (process.env.SERVE_WEB === 'true') {
    configureWebStatic(
      app,
      process.env.WEB_DIST_DIR ?? join(__dirname, '..', '..', 'web', 'dist'),
    );
  }

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // CORS for Web, Tauri, and Electron
  app.enableCors({
    origin: [
      'http://localhost:5173',      // Vite Dev Server
      'http://127.0.0.1:5173',
      'tauri://localhost',          // Tauri macOS/Linux
      'http://tauri.localhost',     // Tauri Windows
      ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
    ],
    credentials: true,
  });

  // Swagger / OpenAPI documentation
  const config = new DocumentBuilder()
    .setTitle('MedConnect API')
    .setDescription(
      'Documentația API oficială pentru platforma de programări medicale și telemedicină MedConnect',
    )
    .setVersion('1.0')
    .addTag('Autentificare')
    .addTag('Specialități')
    .addTag('Medici')
    .addTag('Programări')
    .addTag('Payments')
    .addTag('Admin')
    .addTag('Inteligență Artificială')
    .addCookieAuth(AUTH_COOKIE_NAME)
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
  });

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`MedConnect API running at: http://localhost:${port}/api`);
  logger.log(`Swagger Docs available at: http://localhost:${port}/api/docs`);
  logger.log(`OpenAPI JSON available at: http://localhost:${port}/api/docs-json`);
}

bootstrap();
