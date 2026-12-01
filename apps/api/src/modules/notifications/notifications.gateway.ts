import { Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  type OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Redis } from 'ioredis';
import type { Server, Socket } from 'socket.io';
import { Inject } from '@nestjs/common';
import { AUTH_COOKIES } from '../../common/auth/auth-cookies.js';
import { REDIS_CLIENT } from '../../common/redis/redis.constants.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { AccessTokenService } from '../auth/services/access-token.service.js';
import { UsersService } from '../users/users.service.js';
import { NotificationSignals } from './notification-signals.js';

/** The event a tab hears; it then refetches over HTTP (no payload). */
export const NOTIFICATIONS_CHANGED = 'notifications:changed';

const STAFF_ROLES = new Set(['ADMIN', 'AGENT']);
const roomOf = (userId: string) => `user:${userId}`;

/** One cookie from a raw Cookie header. */
function cookieFrom(header: string | undefined, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Live notification updates (notifications.md §3, security rules §10). The
 * socket is under /api so the web app's proxy and the sign-in cookie reach
 * it. The cookie is checked at the handshake; each user joins only their
 * own room; the server never accepts events from the browser.
 */
@WebSocketGateway({ path: '/api/socket.io', serveClient: false })
export class NotificationsGateway
  implements OnGatewayConnection, OnModuleDestroy
{
  @WebSocketServer() private server!: Server;
  private readonly logger = new Logger(NotificationsGateway.name);
  private readonly subscriber: Redis;

  constructor(
    @Inject(REDIS_CLIENT) redis: Redis,
    private readonly signals: NotificationSignals,
    private readonly accessTokens: AccessTokenService,
    private readonly users: UsersService,
    private readonly config: AppConfigService,
  ) {
    // A connection in subscriber mode can do nothing else: use its own.
    this.subscriber = redis.duplicate();
    void this.listen();
  }

  async handleConnection(socket: Socket): Promise<void> {
    const origin = socket.handshake.headers.origin;
    if (origin && !this.config.corsOrigins.includes(origin)) {
      socket.disconnect(true);
      return;
    }
    const token = cookieFrom(
      socket.handshake.headers.cookie,
      AUTH_COOKIES.access.name,
    );
    const payload = token ? await this.accessTokens.verify(token) : null;
    const user = payload ? await this.users.findActiveById(payload.sub) : null;
    if (!user || !STAFF_ROLES.has(user.role) || user.mustChangePassword) {
      socket.disconnect(true);
      return;
    }
    await socket.join(roomOf(user.id));
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber.quit().catch(() => undefined);
  }

  private async listen(): Promise<void> {
    try {
      await this.subscriber.subscribe(this.signals.channel);
    } catch (error) {
      this.logger.warn({
        msg: 'Notification channel unavailable; tabs fall back to polling',
        err: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    this.subscriber.on('message', (_channel: string, userId: string) => {
      void this.push(userId);
    });
  }

  /** Tells the user's tabs; a user who lost access is disconnected instead. */
  private async push(userId: string): Promise<void> {
    if (!this.server) return;
    const room = this.server.to(roomOf(userId));
    if (await this.users.findActiveById(userId)) {
      room.emit(NOTIFICATIONS_CHANGED);
    } else {
      room.disconnectSockets(true);
    }
  }
}
