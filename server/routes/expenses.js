const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const { body, query, validationResult } = require('express-validator');
const Expense = require('../models/Expense');
const User = require('../models/User');
const Comment = require('../models/Comment');
const { 
  protect, 
  authorize, 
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
    const uploadDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Create a more secure filename with original name sanitized
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '_');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'expense-' + uniqueSuffix + path.extname(sanitizedName));
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 5 // Maximum 5 files per upload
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

// @route   GET /api/expenses
// @desc    Get all expenses with filtering
// @access  Private
router.get('/', [
  protect,
  addUserInfo,
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('category').optional().isIn(['Food & Refreshments', 'Furniture & Fixtures', 'Supplies & Equipment', 'Utilities & Rent', 'Staff Expenses', 'Other']),
  query('type').optional().isIn(['actual', 'forecast']),
  query('branch').optional().isIn(['UK', 'Pakistan']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const {
      page = 1,
      limit = 20,
      category,
      type,
      branch,
      startDate,
      endDate,
      search
    } = req.query;

    // Build filter object
    const filter = {};

    // Role-based filtering
    if (req.user.role === 'finance') {
      // Finance users can only see expenses they created
      filter.createdBy = new mongoose.Types.ObjectId(req.user.id);
    } else if (req.user.role === 'executive') {
      // Executive users can see all expenses created by finance department members
      const User = require('../models/User');
      const financeUsers = await User.find({ role: 'finance' }).select('_id');
      const financeUserIds = financeUsers.map(user => new mongoose.Types.ObjectId(user._id));
      filter.createdBy = { $in: financeUserIds };
    }
    // Admin can see all expenses

    if (category) filter.category = category;
    if (type) filter.type = type;
    if (branch && req.user.role === 'admin') filter.branch = branch;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    // Search functionality
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { reference: { $regex: search, $options: 'i' } }
      ];
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get expenses with pagination
    const expenses = await Expense.find(filter)
      .populate('createdBy', 'firstName lastName email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const total = await Expense.countDocuments(filter);

    // Get summary statistics
    const summary = await Expense.getSummary(
      req.user.role === 'admin' ? null : req.user.branch,
      startDate ? new Date(startDate) : null,
      endDate ? new Date(endDate) : null
    );

    res.json({
      success: true,
      data: expenses,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      },
      summary
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching expenses', error);
  }
});

// @route   GET /api/expenses/:id
// @desc    Get single expense
// @access  Private
router.get('/:id', protect, addUserInfo, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id)
      .populate('createdBy', 'firstName lastName email role')
;

    if (!expense) {
      return sendError(res, 404, 'Expense not found');
    }

    // Check access permissions
    if (req.user.role === 'finance' && expense.createdBy._id.toString() !== req.user.id) {
  return sendError(res, 403, 'Access denied');
    }

    if (req.user.role === 'executive' && expense.createdBy.role !== 'finance') {
  return sendError(res, 403, 'Access denied');
    }

    // Get comments for this expense
    const comments = await Comment.getByExpense(req.params.id);

    res.json({
      success: true,
      data: expense,
      comments
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching expense', error);
  }
});

