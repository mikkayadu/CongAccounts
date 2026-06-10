import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { CollectionsService } from './collections.service';

@Controller('api/collections')
export class CollectionsController {
  constructor(private readonly collections: CollectionsService) {}

  /** List collections for a month (?month=2026-04). Defaults to current month. */
  @Get()
  async list(@Query('month') month?: string) {
    const monthYear = month ?? new Date().toISOString().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthYear)) {
      throw new BadRequestException('month must be YYYY-MM');
    }
    return this.collections.findByMonth(monthYear);
  }

  /** Record a collection. Body: { date: "DD/MM/YYYY", ww: "2.10", lc: "91.00" } */
  @Post()
  async create(@Body() body: { date: string; ww: string; lc: string }) {
    if (!body?.date || body.ww === undefined || body.lc === undefined) {
      throw new BadRequestException('date, ww and lc are required');
    }
    return this.collections.save(body.date, body.ww, body.lc);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.collections.remove(id);
  }
}
