import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  async download(mediaId: string): Promise<Buffer> {
    // Step 1: get the temporary download URL from Meta
    const metaUrl = `https://graph.facebook.com/v25.0/${mediaId}`;
    const urlRes = await fetch(metaUrl, {
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
    });

    if (!urlRes.ok) {
      throw new Error(`Failed to get media URL: ${await urlRes.text()}`);
    }

    const { url } = await urlRes.json() as { url: string };

    // Step 2: download the actual file
    const fileRes = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
    });

    if (!fileRes.ok) {
      throw new Error(`Failed to download media: ${await fileRes.text()}`);
    }

    const arrayBuffer = await fileRes.arrayBuffer();
    this.logger.log(`Downloaded media ${mediaId} (${arrayBuffer.byteLength} bytes)`);
    return Buffer.from(arrayBuffer);
  }
}
