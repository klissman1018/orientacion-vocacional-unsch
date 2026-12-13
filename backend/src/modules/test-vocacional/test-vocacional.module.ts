import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { CatalogoModule } from '../catalogo';
import { TestVocacionalController } from './api/test-vocacional.controller';
import { TestVocacionalService } from './application/test-vocacional.service';
import { ResultadosTestRepository } from './infrastructure/resultados-test.repository';

/** F05b · Test vocacional RIASEC. Usa solo las fachadas públicas de auth y catálogo (principio I). */
@Module({
  imports: [AuthModule, CatalogoModule],
  controllers: [TestVocacionalController],
  providers: [TestVocacionalService, ResultadosTestRepository],
})
export class TestVocacionalModule {}
