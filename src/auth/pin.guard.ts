import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

/**
 * Single-user PIN auth: every /api request must carry the PIN from
 * the APP_PIN env var in the "x-app-pin" header. The PWA asks for the
 * PIN once and stores it locally.
 */
@Injectable()
export class PinGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const pin = process.env.APP_PIN;
    if (!pin) return true; // no PIN configured (local dev) — allow

    const req = context.switchToHttp().getRequest();
    if (req.url === '/api/health') return true;
    if (req.headers['x-app-pin'] === pin) return true;

    throw new UnauthorizedException('Invalid PIN');
  }
}
