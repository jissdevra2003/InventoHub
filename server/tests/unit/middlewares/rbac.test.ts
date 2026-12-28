import { Request, Response, NextFunction } from 'express';
import { rbac } from '../../../src/middlewares/rbac.middleware';
import { ApiError } from '../../../src/utils/ApiError';

describe('rbac middleware', () => {
  const res = {} as Response;

  it('throws 401 when req.user is missing', () => {
    const req = {} as Request;
    const next = jest.fn() as unknown as NextFunction;

    expect(() => rbac(['product:read'])(req, res, next)).toThrow(
      new ApiError(401, 'Unauthorized')
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('allows SuperAdmin with wildcard permission regardless of required list', () => {
    const req = {
      user: {
        isSuperAdmin: true,
        permissions: ['*'],
      },
    } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    rbac(['shop:delete'])(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('throws 403 when requiredPermissions array is empty for non-SuperAdmin', () => {
    const req = {
      user: {
        isSuperAdmin: false,
        permissions: ['product:read'],
      },
    } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    expect(() => rbac([])(req, res, next)).toThrow(
      new ApiError(403, 'Access denied')
    );
  });

  it('allows user when they possess all required permissions', () => {
    const req = {
      user: {
        isSuperAdmin: false,
        permissions: ['product:read', 'product:create', 'product:update'],
      },
    } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    rbac(['product:read', 'product:create'])(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('throws 403 when user lacks at least one required permission', () => {
    const req = {
      user: {
        isSuperAdmin: false,
        permissions: ['product:read'],
      },
    } as unknown as Request;
    const next = jest.fn() as unknown as NextFunction;

    expect(() => rbac(['product:read', 'product:delete'])(req, res, next)).toThrow(
      new ApiError(403, 'Insufficient permissions')
    );
  });
});
