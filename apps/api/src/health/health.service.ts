import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type DatabaseStatus = 'up' | 'down' | 'not_configured';

export interface HealthResponse {
  status: 'ok' | 'not_ready';
  service: string;
  check: 'live' | 'ready';
  timestamp: string;
  dependencies: {
    database: DatabaseStatus;
  };
}

@Injectable()
export class HealthService {
  private readonly serviceName = 'kells-pet-erp-api';
  private isReady = true;

  constructor(private readonly prisma: PrismaService) {}

  getLiveness(): HealthResponse {
    return {
      status: 'ok',
      service: this.serviceName,
      check: 'live',
      timestamp: new Date().toISOString(),
      dependencies: {
        database: 'not_configured',
      },
    };
  }

  async getReadiness(): Promise<HealthResponse> {
    const database = await this.prisma.checkReadiness();
    const ready = this.isReady && database !== 'down';

    return {
      status: ready ? 'ok' : 'not_ready',
      service: this.serviceName,
      check: 'ready',
      timestamp: new Date().toISOString(),
      dependencies: {
        database,
      },
    };
  }

  setReady(ready: boolean): void {
    this.isReady = ready;
  }
}
