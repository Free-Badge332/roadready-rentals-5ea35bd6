import { Module } from '@nestjs/common';
import { AgreementsService } from './agreements.service.js';
import { AgreementsController } from './agreements.controller.js';

@Module({
  controllers: [AgreementsController],
  providers: [AgreementsService],
  exports: [AgreementsService],
})
export class AgreementsModule {}
