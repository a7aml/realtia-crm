import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE, RouterModule } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/exceptions/all-exceptions.filter.js';
import { buildLoggerParams } from './common/logger/logger.config.js';
import { createValidationPipe } from './common/pipes/create-validation-pipe.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { AppConfigModule } from './config/app-config.module.js';
import { AppConfigService } from './config/app-config.service.js';
import { HealthModule } from './health/health.module.js';
import { CacheModule } from './common/cache/cache.module.js';
import { AiModule } from './common/ai/ai.module.js';
import { StorageModule } from './common/storage/storage.module.js';
import { AdminDashboardModule } from './modules/admin-dashboard/admin-dashboard.module.js';
import { AgentsModule } from './modules/agents/agents.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CsrfGuard } from './modules/auth/guards/csrf.guard.js';
import { OwnersModule } from './modules/owners/owners.module.js';
import { PropertiesModule } from './modules/properties/properties.module.js';
import { ClientsModule } from './modules/clients/clients.module.js';
import { LeadSourcesModule } from './modules/lead-sources/lead-sources.module.js';
import { ViewingsModule } from './modules/viewings/viewings.module.js';
import { DealsModule } from './modules/deals/deals.module.js';
import { OffersModule } from './modules/offers/offers.module.js';
import { ContractsModule } from './modules/contracts/contracts.module.js';
import { CommissionsModule } from './modules/commissions/commissions.module.js';
import { ReassignmentModule } from './modules/reassignment/reassignment.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { ExportsModule } from './modules/exports/exports.module.js';
import { AccountModule } from './modules/account/account.module.js';
import { AuditLogModule } from './modules/audit-log/audit-log.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { TasksModule } from './modules/tasks/tasks.module.js';
import { ActivitiesModule } from './modules/activities/activities.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { PortalLinksModule } from './modules/portal-links/portal-links.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { OwnerPortalModule } from './modules/owner-portal/owner-portal.module.js';
import { PortalModule } from './modules/portal/portal.module.js';
import { PrivacyModule } from './modules/privacy/privacy.module.js';
import { AssistantModule } from './modules/assistant/assistant.module.js';
import { AgentDashboardModule } from './modules/agent-dashboard/agent-dashboard.module.js';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard.js';
import { RolesGuard } from './modules/auth/guards/roles.guard.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) =>
        buildLoggerParams({
          service: 'api',
          nodeEnv: config.nodeEnv,
          logLevel: config.logLevel,
          appVersion: config.appVersion,
        }),
    }),
    RedisModule,
    RateLimitModule,
    CacheModule,
    StorageModule,
    AiModule,
    HealthModule,
    AuthModule,
    AgentsModule,
    AdminDashboardModule,
    OwnersModule,
    PropertiesModule,
    ClientsModule,
    LeadSourcesModule,
    ViewingsModule,
    DealsModule,
    OffersModule,
    ContractsModule,
    CommissionsModule,
    ReassignmentModule,
    ReportsModule,
    ExportsModule,
    AccountModule,
    AuditLogModule,
    SettingsModule,
    NotificationsModule,
    DocumentsModule,
    TasksModule,
    ActivitiesModule,
    MessagesModule,
    PortalLinksModule,
    SearchModule,
    PortalModule,
    OwnerPortalModule,
    AgentDashboardModule,
    PrivacyModule,
    AssistantModule,
    // Feature APIs live under /api (the path the web app forwards); health
    // probes stay at the root. Add each new feature module here.
    RouterModule.register([
      {
        path: 'api',
        children: [
          AuthModule,
          AgentsModule,
          AdminDashboardModule,
          OwnersModule,
          PropertiesModule,
          ClientsModule,
          LeadSourcesModule,
          ViewingsModule,
          DealsModule,
          OffersModule,
          ContractsModule,
          CommissionsModule,
          ReassignmentModule,
          ReportsModule,
          ExportsModule,
          AccountModule,
          AuditLogModule,
          SettingsModule,
          NotificationsModule,
          DocumentsModule,
          TasksModule,
          ActivitiesModule,
          MessagesModule,
          PortalLinksModule,
          SearchModule,
          PortalModule,
          OwnerPortalModule,
          AgentDashboardModule,
          PrivacyModule,
          AssistantModule,
        ],
      },
    ]),
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Global guards run in this order: rate limit, CSRF, sign-in, role.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: CsrfGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
  ],
})
export class AppModule {}
