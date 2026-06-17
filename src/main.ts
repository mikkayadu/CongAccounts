import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = process.env.PORT ?? 3000;
  await app.listen(port);

  // Ping self every 14 minutes to prevent Render free-tier spin-down
  const url = process.env.RENDER_EXTERNAL_URL;
  if (url) {
    setInterval(async () => {
      try {
        await fetch(`${url}/api/health`);
      } catch {}
    }, 14 * 60 * 1000);
  }
}
bootstrap();
