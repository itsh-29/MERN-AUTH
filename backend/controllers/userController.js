import asyncHandler from 'express-async-handler';
import User from '../models/userModel.js';
import LoginAttempt from '../models/loginAttemptModel.js';
import generateToken from '../utils/generateToken.js';

// @desc    Auth user & get token
// @route   POST /api/users/auth
// @access  Public
const authUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const ipAddress = req.clientIP || req.ip || '127.0.0.1';
  const userAgent = req.get('User-Agent') || 'Unknown';

  // Check for recent failed attempts (rate limiting)
  const recentFailedAttempts = await LoginAttempt.getRecentFailedAttempts(ipAddress, 15);
  const failedAttemptsCount = recentFailedAttempts.length;

  // Block if too many failed attempts (5 attempts in 15 minutes)
  if (failedAttemptsCount >= 5) {
    await LoginAttempt.create({
      email,
      ipAddress,
      userAgent,
      success: false,
      failureReason: 'rate_limited'
    });

    res.status(429);
    throw new Error('Too many failed login attempts. Please try again in 15 minutes.');
  }

  // Check for recent failed attempts for this specific email
  const emailFailedAttempts = await LoginAttempt.getRecentFailedAttemptsByEmail(email, 15);
  if (emailFailedAttempts.length >= 3) {
    await LoginAttempt.create({
      email,
      ipAddress,
      userAgent,
      success: false,
      failureReason: 'rate_limited'
    });

    res.status(429);
    throw new Error('Too many failed login attempts for this email. Please try again in 15 minutes.');
  }

  const user = await User.findOne({ email });

  if (user && (await user.matchPassword(password))) {
    // Successful login
    await LoginAttempt.create({
      email,
      ipAddress,
      userAgent,
      success: true,
      userId: user._id
    });

    generateToken(res, user._id, user.role);

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  } else {
    // Failed login
    const failureReason = user ? 'invalid_password' : 'user_not_found';
    
    await LoginAttempt.create({
      email,
      ipAddress,
      userAgent,
      success: false,
      failureReason
    });

    // Log security alert for multiple failures
    if (failedAttemptsCount >= 3) {
      console.warn(`🚨 SECURITY ALERT: Multiple failed login attempts from IP ${ipAddress} for email ${email}`);
    }

    res.status(401);
    throw new Error('Invalid email or password');
  }
});

// @desc    Register a new user
// @route   POST /api/users
// @access  Public
const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const userExists = await User.findOne({ email });

  if (userExists) {
    res.status(400);
    throw new Error('User already exists');
  }

  const user = await User.create({
    name,
    email,
    password,
  });

  if (user) {
    generateToken(res, user._id, user.role);

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  } else {
    res.status(400);
    throw new Error('Invalid user data');
  }
});

// @desc    Logout user / clear cookie
// @route   POST /api/users/logout
// @access  Public
const logoutUser = (req, res) => {
  res.cookie('jwt', '', {
    httpOnly: true,
    expires: new Date(0),
  });
  res.status(200).json({ message: 'Logged out successfully' });
};

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
const getUserProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user) {
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
    });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
const updateUserProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user) {
    user.name = req.body.name || user.name;
    user.email = req.body.email || user.email;

    if (req.body.password) {
      user.password = req.body.password;
    }

    const updatedUser = await user.save();

    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
    });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});
// @desc    Get all users (Admin only)
// @route   GET /api/users/all
// @access  Private/Admin
const getAllUsers = asyncHandler(async (req, res) => {
  const users = await User.find({}).select('-password');
  res.json(users);
});

// @desc    Promote user to admin (for testing)
// @route   PUT /api/users/promote/:id
// @access  Private/Admin
const promoteToAdmin = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  
  if (user) {
    user.role = 'admin';
    const updatedUser = await user.save();
    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
    });
  } else {
    res.status(404);
    throw new Error('User not found');
  }
});

// @desc    Get login attempts (Admin only)
// @route   GET /api/users/login-attempts
// @access  Private/Admin
const getLoginAttempts = asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, email, ipAddress, success, days = 7 } = req.query;
  
  // Calculate date range
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  
  // Build query
  const query = {
    timestamp: { $gte: startDate }
  };
  
  if (email) query.email = { $regex: email, $options: 'i' };
  if (ipAddress) query.ipAddress = { $regex: ipAddress, $options: 'i' };
  if (success !== undefined) query.success = success === 'true';

  const attempts = await LoginAttempt.find(query)
    .populate('userId', 'name email')
    .sort({ timestamp: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await LoginAttempt.countDocuments(query);

  res.json({
    attempts,
    totalPages: Math.ceil(total / limit),
    currentPage: page,
    total
  });
});

// @desc    Get security analytics (Admin only)
// @route   GET /api/users/security-analytics
// @access  Private/Admin
const getSecurityAnalytics = asyncHandler(async (req, res) => {
  const { days = 7 } = req.query;
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  // Get failed attempts in the last 24 hours
  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
  
  const analytics = await Promise.all([
    // Total attempts
    LoginAttempt.countDocuments({ timestamp: { $gte: startDate } }),
    
    // Failed attempts
    LoginAttempt.countDocuments({ 
      timestamp: { $gte: startDate }, 
      success: false 
    }),
    
    // Successful attempts
    LoginAttempt.countDocuments({ 
      timestamp: { $gte: startDate }, 
      success: true 
    }),
    
    // Failed attempts in last 24 hours
    LoginAttempt.countDocuments({ 
      timestamp: { $gte: last24Hours }, 
      success: false 
    }),
    
    // Top IPs with failed attempts
    LoginAttempt.aggregate([
      {
        $match: { 
          timestamp: { $gte: startDate }, 
          success: false 
        }
      },
      {
        $group: {
          _id: '$ipAddress',
          count: { $sum: 1 },
          lastAttempt: { $max: '$timestamp' }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]),
    
    // Failed attempts by reason
    LoginAttempt.aggregate([
      {
        $match: { 
          timestamp: { $gte: startDate }, 
          success: false 
        }
      },
      {
        $group: {
          _id: '$failureReason',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ])
  ]);

  const [totalAttempts, failedAttempts, successfulAttempts, failedLast24h, topIPs, failureReasons] = analytics;

  res.json({
    summary: {
      totalAttempts,
      failedAttempts,
      successfulAttempts,
      failedLast24h,
      successRate: totalAttempts > 0 ? ((successfulAttempts / totalAttempts) * 100).toFixed(2) : 0
    },
    topIPs,
    failureReasons,
    period: `${days} days`
  });
});

export {
  authUser,
  registerUser,
  logoutUser,
  getUserProfile,
  updateUserProfile,
  getAllUsers,
  promoteToAdmin,
  getLoginAttempts,
  getSecurityAnalytics,
};
