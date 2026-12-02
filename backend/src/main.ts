import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import type { AppConfig } from './infrastructure/config';
import { configureApp } from './infrastructure/http/app-setup';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<AppConfig, true>);

  configureApp(app, {
    trustProxyHops: config.get('trustProxyHops', { infer: true }),
  });
  app.enableShutdownHooks();

  await app.listen(config.get('port', { infer: true }));
}

void bootstrap();
