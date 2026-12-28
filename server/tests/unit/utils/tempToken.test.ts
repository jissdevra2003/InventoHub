import jwt from 'jsonwebtoken';
import { createTempToken, verifyTempToken } from '../../../src/utils/tempToken.utils';
import { ApiError } from '../../../src/utils/ApiError';

describe('tempToken.utils', () => {
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    process.env.JWT_SECRET = originalSecret;
  });

  describe('createTempToken', () => {
    it('creates a signed JWT containing marketId and purpose="registration"', () => {
      const token = createTempToken('market-123');
      const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as jwt.JwtPayload;

      expect(decoded.marketId).toBe('market-123');
      expect(decoded.purpose).toBe('registration');
      expect(decoded.exp).toBeDefined();
      expect(decoded.iat).toBeDefined();
      expect((decoded.exp as number) - (decoded.iat as number)).toBe(15 * 60);
    });

    it('throws when JWT_SECRET is not defined', () => {
      delete process.env.JWT_SECRET;

      expect(() => createTempToken('market-123')).toThrow(
        'JWT_SECRET is not defined in environment variables'
      );
    });
  });

  describe('verifyTempToken', () => {
    it('returns the decoded payload for a valid registration token', () => {
      const token = createTempToken('market-456');
      const payload = verifyTempToken(token);

      expect(payload.marketId).toBe('market-456');
      expect(payload.purpose).toBe('registration');
    });

    it('throws when JWT_SECRET is not defined', () => {
      const token = createTempToken('market-456');
      delete process.env.JWT_SECRET;

      expect(() => verifyTempToken(token)).toThrow(
        'JWT_SECRET is not defined in environment variables'
      );
    });

    it('throws 401 ApiError when token purpose is not "registration"', () => {
      const authToken = jwt.sign(
        { marketId: 'market-456', purpose: 'auth' },
        process.env.JWT_SECRET as string,
        { expiresIn: '15m' }
      );

      expect(() => verifyTempToken(authToken)).toThrow(ApiError);
      try {
        verifyTempToken(authToken);
      } catch (err) {
        const apiErr = err as ApiError;
        expect(apiErr.statusCode).toBe(401);
        expect(apiErr.message).toBe('Invalid token: not a registration token');
      }
    });

    it('throws 401 ApiError for an expired token', () => {
      const expiredToken = jwt.sign(
        { marketId: 'market-456', purpose: 'registration' },
        process.env.JWT_SECRET as string,
        { expiresIn: '-1s' }
      );

      expect(() => verifyTempToken(expiredToken)).toThrow(ApiError);
      try {
        verifyTempToken(expiredToken);
      } catch (err) {
        const apiErr = err as ApiError;
        expect(apiErr.statusCode).toBe(401);
        expect(apiErr.message).toBe('Invalid or expired registration token');
      }
    });

    it('throws 401 ApiError for a tampered token', () => {
      expect(() => verifyTempToken('not-a-valid-jwt')).toThrow(ApiError);
    });
  });
});
