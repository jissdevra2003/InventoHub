import { Request, Response, NextFunction } from 'express';
import {
  globalErrorHandler,
  notFoundHandler,
} from '../../../src/middlewares/globalErrorHandler.middleware';
import { ApiError } from '../../../src/utils/ApiError';

describe('globalErrorHandler & notFoundHandler', () => {
  const originalEnv = process.env.NODE_ENV;
  let consoleSpy: jest.SpyInstance;

  const createMockRes = () => {
    const res = {} as Response;
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
  };

  beforeEach(() => {
    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    consoleSpy.mockRestore();
  });

  it('returns ApiError statusCode and hides stack trace outside development', () => {
    process.env.NODE_ENV = 'test';
    const res = createMockRes();
    const err = new ApiError(409, 'Conflict occurred');

    globalErrorHandler(err, {} as Request, res, jest.fn() as NextFunction);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Conflict occurred',
      stack: undefined,
    });
  });

  it('includes stack trace when NODE_ENV is development', () => {
    process.env.NODE_ENV = 'development';
    const res = createMockRes();
    const err = new ApiError(400, 'Bad request');

    globalErrorHandler(err, {} as Request, res, jest.fn() as NextFunction);

    expect(res.status).toHaveBeenCalledWith(400);
    const payload = (res.json as jest.Mock).mock.calls[0][0];
    expect(payload.success).toBe(false);
    expect(payload.message).toBe('Bad request');
    expect(payload.stack).toEqual(expect.any(String));
  });

  it('returns 500 for generic Error instances', () => {
    const res = createMockRes();
    const err = new Error('Unexpected failure');

    globalErrorHandler(err, {} as Request, res, jest.fn() as NextFunction);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Unexpected failure',
      stack: undefined,
    });
  });

  it('forwards a 404 ApiError from notFoundHandler with method and originalUrl', () => {
    const req = { method: 'GET', originalUrl: '/api/missing' } as Request;
    const next = jest.fn() as unknown as NextFunction;

    notFoundHandler(req, {} as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    const passed = (next as jest.Mock).mock.calls[0][0] as ApiError;
    expect(passed).toBeInstanceOf(ApiError);
    expect(passed.statusCode).toBe(404);
    expect(passed.message).toBe('Route not found: GET /api/missing');
  });
});
