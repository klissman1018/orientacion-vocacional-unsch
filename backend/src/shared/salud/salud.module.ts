import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { SaludController } from './salud.controller';

@Module({
  imports: [TerminusModule.forRoot({ errorLogStyle: 'json', logger: false })],
  controllers: [SaludController],
})
export class SaludModule {}
