const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { body, validationResult, query } = require('express-validator');
const Comment = require('../models/Comment');
const Expense = require('../models/Expense');
const User = require('../models/User');
const { 
  protect, 
  checkPermission, 
  checkOwnership,
  addUserInfo 
} = require('../middleware/auth');


const router = express.Router();

// Standard error response helper
function sendError(res, status, message, error) {
  if (error) console.error(message, error);
  return res.status(status).json({ success: false, message });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads/comments');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Create a more secure filename with original name sanitized
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '_');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'comment-' + uniqueSuffix + path.extname(sanitizedName));
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 3 // Maximum 3 files per comment
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|xlsx|csv/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      return cb(new Error('Only image, PDF, document, and spreadsheet files are allowed'));
    }
  }
});

// @route   GET /api/comments
// @desc    Get comments with filtering
// @access  Private
router.get('/', [
  protect,
  addUserInfo,
  query('expense').optional().isMongoId(),
  query('type').optional().isIn(['comment', 'suggestion', 'approval', 'rejection']),
  query('status').optional().isIn(['active', 'resolved', 'archived']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const {
      expense,
      type,
      status,
      page = 1,
      limit = 20
    } = req.query;

    // Build filter object
    const filter = {};

    if (expense) filter.expense = expense;
    if (type) filter.type = type;
    if (status) filter.status = status;

    // Role-based filtering
    if (req.user.role === 'finance') {
      // Finance users can see comments on expenses they created
      const financeExpenses = await Expense.find({ createdBy: new mongoose.Types.ObjectId(req.user.id) }).select('_id');
      const expenseIds = financeExpenses.map(exp => new mongoose.Types.ObjectId(exp._id));
      filter.expense = { $in: expenseIds };
    } else if (req.user.role === 'executive') {
      // Executive users can see comments on expenses created by finance department members
      const financeUsers = await User.find({ role: 'finance' }).select('_id');
      const financeUserIds = financeUsers.map(user => new mongoose.Types.ObjectId(user._id));
      const financeExpenses = await Expense.find({ createdBy: { $in: financeUserIds } }).select('_id');
      const expenseIds = financeExpenses.map(exp => new mongoose.Types.ObjectId(exp._id));
      filter.expense = { $in: expenseIds };
    }
    // Admin can see all comments

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get comments with pagination
    const comments = await Comment.find(filter)
      .populate('author', 'firstName lastName email role')
      .populate('expense', 'title amount category')
      .populate('mentions', 'firstName lastName email')
      .populate('likes.user', 'firstName lastName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const total = await Comment.countDocuments(filter);

    res.json({
      success: true,
      data: comments,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching comments', error);
  }
});

// @route   GET /api/comments/:id
// @desc    Get single comment
// @access  Private
router.get('/:id', protect, addUserInfo, async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id)
      .populate('author', 'firstName lastName email role')
      .populate('expense', 'title amount category branch')
      .populate('mentions', 'firstName lastName email')
      .populate('likes.user', 'firstName lastName')
      .populate('parentComment', 'content author')
      .populate('replies', 'content author createdAt');

    if (!comment) {
      return sendError(res, 404, 'Comment not found');
    }

    // Check access permissions
    // Finance and executives can view comments. Other roles are restricted.
    if (!(req.user.role === 'finance' || req.user.role === 'executive' || req.user.role === 'admin')) {
  return sendError(res, 403, 'Access denied');
    }

    res.json({
      success: true,
      data: comment
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching comment', error);
  }
});

// @route   POST /api/comments
// @desc    Create new comment
// @access  Private (Executive, Admin)
router.post('/', [
  protect,
  addUserInfo,
  // Only executives and admins can add comments
  (req, res, next) => {
    if (req.user.role === 'executive' || req.user.role === 'admin') {
      next();
    } else {
      res.status(403).json({ message: 'Only executives and admins can add comments' });
    }
  },
  body('expense', 'Expense ID is required').isMongoId(),
  body('content', 'Comment content is required').notEmpty().trim(),
  body('type').optional().isIn(['comment', 'suggestion', 'approval', 'rejection']),
  body('isInternal').optional().isBoolean(),
  body('parentComment').optional().isMongoId()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const {
      expense,
      content,
      type = 'comment',
      isInternal = false,
      parentComment,
      mentions,
      tags
    } = req.body;

    // Request received for creating a comment (internal)

    // Verify expense exists and user has access
    const expenseDoc = await Expense.findById(expense);
    if (!expenseDoc) {
      // Expense not found
  return sendError(res, 404, 'Expense not found');
    }

    // Check access permissions
    if (!(req.user.role === 'executive' || req.user.role === 'admin')) {
  return sendError(res, 403, 'Only executives and admins can add comments');
    }

    // Prepare comment data
    const commentData = {
      expense,
      author: req.user.id,
      content,
      type,
      isInternal
    };

    if (parentComment) {
      commentData.parentComment = parentComment;
    }

    if (mentions) {
      commentData.mentions = JSON.parse(mentions);
    }

    if (tags) {
      commentData.tags = tags.split(',').map(tag => tag.trim());
    }

    // Handle file uploads
    if (req.files && req.files.length > 0) {
      commentData.attachments = req.files.map(file => ({
        filename: file.filename,
        originalName: file.originalname,
        path: file.path,
        size: file.size,
        mimetype: file.mimetype
      }));
    }

    const comment = new Comment(commentData);
    await comment.save();

    // Comment saved successfully

    // Add reply to parent comment if this is a reply
    if (parentComment) {
      await Comment.findByIdAndUpdate(parentComment, {
        $push: { replies: comment._id }
      });
    }

    // Populate author and expense info
    await comment.populate('author', 'firstName lastName email role');
    await comment.populate('expense', 'title amount category');

    // Send back the saved comment
    res.status(201).json({
      success: true,
      message: 'Comment created successfully',
      data: comment
    });
  } catch (error) {
  sendError(res, 500, 'Server error creating comment', error);
  }
});

// @route   PUT /api/comments/:id
// @desc    Update comment
// @access  Private
router.put('/:id', [
  protect,
  checkOwnership('Comment'),
  upload.array('attachments', 5),
  body('content').optional().notEmpty().trim(),
  body('type').optional().isIn(['comment', 'suggestion', 'approval', 'rejection']),
  body('status').optional().isIn(['active', 'resolved', 'archived'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
  return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const comment = await Comment.findById(req.params.id);

    if (!comment) {
      return sendError(res, 404, 'Comment not found');
    }

    // Update fields
    const updateFields = {};
    const allowedFields = ['content', 'type', 'status', 'mentions', 'tags'];

    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        if (field === 'mentions') {
          updateFields[field] = JSON.parse(req.body[field]);
        } else if (field === 'tags') {
          updateFields[field] = req.body[field].split(',').map(tag => tag.trim());
        } else {
          updateFields[field] = req.body[field];
        }
      }
    });

    // Handle file uploads
    if (req.files && req.files.length > 0) {
      // Delete old attachments
      if (comment.attachments && comment.attachments.length > 0) {
        comment.attachments.forEach(attachment => {
          try {
            fs.unlinkSync(attachment.path);
          } catch (error) {
            console.error('Error deleting old attachment:', error);
          }
        });
      }

      updateFields.attachments = req.files.map(file => ({
        filename: file.filename,
        originalName: file.originalname,
        path: file.path,
        size: file.size,
        mimetype: file.mimetype
      }));
    }

    const updatedComment = await Comment.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true }
    )
      .populate('author', 'firstName lastName email role')
      .populate('expense', 'title amount category');

    res.json({
      success: true,
      message: 'Comment updated successfully',
      data: updatedComment
    });
  } catch (error) {
  sendError(res, 500, 'Server error updating comment', error);
  }
});

