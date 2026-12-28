import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Market } from '../../src/models/Market.model';
import { User, IUser } from '../../src/models/User.model';
import { Shop } from '../../src/models/Shop.model';
import { Product } from '../../src/models/Product.model';
import { Supplier } from '../../src/models/Supplier.model';
import { Inventory } from '../../src/models/Inventory.model';
import { ALL_PERMISSIONS } from '../../src/permissions/main.perm';

export const signAuthToken = (userId: string, marketId: string): string => {
  return jwt.sign(
    { user_id: userId, market_id: marketId },
    process.env.JWT_SECRET as string,
    { expiresIn: '1h' }
  );
};

export interface SeededTenant {
  market: any;
  owner: IUser & { _id: Types.ObjectId };
  ownerToken: string;
}

export const seedMarketAndOwner = async (suffix = '1'): Promise<SeededTenant> => {
  const market = await Market.create({
    market_name: `Test Market ${suffix}`,
    market_email: `market${suffix}@example.com`,
    market_phone: `987654321${suffix.slice(-1)}`.slice(0, 10),
    isActive: true,
  });

  const owner = await User.create({
    username: `owner_${suffix}`,
    name: `Owner ${suffix}`,
    email: `owner${suffix}@example.com`,
    password: 'Password1',
    phone: `912345678${suffix.slice(-1)}`.slice(0, 10),
    market_id: market._id,
    builtInRole: 'admin',
    isSuperAdmin: true,
    isActive: true,
    status: 'active',
    permissions: ['*'],
  });

  market.ownerId = owner._id;
  await market.save();

  return {
    market,
    owner,
    ownerToken: signAuthToken(owner._id.toString(), market._id.toString()),
  };
};

export const seedStaffOrManager = async (opts: {
  marketId: string;
  username: string;
  email: string;
  builtInRole?: 'admin' | 'manager' | 'staff';
  permissions?: string[];
  assignedShopsId?: string[];
  createdBy?: string;
  status?: 'invited' | 'active' | 'disabled';
  isActive?: boolean;
}) => {
  const user = await User.create({
    username: opts.username,
    name: opts.username.replace(/_/g, ' '),
    email: opts.email,
    password: 'Password1',
    market_id: opts.marketId,
    builtInRole: opts.builtInRole ?? 'manager',
    isSuperAdmin: false,
    isActive: opts.isActive ?? true,
    status: opts.status ?? 'active',
    permissions: opts.permissions ?? ALL_PERMISSIONS,
    assignedShops_id: opts.assignedShopsId ?? [],
    createdBy: opts.createdBy ?? null,
  });

  return {
    user,
    token: signAuthToken(user._id.toString(), opts.marketId),
  };
};

export const seedShop = async (marketId: string, createdBy: string, name: string) => {
  return Shop.create({
    name,
    market_id: marketId,
    created_by: createdBy,
    isActive: true,
  });
};

export const seedProduct = async (
  marketId: string,
  sku: string,
  name = `Product ${sku}`,
  selling_price = 100,
  cost_price = 60
) => {
  return Product.create({
    market_id: marketId,
    name,
    sku,
    selling_price,
    cost_price,
    isActive: true,
  });
};

export const seedSupplier = async (
  marketId: string,
  createdBy: string,
  overrides: Record<string, any> = {}
) => {
  return Supplier.create({
    market_id: marketId,
    createdBy,
    company_name: 'Acme Wholesale',
    email: 'supplier@example.com',
    contact_number: '9988776655',
    supplier_type: 'Wholesaler',
    lead_time: 5,
    outstanding_balance: 0,
    isActive: true,
    ...overrides,
  });
};

export const seedInventory = async (
  marketId: string,
  shopId: string,
  productId: string,
  quantity: number,
  min_stock?: number
) => {
  return Inventory.create({
    market_id: marketId,
    shop_id: shopId,
    product_id: productId,
    quantity,
    ...(min_stock !== undefined ? { min_stock } : {}),
  });
};
