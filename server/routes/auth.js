const express = require('express');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { protect, authorize, addUserInfo } = require('../middleware/auth');

const router = express.Router();


// Generate JWT Token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '12h'
  });
};

// Standard error response helper
function sendError(res, status, message, error) {
  if (error) console.error(message, error);
  return res.status(status).json({ success: false, message });
}

// @route   POST /api/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', [
  body('email', 'Please include a valid email').isEmail(),
  body('password', 'Password is required').exists()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  const { email, password } = req.body;

  try {
    // Check for user
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
  return sendError(res, 401, 'Invalid credentials');
    }

    if (!user.isActive) {
  return sendError(res, 401, 'Account is deactivated');
    }

    // Check password
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return sendError(res, 401, 'Invalid credentials');
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Create token
    const token = generateToken(user._id);

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        roleDisplayName: user.roleDisplayName,
        branch: user.branch,
        department: user.department,
        permissions: user.permissions,
        lastLogin: user.lastLogin
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error during login', error);
  }
});

// @route   POST /api/auth/register
// @desc    Register a new user (Admin only)
// @access  Private (Admin)
router.post('/register', [
  protect,
  authorize('admin'),
  body('firstName', 'First name is required').notEmpty(),
  body('lastName', 'Last name is required').notEmpty(),
  body('email', 'Please include a valid email').isEmail(),
  body('password', 'Please enter a password with 6 or more characters').isLength({ min: 6 }),
  body('role', 'Role is required').isIn(['finance', 'executive', 'admin']),
  body('department', 'Department is required').notEmpty(),
  body('branch', 'Branch is required').isIn(['UK', 'Pakistan'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  const {
    firstName,
    lastName,
    email,
    password,
    role,
    department,
    branch
  } = req.body;

  try {
    // Check if user exists
    let user = await User.findOne({ email });

    if (user) {
      return sendError(res, 400, 'User already exists');
    }

    // Create user
    user = new User({
      firstName,
      lastName,
      email,
      password,
      role,
      department,
      branch
    });

    await user.save();

    // Create token
    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        roleDisplayName: user.roleDisplayName,
        branch: user.branch,
        department: user.department,
        permissions: user.permissions
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error during registration', error);
  }
});

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', protect, addUserInfo, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json({
      success: true,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        roleDisplayName: user.roleDisplayName,
        branch: user.branch,
        department: user.department,
        permissions: user.permissions,
        lastLogin: user.lastLogin,
        isActive: user.isActive
      }
    });
  } catch (error) {
    sendError(res, 500, 'Server error fetching user', error);
  }
});

// @route   PUT /api/auth/change-password
// @desc    Change user password
// @access  Private
router.put('/change-password', [
  protect,
  body('currentPassword', 'Current password is required').exists(),
  body('newPassword', 'New password must be at least 6 characters').isLength({ min: 6 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  const { currentPassword, newPassword } = req.body;

  try {
    const user = await User.findById(req.user.id).select('+password');

    // Check current password
    const isMatch = await user.comparePassword(currentPassword);

    if (!isMatch) {
      return sendError(res, 400, 'Current password is incorrect');
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
  sendError(res, 500, 'Server error changing password', error);
  }
});

// @route   POST /api/auth/forgot-password
// @desc    Send password reset email
// @access  Public
router.post('/forgot-password', [
  body('email', 'Please include a valid email').isEmail()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  const { email } = req.body;

  try {
    const user = await User.findOne({ email });

    if (!user) {
      return sendError(res, 404, 'User not found');
    }

    // Generate reset token
    const resetToken = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // In a real application, you would send this via email
    // For now, we'll just return it (not secure for production)
    res.json({
      success: true,
      message: 'Password reset instructions sent to your email',
      resetToken: process.env.NODE_ENV === 'development' ? resetToken : undefined
    });
  } catch (error) {
  sendError(res, 500, 'Server error during forgot password', error);
  }
});

// @route   POST /api/auth/reset-password
// @desc    Reset password with token
// @access  Public
router.post('/reset-password', [
  body('token', 'Reset token is required').exists(),
  body('newPassword', 'New password must be at least 6 characters').isLength({ min: 6 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  const { token, newPassword } = req.body;

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return sendError(res, 400, 'Invalid reset token');
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: 'Password reset successfully'
    });
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return sendError(res, 400, 'Invalid reset token', error);
    }
    if (error.name === 'TokenExpiredError') {
      return sendError(res, 400, 'Reset token has expired', error);
    }
    sendError(res, 500, 'Server error during password reset', error);
  }
});

// @route   POST /api/auth/logout
// @desc    Logout user (client-side token removal)
// @access  Private
router.post('/logout', protect, (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
});

module.exports = router;
