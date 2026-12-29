import request from 'supertest';
import app from '../../src/app';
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
import { PERMISSIONS } from '../../src/permissions/main.perm';

describe('Purchase Orders, Sales Orders, Transfers, Inventory & Ledger flows', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('runs the full Purchase Order flow: draft -> receive (updates inventory, ledger, supplier) -> partial return', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('1');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Shop A');
    const product = await seedProduct(market._id.toString(), 'PO-SKU-1', 'Widget', 200, 100);
    const supplier = await seedSupplier(market._id.toString(), owner._id.toString());

    // 1. Create draft PO (10 units * 100 = 1000)
    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        supplier_id: supplier._id.toString(),
        items: [
          {
            product_id: product._id.toString(),
            product_name: product.name,
            sku: product.sku,
            quantity: 10,
            cost_price: 100,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const poId = createRes.body.data._id;
    expect(createRes.body.data.status).toBe('draft');
    expect(createRes.body.data.purchase_number).toBe('PO-00000001');
    expect(createRes.body.data.total_amount).toBe(1000);

    // 2. Receive PO (transactional)
    const receiveRes = await request(app)
      .patch(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(receiveRes.status).toBe(200);
    expect(receiveRes.body.data.status).toBe('received');

    const invAfterReceive = await Inventory.findOne({
      market_id: market._id,
      shop_id: shop._id,
      product_id: product._id,
    });
    expect(invAfterReceive?.quantity).toBe(10);

    const updatedSupplier = await Supplier.findById(supplier._id);
    expect(updatedSupplier?.total_purchased).toBe(1000);
    expect(updatedSupplier?.outstanding_balance).toBe(1000);
    expect(updatedSupplier?.bills_count).toBe(1);

    // Cannot receive twice or cancel received PO
    const receiveAgain = await request(app)
      .patch(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(receiveAgain.status).toBe(400);

    const cancelReceived = await request(app)
      .patch(`/api/purchase-orders/${poId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelReceived.status).toBe(400);

    // 3. Return 3 units to supplier -> inventory drops 10 -> 7 and logs purchase_return
    const returnRes = await request(app)
      .post(`/api/purchase-orders/${poId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 3 }] });
    expect(returnRes.status).toBe(200);

    const invAfterReturn = await Inventory.findOne({
      market_id: market._id,
      shop_id: shop._id,
      product_id: product._id,
    });
    expect(invAfterReturn?.quantity).toBe(7);

    const ledgerEntries = await StockLedger.find({ reference_id: poId }).sort({ createdAt: 1 });
    expect(ledgerEntries).toHaveLength(2);
    expect(ledgerEntries[0].change_type).toBe('purchase_order');
    expect(ledgerEntries[0].quantity_changed).toBe(10);
    expect(ledgerEntries[1].change_type).toBe('purchase_return');
    expect(ledgerEntries[1].quantity_changed).toBe(-3);
  });

  it('runs the full Sales Order flow with atomic rollback on insufficient stock, partial return, cancel, and summary', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('2');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Retail Shop');
    const product = await seedProduct(market._id.toString(), 'SO-SKU-1', 'Gadget', 250, 120);
    await seedInventory(market._id.toString(), shop._id.toString(), product._id.toString(), 10, 8);

    // Attempting to sell more than available stock fails atomically
    const oversell = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        items: [
          {
            product_id: product._id.toString(),
            product_name: product.name,
            sku: product.sku,
            quantity: 15,
            selling_price: 250,
          },
        ],
      });
    expect(oversell.status).toBe(400);

    const unchangedInv = await Inventory.findOne({ shop_id: shop._id, product_id: product._id });
    expect(unchangedInv?.quantity).toBe(10);
    expect(await StockLedger.countDocuments({ market_id: market._id })).toBe(0);

    // Create valid sale of 4 units (4 * 250 = 1000)
    const saleRes = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        customer_name: 'Walk-in',
        payment_method: 'upi',
        items: [
          {
            product_id: product._id.toString(),
            product_name: product.name,
            sku: product.sku,
            quantity: 4,
            selling_price: 250,
          },
        ],
      });
    expect(saleRes.status).toBe(201);
    const soId = saleRes.body.data._id;
    expect(saleRes.body.data.sale_number).toBe('SO-00000001');
    expect(saleRes.body.data.total_amount).toBe(1000);

    // Inventory dropped 10 -> 6, and StockLedger entry got linked to salesOrder._id
    const afterSaleInv = await Inventory.findOne({ shop_id: shop._id, product_id: product._id });
    expect(afterSaleInv?.quantity).toBe(6);
    const saleLedger = await StockLedger.findOne({
      reference_id: soId,
      change_type: 'sales_order',
    });
    expect(saleLedger?.quantity_changed).toBe(-4);

    // Summary reflects completed order
    const summaryBeforeCancel = await request(app)
      .get('/api/sales-orders/summary')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(summaryBeforeCancel.status).toBe(200);
    expect(summaryBeforeCancel.body.data).toEqual({
      totalOrders: 1,
      totalRevenue: 1000,
      totalItemsSold: 4,
      netItemsSold: 4,
      netRevenue: 1000,
    });

    // Partial return of 1 unit -> stock 6 -> 7
    const returnRes = await request(app)
      .post(`/api/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 1 }] });
    expect(returnRes.status).toBe(200);
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(7);

    // Cancel SO restores only the remaining unreturned quantity (4 - 1 = 3) -> stock 7 -> 10
    const cancelRes = await request(app)
      .patch(`/api/sales-orders/${soId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');
    expect(cancelRes.body.data.items[0].quantity).toBe(4);
    expect(cancelRes.body.data.total_amount).toBe(1000);
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(10);

    // Summary excludes cancelled order
    const summaryAfterCancel = await request(app)
      .get('/api/sales-orders/summary')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(summaryAfterCancel.body.data).toEqual({
      totalOrders: 0,
      totalRevenue: 0,
      totalItemsSold: 0,
      netItemsSold: 0,
      netRevenue: 0,
    });
  });

  it('runs the full Transfer lifecycle with dual ledger entries and shop-level RBAC enforcement', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('3');
    const shopA = await seedShop(market._id.toString(), owner._id.toString(), 'Source Shop');
    const shopB = await seedShop(market._id.toString(), owner._id.toString(), 'Dest Shop');
    const product = await seedProduct(market._id.toString(), 'TR-SKU-1', 'Chair');
    await seedInventory(market._id.toString(), shopA._id.toString(), product._id.toString(), 20);

    const { token: srcMgrToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'src_mgr',
      email: 'src@example.com',
      builtInRole: 'manager',
      permissions: [
        PERMISSIONS.TRANSFER.CREATE,
        PERMISSIONS.TRANSFER.READ,
        PERMISSIONS.TRANSFER.UPDATE,
        PERMISSIONS.TRANSFER.CANCEL,
      ],
      assignedShopsId: [shopA._id.toString()],
    });

    const { token: dstMgrToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'dst_mgr',
      email: 'dst@example.com',
      builtInRole: 'manager',
      permissions: [
        PERMISSIONS.TRANSFER.READ,
        PERMISSIONS.TRANSFER.UPDATE,
      ],
      assignedShopsId: [shopB._id.toString()],
    });

    // Reject same-shop transfer
    const sameShop = await request(app)
      .post('/api/transfers')
      .set('Authorization', `Bearer ${srcMgrToken}`)
      .send({
        from_shop_id: shopA._id.toString(),
        to_shop_id: shopA._id.toString(),
        product_id: product._id.toString(),
        quantity: 2,
      });
    expect(sameShop.status).toBe(400);

    // Source manager creates transfer of 8 units
    const createRes = await request(app)
      .post('/api/transfers')
      .set('Authorization', `Bearer ${srcMgrToken}`)
      .send({
        from_shop_id: shopA._id.toString(),
        to_shop_id: shopB._id.toString(),
        product_id: product._id.toString(),
        quantity: 8,
      });
    expect(createRes.status).toBe(201);
    const transferId = createRes.body.data._id;
    expect(createRes.body.data.transfer_number).toBe('TR-00000001');
    expect(createRes.body.data.status).toBe('pending');

    // Destination manager cannot dispatch source shop's transfer
    const dstDispatch = await request(app)
      .patch(`/api/transfers/${transferId}/in-transit`)
      .set('Authorization', `Bearer ${dstMgrToken}`);
    expect(dstDispatch.status).toBe(403);

    // Source manager dispatches transfer
    const dispatchRes = await request(app)
      .patch(`/api/transfers/${transferId}/in-transit`)
      .set('Authorization', `Bearer ${srcMgrToken}`);
    expect(dispatchRes.status).toBe(200);
    expect(dispatchRes.body.data.status).toBe('in_transit');

    // Cannot cancel once in_transit
    const cancelInTransit = await request(app)
      .patch(`/api/transfers/${transferId}/cancel`)
      .set('Authorization', `Bearer ${srcMgrToken}`);
    expect(cancelInTransit.status).toBe(400);

    // Source manager cannot confirm completion (only destination or admin/owner)
    const srcComplete = await request(app)
      .patch(`/api/transfers/${transferId}/complete`)
      .set('Authorization', `Bearer ${srcMgrToken}`);
    expect(srcComplete.status).toBe(403);

    // Destination manager completes transfer -> atomic stock move + 2 ledger entries
    const completeRes = await request(app)
      .patch(`/api/transfers/${transferId}/complete`)
      .set('Authorization', `Bearer ${dstMgrToken}`);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe('completed');

    expect(
      (await Inventory.findOne({ shop_id: shopA._id, product_id: product._id }))?.quantity
    ).toBe(12);
    expect(
      (await Inventory.findOne({ shop_id: shopB._id, product_id: product._id }))?.quantity
    ).toBe(8);

    const ledgerEntries = await StockLedger.find({ reference_id: transferId });
    expect(ledgerEntries).toHaveLength(2);
    expect(ledgerEntries.map((e) => e.change_type).sort()).toEqual([
      'transfer_in',
      'transfer_out',
    ]);

    // Ensure owner from another market cannot view this transfer
    const otherTenant = await seedMarketAndOwner('9');
    const crossMarket = await request(app)
      .get(`/api/transfers/${transferId}`)
      .set('Authorization', `Bearer ${otherTenant.ownerToken}`);
    expect(crossMarket.status).toBe(404);

    // Owner of same market can fetch activity feed
    const activity = await request(app)
      .get('/api/stock-ledger/activity')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(activity.status).toBe(200);
    expect(activity.body.data.entries).toHaveLength(2);
  });

  it('tracks manual stock adjustments, low stock alerts, shrinkage, and dashboard stats', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('4');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Alert Shop');
    const product = await seedProduct(market._id.toString(), 'INV-1', 'Cable');

    // Increase 0 -> 10
    const incRes = await request(app)
      .patch('/api/inventory/increase')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shopId: shop._id.toString(),
        productId: product._id.toString(),
        quantity: 10,
        reason: 'Opening stock',
      });
    expect(incRes.status).toBe(200);
    expect(incRes.body.data.quantity).toBe(10);

    // Set min_stock=8 so decreasing by 4 triggers low stock (6 <= 8)
    await Inventory.findByIdAndUpdate(incRes.body.data._id, { min_stock: 8 });

    // Decrease 10 -> 6
    const decRes = await request(app)
      .patch('/api/inventory/decrease')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shopId: shop._id.toString(),
        productId: product._id.toString(),
        quantity: 4,
        reason: 'Damaged items',
      });
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.quantity).toBe(6);

    // Decrease more than available -> 400
    const overDec = await request(app)
      .patch('/api/inventory/decrease')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shopId: shop._id.toString(),
        productId: product._id.toString(),
        quantity: 99,
        reason: 'Recount check',
      });
    expect(overDec.status).toBe(400);

    // Low stock endpoint reports the product
    const lowStock = await request(app)
      .get('/api/inventory/low-stock')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(lowStock.status).toBe(200);
    expect(lowStock.body.data).toHaveLength(1);
    expect(lowStock.body.data[0].quantity).toBe(6);

    // Shrinkage endpoint picks up the -4 stock_adjustment
    const shrinkage = await request(app)
      .get('/api/stock-ledger/shrinkage')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(shrinkage.status).toBe(200);
    expect(JSON.stringify(shrinkage.body.data)).toContain('4');

    // Dashboard stats returns expected summary fields
    const stats = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalProducts).toBe(1);
    expect(stats.body.data.totalShops).toBe(1);
    expect(stats.body.data.lowStockCount).toBe(1);
    expect(stats.body.data.recentActivity.length).toBeGreaterThanOrEqual(2);
  });

  it('excludes soft-deleted products from dashboard totalProducts count', async () => {
    const { market, ownerToken } = await seedMarketAndOwner('5');
    await seedProduct(market._id.toString(), 'ACT-1', 'Active Item');
    const deletedProduct = await seedProduct(market._id.toString(), 'DEL-1', 'Deleted Item');

    const delRes = await request(app)
      .delete(`/api/products/${deletedProduct._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delRes.status).toBe(200);

    const stats = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalProducts).toBe(1);
  });

  it('allows assigned managers to fetch PO, SO, and Transfer by ID after population while blocking unassigned managers', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('6');
    const shopA = await seedShop(market._id.toString(), owner._id.toString(), 'Shop Alpha');
    const shopB = await seedShop(market._id.toString(), owner._id.toString(), 'Shop Beta');
    const shopC = await seedShop(market._id.toString(), owner._id.toString(), 'Shop Gamma');
    const product = await seedProduct(market._id.toString(), 'POP-1', 'Cable Pop', 100, 50);
    const supplier = await seedSupplier(market._id.toString(), owner._id.toString());
    await seedInventory(market._id.toString(), shopA._id.toString(), product._id.toString(), 20);

    const { token: shopAMgrToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'pop_mgr_a',
      email: 'popmgra@example.com',
      builtInRole: 'manager',
      permissions: [
        PERMISSIONS.PURCHASE_ORDER.READ,
        PERMISSIONS.SALES_ORDER.READ,
        PERMISSIONS.TRANSFER.READ,
      ],
      assignedShopsId: [shopA._id.toString()],
    });

    const { token: shopBMgrToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'pop_mgr_b',
      email: 'popmgrb@example.com',
      builtInRole: 'manager',
      permissions: [PERMISSIONS.TRANSFER.READ],
      assignedShopsId: [shopB._id.toString()],
    });

    const { token: shopCMgrToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'pop_mgr_c',
      email: 'popmgrc@example.com',
      builtInRole: 'manager',
      permissions: [
        PERMISSIONS.PURCHASE_ORDER.READ,
        PERMISSIONS.SALES_ORDER.READ,
        PERMISSIONS.TRANSFER.READ,
      ],
      assignedShopsId: [shopC._id.toString()],
    });

    const poRes = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shopA._id.toString(),
        supplier_id: supplier._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 2, cost_price: 50 }],
      });
    const poId = poRes.body.data._id;

    const soRes = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shopA._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 2, selling_price: 100 }],
      });
    const soId = soRes.body.data._id;

    const trRes = await request(app)
      .post('/api/transfers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        from_shop_id: shopA._id.toString(),
        to_shop_id: shopB._id.toString(),
        product_id: product._id.toString(),
        quantity: 2,
      });
    const trId = trRes.body.data._id;

    // Assigned managers succeed
    expect(
      (await request(app).get(`/api/purchase-orders/${poId}`).set('Authorization', `Bearer ${shopAMgrToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get(`/api/sales-orders/${soId}`).set('Authorization', `Bearer ${shopAMgrToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get(`/api/transfers/${trId}`).set('Authorization', `Bearer ${shopAMgrToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get(`/api/transfers/${trId}`).set('Authorization', `Bearer ${shopBMgrToken}`)).status
    ).toBe(200);

    // Unassigned manager is still blocked with 403
    expect(
      (await request(app).get(`/api/purchase-orders/${poId}`).set('Authorization', `Bearer ${shopCMgrToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/sales-orders/${soId}`).set('Authorization', `Bearer ${shopCMgrToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/transfers/${trId}`).set('Authorization', `Bearer ${shopCMgrToken}`)).status
    ).toBe(403);
  });

  it('tracks returned_quantity across multiple partial returns, blocks over-returns, and cancels cleanly', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('7');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Returns Shop');
    const product = await seedProduct(market._id.toString(), 'RET-1', 'Returnable', 200, 100);
    await seedInventory(market._id.toString(), shop._id.toString(), product._id.toString(), 10);

    // Sell 5 units (stock 10 -> 5, total_amount = 1000)
    const saleRes = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 5, selling_price: 200 }],
      });
    expect(saleRes.status).toBe(201);
    const soId = saleRes.body.data._id;

    // 1st partial return: 2 units (stock 5 -> 7, returned_quantity = 2)
    const ret1 = await request(app)
      .post(`/api/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 2 }] });
    expect(ret1.status).toBe(200);
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(7);

    // 2nd partial return: 1 unit (stock 7 -> 8, returned_quantity = 3)
    const ret2 = await request(app)
      .post(`/api/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 1 }] });
    expect(ret2.status).toBe(200);
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(8);

    // 3rd return attempting 3 units exceeds remaining 2 -> 400
    const overRet = await request(app)
      .post(`/api/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 3 }] });
    expect(overRet.status).toBe(400);

    // Duplicate product entries in one payload exceeding remaining 2 -> 400 and atomic rollback
    const dupOverRet = await request(app)
      .post(`/api/sales-orders/${soId}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        items: [
          { product_id: product._id.toString(), quantity: 2 },
          { product_id: product._id.toString(), quantity: 1 },
        ],
      });
    expect(dupOverRet.status).toBe(400);
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(8);

    // Historical invoice stays intact while returned_quantity tracks returns
    const midOrder = await request(app)
      .get(`/api/sales-orders/${soId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(midOrder.body.data.items[0].quantity).toBe(5);
    expect(midOrder.body.data.items[0].returned_quantity).toBe(3);
    expect(midOrder.body.data.total_amount).toBe(1000);

    // Cancel restores only remaining 2 units (stock 8 -> 10)
    const cancelRes = await request(app)
      .patch(`/api/sales-orders/${soId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');
    expect(cancelRes.body.data.items[0].quantity).toBe(5);
    expect(cancelRes.body.data.items[0].returned_quantity).toBe(5);
    expect(cancelRes.body.data.total_amount).toBe(1000);
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(10);

    // Verify ledger entries sum to 0 net change (-5 + 2 + 1 + 2 = 0)
    const ledger = await StockLedger.find({ reference_id: soId });
    const netChange = ledger.reduce((sum, entry) => sum + entry.quantity_changed, 0);
    expect(netChange).toBe(0);

    // Separate SO: return all units first, then cancel restores 0 with no 0-qty ledger entry
    const sale2 = await request(app)
      .post('/api/sales-orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        shop_id: shop._id.toString(),
        items: [{ product_id: product._id.toString(), sku: product.sku, quantity: 3, selling_price: 200 }],
      });
    const soId2 = sale2.body.data._id;

    const fullRet = await request(app)
      .post(`/api/sales-orders/${soId2}/return`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ items: [{ product_id: product._id.toString(), quantity: 3 }] });
    expect(fullRet.status).toBe(200);

    const cancelAfterFullRet = await request(app)
      .patch(`/api/sales-orders/${soId2}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelAfterFullRet.status).toBe(200);
    expect(cancelAfterFullRet.body.data.status).toBe('cancelled');
    expect(
      (await Inventory.findOne({ shop_id: shop._id, product_id: product._id }))?.quantity
    ).toBe(10);
    const zeroLedger = await StockLedger.find({ reference_id: soId2, quantity_changed: 0 });
    expect(zeroLedger).toHaveLength(0);
  });
});
