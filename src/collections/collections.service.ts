import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CollectionsService {
  private readonly logger = new Logger(CollectionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async save(dateStr: string, wwAmount: string, lcAmount: string) {
    const date = this.parseDate(dateStr);
    const now = new Date();

    // monthYear is always the CURRENT month (when the entry is made),
    // even if the meeting date is from the previous month
    const monthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const isPrevMonth =
      date.getMonth() !== now.getMonth() ||
      date.getFullYear() !== now.getFullYear();

    const record = await this.prisma.collection.create({
      data: {
        date,
        wwAmount: parseFloat(wwAmount) || 0,
        lcAmount: parseFloat(lcAmount) || 0,
        monthYear,
        isPrevMonth,
      },
    });

    this.logger.log(`Saved collection ${record.id} for ${dateStr} (${monthYear})`);
    return record;
  }

  async findByMonth(monthYear: string) {
    return this.prisma.collection.findMany({
      where: { monthYear },
      orderBy: { date: 'asc' },
    });
  }

  // Parses DD/MM/YYYY into a Date
  private parseDate(str: string): Date {
    const [dd, mm, yyyy] = str.split('/').map(Number);
    return new Date(yyyy, mm - 1, dd);
  }
}
