import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);
  private readonly apiUrl = `https://graph.facebook.com/v25.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  private readonly headers = {
    Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
    'Content-Type': 'application/json',
  };

  async sendDocument(to: string, buffer: Buffer, filename: string): Promise<void> {
    // Step 1: upload to Meta's media store
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', 'application/pdf');
    // Use Uint8Array to avoid Buffer/ArrayBuffer type conflict
    form.append('file', new Blob([new Uint8Array(buffer)], { type: 'application/pdf' }), filename);

    const uploadUrl = `https://graph.facebook.com/v25.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/media`;
    const uploadRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
      body: form,
    });

    if (!uploadRes.ok) {
      this.logger.error(`Media upload failed: ${await uploadRes.text()}`);
      return;
    }

    const { id: mediaId } = await uploadRes.json() as { id: string };

    // Step 2: send as document message
    await this.post({
      messaging_product: 'whatsapp',
      to,
      type: 'document',
      document: { id: mediaId, filename },
    });
  }

  async sendText(to: string, text: string): Promise<void> {
    await this.post({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text },
    });
  }

  private async post(body: object): Promise<void> {
    const res = await fetch(this.apiUrl, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      this.logger.error(`Meta API error ${res.status}: ${err}`);
    }
  }
}
