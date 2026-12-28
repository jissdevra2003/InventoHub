import request from 'supertest';
import app from '../../src/app';
import { connectTestDB, disconnectTestDB } from '../setup/testDb';

describe('Health & Root integration tests', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('GET /api/health returns 200 with connected DB status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
    expect(res.body.uptime).toEqual(expect.any(String));
    expect(res.body.timestamp).toEqual(expect.any(String));
  });

  it('GET / returns the welcome banner', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.text).toContain('Welcome to InventoHub Server');
  });

  it('returns structured JSON 404 from globalErrorHandler for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toMatchObject({
      success: false,
      message: 'Route not found: GET /api/does-not-exist',
    });
  });
});
