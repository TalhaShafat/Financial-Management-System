const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    required: [true, 'First name is required'],
    trim: true,
    maxlength: [50, 'First name cannot exceed 50 characters']
  },
  lastName: {
    type: String,
    required: [true, 'Last name is required'],
    trim: true,
    maxlength: [50, 'Last name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  role: {
    type: String,
    enum: ['finance', 'executive', 'admin'],
    default: 'finance',
    required: true
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true
  },
  branch: {
    type: String,
    enum: ['UK', 'Pakistan'],
    required: [true, 'Branch is required'],
    default: 'UK'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
    default: null
  },
  profileImage: {
    type: String,
    default: null
  },
  permissions: {
    canAddExpenses: {
      type: Boolean,
      default: function() {
        return this.role === 'finance';
      }
    },
    canEditExpenses: {
      type: Boolean,
      default: function() {
        return this.role === 'finance';
      }
    },
    canComment: {
      type: Boolean,
      default: function() {
        return this.role === 'executive';
      }
    },
    canApprove: {
      type: Boolean,
      default: function() {
        return this.role === 'executive';
      }
    },
    canManageUsers: {
      type: Boolean,
      default: function() {
        return this.role === 'admin';
      }
    },
    canViewReports: {
      type: Boolean,
      default: function() {
        return this.role === 'finance' || this.role === 'executive';
      }
    },
    canViewAuditLogs: {
      type: Boolean,
      default: function() {
        return this.role === 'admin';
      }
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for role display name
userSchema.virtual('roleDisplayName').get(function() {
  const roleNames = {
    finance: 'Finance Department',
    executive: 'Executive',
    admin: 'Administrator'
  };
  return roleNames[this.role] || this.role;
});

// Index for better query performance
userSchema.index({ email: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method to get user permissions
userSchema.methods.getPermissions = function() {
  return this.permissions;
};

// Method to check if user has specific permission
userSchema.methods.hasPermission = function(permission) {
  return this.permissions[permission] || false;
};

// Static method to get users by role
userSchema.statics.getByRole = function(role) {
  return this.find({ role, isActive: true });
};

module.exports = mongoose.model('User', userSchema);