// @route   POST /api/expenses
// @desc    Create new expense
// @access  Private (Finance, Admin)
router.post('/', [
  protect,
  checkPermission('canAddExpenses'),
  upload.single('attachments'),
  body('title', 'Title is required').notEmpty().trim(),
  body('amount', 'Amount must be a positive number').isFloat({ min: 0 }).customSanitizer(value => parseFloat(value)),
  body('category', 'Category is required').isIn(['Food & Refreshments', 'Furniture & Fixtures', 'Supplies & Equipment', 'Utilities & Rent', 'Staff Expenses', 'Other']),
  body('type', 'Type is required').isIn(['actual', 'forecast']),
  body('date', 'Date is required').isISO8601(),
  body('branch', 'Branch is required').isIn(['UK', 'Pakistan']),
  body('currency').optional().isIn(['PKR', 'GBP']),
  body('paymentMethod').optional().isIn(['cash', 'card', 'bank_transfer', 'cheque', 'other']).customSanitizer(value => value || 'other'),
  body('isRecurring').optional().isBoolean(),
  body('recurringFrequency').optional().isIn(['weekly', 'monthly', 'quarterly', 'yearly'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const {
      title,
      description,
      amount,
      currency = 'PKR',
      category,
      type,
      date,
      dueDate,
      branch,
      tags,
      vendor,
      paymentMethod = 'other',
      reference,
      notes,
      isRecurring = false,
      recurringFrequency
    } = req.body;

    // Prepare expense data
    const expenseData = {
      title,
      description,
      amount: parseFloat(amount),
      currency,
      category,
      type,
      date: new Date(date),
      branch,
      createdBy: req.user.id,
      tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
      vendor: vendor && vendor.trim() ? { name: vendor.trim() } : {},
      paymentMethod,
      reference,
      notes,
      isRecurring,
      recurringFrequency
    };

    // Add due date for forecasted expenses
    if (type === 'forecast' && dueDate) {
      expenseData.dueDate = new Date(dueDate);
    }

    // Handle file upload (optional)
    if (req.file) {
      expenseData.attachments = [{
        filename: req.file.filename,
        originalName: req.file.originalname,
        path: req.file.path,
        size: req.file.size,
        mimetype: req.file.mimetype
      }];
    }

    const expense = new Expense(expenseData);
    await expense.save();

    // Populate creator info
    await expense.populate('createdBy', 'firstName lastName email role');

    res.status(201).json({
      success: true,
      message: 'Expense created successfully',
      data: expense
    });
  } catch (error) {
  sendError(res, 500, 'Server error creating expense', error);
  }
});

// @route   PUT /api/expenses/:id
// @desc    Update expense
// @access  Private (Finance, Admin)
router.put('/:id', [
  protect,
  checkPermission('canEditExpenses'),
  checkOwnership('Expense'),
  upload.single('attachments'),
  body('title').optional().notEmpty().trim(),
  body('amount').optional().isFloat({ min: 0 }),
  body('category').optional().isIn(['Food & Refreshments', 'Furniture & Fixtures', 'Supplies & Equipment', 'Utilities & Rent', 'Staff Expenses', 'Other']),
  body('type').optional().isIn(['actual', 'forecast']),
  body('date').optional().isISO8601(),
  body('currency').optional().isIn(['PKR', 'GBP']),
  body('paymentMethod').optional().isIn(['cash', 'card', 'bank_transfer', 'cheque', 'other']),
  body('isRecurring').optional().isBoolean(),
  body('recurringFrequency').optional().isIn(['weekly', 'monthly', 'quarterly', 'yearly'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return sendError(res, 404, 'Expense not found');
    }

    // Update fields
    const updateFields = {};
    const allowedFields = [
      'title', 'description', 'amount', 'currency', 'category', 'type',
      'date', 'dueDate', 'tags', 'vendor', 'paymentMethod', 'reference',
      'notes', 'isRecurring', 'recurringFrequency'
    ];

    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        if (field === 'amount') {
          updateFields[field] = parseFloat(req.body[field]);
        } else if (field === 'date' || field === 'dueDate') {
          updateFields[field] = new Date(req.body[field]);
        } else if (field === 'tags') {
          updateFields[field] = req.body[field].split(',').map(tag => tag.trim());
                 } else if (field === 'vendor') {
           updateFields[field] = { name: req.body[field] };
         } else if (field === 'isRecurring') {
          updateFields[field] = req.body[field] === 'true';
        } else {
          updateFields[field] = req.body[field];
        }
      }
    });

    // Handle file upload (optional)
    if (req.file) {
      // Delete old file if exists
      if (expense.attachments && expense.attachments.length > 0) {
        expense.attachments.forEach(attachment => {
          try {
            if (attachment.path) {
              fs.unlinkSync(attachment.path);
            }
          } catch (error) {
            console.error('Error deleting old file:', error);
          }
        });
      }

      updateFields.attachments = [{
        filename: req.file.filename,
        originalName: req.file.originalname,
        path: req.file.path,
        size: req.file.size,
        mimetype: req.file.mimetype
      }];
    }

    const updatedExpense = await Expense.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true }
    ).populate('createdBy', 'firstName lastName email role');

    res.json({
      success: true,
      message: 'Expense updated successfully',
      data: updatedExpense
    });
  } catch (error) {
  sendError(res, 500, 'Server error updating expense', error);
  }
});

// @route   DELETE /api/expenses/:id
// @desc    Delete expense
// @access  Private (Finance, Admin)
router.delete('/:id', [
  protect,
  checkPermission('canEditExpenses'),
  checkOwnership('Expense')
], async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return sendError(res, 404, 'Expense not found');
    }

    // Delete associated file
    if (expense.receipt && expense.receipt.path) {
      try {
        fs.unlinkSync(expense.receipt.path);
      } catch (error) {
  console.error('Error deleting file:', error);
      }
    }

    // Delete associated comments
    await Comment.deleteMany({ expense: req.params.id });

    // Use findByIdAndDelete instead of remove() which is deprecated
    await Expense.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Expense deleted successfully'
    });
  } catch (error) {
  sendError(res, 500, 'Server error deleting expense', error);
  }
});

// @route   GET /api/expenses/stats/summary
// @desc    Get expense statistics
// @access  Private
router.get('/stats/summary', protect, addUserInfo, async (req, res) => {
  try {
    const { startDate, endDate, branch } = req.query;

    const filter = {};
    if (req.user.role === 'finance') {
      filter.createdBy = new mongoose.Types.ObjectId(req.user.id);
    } else if (req.user.role === 'executive') {
      filter.branch = req.user.branch;
    }
    if (branch && req.user.role === 'admin') filter.branch = branch;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    const summary = await Expense.getSummary(
      req.user.role === 'admin' ? null : req.user.branch,
      startDate ? new Date(startDate) : null,
      endDate ? new Date(endDate) : null
    );

    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching expense stats', error);
  }
});

module.exports = router;
