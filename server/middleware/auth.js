const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to protect routes
const protect = async (req, res, next) => {
  let token;

  // Check for token in headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from token
      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({ message: 'User not found' });
      }

      if (!req.user.isActive) {
        return res.status(401).json({ message: 'User account is deactivated' });
      }

      next();
    } catch (error) {
      console.error('Token verification error:', error);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
};

// Middleware to check specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: `User role '${req.user.role}' is not authorized to access this route` 
      });
    }

    next();
  };
};

// Middleware to check specific permissions
const checkPermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    if (!req.user.hasPermission(permission)) {
      return res.status(403).json({ 
        message: `User does not have permission: ${permission}` 
      });
    }

    next();
  };
};

// Middleware to check if user can access specific branch data
const checkBranchAccess = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Not authorized' });
  }

  // Admin can access all branches
  if (req.user.role === 'admin') {
    return next();
  }

  // Check if user is trying to access data from their branch
  const requestedBranch = req.params.branch || req.query.branch || req.body.branch;
  
  if (requestedBranch && requestedBranch !== req.user.branch) {
    return res.status(403).json({ 
      message: 'You can only access data from your assigned branch' 
    });
  }

  next();
};

// Middleware to check if user can modify their own data
const checkOwnership = (modelName) => {
  return async (req, res, next) => {
    try {
      const Model = require(`../models/${modelName}`);
      const item = await Model.findById(req.params.id);

      if (!item) {
        return res.status(404).json({ message: 'Item not found' });
      }

      // Admin can modify anything
      if (req.user.role === 'admin') {
        return next();
      }

      // Check if user is the creator
      if (item.createdBy && item.createdBy.toString() === req.user._id.toString()) {
        return next();
      }

      return res.status(403).json({ 
        message: 'You can only modify your own entries' 
      });
    } catch (error) {
      console.error('Ownership check error:', error);
      return res.status(500).json({ message: 'Server error' });
    }
  };
};

// Middleware to update last login
const updateLastLogin = async (req, res, next) => {
  if (req.user) {
    try {
      await User.findByIdAndUpdate(req.user._id, { lastLogin: new Date() });
    } catch (error) {
      console.error('Failed to update last login:', error);
    }
  }
  next();
};

// Middleware to add user info to request
const addUserInfo = (req, res, next) => {
  if (req.user) {
    req.userInfo = {
      id: req.user._id,
      email: req.user.email,
      firstName: req.user.firstName,
      lastName: req.user.lastName,
      fullName: req.user.fullName,
      role: req.user.role,
      roleDisplayName: req.user.roleDisplayName,
      branch: req.user.branch,
      department: req.user.department,
      permissions: req.user.permissions
    };
  }
  next();
};

module.exports = {
  protect,
  authorize,
  checkPermission,
  checkBranchAccess,
  checkOwnership,
  updateLastLogin,
  addUserInfo
};
