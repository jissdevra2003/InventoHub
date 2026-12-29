import {
  companyRegisterValidator,
  userRegisterValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
} from '../../../src/validators/auth.validator';
import { productCreateValidator } from '../../../src/validators/product.validator';
import { updateInventoryValidator } from '../../../src/validators/inventory.validator';
import { assignProductToShopValidator } from '../../../src/validators/assignProductToShop.validator';
import { createPurchaseOrderValidator } from '../../../src/validators/purchaseOrder.validator';
import { createSalesOrderValidator } from '../../../src/validators/salesOrder.validator';
import { createShopValidator } from '../../../src/validators/shop.validator';
import {
  createSupplierValidator,
  updateSupplierValidator,
} from '../../../src/validators/supplier.validator';
import {
  registerValidator,
  updateMeValidator,
  adminUpdateUserValidator,
} from '../../../src/validators/user.validator';

describe('Zod Validators', () => {
  describe('auth.validator', () => {
    it('accepts valid company registration input with optional Indian fields', () => {
      const result = companyRegisterValidator.safeParse({
        market_name: 'Invento Store 1',
        market_email: 'owner@store.com',
        market_phone: '+919876543210',
        gstNumber: '22AAAAA0000A1Z5',
        postal_code: '560001',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid phone, GST, and postal code in company registration', () => {
      const result = companyRegisterValidator.safeParse({
        market_name: 'ab',
        market_email: 'not-an-email',
        market_phone: '12345',
        gstNumber: 'INVALID',
        postal_code: '012345',
      });
      expect(result.success).toBe(false);
    });

    it('accepts valid step-2 user registration input', () => {
      const result = userRegisterValidator.safeParse({
        tempToken: 'temp-token',
        username: 'john_doe1',
        name: 'John Doe',
        email: 'john@example.com',
        password: 'Password1',
        phone: '9876543210',
      });
      expect(result.success).toBe(true);
    });

    it('rejects weak password without digits in user registration', () => {
      const result = userRegisterValidator.safeParse({
        tempToken: 'temp-token',
        username: 'john_doe1',
        name: 'John Doe',
        email: 'john@example.com',
        password: 'OnlyLettersPassword',
      });
      expect(result.success).toBe(false);
    });

    it('accepts special characters and rejects whitespace or short passwords across auth validators', () => {
      const validSpecialPasswords = ['Prithvi@100', 'Pass..word!1', 'a#b$c%12'];
      for (const pwd of validSpecialPasswords) {
        expect(
          userRegisterValidator.safeParse({
            tempToken: 'temp-token',
            username: 'john_doe1',
            name: 'John Doe',
            email: 'john@example.com',
            password: pwd,
          }).success
        ).toBe(true);

        expect(
          resetPasswordValidator.safeParse({
            email: 'a@b.com',
            otp: '123456',
            newPassword: pwd,
            confirmPassword: pwd,
          }).success
        ).toBe(true);
      }

      const invalidPasswords = ['Pass word1', 'Ab@1', 'NoDigits@!', '12345678@'];
      for (const pwd of invalidPasswords) {
        expect(
          userRegisterValidator.safeParse({
            tempToken: 'temp-token',
            username: 'john_doe1',
            name: 'John Doe',
            email: 'john@example.com',
            password: pwd,
          }).success
        ).toBe(false);
      }
    });

    it('validates forgotPasswordValidator email format', () => {
      expect(forgotPasswordValidator.safeParse({ email: 'a@b.com' }).success).toBe(true);
      expect(forgotPasswordValidator.safeParse({ email: 'bad' }).success).toBe(false);
    });

    it('checks OTP format and password confirmation in resetPasswordValidator', () => {
      expect(
        resetPasswordValidator.safeParse({
          email: 'a@b.com',
          otp: '123456',
          newPassword: 'Password1',
          confirmPassword: 'Password1',
        }).success
      ).toBe(true);

      const mismatch = resetPasswordValidator.safeParse({
        email: 'a@b.com',
        otp: '123456',
        newPassword: 'Password1',
        confirmPassword: 'Password2',
      });
      expect(mismatch.success).toBe(false);

      const badOtp = resetPasswordValidator.safeParse({
        email: 'a@b.com',
        otp: '1234',
        newPassword: 'Password1',
        confirmPassword: 'Password1',
      });
      expect(badOtp.success).toBe(false);
    });
  });

  describe('product.validator', () => {
    it('accepts a valid product payload', () => {
      const result = productCreateValidator.safeParse({
        name: 'Wireless Mouse',
        sku: 'WM-001',
        cost_price: 250,
        selling_price: 499,
        stock_quantity: 10,
        image_urls: ['https://example.com/mouse.png'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects negative prices and non-integer stock quantities', () => {
      const result = productCreateValidator.safeParse({
        name: 'Wireless Mouse',
        sku: 'WM-001',
        cost_price: -5,
        stock_quantity: 2.5,
      });
      expect(result.success).toBe(false);
    });
  });

  describe('inventory.validator & assignProductToShop.validator', () => {
    it('requires positive integer quantity and reason for inventory adjustments', () => {
      expect(
        updateInventoryValidator.safeParse({
          shopId: 'shop1',
          productId: 'prod1',
          quantity: 5,
          reason: 'Damaged items',
        }).success
      ).toBe(true);
      expect(
        updateInventoryValidator.safeParse({
          shopId: 'shop1',
          productId: 'prod1',
          quantity: 5,
        }).success
      ).toBe(false);
      expect(
        updateInventoryValidator.safeParse({
          shopId: 'shop1',
          productId: 'prod1',
          quantity: 0,
          reason: 'Zero check',
        }).success
      ).toBe(false);
    });

    it('allows quantity >= 0 when assigning a product to a shop', () => {
      expect(
        assignProductToShopValidator.safeParse({
          shopId: 'shop1',
          quantity: 0,
          min_stock: 5,
        }).success
      ).toBe(true);
      expect(
        assignProductToShopValidator.safeParse({
          shopId: 'shop1',
          quantity: -1,
        }).success
      ).toBe(false);
    });
  });

  describe('purchaseOrder.validator & salesOrder.validator', () => {
    it('requires at least one valid line item in a purchase order', () => {
      expect(
        createPurchaseOrderValidator.safeParse({
          shop_id: 'shop1',
          supplier_id: 'sup1',
          items: [{ product_id: 'p1', sku: 'SKU-1', quantity: 5, cost_price: 10 }],
        }).success
      ).toBe(true);

      expect(
        createPurchaseOrderValidator.safeParse({
          shop_id: 'shop1',
          supplier_id: 'sup1',
          items: [],
        }).success
      ).toBe(false);
    });

    it('validates payment_method enum in sales orders', () => {
      expect(
        createSalesOrderValidator.safeParse({
          shop_id: 'shop1',
          payment_method: 'upi',
          items: [{ product_id: 'p1', quantity: 2, selling_price: 50 }],
        }).success
      ).toBe(true);

      expect(
        createSalesOrderValidator.safeParse({
          shop_id: 'shop1',
          payment_method: 'crypto',
          items: [{ product_id: 'p1', quantity: 2, selling_price: 50 }],
        }).success
      ).toBe(false);
    });
  });

  describe('shop.validator', () => {
    it('accepts valid shop names and optional contact info', () => {
      expect(
        createShopValidator.safeParse({
          name: 'Main_Branch 1',
          contact_number: '9876543210',
          postal_code: '560001',
        }).success
      ).toBe(true);
    });

    it('rejects special characters in shop name', () => {
      expect(createShopValidator.safeParse({ name: 'Shop @ Downtown!' }).success).toBe(false);
    });
  });

  describe('supplier.validator', () => {
    it('accepts valid supplier creation and omits opening_balance on update', () => {
      expect(
        createSupplierValidator.safeParse({
          company_name: 'Global Goods',
          email: 'sales@global.com',
          opening_balance: 500,
          payment_terms: 'Net 30',
          supplier_type: 'Distributor',
        }).success
      ).toBe(true);

      const parsedUpdate = updateSupplierValidator.parse({
        company_name: 'Global Goods Ltd',
        opening_balance: 9999,
      } as any);
      expect('opening_balance' in parsedUpdate).toBe(false);
      expect(parsedUpdate.company_name).toBe('Global Goods Ltd');
    });
  });

  describe('user.validator', () => {
    it('validates combined owner + market registration payload including special chars in password', () => {
      expect(
        registerValidator.safeParse({
          market: {
            market_name: 'Alpha Mart',
            market_email: 'mart@alpha.com',
            market_phone: '9876543210',
          },
          owner: {
            username: 'alpha_admin',
            name: 'Alpha Admin',
            phone: '9123456789',
            email: 'admin@alpha.com',
            password: 'Prithvi@100..!',
          },
        }).success
      ).toBe(true);

      expect(
        registerValidator.safeParse({
          market: {
            market_name: 'Alpha Mart',
            market_email: 'mart@alpha.com',
            market_phone: '9876543210',
          },
          owner: {
            username: 'alpha_admin',
            name: 'Alpha Admin',
            phone: '9123456789',
            email: 'admin@alpha.com',
            password: 'Bad Password1',
          },
        }).success
      ).toBe(false);
    });

    it('validates partial updateMeValidator and adminUpdateUserValidator', () => {
      expect(updateMeValidator.safeParse({ name: 'New Name' }).success).toBe(true);
      expect(updateMeValidator.safeParse({ name: 'A' }).success).toBe(false);
      expect(
        adminUpdateUserValidator.safeParse({
          status: 'disabled',
          assignedShops_id: null,
        }).success
      ).toBe(true);
      expect(adminUpdateUserValidator.safeParse({ status: 'banned' }).success).toBe(false);
    });
  });
});
