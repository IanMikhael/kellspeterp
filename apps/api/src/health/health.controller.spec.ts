import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;

  const createMockResponse = () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    return { res: { status } as unknown as Response, status, json };
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [HealthService],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    service = module.get<HealthService>(HealthService);
  });

  it('GET /health/live returns 200 with ok payload', () => {
    const { res, status, json } = createMockResponse();
    controller.getLive(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ok',
        service: 'kells-pet-erp-api',
        check: 'live',
      }),
    );
  });

  it('GET /health/ready returns 200 when ready', () => {
    const { res, status, json } = createMockResponse();
    controller.getReady(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ok',
        service: 'kells-pet-erp-api',
        check: 'ready',
        dependencies: { database: 'not_configured' },
      }),
    );
  });

  it('GET /health/ready returns 503 when not ready', () => {
    service.setReady(false);
    const { res, status, json } = createMockResponse();
    controller.getReady(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'not_ready',
        check: 'ready',
      }),
    );
  });
});
