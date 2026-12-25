import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  getLive(@Res() res: Response): void {
    const payload = this.healthService.getLiveness();
    res.status(HttpStatus.OK).json(payload);
  }

  @Get('ready')
  async getReady(@Res() res: Response): Promise<void> {
    const payload = await this.healthService.getReadiness();
    const statusCode =
      payload.status === 'ok'
        ? HttpStatus.OK
        : HttpStatus.SERVICE_UNAVAILABLE;
    res.status(statusCode).json(payload);
  }
}
