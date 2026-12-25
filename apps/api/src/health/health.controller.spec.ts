import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  let prismaMock: { checkReadiness: jest.Mock };

  const createMockResponse = () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    return res as unknown as Response & {
      status: jest.Mock;
      json: jest.Mock;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      checkReadiness: jest.fn().mockResolvedValue('not_configured'),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('GET /health/live should return 200 OK independently of database status', () => {
    prismaMock.checkReadiness.mockResolvedValue('down');
    const res = createMockResponse();

    controller.getLive(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ok',
        service: 'kells-pet-erp-api',
        check: 'live',
      }),
    );
    expect(res.json.mock.calls[0][0]).not.toHaveProperty('dependencies');
    expect(prismaMock.checkReadiness).not.toHaveBeenCalled();
  });

  it('GET /health/ready should return 200 OK when database is up', async () => {
    prismaMock.checkReadiness.mockResolvedValue('up');
    const res = createMockResponse();

    await controller.getReady(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ok',
        check: 'ready',
        dependencies: { database: 'up' },
      }),
    );
  });

  it('GET /health/ready should return 200 OK when database is not_configured', async () => {
    prismaMock.checkReadiness.mockResolvedValue('not_configured');
    const res = createMockResponse();

    await controller.getReady(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ok',
        check: 'ready',
        dependencies: { database: 'not_configured' },
      }),
    );
  });

  it('GET /health/ready should return 503 Service Unavailable when database is down', async () => {
    prismaMock.checkReadiness.mockResolvedValue('down');
    const res = createMockResponse();

    await controller.getReady(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'not_ready',
        check: 'ready',
        dependencies: { database: 'down' },
      }),
    );
  });
});
