import LoginAttempt from '../../models/loginAttemptModel.js';

describe('LoginAttempt Model', () => {
  describe('LoginAttempt Creation', () => {
    test('should create a successful login attempt', async () => {
      const attemptData = {
        email: 'test@example.com',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: true,
        userId: '507f1f77bcf86cd799439011'
      };

      const attempt = await LoginAttempt.create(attemptData);
      
      expect(attempt._id).toBeDefined();
      expect(attempt.email).toBe(attemptData.email);
      expect(attempt.ipAddress).toBe(attemptData.ipAddress);
      expect(attempt.userAgent).toBe(attemptData.userAgent);
      expect(attempt.success).toBe(true);
      expect(attempt.userId).toBe(attemptData.userId);
      expect(attempt.failureReason).toBeUndefined();
      expect(attempt.timestamp).toBeDefined();
    });

    test('should create a failed login attempt with failure reason', async () => {
      const attemptData = {
        email: 'test@example.com',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: false,
        failureReason: 'invalid_password'
      };

      const attempt = await LoginAttempt.create(attemptData);
      
      expect(attempt._id).toBeDefined();
      expect(attempt.email).toBe(attemptData.email);
      expect(attempt.ipAddress).toBe(attemptData.ipAddress);
      expect(attempt.userAgent).toBe(attemptData.userAgent);
      expect(attempt.success).toBe(false);
      expect(attempt.failureReason).toBe('invalid_password');
      expect(attempt.userId).toBeUndefined();
      expect(attempt.timestamp).toBeDefined();
    });

    test('should require all mandatory fields', async () => {
      const attemptData = {
        email: 'test@example.com'
        // Missing required fields
      };

      await expect(LoginAttempt.create(attemptData)).rejects.toThrow(/validation failed/);
    });

    test('should require failureReason for failed attempts', async () => {
      const attemptData = {
        email: 'test@example.com',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        success: false
        // Missing failureReason
      };

      await expect(LoginAttempt.create(attemptData)).rejects.toThrow(/validation failed/);
    });

    test('should require userId for successful attempts', async () => {
      const attemptData = {
        email: 'test@example.com',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        success: true
        // Missing userId
      };

      await expect(LoginAttempt.create(attemptData)).rejects.toThrow(/validation failed/);
    });

    test('should validate failureReason enum values', async () => {
      const attemptData = {
        email: 'test@example.com',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        success: false,
        failureReason: 'invalid_reason'
      };

      await expect(LoginAttempt.create(attemptData)).rejects.toThrow(/is not a valid enum value/);
    });

    test('should accept valid failureReason values', async () => {
      const validReasons = ['invalid_password', 'user_not_found', 'account_locked', 'rate_limited'];
      
      for (const reason of validReasons) {
        const attemptData = {
          email: 'test@example.com',
          ipAddress: '192.168.1.1',
          userAgent: 'Mozilla/5.0',
          success: false,
          failureReason: reason
        };

        const attempt = await LoginAttempt.create(attemptData);
        expect(attempt.failureReason).toBe(reason);
      }
    });
  });

  describe('Static Methods', () => {
    beforeEach(async () => {
      // Create test data for static method tests
      const testAttempts = [
        {
          email: 'test@example.com',
          ipAddress: '192.168.1.100',
          userAgent: 'Mozilla/5.0',
          success: false,
          failureReason: 'invalid_password',
          timestamp: new Date(Date.now() - 5 * 60 * 1000) // 5 minutes ago
        },
        {
          email: 'test@example.com',
          ipAddress: '192.168.1.100',
          userAgent: 'Mozilla/5.0',
          success: false,
          failureReason: 'invalid_password',
          timestamp: new Date(Date.now() - 10 * 60 * 1000) // 10 minutes ago
        },
        {
          email: 'test@example.com',
          ipAddress: '192.168.1.100',
          userAgent: 'Mozilla/5.0',
          success: false,
          failureReason: 'invalid_password',
          timestamp: new Date(Date.now() - 20 * 60 * 1000) // 20 minutes ago (outside 15 min window)
        },
        {
          email: 'other@example.com',
          ipAddress: '192.168.1.100',
          userAgent: 'Mozilla/5.0',
          success: false,
          failureReason: 'user_not_found',
          timestamp: new Date(Date.now() - 8 * 60 * 1000) // 8 minutes ago
        }
      ];

      await LoginAttempt.insertMany(testAttempts);
    });

    test('getRecentFailedAttempts should return attempts within time window', async () => {
      const attempts = await LoginAttempt.getRecentFailedAttempts('192.168.1.100', 15);
      
      expect(attempts).toHaveLength(3); // 2 for test@example.com + 1 for other@example.com
      expect(attempts.every(attempt => attempt.success === false)).toBe(true);
      expect(attempts.every(attempt => attempt.ipAddress === '192.168.1.100')).toBe(true);
    });

    test('getRecentFailedAttempts should respect time window', async () => {
      const attempts = await LoginAttempt.getRecentFailedAttempts('192.168.1.100', 10);
      
      expect(attempts).toHaveLength(2); // Only attempts within 10 minutes
    });

    test('getRecentFailedAttemptsByEmail should return attempts for specific email', async () => {
      const attempts = await LoginAttempt.getRecentFailedAttemptsByEmail('test@example.com', 15);
      
      expect(attempts).toHaveLength(2); // Only attempts for test@example.com
      expect(attempts.every(attempt => attempt.email === 'test@example.com')).toBe(true);
      expect(attempts.every(attempt => attempt.success === false)).toBe(true);
    });

    test('getDailyAttemptsByIP should return all attempts in last 24 hours', async () => {
      const attempts = await LoginAttempt.getDailyAttemptsByIP('192.168.1.100');
      
      expect(attempts).toHaveLength(4); // All attempts for this IP
      expect(attempts.every(attempt => attempt.ipAddress === '192.168.1.100')).toBe(true);
    });

    test('should return empty array for non-existent IP', async () => {
      const attempts = await LoginAttempt.getRecentFailedAttempts('192.168.1.999', 15);
      expect(attempts).toHaveLength(0);
    });

    test('should return empty array for non-existent email', async () => {
      const attempts = await LoginAttempt.getRecentFailedAttemptsByEmail('nonexistent@example.com', 15);
      expect(attempts).toHaveLength(0);
    });
  });

  describe('Timestamps', () => {
    test('should add timestamp automatically', async () => {
      const attemptData = {
        email: 'test@example.com',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        success: false,
        failureReason: 'invalid_password'
      };

      const attempt = await LoginAttempt.create(attemptData);
      expect(attempt.timestamp).toBeDefined();
      expect(attempt.timestamp).toBeInstanceOf(Date);
      expect(attempt.createdAt).toBeDefined();
      expect(attempt.updatedAt).toBeDefined();
    });
  });
});
