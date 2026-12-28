import request from 'supertest';
import { connectTestDB, clearTestDB, disconnectTestDB } from '../setup/testDb';
import { Market } from '../../src/models/Market.model';
import { User } from '../../src/models/User.model';
import { sendEmail } from '../../src/utils/sendEmail';

jest.mock('../../src/utils/sendEmail', () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
}));

import app from '../../src/app';

const mockedSendEmail = sendEmail as jest.MockedFunction<typeof sendEmail>;

describe('Auth & User session integration flows', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
    mockedSendEmail.mockClear();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('completes 2-step registration atomically, rejects duplicate/replayed attempts, and supports login/me/logout', async () => {
    // Invalid step 1 payload -> 400
    const badCompany = await request(app)
      .post('/api/auth/register/company')
      .send({ market_name: 'x', market_email: 'bad', market_phone: '123' });
    expect(badCompany.status).toBe(400);

    // Valid step 1 -> creates inactive market and returns tempToken
    const step1 = await request(app).post('/api/auth/register/company').send({
      market_name: 'Acme Retail',
      market_email: 'acme@example.com',
      market_phone: '9876543210',
      city: 'Bengaluru',
    });
    expect(step1.status).toBe(201);
    expect(step1.body.data.tempToken).toEqual(expect.any(String));
    const { tempToken, marketId } = step1.body.data;

    const inactiveMarket = await Market.findById(marketId);
    expect(inactiveMarket?.isActive).toBe(false);

    // Duplicate company email -> 409
    const dupCompany = await request(app).post('/api/auth/register/company').send({
      market_name: 'Acme Duplicate',
      market_email: 'acme@example.com',
      market_phone: '9876543211',
    });
    expect(dupCompany.status).toBe(409);

    // Invalid temp token -> 401
    const badTokenStep2 = await request(app).post('/api/auth/register/user').send({
      tempToken: 'invalid-token',
      username: 'acme_owner',
      name: 'Acme Owner',
      email: 'owner@acme.com',
      password: 'Password1',
    });
    expect(badTokenStep2.status).toBe(401);

    // Valid step 2 -> creates SuperAdmin user + activates market in a transaction
    const step2 = await request(app).post('/api/auth/register/user').send({
      tempToken,
      username: 'acme_owner',
      name: 'Acme Owner',
      email: 'owner@acme.com',
      password: 'Password1',
      phone: '9123456789',
    });
    expect(step2.status).toBe(201);
    expect(step2.body.data.accessToken).toEqual(expect.any(String));
    expect(step2.body.data.user.isSuperAdmin).toBe(true);
    expect(step2.body.data.user.password).toBeUndefined();
    expect(step2.headers['set-cookie']).toBeDefined();

    const activeMarket = await Market.findById(marketId);
    expect(activeMarket?.isActive).toBe(true);
    expect(activeMarket?.ownerId?.toString()).toBe(step2.body.data.user._id);

    // Replaying step 2 for an already activated market -> 400
    const replayStep2 = await request(app).post('/api/auth/register/user').send({
      tempToken,
      username: 'second_owner',
      name: 'Second Owner',
      email: 'second@acme.com',
      password: 'Password1',
    });
    expect(replayStep2.status).toBe(400);

    // Login with registered credentials -> 200
    const loginRes = await request(app).post('/api/users/login').send({
      email: 'owner@acme.com',
      password: 'Password1',
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token as string;
    expect(token).toEqual(expect.any(String));

    // Accessing /api/users/me without token -> 401
    const unauthMe = await request(app).get('/api/users/me');
    expect(unauthMe.status).toBe(401);

    // Accessing /api/users/me with Bearer token -> 200
    const meRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('owner@acme.com');

    // Logout -> 200
    const logoutRes = await request(app)
      .post('/api/users/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);
  });

  it('handles forgot-password, verify-otp, and reset-password flow with mocked email', async () => {
    const market = await Market.create({
      market_name: 'Reset Mart',
      market_email: 'resetmart@example.com',
      market_phone: '9876543210',
      isActive: true,
    });
    await User.create({
      username: 'reset_user',
      name: 'Reset User',
      email: 'reset@example.com',
      password: 'OldPassword1',
      market_id: market._id,
      builtInRole: 'admin',
      isSuperAdmin: true,
      isActive: true,
      status: 'active',
      permissions: ['*'],
    });

    // Unknown email still returns 200 (prevents enumeration) and does not send email
    const unknownRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(unknownRes.status).toBe(200);
    expect(mockedSendEmail).not.toHaveBeenCalled();

    // Known active email saves 6-digit OTP and invokes sendEmail
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'reset@example.com' });
    expect(forgotRes.status).toBe(200);
    expect(mockedSendEmail).toHaveBeenCalledTimes(1);

    const savedUser = await User.findOne({ email: 'reset@example.com' });
    const otp = savedUser?.reset_token as string;
    expect(otp).toMatch(/^\d{6}$/);

    // Invalid OTP -> 400
    const badOtp = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: 'reset@example.com', otp: '000000' });
    expect(badOtp.status).toBe(400);

    // Valid OTP -> 200
    const goodOtp = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: 'reset@example.com', otp });
    expect(goodOtp.status).toBe(200);

    // Reset password -> clears OTP and hashes new password
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      email: 'reset@example.com',
      otp,
      newPassword: 'NewPassword2',
      confirmPassword: 'NewPassword2',
    });
    expect(resetRes.status).toBe(200);

    const updatedUser = await User.findOne({ email: 'reset@example.com' });
    expect(updatedUser?.reset_token).toBeUndefined();
    expect(await updatedUser?.comparePasswords('NewPassword2')).toBe(true);
    expect(await updatedUser?.comparePasswords('OldPassword1')).toBe(false);
  });
});