// @route   DELETE /api/comments/:id
// @desc    Delete comment
// @access  Private
router.delete('/:id', [
  protect,
  checkOwnership('Comment')
], async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id);

    if (!comment) {
      return sendError(res, 404, 'Comment not found');
    }

    // Delete attachments
    if (comment.attachments && comment.attachments.length > 0) {
      comment.attachments.forEach(attachment => {
        try {
          fs.unlinkSync(attachment.path);
        } catch (error) {
          console.error('Error deleting attachment:', error);
        }
      });
    }

    // Remove from parent comment's replies if this is a reply
    if (comment.parentComment) {
      await Comment.findByIdAndUpdate(comment.parentComment, {
        $pull: { replies: comment._id }
      });
    }

    await Comment.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
  sendError(res, 500, 'Server error deleting comment', error);
  }
});

// @route   POST /api/comments/:id/like
// @desc    Like/unlike comment
// @access  Private
router.post('/:id/like', protect, async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id);

    if (!comment) {
      return sendError(res, 404, 'Comment not found');
    }

    const hasLiked = comment.hasLiked(req.user.id);

    if (hasLiked) {
      await comment.removeLike(req.user.id);
      res.json({
        success: true,
        message: 'Comment unliked',
        liked: false
      });
    } else {
      await comment.addLike(req.user.id);
      res.json({
        success: true,
        message: 'Comment liked',
        liked: true
      });
    }
  } catch (error) {
  sendError(res, 500, 'Server error liking/unliking comment', error);
  }
});

// @route   GET /api/comments/expense/:expenseId
// @desc    Get comments for specific expense
// @access  Private
router.get('/expense/:expenseId', [
  protect,
  addUserInfo,
  query('type').optional().isIn(['comment', 'suggestion', 'approval', 'rejection']),
  query('status').optional().isIn(['active', 'resolved', 'archived'])
], async (req, res) => {
  try {
    const { expenseId } = req.params;
    const { type, status } = req.query;

    // Verify expense exists and user has access
    const expense = await Expense.findById(expenseId).populate('createdBy', 'role');
    if (!expense) {
      return sendError(res, 404, 'Expense not found');
    }

    // Check access permissions based on role-based expense visibility
    if (req.user.role === 'finance') {
      // Finance users can only see comments on expenses they created
      if (expense.createdBy._id.toString() !== req.user.id) {
  return sendError(res, 403, 'Access denied');
      }
    } else if (req.user.role === 'executive') {
      // Executive users can see comments on expenses created by finance department members
      if (expense.createdBy.role !== 'finance') {
  return sendError(res, 403, 'Access denied');
      }
    }

    // Get comments with options
    const options = {};
    if (type) options.type = type;
    if (status) options.status = status;

    const comments = await Comment.getByExpense(expenseId, options);

    res.json({
      success: true,
      data: comments
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching expense comments', error);
  }
});

// @route   GET /api/comments/stats/:expenseId
// @desc    Get comment statistics for expense
// @access  Private
router.get('/stats/:expenseId', protect, addUserInfo, async (req, res) => {
  try {
    const { expenseId } = req.params;

    // Verify expense exists and user has access
    const expense = await Expense.findById(expenseId);
    if (!expense) {
      return sendError(res, 404, 'Expense not found');
    }

    // Check access permissions
    if (req.user.role === 'finance') {
      // Finance users can see comments on all expenses for approval workflow
      // No restriction needed
    }

    if (req.user.role === 'executive' && expense.branch !== req.user.branch) {
  return sendError(res, 403, 'Access denied');
    }

    const stats = await Comment.getStats(expenseId);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching comment stats', error);
  }
});

module.exports = router;
