import { Module } from '@nestjs/common';
import { AgencyController, SettingsController } from './settings.controller.js';
import { SettingsCoreModule } from './settings-core.module.js';

@Module({
  imports: [SettingsCoreModule],
  controllers: [SettingsController, AgencyController],
})
export class SettingsModule {}
