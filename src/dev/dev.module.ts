import { Module } from '@nestjs/common';
import { DevController } from './dev.controller';
import { PdfGenerationModule } from '../pdf-generation/pdf-generation.module';

@Module({
  imports: [PdfGenerationModule],
  controllers: [DevController],
})
export class DevModule {}
