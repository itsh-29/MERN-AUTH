import express from 'express';
import {
  authUser,
  registerUser,
  logoutUser,
  getUserProfile,
  updateUserProfile,
  getAllUsers,
  promoteToAdmin,
  getLoginAttempts,
  getSecurityAnalytics,
} from '../controllers/userController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { getClientIP } from '../middleware/ipMiddleware.js';

const router = express.Router();

// Apply IP middleware to all routes
router.use(getClientIP);

router.post('/', registerUser);
router.post('/auth', authUser);
router.post('/logout', logoutUser);

// Admin only routes
router.get('/all', protect, authorize(['admin']), getAllUsers);
router.get('/login-attempts', protect, authorize(['admin']), getLoginAttempts);
router.get('/security-analytics', protect, authorize(['admin']), getSecurityAnalytics);

// Temporary route for testing (promote user to admin) - No auth required for testing
router.put('/promote/:id', promoteToAdmin);

router
  .route('/profile')
  .get(protect, authorize(['admin', 'user']), getUserProfile)
  .put(protect, authorize(['admin', 'user']), updateUserProfile);

export default router;


