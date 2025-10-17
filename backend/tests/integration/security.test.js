import request from 'supertest';
import app from '../../server.js';
import User from '../../models/userModel.js';
import LoginAttempt from '../../models/loginAttemptModel.js';
import jwt from 'jsonwebtoken';

describe('Security Features Integration Tests', () => {
  let testUser;
  let adminUser;
  let adminToken;

  beforeEach(async () => {
    // Create test users
    testUser = await User.create({
      name: 'Test User',
      email: 'test@example.com',
      password: 'password123',
      role: 'user'
    });

    adminUser = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'admin123',
      role: 'admin'
    });

    // Generate admin token
    adminToken = jwt.sign(
      { userId: adminUser._id, role: adminUser.role },
      process.env.JWT_SECRET || 'testsecret',
      { expiresIn: '30d' }
    );
  });

  describe('Rate Limiting Tests', () => {
    test('should block IP after 5 failed attempts in 15 minutes', async () => {
      const ipAddress = '192.168.1.100';
      
      // Create 5 failed attempts
      const failedAttempts = Array.from({ length: 5 }, (_, i) => ({
        email: `test${i}@example.com`,
        ipAddress: ipAddress,
        userAgent: 'test-agent',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date()
      }));

      await LoginAttempt.insertMany(failedAttempts);

      // Attempt to login should be blocked
      const response = await request(app)
        .post('/api/users/auth')
        .set('X-Forwarded-For', ipAddress)
        .send({
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(429);

      expect(response.body.message).toBe('Too many failed login attempts. Please try again in 15 minutes.');
    });

    test('should block email after 3 failed attempts in 15 minutes', async () => {
      const email = 'blocked@example.com';
      
      // Create 3 failed attempts for the same email
      const failedAttempts = Array.from({ length: 3 }, () => ({
        email: email,
        ipAddress: '192.168.1.101',
        userAgent: 'test-agent',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date()
      }));

      await LoginAttempt.insertMany(failedAttempts);

      // Attempt to login should be blocked
      const response = await request(app)
        .post('/api/users/auth')
        .send({
          email: email,
          password: 'password123'
        })
        .expect(429);

      expect(response.body.message).toBe('Too many failed login attempts for this email. Please try again in 15 minutes.');
    });

    test('should allow login after rate limit period expires', async () => {
      const ipAddress = '192.168.1.102';
      
      // Create failed attempts from 20 minutes ago (outside 15 minute window)
      const oldFailedAttempts = Array.from({ length: 5 }, () => ({
        email: 'oldtest@example.com',
        ipAddress: ipAddress,
        userAgent: 'test-agent',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date(Date.now() - 20 * 60 * 1000) // 20 minutes ago
      }));

      await LoginAttempt.insertMany(oldFailedAttempts);

      // Login should be allowed now
      const response = await request(app)
        .post('/api/users/auth')
        .set('X-Forwarded-For', ipAddress)
        .send({
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(200);

      expect(response.body).toHaveProperty('_id');
    });
  });

  describe('Login Attempt Logging', () => {
    test('should log successful login attempts', async () => {
      await request(app)
        .post('/api/users/auth')
        .send({
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(200);

      const loginAttempt = await LoginAttempt.findOne({
        email: 'test@example.com',
        success: true
      });

      expect(loginAttempt).toBeTruthy();
      expect(loginAttempt.success).toBe(true);
      expect(loginAttempt.userId).toBe(testUser._id.toString());
      expect(loginAttempt.ipAddress).toBeDefined();
      expect(loginAttempt.userAgent).toBeDefined();
    });

    test('should log failed login attempts with correct failure reason', async () => {
      // Test invalid password
      await request(app)
        .post('/api/users/auth')
        .send({
          email: 'test@example.com',
          password: 'wrongpassword'
        })
        .expect(401);

      let loginAttempt = await LoginAttempt.findOne({
        email: 'test@example.com',
        success: false,
        failureReason: 'invalid_password'
      });

      expect(loginAttempt).toBeTruthy();

      // Test non-existent user
      await request(app)
        .post('/api/users/auth')
        .send({
          email: 'nonexistent@example.com',
          password: 'password123'
        })
        .expect(401);

      loginAttempt = await LoginAttempt.findOne({
        email: 'nonexistent@example.com',
        success: false,
        failureReason: 'user_not_found'
      });

      expect(loginAttempt).toBeTruthy();
    });

    test('should log rate limited attempts', async () => {
      const ipAddress = '192.168.1.103';
      
      // Create 5 failed attempts
      const failedAttempts = Array.from({ length: 5 }, () => ({
        email: 'ratetest@example.com',
        ipAddress: ipAddress,
        userAgent: 'test-agent',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date()
      }));

      await LoginAttempt.insertMany(failedAttempts);

      // Attempt login (should be rate limited)
      await request(app)
        .post('/api/users/auth')
        .set('X-Forwarded-For', ipAddress)
        .send({
          email: 'ratetest@example.com',
          password: 'password123'
        })
        .expect(429);

      const loginAttempt = await LoginAttempt.findOne({
        email: 'ratetest@example.com',
        failureReason: 'rate_limited'
      });

      expect(loginAttempt).toBeTruthy();
      expect(loginAttempt.success).toBe(false);
      expect(loginAttempt.failureReason).toBe('rate_limited');
    });
  });

  describe('Admin Security Analytics', () => {
    beforeEach(async () => {
      // Create test login attempts data
      const testAttempts = [
        // Successful attempts
        {
          email: 'test@example.com',
          ipAddress: '192.168.1.10',
          userAgent: 'Mozilla/5.0',
          success: true,
          userId: testUser._id,
          timestamp: new Date(Date.now() - 1000 * 60 * 5)
        },
        {
          email: 'test@example.com',
          ipAddress: '192.168.1.10',
          userAgent: 'Mozilla/5.0',
          success: true,
          userId: testUser._id,
          timestamp: new Date(Date.now() - 1000 * 60 * 10)
        },
        // Failed attempts
        {
          email: 'test@example.com',
          ipAddress: '192.168.1.10',
          userAgent: 'Mozilla/5.0',
          success: false,
          failureReason: 'invalid_password',
          timestamp: new Date(Date.now() - 1000 * 60 * 15)
        },
        {
          email: 'attacker@example.com',
          ipAddress: '192.168.1.20',
          userAgent: 'curl/7.68.0',
          success: false,
          failureReason: 'user_not_found',
          timestamp: new Date(Date.now() - 1000 * 60 * 20)
        },
        {
          email: 'attacker@example.com',
          ipAddress: '192.168.1.20',
          userAgent: 'curl/7.68.0',
          success: false,
          failureReason: 'rate_limited',
          timestamp: new Date(Date.now() - 1000 * 60 * 25)
        }
      ];

      await LoginAttempt.insertMany(testAttempts);
    });

    test('should get login attempts for admin', async () => {
      const response = await request(app)
        .get('/api/users/login-attempts')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('attempts');
      expect(response.body).toHaveProperty('totalPages');
      expect(response.body).toHaveProperty('currentPage');
      expect(response.body).toHaveProperty('total');
      expect(Array.isArray(response.body.attempts)).toBe(true);
    });

    test('should filter login attempts by email', async () => {
      const response = await request(app)
        .get('/api/users/login-attempts?email=test@example.com')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(response.body.attempts.every(attempt => 
        attempt.email.includes('test@example.com')
      )).toBe(true);
    });

    test('should filter login attempts by IP address', async () => {
      const response = await request(app)
        .get('/api/users/login-attempts?ipAddress=192.168.1.20')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(response.body.attempts.every(attempt => 
        attempt.ipAddress.includes('192.168.1.20')
      )).toBe(true);
    });

    test('should filter login attempts by success status', async () => {
      const response = await request(app)
        .get('/api/users/login-attempts?success=false')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(response.body.attempts.every(attempt => 
        attempt.success === false
      )).toBe(true);
    });

    test('should get security analytics for admin', async () => {
      const response = await request(app)
        .get('/api/users/security-analytics')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('summary');
      expect(response.body).toHaveProperty('topIPs');
      expect(response.body).toHaveProperty('failureReasons');
      expect(response.body).toHaveProperty('period');

      expect(response.body.summary).toHaveProperty('totalAttempts');
      expect(response.body.summary).toHaveProperty('failedAttempts');
      expect(response.body.summary).toHaveProperty('successfulAttempts');
      expect(response.body.summary).toHaveProperty('successRate');

      expect(Array.isArray(response.body.topIPs)).toBe(true);
      expect(Array.isArray(response.body.failureReasons)).toBe(true);
    });

    test('should calculate correct success rate', async () => {
      const response = await request(app)
        .get('/api/users/security-analytics')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      const { totalAttempts, successfulAttempts, successRate } = response.body.summary;
      
      // With our test data: 2 successful, 3 failed = 5 total
      expect(totalAttempts).toBe(5);
      expect(successfulAttempts).toBe(2);
      expect(parseFloat(successRate)).toBeCloseTo(40.0, 1); // 40% success rate
    });

    test('should identify top IPs with failed attempts', async () => {
      const response = await request(app)
        .get('/api/users/security-analytics')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      const topIPs = response.body.topIPs;
      expect(topIPs.length).toBeGreaterThan(0);
      
      // Should be sorted by count descending
      for (let i = 1; i < topIPs.length; i++) {
        expect(topIPs[i-1].count).toBeGreaterThanOrEqual(topIPs[i].count);
      }
    });

    test('should categorize failure reasons', async () => {
      const response = await request(app)
        .get('/api/users/security-analytics')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      const failureReasons = response.body.failureReasons;
      expect(Array.isArray(failureReasons)).toBe(true);
      
      // Should have at least one failure reason
      expect(failureReasons.length).toBeGreaterThan(0);
      
      // Each reason should have _id and count
      failureReasons.forEach(reason => {
        expect(reason).toHaveProperty('_id');
        expect(reason).toHaveProperty('count');
        expect(reason.count).toBeGreaterThan(0);
      });
    });

    test('should reject analytics request from non-admin', async () => {
      const userToken = jwt.sign(
        { userId: testUser._id, role: testUser.role },
        process.env.JWT_SECRET || 'testsecret',
        { expiresIn: '30d' }
      );

      await request(app)
        .get('/api/users/security-analytics')
        .set('Cookie', `jwt=${userToken}`)
        .expect(403);
    });
  });

  describe('JWT Token Security', () => {
    test('should reject requests with expired token', async () => {
      const expiredToken = jwt.sign(
        { userId: testUser._id, role: testUser.role },
        process.env.JWT_SECRET || 'testsecret',
        { expiresIn: '-1h' } // Expired 1 hour ago
      );

      await request(app)
        .get('/api/users/profile')
        .set('Cookie', `jwt=${expiredToken}`)
        .expect(401);
    });

    test('should reject requests with malformed token', async () => {
      await request(app)
        .get('/api/users/profile')
        .set('Cookie', 'jwt=malformed.token.here')
        .expect(401);
    });

    test('should reject requests with invalid signature', async () => {
      const invalidToken = jwt.sign(
        { userId: testUser._id, role: testUser.role },
        'wrong-secret',
        { expiresIn: '30d' }
      );

      await request(app)
        .get('/api/users/profile')
        .set('Cookie', `jwt=${invalidToken}`)
        .expect(401);
    });
  });

  describe('Authorization Tests', () => {
    test('should allow admin access to admin-only endpoints', async () => {
      const response = await request(app)
        .get('/api/users/all')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });

    test('should deny user access to admin-only endpoints', async () => {
      const userToken = jwt.sign(
        { userId: testUser._id, role: testUser.role },
        process.env.JWT_SECRET || 'testsecret',
        { expiresIn: '30d' }
      );

      await request(app)
        .get('/api/users/all')
        .set('Cookie', `jwt=${userToken}`)
        .expect(403);
    });

    test('should allow both user and admin access to profile endpoints', async () => {
      const userToken = jwt.sign(
        { userId: testUser._id, role: testUser.role },
        process.env.JWT_SECRET || 'testsecret',
        { expiresIn: '30d' }
      );

      // Test user access
      await request(app)
        .get('/api/users/profile')
        .set('Cookie', `jwt=${userToken}`)
        .expect(200);

      // Test admin access
      await request(app)
        .get('/api/users/profile')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);
    });
  });
});
