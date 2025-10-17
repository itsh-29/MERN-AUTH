import mongoose from 'mongoose';
import './testConfig.js';
import User from '../models/userModel.js';
import LoginAttempt from '../models/loginAttemptModel.js';

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

const populateTestData = async () => {
  try {
    await connectDB();
    
    console.log('🗑️  Clearing existing test data...');
    await User.deleteMany({});
    await LoginAttempt.deleteMany({});
    
    console.log('👥 Creating test users...');
    
    // Create test users
    const testUsers = [
      {
        name: 'John Doe',
        email: 'john@test.com',
        password: 'password123',
        role: 'user'
      },
      {
        name: 'Jane Smith',
        email: 'jane@test.com',
        password: 'password456',
        role: 'user'
      },
      {
        name: 'Admin User',
        email: 'admin@test.com',
        password: 'admin123',
        role: 'admin'
      },
      {
        name: 'Test User 1',
        email: 'test1@example.com',
        password: 'testpass123',
        role: 'user'
      },
      {
        name: 'Test User 2',
        email: 'test2@example.com',
        password: 'testpass456',
        role: 'user'
      },
      {
        name: 'Test User 3',
        email: 'test3@example.com',
        password: 'testpass789',
        role: 'user'
      }
    ];
    
    const createdUsers = await User.insertMany(testUsers);
    console.log(`✅ Created ${createdUsers.length} test users`);
    
    console.log('🔐 Creating test login attempts...');
    
    // Create test login attempts
    const testLoginAttempts = [
      // Successful attempts
      {
        email: 'john@test.com',
        ipAddress: '192.168.1.100',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: true,
        userId: createdUsers[0]._id,
        timestamp: new Date(Date.now() - 1000 * 60 * 5) // 5 minutes ago
      },
      {
        email: 'jane@test.com',
        ipAddress: '192.168.1.101',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        success: true,
        userId: createdUsers[1]._id,
        timestamp: new Date(Date.now() - 1000 * 60 * 10) // 10 minutes ago
      },
      {
        email: 'admin@test.com',
        ipAddress: '192.168.1.102',
        userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        success: true,
        userId: createdUsers[2]._id,
        timestamp: new Date(Date.now() - 1000 * 60 * 15) // 15 minutes ago
      },
      
      // Failed attempts
      {
        email: 'john@test.com',
        ipAddress: '192.168.1.100',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date(Date.now() - 1000 * 60 * 20) // 20 minutes ago
      },
      {
        email: 'nonexistent@test.com',
        ipAddress: '192.168.1.103',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: false,
        failureReason: 'user_not_found',
        timestamp: new Date(Date.now() - 1000 * 60 * 25) // 25 minutes ago
      },
      {
        email: 'jane@test.com',
        ipAddress: '192.168.1.101',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date(Date.now() - 1000 * 60 * 30) // 30 minutes ago
      },
      
      // Rate limiting test data
      {
        email: 'attacker@test.com',
        ipAddress: '192.168.1.200',
        userAgent: 'curl/7.68.0',
        success: false,
        failureReason: 'rate_limited',
        timestamp: new Date(Date.now() - 1000 * 60 * 2) // 2 minutes ago
      },
      {
        email: 'attacker@test.com',
        ipAddress: '192.168.1.200',
        userAgent: 'curl/7.68.0',
        success: false,
        failureReason: 'rate_limited',
        timestamp: new Date(Date.now() - 1000 * 60 * 3) // 3 minutes ago
      },
      {
        email: 'attacker@test.com',
        ipAddress: '192.168.1.200',
        userAgent: 'curl/7.68.0',
        success: false,
        failureReason: 'rate_limited',
        timestamp: new Date(Date.now() - 1000 * 60 * 4) // 4 minutes ago
      },
      {
        email: 'attacker@test.com',
        ipAddress: '192.168.1.200',
        userAgent: 'curl/7.68.0',
        success: false,
        failureReason: 'rate_limited',
        timestamp: new Date(Date.now() - 1000 * 60 * 5) // 5 minutes ago
      },
      {
        email: 'attacker@test.com',
        ipAddress: '192.168.1.200',
        userAgent: 'curl/7.68.0',
        success: false,
        failureReason: 'rate_limited',
        timestamp: new Date(Date.now() - 1000 * 60 * 6) // 6 minutes ago
      },
      
      // Historical data for analytics
      {
        email: 'test1@example.com',
        ipAddress: '192.168.1.150',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: true,
        userId: createdUsers[3]._id,
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2) // 2 hours ago
      },
      {
        email: 'test2@example.com',
        ipAddress: '192.168.1.151',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: false,
        failureReason: 'invalid_password',
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 3) // 3 hours ago
      },
      {
        email: 'test3@example.com',
        ipAddress: '192.168.1.152',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        success: true,
        userId: createdUsers[4]._id,
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 4) // 4 hours ago
      }
    ];
    
    const createdAttempts = await LoginAttempt.insertMany(testLoginAttempts);
    console.log(`✅ Created ${createdAttempts.length} test login attempts`);
    
    console.log('\n📊 Test Data Summary:');
    console.log(`- Users: ${createdUsers.length}`);
    console.log(`- Login Attempts: ${createdAttempts.length}`);
    console.log(`- Successful Attempts: ${testLoginAttempts.filter(a => a.success).length}`);
    console.log(`- Failed Attempts: ${testLoginAttempts.filter(a => !a.success).length}`);
    console.log(`- Rate Limited Attempts: ${testLoginAttempts.filter(a => a.failureReason === 'rate_limited').length}`);
    
    console.log('\n🎯 Test Users Created:');
    createdUsers.forEach(user => {
      console.log(`- ${user.name} (${user.email}) - Role: ${user.role}`);
    });
    
    console.log('\n✅ Test data population completed successfully!');
    
  } catch (error) {
    console.error('❌ Error populating test data:', error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
};

populateTestData();
