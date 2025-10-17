// Test configuration
export const testConfig = {
  NODE_ENV: 'test',
  PORT: 5000,
  MONGO_URI: 'mongodb://localhost:27017/mern-auth-test',
  JWT_SECRET: 'test-secret-key-for-testing-only'
};

// Set environment variables for testing
process.env.NODE_ENV = testConfig.NODE_ENV;
process.env.PORT = testConfig.PORT;
process.env.MONGO_URI = testConfig.MONGO_URI;
process.env.JWT_SECRET = testConfig.JWT_SECRET;
