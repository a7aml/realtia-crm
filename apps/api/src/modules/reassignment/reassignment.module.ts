import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PIPELINE_QUEUE } from '../../queues/queue.constants.js';
import { QueuesModule } from '../../queues/queues.module.js';
import { ReassignmentController } from './reassignment.controller.js';
import { ReassignmentCoreModule } from './reassignment-core.module.js';
import { ReassignmentService } from './reassignment.service.js';

@Module({
  imports: [
    PrismaModule,
    ReassignmentCoreModule,
    QueuesModule,
    BullModule.registerQueue({ name: PIPELINE_QUEUE }),
  ],
  controllers: [ReassignmentController],
  providers: [ReassignmentService],
})
export class ReassignmentModule {}
