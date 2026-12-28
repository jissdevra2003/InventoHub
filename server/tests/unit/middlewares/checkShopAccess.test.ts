import { Request, Response, NextFunction } from 'express';
import { Types } from 'mongoose';
import { checkShopAccess } from '../../../src/middlewares/checkShopAccess.middleware';
import { Shop } from '../../../src/models/Shop.model';
import { ApiError } from '../../../src/utils/ApiError';

describe('checkShopAccess middleware', () => {
  const shopId = new Types.ObjectId();
  const marketId = new Types.ObjectId();
  const otherMarketId = new Types.ObjectId();
  const creatorId = new Types.ObjectId();

  const mockFindShop = (doc: any) =>
    jest.spyOn(Shop, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue(doc),
    } as any);

  it('throws 400 when shopId is missing from params and body', async () => {
    const req = { params: {}, body: {}, user: {} } as unknown as Request;
    await expect(checkShopAccess(req, {} as Response, jest.fn())).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('throws 401 when req.user is missing', async () => {
    const req = { params: { shopId: shopId.toString() }, body: {} } as unknown as Request;
    await expect(checkShopAccess(req, {} as Response, jest.fn())).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('bypasses DB lookup for SuperAdmin with wildcard permission', async () => {
    const spy = jest.spyOn(Shop, 'findById');
    const next = jest.fn() as unknown as NextFunction;
    const req = {
      params: { shopId: shopId.toString() },
      body: {},
      user: { isSuperAdmin: true, permissions: ['*'] },
    } as unknown as Request;

    await checkShopAccess(req, {} as Response, next);

    expect(spy).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('throws 404 when shop does not exist', async () => {
    mockFindShop(null);
    const req = {
      params: { shopId: shopId.toString() },
      body: {},
      user: {
        userId: 'u1',
        marketId: marketId.toString(),
        isSuperAdmin: false,
        permissions: [],
        assignedShopsId: [shopId.toString()],
      },
    } as unknown as Request;

    await expect(checkShopAccess(req, {} as Response, jest.fn())).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('throws 403 when shop belongs to another market', async () => {
    mockFindShop({ _id: shopId, market_id: otherMarketId, created_by: creatorId });
    const req = {
      params: { shopId: shopId.toString() },
      body: {},
      user: {
        userId: 'u1',
        marketId: marketId.toString(),
        isSuperAdmin: false,
        permissions: [],
        assignedShopsId: [shopId.toString()],
      },
    } as unknown as Request;

    await expect(checkShopAccess(req, {} as Response, jest.fn())).rejects.toThrow(ApiError);
  });

  it('throws 403 when user is not assigned to the shop', async () => {
    mockFindShop({ _id: shopId, market_id: marketId, created_by: creatorId });
    const req = {
      params: { shopId: shopId.toString() },
      body: {},
      user: {
        userId: 'u1',
        marketId: marketId.toString(),
        isSuperAdmin: false,
        permissions: [],
        assignedShopsId: [],
      },
    } as unknown as Request;

    await expect(checkShopAccess(req, {} as Response, jest.fn())).rejects.toMatchObject({
      statusCode: 403,
      message: 'You are not assigned to this shop',
    });
  });

  it('attaches req.shop and calls next() when user is assigned and market matches', async () => {
    mockFindShop({ _id: shopId, market_id: marketId, created_by: creatorId });
    const next = jest.fn() as unknown as NextFunction;
    const req = {
      params: {},
      body: { shopId: shopId.toString() },
      user: {
        userId: 'u1',
        marketId: marketId.toString(),
        isSuperAdmin: false,
        permissions: [],
        assignedShopsId: [shopId.toString()],
      },
    } as unknown as Request;

    await checkShopAccess(req, {} as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.shop).toEqual({
      shopId: shopId.toString(),
      marketId: marketId.toString(),
      createdBy: creatorId.toString(),
    });
  });
});
