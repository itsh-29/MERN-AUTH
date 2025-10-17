import request from 'supertest';
import app from '../../server.js';
import User from '../../models/userModel.js';
import LoginAttempt from '../../models/loginAttemptModel.js';
import jwt from 'jsonwebtoken';

describe('Authentication API Integration Tests', () => {
  let testUser;
  let adminUser;
  let userToken;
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

    // Generate tokens
    userToken = jwt.sign(
      { userId: testUser._id, role: testUser.role },
      process.env.JWT_SECRET || 'testsecret',
      { expiresIn: '30d' }
    );

    adminToken = jwt.sign(
      { userId: adminUser._id, role: adminUser.role },
      process.env.JWT_SECRET || 'testsecret',
      { expiresIn: '30d' }
    );
  });

  describe('POST /api/users/auth - User Login', () => {
    test('should login user with valid credentials', async () => {
      const response = await request(app)
        .post('/api/users/auth')
        .send({
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(200);

      expect(response.body).toHaveProperty('_id');
      expect(response.body).toHaveProperty('name', 'Test User');
      expect(response.body).toHaveProperty('email', 'test@example.com');
      expect(response.body).toHaveProperty('role', 'user');
      expect(response.headers['set-cookie']).toBeDefined();
      
      // Check if login attempt was recorded
      const loginAttempt = await LoginAttempt.findOne({ email: 'test@example.com', success: true });
      expect(loginAttempt).toBeTruthy();
    });

    test('should reject login with invalid email', async () => {
      const response = await request(app)
        .post('/api/users/auth')
        .send({
          email: 'nonexistent@example.com',
          password: 'password123'
        })
        .expect(401);

      expect(response.body.message).toBe('Invalid email or password');
      
      // Check if failed login attempt was recorded
      const loginAttempt = await LoginAttempt.findOne({ 
        email: 'nonexistent@example.com', 
        success: false,
        failureReason: 'user_not_found'
      });
      expect(loginAttempt).toBeTruthy();
    });

    test('should reject login with invalid password', async () => {
      const response = await request(app)
        .post('/api/users/auth')
        .send({
          email: 'test@example.com',
          password: 'wrongpassword'
        })
        .expect(401);

      expect(response.body.message).toBe('Invalid email or password');
      
      // Check if failed login attempt was recorded
      const loginAttempt = await LoginAttempt.findOne({ 
        email: 'test@example.com', 
        success: false,
        failureReason: 'invalid_password'
      });
      expect(loginAttempt).toBeTruthy();
    });

    test('should reject login with missing credentials', async () => {
      await request(app)
        .post('/api/users/auth')
        .send({
          email: 'test@example.com'
        })
        .expect(400);
    });

    test('should implement rate limiting for IP', async () => {
      // Create 5 failed attempts for the same IP
      const failedAttempts = Array.from({ length: 5 }, (_, i) => ({
        email: `test${i}@example.com`,
        ipAddress: '192.168.1.200',
        userAgent: 'test-agent',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date()
      }));

      await LoginAttempt.insertMany(failedAttempts);

      // Next attempt should be rate limited
      const response = await request(app)
        .post('/api/users/auth')
        .set('X-Forwarded-For', '192.168.1.200')
        .send({
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(429);

      expect(response.body.message).toBe('Too many failed login attempts. Please try again in 15 minutes.');
    });

    test('should implement rate limiting for email', async () => {
      // Create 3 failed attempts for the same email
      const failedAttempts = Array.from({ length: 3 }, () => ({
        email: 'test@example.com',
        ipAddress: '192.168.1.201',
        userAgent: 'test-agent',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date()
      }));

      await LoginAttempt.insertMany(failedAttempts);

      // Next attempt should be rate limited
      const response = await request(app)
        .post('/api/users/auth')
        .send({
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(429);

      expect(response.body.message).toBe('Too many failed login attempts for this email. Please try again in 15 minutes.');
    });
  });

  describe('POST /api/users - User Registration', () => {
    test('should register a new user', async () => {
      const response = await request(app)
        .post('/api/users')
        .send({
          name: 'New User',
          email: 'newuser@example.com',
          password: 'password123'
        })
        .expect(201);

      expect(response.body).toHaveProperty('_id');
      expect(response.body).toHaveProperty('name', 'New User');
      expect(response.body).toHaveProperty('email', 'newuser@example.com');
      expect(response.body).toHaveProperty('role', 'user');
      expect(response.headers['set-cookie']).toBeDefined();

      // Verify user was created in database
      const user = await User.findOne({ email: 'newuser@example.com' });
      expect(user).toBeTruthy();
      expect(user.name).toBe('New User');
    });

    test('should reject registration with existing email', async () => {
      const response = await request(app)
        .post('/api/users')
        .send({
          name: 'Another User',
          email: 'test@example.com',
          password: 'password123'
        })
        .expect(400);

      expect(response.body.message).toBe('User already exists');
    });

    test('should reject registration with missing fields', async () => {
      await request(app)
        .post('/api/users')
        .send({
          name: 'New User'
        })
        .expect(400);
    });

    test('should reject registration with invalid email format', async () => {
      await request(app)
        .post('/api/users')
        .send({
          name: 'New User',
          email: 'invalid-email',
          password: 'password123'
        })
        .expect(400);
    });
  });

  describe('POST /api/users/logout - User Logout', () => {
    test('should logout user and clear cookie', async () => {
      const response = await request(app)
        .post('/api/users/logout')
        .expect(200);

      expect(response.body.message).toBe('Logged out successfully');
      expect(response.headers['set-cookie']).toBeDefined();
      
      // Check if cookie is cleared
      const cookie = response.headers['set-cookie'][0];
      expect(cookie).toContain('jwt=;');
      expect(cookie).toContain('expires=Thu, 01 Jan 1970 00:00:00 GMT');
    });
  });

  describe('GET /api/users/profile - Get User Profile', () => {
    test('should get user profile with valid token', async () => {
      const response = await request(app)
        .get('/api/users/profile')
        .set('Cookie', `jwt=${userToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('_id');
      expect(response.body).toHaveProperty('name', 'Test User');
      expect(response.body).toHaveProperty('email', 'test@example.com');
      expect(response.body).not.toHaveProperty('password');
    });

    test('should reject request without token', async () => {
      await request(app)
        .get('/api/users/profile')
        .expect(401);
    });

    test('should reject request with invalid token', async () => {
      await request(app)
        .get('/api/users/profile')
        .set('Cookie', 'jwt=invalid-token')
        .expect(401);
    });
  });

  describe('PUT /api/users/profile - Update User Profile', () => {
    test('should update user profile with valid token', async () => {
      const response = await request(app)
        .put('/api/users/profile')
        .set('Cookie', `jwt=${userToken}`)
        .send({
          name: 'Updated Name',
          email: 'updated@example.com'
        })
        .expect(200);

      expect(response.body).toHaveProperty('name', 'Updated Name');
      expect(response.body).toHaveProperty('email', 'updated@example.com');
      
      // Verify changes in database
      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.name).toBe('Updated Name');
      expect(updatedUser.email).toBe('updated@example.com');
    });

    test('should update password when provided', async () => {
      const response = await request(app)
        .put('/api/users/profile')
        .set('Cookie', `jwt=${userToken}`)
        .send({
          password: 'newpassword123'
        })
        .expect(200);

      // Verify password was updated
      const updatedUser = await User.findById(testUser._id);
      const isMatch = await updatedUser.matchPassword('newpassword123');
      expect(isMatch).toBe(true);
    });

    test('should reject update without token', async () => {
      await request(app)
        .put('/api/users/profile')
        .send({
          name: 'Updated Name'
        })
        .expect(401);
    });
  });

  describe('GET /api/users/all - Get All Users (Admin)', () => {
    test('should get all users for admin', async () => {
      const response = await request(app)
        .get('/api/users/all')
        .set('Cookie', `jwt=${adminToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2); // At least testUser and adminUser
      expect(response.body.every(user => !user.password)).toBe(true); // No passwords in response
    });

    test('should reject request from non-admin user', async () => {
      await request(app)
        .get('/api/users/all')
        .set('Cookie', `jwt=${userToken}`)
        .expect(403);
    });

    test('should reject request without token', async () => {
      await request(app)
        .get('/api/users/all')
        .expect(401);
    });
  });

  describe('PUT /api/users/promote/:id - Promote User to Admin', () => {
    test('should promote user to admin', async () => {
      const response = await request(app)
        .put(`/api/users/promote/${testUser._id}`)
        .expect(200);

      expect(response.body).toHaveProperty('role', 'admin');
      
      // Verify in database
      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.role).toBe('admin');
    });

    test('should return 404 for non-existent user', async () => {
      const fakeId = '507f1f77bcf86cd799439011';
      await request(app)
        .put(`/api/users/promote/${fakeId}`)
        .expect(404);
    });
  });
});
