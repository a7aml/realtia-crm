import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PortalAccountsModule } from '../portal/portal-accounts.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthCookieWriter } from './auth-cookie.writer.js';
import { AuthController } from './auth.controller.js';
import { CsrfGuard } from './guards/csrf.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { SessionsController } from './sessions.controller.js';
import { RefreshTokenRepository } from './repositories/refresh-token.repository.js';
import { AccessTokenService } from './services/access-token.service.js';
import { AuthService } from './services/auth.service.js';
import { LoginAttemptsService } from './services/login-attempts.service.js';
import { SessionsService } from './services/sessions.service.js';

/** Guards are exported and registered globally, in order, by AppModule. */
@Module({
  imports: [
    PrismaModule,
    UsersModule,
    AuditModule,
    PortalAccountsModule,
    JwtModule.register({}),
  ],
  controllers: [AuthController, SessionsController],
  providers: [
    AuthService,
    AccessTokenService,
    SessionsService,
    LoginAttemptsService,
    AuthCookieWriter,
    RefreshTokenRepository,
    CsrfGuard,
    JwtAuthGuard,
    RolesGuard,
  ],
  // SessionsService: other modules end a user's sessions (suspend, reset).
  // AccessTokenService: the notifications socket checks the same cookie.
  exports: [
    CsrfGuard,
    JwtAuthGuard,
    RolesGuard,
    SessionsService,
    AccessTokenService,
  ],
})
export class AuthModule {}
