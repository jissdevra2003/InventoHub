import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../../../src/utils/ApiError';
import { ApiResponse } from '../../../src/utils/ApiResponse';
import { asyncHandler } from '../../../src/utils/asyncHandler';

describe('ApiError', () => {
  it('sets statusCode, message, success=false, and stack trace', () => {
    const err = new ApiError(404, 'Resource not found');

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('Resource not found');
    expect(err.success).toBe(false);
    expect(err.stack).toBeDefined();
  });

  it('uses the default message when none is provided', () => {
    const err = new ApiError(500);

    expect(err.statusCode).toBe(500);
    expect(err.message).toBe('Something went wrong');
    expect(err.success).toBe(false);
  });
});

describe('ApiResponse', () => {
  it('constructs a successful response with data by default', () => {
    const res = new ApiResponse(201, 'Created', { id: 'abc' });

    expect(res.statusCode).toBe(201);
    expect(res.message).toBe('Created');
    expect(res.data).toEqual({ id: 'abc' });
    expect(res.success).toBe(true);
  });

  it('allows overriding success flag and omitting data', () => {
    const res = new ApiResponse(400, 'Failed', undefined, false);

    expect(res.statusCode).toBe(400);
    expect(res.message).toBe('Failed');
    expect(res.data).toBeUndefined();
    expect(res.success).toBe(false);
  });
});

describe('asyncHandler', () => {
  const mockReq = {} as Request;
  const mockRes = {} as Response;

  it('executes the wrapped async handler without calling next on success', async () => {
    const next = jest.fn() as unknown as NextFunction;
    const fn = jest.fn().mockResolvedValue('ok');

    await asyncHandler(fn)(mockReq, mockRes, next);

    expect(fn).toHaveBeenCalledWith(mockReq, mockRes, next);
    expect(next).not.toHaveBeenCalled();
  });

  it('forwards rejected errors to next()', async () => {
    const boom = new ApiError(422, 'Validation exploded');
    const next = jest.fn() as unknown as NextFunction;
    const fn = jest.fn().mockRejectedValue(boom);

    await asyncHandler(fn)(mockReq, mockRes, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(boom);
  });
});
