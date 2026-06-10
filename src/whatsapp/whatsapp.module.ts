import { Module } from '@nestjs/common';
import { WebhookController } from './webhook.controller';
import { WhatsappService } from './whatsapp.service';
import { MessagingService } from './messaging.service';
import { CollectionsModule } from '../collections/collections.module';
import { BankStatementModule } from '../bank-statement/bank-statement.module';
import { PdfGenerationModule } from '../pdf-generation/pdf-generation.module';

@Module({
  imports: [CollectionsModule, BankStatementModule, PdfGenerationModule],
  controllers: [WebhookController],
  providers: [WhatsappService, MessagingService],
  exports: [MessagingService],
})
export class WhatsappModule {}
