import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { CollectionsModule } from './collections/collections.module';
import { BankStatementModule } from './bank-statement/bank-statement.module';
import { PdfGenerationModule } from './pdf-generation/pdf-generation.module';
import { DevModule } from './dev/dev.module';
import { PinGuard } from './auth/pin.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Serve the built PWA (web/dist) at the root URL
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'web', 'dist'),
      exclude: ['/api/{*path}', '/dev/{*path}'],
    }),
    PrismaModule,
    CollectionsModule,
    BankStatementModule,
    PdfGenerationModule,
    DevModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: PinGuard }],
})
export class AppModule {}
