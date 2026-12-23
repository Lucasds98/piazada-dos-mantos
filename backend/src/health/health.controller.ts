import {
  Controller,
  Get,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common';

import { HealthService } from './health.service';

/**
 * GET /api/health — público, para o health check da Render e monitoramento.
 * 200 { status: "ok", database: "ok" } ou
 * 503 { status: "error", database: "indisponivel" }.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async check() {
    const resultado = await this.healthService.check();

    if (resultado.status !== 'ok') {
      throw new ServiceUnavailableException(resultado);
    }

    return resultado;
  }
}
