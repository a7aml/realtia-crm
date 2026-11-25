import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { MailModule } from '../mail/mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthCookieWriter } from './auth-cookie.writer.js';
import { AuthController } from './auth.controller.js';
import { CsrfGuard } from './guards/csrf.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { RefreshTokenRepository } from './repositories/refresh-token.repository.js';
import { VerificationTokenRepository } from './repositories/verification-token.repository.js';
import { AccessTokenService } from './services/access-token.service.js';
import { AuthService } from './services/auth.service.js';
import { EmailVerificationService } from './services/email-verification.service.js';
import { LoginAttemptsService } from './services/login-attempts.service.js';
import { SessionsService } from './services/sessions.service.js';

/** Guards are exported and registered globally, in order, by AppModule. */
@Module({
  imports: [PrismaModule, UsersModule, MailModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccessTokenService,
    SessionsService,
    LoginAttemptsService,
    EmailVerificationService,
    AuthCookieWriter,
    RefreshTokenRepository,
    VerificationTokenRepository,
    CsrfGuard,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [CsrfGuard, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
