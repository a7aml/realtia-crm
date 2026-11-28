import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller.js';
import { ReportsCoreModule } from './reports-core.module.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [ReportsCoreModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
