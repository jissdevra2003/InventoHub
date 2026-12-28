import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { authMiddleware } from '../../../src/middlewares/auth.middleware';
import { User } from '../../../src/models/User.model';
import { ApiError } from '../../../src/utils/ApiError';

describe('authMiddleware', () => {
  const originalSecret = process.env.JWT_SECRET;
  const userId = new Types.ObjectId();
  const marketId = new Types.ObjectId();
  const shopId = new Types.ObjectId();

  const makeToken = () =>
    jwt.sign(
      { user_id: userId.toString(), market_id: marketId.toString() },
      process.env.JWT_SECRET as string
    );

  const mockSelect = (doc: any) =>
    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue(doc),
    } as any);

  afterEach(() => {
    process.env.JWT_SECRET = originalSecret;
  });

  it('passes 401 ApiError when neither cookie nor Bearer token is present', async () => {
    const req = { cookies: {}, headers: {} } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    await authMiddleware(req, {} as Response, next);

    const err = (next as jest.Mock).mock.calls[0][0] as ApiError;
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Authentication required');
  });

  it('passes 500 ApiError when JWT_SECRET is missing', async () => {
    delete process.env.JWT_SECRET;
    const req = { cookies: { token: 'abc' }, headers: {} } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    await authMiddleware(req, {} as Response, next);

    const err = (next as jest.Mock).mock.calls[0][0] as ApiError;
    expect(err.statusCode).toBe(500);
  });

  it('passes 401 ApiError for an invalid token', async () => {
    const req = {
      cookies: {},
      headers: { authorization: 'Bearer invalid.jwt.token' },
    } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    await authMiddleware(req, {} as Response, next);

    const err = (next as jest.Mock).mock.calls[0][0] as ApiError;
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Invalid or expired token');
  });

  it('passes 401 when user does not exist in database', async () => {
    mockSelect(null);
    const req = { cookies: { token: makeToken() }, headers: {} } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    await authMiddleware(req, {} as Response, next);

    const err = (next as jest.Mock).mock.calls[0][0] as ApiError;
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('User not found');
  });

  it('passes 403 for inactive, disabled, or invited users', async () => {
    const cases = [
      { isActive: false, status: 'active', expected: 'User account is inactive' },
      { isActive: true, status: 'disabled', expected: 'User account is disabled' },
      { isActive: true, status: 'invited', expected: 'Please accept invitation before accessing' },
    ];

    for (const testCase of cases) {
      mockSelect({
        _id: userId,
        market_id: marketId,
        email: 'user@example.com',
        isActive: testCase.isActive,
        status: testCase.status,
      });

      const req = { cookies: { token: makeToken() }, headers: {} } as unknown as Request;
      const next = jest.fn() as unknown as NextFunction;

      await authMiddleware(req, {} as Response, next);

      const err = (next as jest.Mock).mock.calls[0][0] as ApiError;
      expect(err.statusCode).toBe(403);
      expect(err.message).toBe(testCase.expected);
    }
  });

  it('attaches req.user and calls next() when Bearer token resolves to an active user', async () => {
    mockSelect({
      _id: userId,
      market_id: marketId,
      email: 'active@example.com',
      isActive: true,
      status: 'active',
      isSuperAdmin: false,
      builtInRole: 'manager',
      permissions: ['product:read'],
      assignedShops_id: [shopId],
    });

    const req = {
      cookies: {},
      headers: { authorization: `Bearer ${makeToken()}` },
    } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({
      userId: userId.toString(),
      email: 'active@example.com',
      marketId: marketId.toString(),
      isSuperAdmin: false,
      builtInRole: 'manager',
      permissions: ['product:read'],
      assignedShopsId: [shopId.toString()],
    });
  });
});
