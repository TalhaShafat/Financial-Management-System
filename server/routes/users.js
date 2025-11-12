const express = require('express');
const { body, validationResult, query } = require('express-validator');
const User = require('../models/User');
const { protect, authorize, addUserInfo } = require('../middleware/auth');


const router = express.Router();

// Standard error response helper
function sendError(res, status, message, error) {
  if (error) console.error(message, error);
  return res.status(status).json({ success: false, message });
}

// @route   GET /api/users
// @desc    Get all users (Admin only)
// @access  Private (Admin)
router.get('/', [
  protect,
  authorize('admin'),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('role').optional().isIn(['finance', 'executive', 'admin']),
  query('isActive').optional().isBoolean()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const {
      page = 1,
      limit = 20,
      role,
      isActive,
      search
    } = req.query;

    // Build filter object
    const filter = {};

    if (role) filter.role = role;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    // Search functionality
    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { department: { $regex: search, $options: 'i' } }
      ];
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get users with pagination
    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const total = await User.countDocuments(filter);

    // Get user statistics
    const stats = await User.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          activeCount: {
            $sum: { $cond: ['$isActive', 1, 0] }
          }
        }
      }
    ]);

    res.json({
      success: true,
      data: users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      stats
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching users', error);
  }
});

// @route   GET /api/users/:id
// @desc    Get single user (Admin only)
// @access  Private (Admin)
router.get('/:id', [
  protect,
  authorize('admin')
], async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');

    if (!user) {
      return sendError(res, 404, 'User not found');
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching user', error);
  }
});

// @route   POST /api/users
// @desc    Create new user (Admin only)
// @access  Private (Admin)
router.post('/', [
  protect,
  authorize('admin'),
  body('firstName', 'First name is required').notEmpty().trim(),
  body('lastName', 'Last name is required').notEmpty().trim(),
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

  try {
    const {
      firstName,
      lastName,
      email,
      password,
      role,
      department,
      branch
    } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return sendError(res, 400, 'User with this email already exists');
    }

    // Create user
    const user = new User({
      firstName,
      lastName,
      email,
      password,
      role,
      department,
      branch
    });

    await user.save();

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        roleDisplayName: user.roleDisplayName,
        department: user.department,
        branch: user.branch,
        isActive: user.isActive,
        permissions: user.permissions
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error creating user', error);
  }
});

// @route   PUT /api/users/:id
// @desc    Update user (Admin only)
// @access  Private (Admin)
router.put('/:id', [
  protect,
  authorize('admin'),
  body('firstName').optional().notEmpty().trim(),
  body('lastName').optional().notEmpty().trim(),
  body('email').optional().isEmail(),
  body('password').optional().isLength({ min: 6 }),
  body('role').optional().isIn(['finance', 'executive', 'admin']),
  body('department').optional().notEmpty(),
  body('branch').optional().isIn(['UK', 'Pakistan']),
  body('isActive').optional().isBoolean()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return sendError(res, 404, 'User not found');
    }

    // Check if email is being changed and if it already exists
    if (req.body.email && req.body.email !== user.email) {
      const existingUser = await User.findOne({ email: req.body.email });
      if (existingUser) {
        return sendError(res, 400, 'User with this email already exists');
      }
    }

    // Update user fields
    const updateFields = {};
    if (req.body.firstName) updateFields.firstName = req.body.firstName;
    if (req.body.lastName) updateFields.lastName = req.body.lastName;
    if (req.body.email) updateFields.email = req.body.email;
    if (req.body.role) updateFields.role = req.body.role;
    if (req.body.department) updateFields.department = req.body.department;
    if (req.body.branch) updateFields.branch = req.body.branch;
    if (req.body.isActive !== undefined) updateFields.isActive = req.body.isActive;

    // Handle password update separately to ensure proper hashing
    if (req.body.password) {
      const user = await User.findById(req.params.id);
      if (!user) {
        return sendError(res, 404, 'User not found');
      }
      user.password = req.body.password;
      await user.save();
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true }
    ).select('-password');

    res.json({
      success: true,
      message: 'User updated successfully',
      data: updatedUser
    });
  } catch (error) {
  sendError(res, 500, 'Server error updating user', error);
  }
});

// @route   DELETE /api/users/:id
// @desc    Delete user (Admin only)
// @access  Private (Admin)
router.delete('/:id', [
  protect,
  authorize('admin')
], async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return sendError(res, 404, 'User not found');
    }

    // Prevent admin from deleting themselves
    if (user._id.toString() === req.user.id) {
      return sendError(res, 400, 'Cannot delete your own account');
    }

    await User.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
  sendError(res, 500, 'Server error deleting user', error);
  }
});

// @route   PATCH /api/users/:id/status
// @desc    Toggle user status (Admin only)
// @access  Private (Admin)
router.patch('/:id/status', [
  protect,
  authorize('admin'),
  body('isActive').isBoolean()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return sendError(res, 404, 'User not found');
    }

    // Prevent admin from deactivating themselves
    if (user._id.toString() === req.user.id) {
      return sendError(res, 400, 'Cannot deactivate your own account');
    }

    user.isActive = req.body.isActive;
    await user.save();

    res.json({
      success: true,
      message: `User ${req.body.isActive ? 'activated' : 'deactivated'} successfully`,
      data: {
        id: user._id,
        isActive: user.isActive
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error toggling user status', error);
  }
});

// @route   POST /api/users/:id/reset-password
// @desc    Reset user password (Admin only)
// @access  Private (Admin)
router.post('/:id/reset-password', [
  protect,
  authorize('admin')
], async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return sendError(res, 404, 'User not found');
    }

    // Generate new password
    const newPassword = Math.random().toString(36).slice(-8);
    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: 'Password reset successfully',
      data: {
        id: user._id,
        newPassword
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error resetting password', error);
  }
});

module.exports = router;
