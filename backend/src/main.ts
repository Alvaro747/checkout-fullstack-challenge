import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import type { AppConfig } from './infrastructure/config';
import { configureApp } from './infrastructure/http/app-setup';

async function bootstrap(): Promise<void> {
  // bufferLogs: los logs del arranque esperan a pino para salir con el mismo formato.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  const config = app.get(ConfigService<AppConfig, true>);

  configureApp(app, {
    trustProxyHops: config.get('trustProxyHops', { infer: true }),
  });
  app.enableShutdownHooks();

  await app.listen(config.get('port', { infer: true }));
}

void bootstrap();
