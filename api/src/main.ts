import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import express from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
  });
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const config = app.get(ConfigService);
  await app.listen(apiPort(config));
}

/**
 * PORT is deliberately ignored: on Render (and in `npm start`) it belongs to
 * Next.js. The API listens on API_PORT, otherwise on the port of API_URL
 * (the address Next.js uses to reach the API), otherwise on 3001.
 */
function apiPort(config: ConfigService): number {
  const explicit = Number(config.get('API_PORT'));
  if (explicit) return explicit;
  const apiUrl = config.get<string>('API_URL');
  if (apiUrl) {
    try {
      const fromUrl = Number(new URL(apiUrl).port);
      if (fromUrl) return fromUrl;
    } catch {
      // Malformed API_URL: fall back to the default.
    }
  }
  return 3001;
}

void bootstrap();
