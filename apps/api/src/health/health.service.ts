import { Injectable } from '@nestjs/common';

export interface HealthResponse {
  status: 'ok' | 'not_ready';
  service: string;
  check: 'live' | 'ready';
  timestamp: string;
  dependencies: {
    database: 'not_configured';
  };
}

@Injectable()
export class HealthService {
  private readonly serviceName = 'kells-pet-erp-api';
  private isReady = true;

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

  getReadiness(): HealthResponse {
    return {
      status: this.isReady ? 'ok' : 'not_ready',
      service: this.serviceName,
      check: 'ready',
      timestamp: new Date().toISOString(),
      dependencies: {
        database: 'not_configured',
      },
    };
  }

  setReady(ready: boolean): void {
    this.isReady = ready;
  }
}
