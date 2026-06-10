import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { CollectionsModule } from './collections/collections.module';
import { BankStatementModule } from './bank-statement/bank-statement.module';
import { PdfGenerationModule } from './pdf-generation/pdf-generation.module';
import { DevModule } from './dev/dev.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    WhatsappModule,
    CollectionsModule,
    BankStatementModule,
    PdfGenerationModule,
    DevModule,
  ],
})
export class AppModule {}
