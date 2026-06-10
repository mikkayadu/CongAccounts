import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Res,
  HttpCode,
} from '@nestjs/common';
import type { Response } from 'express';
import { WhatsappService } from './whatsapp.service';

@Controller('webhook')
export class WebhookController {
  constructor(private readonly whatsappService: WhatsappService) {}

  /**
   * Meta calls this once when you register your webhook URL.
   * It sends a challenge string — we must echo it back to prove we own the endpoint.
   */
  @Get()
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    if (mode === 'subscribe' && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
      res.status(200).send(challenge);
    } else {
      res.status(403).send('Forbidden');
    }
  }

  /**
   * Meta sends every incoming WhatsApp message here as a POST.
   * We must respond 200 immediately — processing happens in the service.
   */
  @Post()
  @HttpCode(200)
  async handleIncoming(@Body() body: any) {
    await this.whatsappService.processIncoming(body);
    return 'OK';
  }
}
