const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  // Schema definition remains the same
  expense: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expense',
    required: [true, 'Expense reference is required']
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Author is required']
  },
  content: {
    type: String,
    required: [true, 'Comment content is required'],
    trim: true,
    maxlength: [2000, 'Comment cannot exceed 2000 characters']
  },
  type: {
    type: String,
    enum: ['comment', 'suggestion', 'approval', 'rejection'],
    default: 'comment'
  },
  status: {
    type: String,
    enum: ['active', 'resolved', 'archived'],
    default: 'active'
  },
  isInternal: {
    type: Boolean,
    default: false
  },
  attachments: [{
    filename: String,
    originalName: String,
    path: String,
    size: Number,
    mimetype: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  mentions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  tags: [{
    type: String,
    trim: true
  }],
  parentComment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Comment'
  },
  replies: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Comment'
  }],
  likes: [{
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }],
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  },
  editHistory: [{
    content: String,
    editedAt: {
      type: Date,
      default: Date.now
    },
    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for type display
commentSchema.virtual('typeDisplay').get(function() {
  const typeLabels = {
    comment: 'Comment',
    suggestion: 'Suggestion',
    approval: 'Approval',
    rejection: 'Rejection'
  };
  return typeLabels[this.type] || this.type;
});

// Virtual for status display
commentSchema.virtual('statusDisplay').get(function() {
  const statusLabels = {
    active: 'Active',
    resolved: 'Resolved',
    archived: 'Archived'
  };
  return statusLabels[this.status] || this.status;
});

// Virtual for like count
commentSchema.virtual('likeCount').get(function() {
  return this.likes.length;
});

// Virtual for reply count
commentSchema.virtual('replyCount').get(function() {
  return this.replies.length;
});

// Indexes for better query performance
commentSchema.index({ expense: 1 });
commentSchema.index({ author: 1 });
commentSchema.index({ type: 1 });
commentSchema.index({ status: 1 });
commentSchema.index({ createdAt: 1 });
commentSchema.index({ parentComment: 1 });

// Compound indexes
commentSchema.index({ expense: 1, createdAt: 1 });
commentSchema.index({ expense: 1, type: 1 });
commentSchema.index({ author: 1, createdAt: 1 });

// Pre-save middleware
commentSchema.pre('save', function(next) {
  // Set editedAt when content is modified
  if (this.isModified('content') && !this.isNew) {
    this.isEdited = true;
    this.editedAt = new Date();
  }
  
  next();
});

// Method to add like
commentSchema.methods.addLike = function(userId) {
  const existingLike = this.likes.find(like => like.user.toString() === userId.toString());
  if (!existingLike) {
    this.likes.push({ user: userId });
    return this.save();
  }
  return Promise.resolve(this);
};

// Method to remove like
commentSchema.methods.removeLike = function(userId) {
  this.likes = this.likes.filter(like => like.user.toString() !== userId.toString());
  return this.save();
};

// Method to check if user has liked
commentSchema.methods.hasLiked = function(userId) {
  return this.likes.some(like => like.user.toString() === userId.toString());
};

// Method to add reply
commentSchema.methods.addReply = function(replyId) {
  if (!this.replies.includes(replyId)) {
    this.replies.push(replyId);
    return this.save();
  }
  return Promise.resolve(this);
};

// Static method to get comments by expense
commentSchema.statics.getByExpense = function(expenseId, options = {}) {
  const query = this.find({ expense: expenseId })
    .populate('author', 'firstName lastName email role')
    .populate('mentions', 'firstName lastName email')
    .populate('likes.user', 'firstName lastName')
    .sort({ createdAt: -1 });

  if (options.type) {
    query.where('type', options.type);
  }

  if (options.status) {
    query.where('status', options.status);
  }

  return query;
};

// Static method to get comments by author
commentSchema.statics.getByAuthor = function(authorId) {
  return this.find({ author: authorId })
    .populate('expense', 'title amount category')
    .populate('author', 'firstName lastName email')
    .sort({ createdAt: -1 });
};

// Static method to get comments by type
commentSchema.statics.getByType = function(type) {
  return this.find({ type })
    .populate('expense', 'title amount category')
    .populate('author', 'firstName lastName email')
    .sort({ createdAt: -1 });
};

// Static method to get top-level comments (no parent)
commentSchema.statics.getTopLevel = function(expenseId) {
  return this.find({ 
    expense: expenseId, 
    parentComment: { $exists: false } 
  })
    .populate('author', 'firstName lastName email role')
    .populate('replies')
    .sort({ createdAt: -1 });
};

// Static method to get comment statistics
commentSchema.statics.getStats = function(expenseId) {
  return this.aggregate([
    { $match: { expense: new mongoose.Types.ObjectId(expenseId) } },
    {
      $group: {
        _id: '$type',
        count: { $sum: 1 },
        totalLikes: { $sum: { $size: '$likes' } }
      }
    }
  ]);
};

// Add compound indexes for common query patterns
commentSchema.index({ expense: 1, createdAt: -1 }); // For fetching comments by expense, newest first
commentSchema.index({ author: 1, createdAt: -1 });  // For finding user's comments
commentSchema.index({ status: 1, type: 1 });        // For filtering by status and type

// Text index for search functionality
commentSchema.index({ content: 'text' });

module.exports = mongoose.model('Comment', commentSchema);
