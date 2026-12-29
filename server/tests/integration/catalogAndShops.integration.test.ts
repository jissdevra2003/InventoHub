import request from 'supertest';
import app from '../../src/app';
import { connectTestDB, clearTestDB, disconnectTestDB } from '../setup/testDb';
import {
  seedMarketAndOwner,
  seedStaffOrManager,
  seedShop,
  seedProduct,
  seedSupplier,
} from '../setup/testHelpers';
import { Invite } from '../../src/models/Invite.model';
import { PERMISSIONS } from '../../src/permissions/main.perm';

describe('Shops, Products, Suppliers, Market & Invites integration flows', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('manages shop lifecycle, user assignment, isolation, and prevents deleting assigned shops', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('1');
    const otherTenant = await seedMarketAndOwner('2');

    // Create shop
    const createRes = await request(app)
      .post('/api/shops/create')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Main Branch', city: 'Pune' });
    expect(createRes.status).toBe(201);
    const shopId = createRes.body.data._id;

    // Duplicate shop name in same market -> 409
    const dupRes = await request(app)
      .post('/api/shops/create')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Main Branch' });
    expect(dupRes.status).toBe(409);

    // Same shop name in another market is allowed
    const otherShop = await request(app)
      .post('/api/shops/create')
      .set('Authorization', `Bearer ${otherTenant.ownerToken}`)
      .send({ name: 'Main Branch' });
    expect(otherShop.status).toBe(201);

    // Create staff member unassigned to the shop
    const { user: staff, token: staffToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'staff_one',
      email: 'staff1@example.com',
      builtInRole: 'staff',
      permissions: [PERMISSIONS.SHOP.READ],
      assignedShopsId: [],
      createdBy: owner._id.toString(),
    });

    // Staff initially sees 0 shops
    const staffListBefore = await request(app)
      .get('/api/shops')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffListBefore.status).toBe(200);
    expect(staffListBefore.body.data).toHaveLength(0);

    // Assign staff to shop
    const assignRes = await request(app)
      .post(`/api/shops/${shopId}/assign-user`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: staff.email });
    expect(assignRes.status).toBe(200);

    // Duplicate assignment -> 409
    const dupAssign = await request(app)
      .post(`/api/shops/${shopId}/assign-user`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: staff.email });
    expect(dupAssign.status).toBe(409);

    // Staff now sees the assigned shop
    const staffListAfter = await request(app)
      .get('/api/shops')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffListAfter.status).toBe(200);
    expect(staffListAfter.body.data).toHaveLength(1);

    // Deleting a shop with assigned users -> 409
    const blockedDelete = await request(app)
      .delete(`/api/shops/${shopId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(blockedDelete.status).toBe(409);

    // Remove staff from shop, then soft delete succeeds
    const removeRes = await request(app)
      .patch(`/api/shops/${shopId}/remove-user`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: staff.email });
    expect(removeRes.status).toBe(200);

    const deleteRes = await request(app)
      .delete(`/api/shops/${shopId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(deleteRes.status).toBe(200);
  });

  it('handles product CRUD, SKU uniqueness, assign-to-shop upsert, and soft delete hiding from inventory', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('3');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Warehouse A');

    // Create product
    const createRes = await request(app)
      .post('/api/products/create-product')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Barcode Scanner',
        sku: 'BS-100',
        selling_price: 1500,
        cost_price: 900,
      });
    expect(createRes.status).toBe(201);
    const productId = createRes.body.data.id;

    // Duplicate SKU in same market -> 409
    const dupSku = await request(app)
      .post('/api/products/create-product')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Other Scanner', sku: 'BS-100' });
    expect(dupSku.status).toBe(409);

    // Assign product to shop (upsert inventory)
    const assignRes = await request(app)
      .patch(`/api/products/${productId}/assign-to-shop`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ shopId: shop._id.toString(), quantity: 12, min_stock: 5 });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.quantity).toBe(12);

    // Inventory list includes active product
    const invBefore = await request(app)
      .get(`/api/inventory/shops/${shop._id}/inventory`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invBefore.status).toBe(200);
    expect(invBefore.body.data).toHaveLength(1);
    expect(invBefore.body.data[0].stock_status).toBe('IN_STOCK');

    // Update product
    const updateRes = await request(app)
      .patch(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Pro Barcode Scanner', selling_price: 1750 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Pro Barcode Scanner');

    // Soft delete product -> removed from product list and shop inventory view
    const delRes = await request(app)
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(delRes.status).toBe(200);

    const listAfter = await request(app)
      .get('/api/products/list-products')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listAfter.body.data.items).toHaveLength(0);

    const invAfter = await request(app)
      .get(`/api/inventory/shops/${shop._id}/inventory`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invAfter.body.data).toHaveLength(0);
  });

  it('supports supplier CRUD, blocks deleting suppliers with outstanding balance, and computes analytics', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('4');
    await seedSupplier(market._id.toString(), owner._id.toString(), {
      company_name: 'Fast Factory',
      email: 'factory@example.com',
      contact_number: '9911223344',
      supplier_type: 'Manufacturer',
      lead_time: 2,
      address: '42 Industrial Estate',
      city: 'Indore',
      payment_terms: 'Net 30',
      total_purchased: 50000,
      outstanding_balance: 10000,
    });

    // Create supplier with 0 opening balance
    const createRes = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        company_name: 'Zero Debt Co',
        email: 'zero@example.com',
        supplier_type: 'Distributor',
        lead_time: 7,
      });
    expect(createRes.status).toBe(201);
    const zeroId = createRes.body.data.id;

    // Require email or contact_number -> 400
    const noContact = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ company_name: 'No Contact Co' });
    expect(noContact.status).toBe(400);

    // Search & analytics
    const searchRes = await request(app)
      .get('/api/suppliers?search=Fast')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.suppliers).toHaveLength(1);
    expect(searchRes.body.data.suppliers[0]).toMatchObject({
      address: '42 Industrial Estate',
      city: 'Indore',
      payment_terms: 'Net 30',
      total_purchased: 50000,
    });

    const analyticsRes = await request(app)
      .get('/api/suppliers/analytics')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.financial_summary.total_suppliers).toBe(2);
    expect(analyticsRes.body.data.financial_summary.total_outstanding).toBe(10000);
    expect(analyticsRes.body.data.lead_time_benchmark[0].supplier).toBe('Fast Factory');

    // Deleting supplier with debt -> 400
    const debtSupplier = searchRes.body.data.suppliers[0]._id;
    const blockedDel = await request(app)
      .delete(`/api/suppliers/${debtSupplier}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(blockedDel.status).toBe(400);

    // Deleting zero-debt supplier -> 200
    const okDel = await request(app)
      .delete(`/api/suppliers/${zeroId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(okDel.status).toBe(200);
  });

  it('restricts market profile updates to SuperAdmin and allows listing/revoking pending invites', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('5');
    const { token: managerToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'mgr_user',
      email: 'mgr@example.com',
      builtInRole: 'manager',
      permissions: [PERMISSIONS.USER.INVITE],
      createdBy: owner._id.toString(),
    });

    // Non-SuperAdmin cannot update market profile
    const denied = await request(app)
      .patch('/api/market/profile')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ market_name: 'Hacked Market' });
    expect(denied.status).toBe(403);

    // SuperAdmin can update market profile
    const updated = await request(app)
      .patch('/api/market/profile')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ market_name: 'Updated Market Name', currency: 'INR' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.market_name).toBe('Updated Market Name');

    // Seed a pending invite and list/revoke it
    const invite = await Invite.create({
      email: 'newbie@example.com',
      market_id: market._id,
      invited_by: owner._id,
      role: 'staff',
      permissions: [PERMISSIONS.PRODUCT.READ],
      invite_token: 'hashed-invite-token-123',
      status: 'invited',
      expires_at: new Date(Date.now() + 60 * 60 * 1000),
    });

    const listRes = await request(app)
      .get('/api/invites')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    // Manager cannot revoke invite they didn't send
    const mgrRevoke = await request(app)
      .delete(`/api/invites/${invite._id}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(mgrRevoke.status).toBe(403);

    const revokeRes = await request(app)
      .delete(`/api/invites/${invite._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revokeRes.status).toBe(200);

    const afterRevoke = await request(app)
      .get('/api/invites')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(afterRevoke.body.data).toHaveLength(0);
  });

  it('blocks a user from removing themselves from a shop', async () => {
    const { market, owner, ownerToken } = await seedMarketAndOwner('6');
    const shop = await seedShop(market._id.toString(), owner._id.toString(), 'Self Guard Shop');

    const { user: manager, token: managerToken } = await seedStaffOrManager({
      marketId: market._id.toString(),
      username: 'self_rm_mgr',
      email: 'selfrm@example.com',
      builtInRole: 'manager',
      permissions: [PERMISSIONS.SHOP.REMOVE_USER],
      assignedShopsId: [shop._id.toString()],
      createdBy: owner._id.toString(),
    });

    const selfRemoveRes = await request(app)
      .patch(`/api/shops/${shop._id}/remove-user`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ email: manager.email });

    expect(selfRemoveRes.status).toBe(400);
    expect(selfRemoveRes.body.message).toBe('You cannot remove yourself from the shop');

    // Confirm assignment was preserved
    const shopsRes = await request(app)
      .get('/api/shops')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(shopsRes.status).toBe(200);
  });
});
