import { Module } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';
import { LogMailSender } from './log-mail-sender.js';
import { MailSender } from './mail-sender.js';

@Module({
  providers: [
    {
      provide: MailSender,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): MailSender => {
        if (config.isProduction) {
          throw new Error(
            'No email provider is configured. Add a MailSender adapter for a real provider before running in production.',
          );
        }
        return new LogMailSender();
      },
    },
  ],
  exports: [MailSender],
})
export class MailModule {}
