// Middleware to capture real client IP address
const getClientIP = (req, res, next) => {
  // Check various headers for the real IP (in order of preference)
  const ip = 
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.headers['x-real-ip'] ||
    req.headers['x-client-ip'] ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    req.ip ||
    '127.0.0.1';

  // Store IP in request object for later use
  req.clientIP = ip;
  next();
};

export { getClientIP };
