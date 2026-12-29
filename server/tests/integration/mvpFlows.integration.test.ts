import request from 'supertest';
import { connectTestDB, clearTestDB, disconnectTestDB } from '../setup/testDb';
import {
  seedMarketAndOwner,
  seedStaffOrManager,
  seedShop,
  seedProduct,
  seedSupplier,
  seedInventory,
} from '../setup/testHelpers';
import { Inventory } from '../../src/models/Inventory.model';
import { StockLedger } from '../../src/models/StockLedger.model';
import { Supplier } from '../../src/models/Supplier.model';
import { Invite } from '../../src/models/Invite.model';
import { PERMISSIONS } from '../../src/permissions/main.perm';

jest.mock('../../src/utils/sendEmail', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
}));

import app from '../../src/app';

describe('MVP Backend Flows, Consistency, Security & Analytics', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('passes the worked end-to-end acceptance scenario (10 -> 60 -> 58 -> 57) with reconciled StockLedger', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('1');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Main Store');
    const supplier = await seedSupplier(market._id.toString(), owner._id.toString(), {
      company_name: 'Global Supply Co',
    });

    // Create product with flexible general-purpose attributes
    const prodRes = await request(app)
      .post('/api/products/create-product')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Wireless Keyboard',
        sku: 'WK-BLK-STD',
        category: 'Electronics',
        unit: 'pcs',
        cost_price: 500,
        selling_price: 900,
        attributes: { color: 'Black', layout: 'US' },
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id;

    // Step 4: Opening stock of 10 -> writes initial_stock_entry in StockLedger
    const openingRes = await request(app)
      .patch(`/api/products/${productId}/assign-to-shop`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ shopId: shop._id.toString(), quantity: 10, min_stock: 5 });
    expect(openingRes.status).toBe(200);

    // Step 5: Create PO for 50 (must NOT change stock)
    const poRes = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        supplier_id: supplier._id.toString(),
        items: [{ product_id: productId, product_name: 'Wireless Keyboard', sku: 'WK-BLK-STD', quantity: 50, cost_price: 500 }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.data._id;
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: productId }))?.quantity).toBe(10);

    // Step 6: Receive all 50 units -> 60
    const recRes = await request(app)
      .patch(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(recRes.status).toBe(200);
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: productId }))?.quantity).toBe(60);

    // Step 7: Complete sale of 2 -> 58
    const saleRes = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        payment_method: 'upi',
        items: [{ product_id: productId, product_name: 'Wireless Keyboard', sku: 'WK-BLK-STD', quantity: 2, selling_price: 900 }],
      });
    expect(saleRes.status).toBe(201);
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: productId }))?.quantity).toBe(58);

    // Step 8: Record damaged stock adjustment of -1 with required reason -> 57
    const adjRes = await request(app)
      .patch('/api/inventory/decrease')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shopId: shop._id.toString(),
        productId,
        quantity: 1,
        reason: 'Damaged during unpacking',
      });
    expect(adjRes.status).toBe(200);
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: productId }))?.quantity).toBe(57);

    // Step 9: Review StockLedger -> 10 -> 60 -> 58 -> 57
    const ledger = await StockLedger.find({ market_id: market._id, product_id: productId }).sort({ createdAt: 1, _id: 1 });
    expect(ledger).toHaveLength(4);
    expect(ledger.map((e) => e.change_type)).toEqual([
      'initial_stock_entry',
      'purchase_order',
      'sales_order',
      'stock_adjustment',
    ]);
    expect(ledger.map((e) => e.new_stock)).toEqual([10, 60, 58, 57]);
    expect(ledger.every((e) => e.user_id.toString() === owner._id.toString())).toBe(true);

    // Step 10: Dashboard reflects totalStockUnits=57 and supports shopId scope
    const dash = await request(app)
      .get(`/api/dashboard/stats?shopId=${shop._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.totalStockUnits).toBe(57);
    expect(dash.body.data.scope).toBe('Main Store');
  });

  it('supports Category CRUD with market isolation and duplicate prevention', async () => {
    const { ownerToken } = await seedMarketAndOwner('2');
    const other = await seedMarketAndOwner('3');

    const createRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Electronics', description: 'Devices and accessories' });
    expect(createRes.status).toBe(201);
    const catId = createRes.body.data._id;

    // Duplicate in same market -> 409
    expect(
      (await request(app).post('/api/categories').set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Electronics' })).status
    ).toBe(409);

    // Same name in another market -> allowed
    expect(
      (await request(app).post('/api/categories').set('Authorization', `Bearer ${other.ownerToken}`).send({ name: 'Electronics' })).status
    ).toBe(201);

    // Update & soft delete
    const updateRes = await request(app)
      .patch(`/api/categories/${catId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Consumer Electronics' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Consumer Electronics');

    const delRes = await request(app)
      .delete(`/api/categories/${catId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delRes.status).toBe(200);

    const listRes = await request(app).get('/api/categories').set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(0);
  });

  it('supports Shop GET by ID and PATCH update with duplicate guard and market isolation', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('4');
    const other = await seedMarketAndOwner('5');
    const shop1 = await seedShop(market._id.toString(), owner._id.toString(), 'Branch One');
    await seedShop(market._id.toString(), owner._id.toString(), 'Branch Two');

    const getRes = await request(app)
      .get(`/api/shops/${shop1._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.name).toBe('Branch One');

    const dupUpdate = await request(app)
      .patch(`/api/shops/${shop1._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Branch Two' });
    expect(dupUpdate.status).toBe(409);

    const updateRes = await request(app)
      .patch(`/api/shops/${shop1._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Branch Central', city: 'Indore' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Branch Central');
    expect(updateRes.body.data.city).toBe('Indore');

    const crossMarket = await request(app)
      .get(`/api/shops/${shop1._id}`)
      .set('Authorization', `Bearer ${other.ownerToken}`);
    expect(crossMarket.status).toBe(404);
  });

  it('enforces RBAC and mandatory reason on inventory routes and returns 400 for malformed IDs', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('6');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'RBAC Shop');
    const product = await seedProduct(market._id.toString(), 'RBAC-1', 'Item One');
    await seedInventory(market._id.toString(), shop._id.toString(), product._id.toString(), 10);

    const { token: viewerOnlyToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'inv_viewer',
      email: 'invviewer@example.com',
      builtInRole: 'staff',
      permissions: [PERMISSIONS.INVENTORY.VIEW],
      assignedShopsId: [shop._id.toString()],
    });

    const { token: noPermToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'no_inv',
      email: 'noinv@example.com',
      builtInRole: 'staff',
      permissions: [PERMISSIONS.PRODUCT.READ],
      assignedShopsId: [shop._id.toString()],
    });

    expect(
      (await request(app).get(`/api/inventory/shops/${shop._id}/inventory`).set('Authorization', `Bearer ${noPermToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/inventory/shops/${shop._id}/inventory`).set('Authorization', `Bearer ${viewerOnlyToken}`)).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch('/api/inventory/increase')
          .set('Authorization', `Bearer ${viewerOnlyToken}`)
          .send({ shopId: shop._id.toString(), productId: product._id.toString(), quantity: 2, reason: 'Restock' })
      ).status
    ).toBe(403);

    // Owner missing reason -> 400
    expect(
      (
        await request(app)
          .patch('/api/inventory/decrease')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ shopId: shop._id.toString(), productId: product._id.toString(), quantity: 1 })
      ).status
    ).toBe(400);

    // Malformed ObjectId -> 400 (not 500 CastError)
    const badId = await request(app)
      .get('/api/products/not-a-valid-object-id')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(badId.status).toBe(400);
  });

  it('supports PO ordered -> partially_received -> received, rejects over-receive/cross-market IDs, tracks PO returns & supplier payments', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('7');
    const other = await seedMarketAndOwner('8');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'PO Shop');
    const otherShop = await seedShop(other.market._id.toString(), other.owner._id.toString(), 'Other Shop');
    const product = await seedProduct(market._id.toString(), 'PO-MVP-1', 'USB Hub', 400, 100);
    const supplier = await seedSupplier(market._id.toString(), owner._id.toString());

    // Cross-market shop ID rejected on PO creation
    const crossPo = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: otherShop._id.toString(),
        supplier_id: supplier._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 10, cost_price: 100 }],
      });
    expect(crossPo.status).toBe(404);

    // Create draft PO for 50 units @ 100 = 5000
    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        supplier_id: supplier._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 50, cost_price: 100 }],
      });
    expect(createRes.status).toBe(201);
    const poId = createRes.body.data._id;

    // Draft -> Ordered (stock stays 0)
    const orderRes = await request(app)
      .patch(`/api/purchase-orders/${poId}/order`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(orderRes.status).toBe(200);
    expect(orderRes.body.data.status).toBe('ordered');
    expect(await Inventory.findOne({ shop_id: shop._id, product_id: product._id })).toBeNull();

    // Partial receive: 30 units -> stock 30, status partially_received, supplier balance +3000
    const rec1 = await request(app)
      .patch(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 30 }] });
    expect(rec1.status).toBe(200);
    expect(rec1.body.data.status).toBe('partially_received');
    expect(rec1.body.data.items[0].received_quantity).toBe(30);
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity).toBe(30);
    expect((await Supplier.findById(supplier._id))?.outstanding_balance).toBe(3000);

    // Over-receive 25 when only 20 remain -> 400
    const overRec = await request(app)
      .patch(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 25 }] });
    expect(overRec.status).toBe(400);

    // Cannot cancel once partially_received
    const cancelPartial = await request(app)
      .patch(`/api/purchase-orders/${poId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelPartial.status).toBe(400);

    // Receive remaining 20 -> stock 50, status received, supplier balance 5000
    const rec2 = await request(app)
      .patch(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 20 }] });
    expect(rec2.status).toBe(200);
    expect(rec2.body.data.status).toBe('received');
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity).toBe(50);
    expect((await Supplier.findById(supplier._id))?.outstanding_balance).toBe(5000);

    // Return 10 -> stock 40, supplier outstanding reduced by 1000 -> 4000
    const ret1 = await request(app)
      .post(`/api/purchase-orders/${poId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 10 }] });
    expect(ret1.status).toBe(200);
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity).toBe(40);
    expect((await Supplier.findById(supplier._id))?.outstanding_balance).toBe(4000);
    expect((await Supplier.findById(supplier._id))?.total_purchased).toBe(4000);

    // Repeated over-return (41 > 40 remaining) -> 400
    const overRet = await request(app)
      .post(`/api/purchase-orders/${poId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 41 }] });
    expect(overRet.status).toBe(400);

    // Supplier payment: pay 1500 -> paid=1500, outstanding=2500; overpay 3000 -> 400
    const payRes = await request(app)
      .post(`/api/suppliers/${supplier._id}/payments`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ amount: 1500, method: 'upi', notes: 'Part payment' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.total_paid).toBe(1500);
    expect(payRes.body.data.outstanding_balance).toBe(2500);

    const overPay = await request(app)
      .post(`/api/suppliers/${supplier._id}/payments`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ amount: 3000 });
    expect(overPay.status).toBe(400);

    // Filter POs by supplierId and fetch purchase summary
    const listBySup = await request(app)
      .get(`/api/purchase-orders?supplierId=${supplier._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listBySup.status).toBe(200);
    expect(listBySup.body.data.purchaseOrders).toHaveLength(1);

    const poSummary = await request(app)
      .get('/api/purchase-orders/summary')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(poSummary.status).toBe(200);
    expect(poSummary.body.data.totalOrders).toBe(1);
    expect(poSummary.body.data.totalPurchased).toBe(5000);
  });

  it('supports SalesOrder tax/discount/payment_status, net summary, and prevents concurrent overselling', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('9');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'POS Shop');
    const product = await seedProduct(market._id.toString(), 'POS-1', 'Monitor', 1000, 700);
    await seedInventory(market._id.toString(), shop._id.toString(), product._id.toString(), 5);

    // Sell 2 @ 1000 = 2000, discount 200 -> 1800, tax_rate 10% -> tax 180, total 1980, partial paid 1000
    const saleRes = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        discount: 200,
        tax_rate: 10,
        payment_method: 'card',
        payment_status: 'partial',
        amount_paid: 1000,
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 2, selling_price: 1000 }],
      });
    expect(saleRes.status).toBe(201);
    expect(saleRes.body.data.subtotal).toBe(2000);
    expect(saleRes.body.data.discount).toBe(200);
    expect(saleRes.body.data.tax_amount).toBe(180);
    expect(saleRes.body.data.total_amount).toBe(1980);
    expect(saleRes.body.data.payment_status).toBe('partial');
    expect(saleRes.body.data.amount_paid).toBe(1000);

    // Return 1 unit -> net summary reflects 1 net item sold
    const retRes = await request(app)
      .post(`/api/sales-orders/${saleRes.body.data._id}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 1 }] });
    expect(retRes.status).toBe(200);

    const summary = await request(app)
      .get('/api/sales-orders/summary')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.totalItemsSold).toBe(2);
    expect(summary.body.data.netItemsSold).toBe(1);

    // Concurrent overselling guard: only 1 unit left, fire 2 simultaneous sales for qty 1
    await Inventory.findOneAndUpdate(
      { shop_id: shop._id, product_id: product._id },
      { $set: { quantity: 1 } }
    );
    const payload = {
      shop_id: shop._id.toString(),
      items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 1, selling_price: 1000 }],
    };
    const [r1, r2] = await Promise.all([
      request(app).post('/api/sales-orders').set('Authorization', `Bearer ${ownerToken}`).send(payload),
      request(app).post('/api/sales-orders').set('Authorization', `Bearer ${ownerToken}`).send(payload),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 400]);
    expect((await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity).toBe(0);
  });

  it('covers User invite/accept/disable/enable/list and Login/Me returning role fields plus StockLedger analytics', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('10');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Team Shop');
    const product = await seedProduct(market._id.toString(), 'AN-1', 'Adapter', 100, 50);
    await seedInventory(market._id.toString(), shop._id.toString(), product._id.toString(), 20, 10);

    // Invite a manager
    const inviteRes = await request(app)
      .post('/api/users/invite')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        email: 'invitedmgr@example.com',
        role: 'manager',
        permissions: [PERMISSIONS.PRODUCT.READ, PERMISSIONS.INVENTORY.VIEW],
        assignedShops_id: [shop._id.toString()],
      });
    expect(inviteRes.status).toBe(200);

    const inviteDoc = await Invite.findOne({ email: 'invitedmgr@example.com' });
    expect(inviteDoc).not.toBeNull();

    // Accept invite
    const acceptRes = await request(app).post('/api/users/accept-invite').send({
      invite_token: inviteDoc!.invite_token,
      name: 'Invited Manager',
      username: 'invited_mgr',
      password: 'Password@123',
    });
    expect(acceptRes.status).toBe(200);

    // Login returns real builtInRole and isSuperAdmin fields
    const loginRes = await request(app).post('/api/users/login').send({
      email: 'invitedmgr@example.com',
      password: 'Password@123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.builtInRole).toBe('manager');
    expect(loginRes.body.data.user.isSuperAdmin).toBe(false);

    // /me returns builtInRole and isSuperAdmin
    const meRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.builtInRole).toBe('manager');
    expect(meRes.body.data.user.isSuperAdmin).toBe(false);

    // Owner updates market profile; subsequent /me reload returns all saved market fields
    const patchMarket = await request(app)
      .patch('/api/market/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        market_phone: '9876500001',
        industryType: 'Retail',
        address: '101 Main Road',
        city: 'Ujjain',
        state: 'Madhya Pradesh',
        postal_code: '456001',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
      });
    expect(patchMarket.status).toBe(200);

    const ownerMeAfterReload = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerMeAfterReload.status).toBe(200);
    expect(ownerMeAfterReload.body.data.market).toMatchObject({
      market_phone: '9876500001',
      industryType: 'Retail',
      address: '101 Main Road',
      city: 'Ujjain',
      state: 'Madhya Pradesh',
      postal_code: '456001',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    });

    // ListUsers, disable, enable
    const listRes = await request(app).get('/api/users/listUsers').set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    const mgr = listRes.body.data.users.find((u: any) => u.email === 'invitedmgr@example.com');
    expect(mgr).toBeDefined();

    const disableRes = await request(app)
      .patch(`/api/users/${mgr.id || mgr._id}/disable`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(disableRes.status).toBe(200);

    const enableRes = await request(app)
      .patch(`/api/users/${mgr.id || mgr._id}/enable`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(enableRes.status).toBe(200);

    // Create a sale and check StockLedger velocity, flow, and reorder-forecast
    await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 5, selling_price: 100 }],
      });

    expect((await request(app).get('/api/stock-ledger/velocity').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect((await request(app).get('/api/stock-ledger/flow').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect((await request(app).get('/api/stock-ledger/reorder-forecast').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
  });
});
