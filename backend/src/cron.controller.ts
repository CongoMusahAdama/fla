import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { OrdersService } from './orders/orders.service';
import { ProductsService } from './products/products.service';
import { CommunityService } from './community/community.service';

/** Called by Vercel Cron (see vercel.json), which sends `Authorization: Bearer $CRON_SECRET`. */
@Controller('cron')
export class CronController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly productsService: ProductsService,
    private readonly communityService: CommunityService,
  ) {}

  @SkipThrottle()
  @Get('maintenance')
  async maintenance(@Headers('authorization') authorization?: string) {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret || authorization !== `Bearer ${secret}`) {
      throw new UnauthorizedException();
    }
    const purgedCheckouts = await this.ordersService.purgeAbandonedCheckouts();
    const archivedProducts = await this.productsService.archiveSoldOutProducts();
    // A gentle weekly nudge for vendors who haven't posted in the Community lately.
    const postReminders = await this.communityService.sendPostReminders().catch(() => 0);
    return { ok: true, purgedCheckouts, archivedProducts, postReminders };
  }
}
