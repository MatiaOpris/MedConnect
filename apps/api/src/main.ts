import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Global prefix
  app.setGlobalPrefix('api');

  // Cookies
  app.use(cookieParser());

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // CORS for Web, Tauri, and Electron
  app.enableCors({
    origin: [
      'http://localhost:5173',      // Vite Dev Server
      'http://127.0.0.1:5173',
      'tauri://localhost',          // Tauri macOS/Linux
      'http://tauri.localhost',     // Tauri Windows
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
    .addTag('Admin')
    .addTag('Inteligență Artificială')
    .addCookieAuth('medconnect_auth_token')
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
