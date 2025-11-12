const express = require('express');
const mongoose = require('mongoose');
const { query, validationResult } = require('express-validator');
const Expense = require('../models/Expense');
const User = require('../models/User');
const Comment = require('../models/Comment');
const { protect, addUserInfo } = require('../middleware/auth');


const router = express.Router();

// Standard error response helper
function sendError(res, status, message, error) {
  if (error) console.error(message, error);
  return res.status(status).json({ success: false, message });
}

// @route   GET /api/reports/expenses
// @desc    Get expense reports with various filters
// @access  Private
router.get('/expenses', [
  protect,
  addUserInfo,
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('category').optional().isIn(['Food & Refreshments', 'Furniture & Fixtures', 'Supplies & Equipment', 'Utilities & Rent', 'Staff Expenses']),
  query('type').optional().isIn(['actual', 'forecast']),
  query('branch').optional().isIn(['UK', 'Pakistan']),
  query('groupBy').optional().isIn(['category', 'type', 'branch', 'month', 'quarter', 'year'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const {
      startDate,
      endDate,
      category,
      type,
      branch,
      groupBy = 'category'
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

    // Build aggregation pipeline
    const pipeline = [
      { $match: filter }
    ];

    // Group by specified field
    let groupStage = {};
    switch (groupBy) {
      case 'category':
        groupStage = {
          _id: '$category',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        };
        break;
      case 'type':
        groupStage = {
          _id: '$type',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 }
        };
        break;
      case 'branch':
        groupStage = {
          _id: '$branch',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        };
        break;
      case 'month':
        groupStage = {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        };
        break;
      case 'quarter':
        groupStage = {
          _id: {
            year: { $year: '$date' },
            quarter: { $ceil: { $divide: [{ $month: '$date' }, 3] } }
          },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        };
        break;
      case 'year':
        groupStage = {
          _id: { $year: '$date' },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        };
        break;
    }

    pipeline.push({ $group: groupStage });
    pipeline.push({ $sort: { totalAmount: -1 } });

    const results = await Expense.aggregate(pipeline);

    // Calculate totals
    const totals = await Expense.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalCount: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        }
      }
    ]);

    res.json({
      success: true,
      data: {
        results,
        totals: totals[0] || {
          totalAmount: 0,
          totalCount: 0,
          actualAmount: 0,
          forecastAmount: 0
        },
        filters: {
          startDate,
          endDate,
          category,
          type,
          branch,
          groupBy
        }
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching expense reports', error);
  }
});

// @route   GET /api/reports/dashboard
// @desc    Get dashboard summary data
// @access  Private
router.get('/dashboard', protect, addUserInfo, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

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

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    // Get expense summary
    const expenseSummary = await Expense.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalCount: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          },
        }
      }
    ]);

    // Get category breakdown
    const categoryBreakdown = await Expense.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$category',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        }
      },
      { $sort: { totalAmount: -1 } }
    ]);

    // Get monthly trend (last 12 months)
    const monthlyTrend = await Expense.aggregate([
      { $match: filter },
      {
        $match: {
          date: {
            $gte: new Date(new Date().setFullYear(new Date().getFullYear() - 1))
          }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          totalAmount: { $sum: '$amount' },
          actualAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] }
          },
          forecastAmount: {
            $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] }
          }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    // Get recent expenses
    const recentExpenses = await Expense.find(filter)
      .populate('createdBy', 'firstName lastName')
      .sort({ createdAt: -1 })
      .limit(5);

    // Get pending approvals (for executives and admins)
    let pendingApprovals = [];
    if (req.user.role === 'executive' || req.user.role === 'admin') {
      pendingApprovals = await Expense.find({
        ...filter,
        type: 'forecast',
        status: 'pending'
      })
        .populate('createdBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .limit(10);
    }

    res.json({
      success: true,
      data: {
        summary: expenseSummary[0] || {
          totalAmount: 0,
          totalCount: 0,
          actualAmount: 0,
          forecastAmount: 0
        },
        categoryBreakdown,
        monthlyTrend,
        recentExpenses
      }
    });
  } catch (error) {
    sendError(res, 500, 'Server error fetching dashboard data', error);
  }
});

// @route   GET /api/reports/comments
// @desc    Get comment activity reports
// @access  Private
router.get('/comments', [
  protect,
  addUserInfo,
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('type').optional().isIn(['comment', 'suggestion', 'approval', 'rejection'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const { startDate, endDate, type } = req.query;

    // Build filter object
    const filter = {};

    if (type) filter.type = type;
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    // Role-based filtering
    if (req.user.role === 'finance') {
      const userExpenses = await Expense.find({ createdBy: req.user.id }).select('_id');
      const expenseIds = userExpenses.map(exp => exp._id);
      filter.expense = { $in: expenseIds };
    } else if (req.user.role === 'executive') {
      const branchExpenses = await Expense.find({ branch: req.user.branch }).select('_id');
      const expenseIds = branchExpenses.map(exp => exp._id);
      filter.expense = { $in: expenseIds };
    }

    // Get comment statistics
    const commentStats = await Comment.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          totalLikes: { $sum: { $size: '$likes' } }
        }
      }
    ]);

    // Get comment activity by author
    const authorActivity = await Comment.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$author',
          count: { $sum: 1 },
          totalLikes: { $sum: { $size: '$likes' } }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'author'
        }
      },
      { $unwind: '$author' },
      {
        $project: {
          author: {
            firstName: 1,
            lastName: 1,
            email: 1,
            role: 1
          },
          count: 1,
          totalLikes: 1
        }
      },
      { $sort: { count: -1 } }
    ]);

    // Get recent comments
    const recentComments = await Comment.find(filter)
      .populate('author', 'firstName lastName email role')
      .populate('expense', 'title amount category')
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      success: true,
      data: {
        commentStats,
        authorActivity,
        recentComments
      }
    });
  } catch (error) {
  sendError(res, 500, 'Server error fetching comment reports', error);
  }
});

// @route   GET /api/reports/export
// @desc    Export expense data (Admin only)
// @access  Private (Admin)
router.get('/export', [
  protect,
  addUserInfo,
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
  query('format').optional().isIn(['json', 'csv'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return sendError(res, 400, 'Validation error', errors.array());
  }

  try {
    const { startDate, endDate, format = 'json' } = req.query;

    // Build filter object
    const filter = {};

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    // Get expenses with populated fields
    const expenses = await Expense.find(filter)
      .populate('createdBy', 'firstName lastName email')
      .sort({ createdAt: -1 });

    if (format === 'csv') {
      // Set headers for CSV download
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=expenses-${new Date().toISOString().split('T')[0]}.csv`);

      // Return early if no expenses found
      if (!expenses || expenses.length === 0) {
        return res.send('No expenses found matching the selected criteria.');
      }

      try {
        // Convert to CSV format
        const csvData = expenses.map(expense => {
          // Handle potential null/undefined values
          const safeExpense = {
            _id: expense._id?.toString() || '',
            title: expense.title || '',
            description: expense.description || '',
            amount: expense.amount?.toString() || '0',
            currency: expense.currency || 'PKR',
            category: expense.category || 'Other',
            type: expense.type || 'actual',
            date: expense.date?.toISOString() || new Date().toISOString(),
            branch: expense.branch || '',
            createdBy: expense.createdBy ? 
              `${expense.createdBy.firstName || ''} ${expense.createdBy.lastName || ''}`.trim() : '',
            createdAt: expense.createdAt?.toISOString() || new Date().toISOString(),
            updatedAt: expense.updatedAt?.toISOString() || new Date().toISOString()
          };
          
          // Return with proper headers
          return {
            'ID': safeExpense._id,
            'Title': safeExpense.title,
            'Description': safeExpense.description,
            'Amount': safeExpense.amount,
            'Currency': safeExpense.currency,
            'Category': safeExpense.category,
            'Type': safeExpense.type,
            'Date': safeExpense.date,
            'Branch': safeExpense.branch,
            'Created By': safeExpense.createdBy,
            'Created At': safeExpense.createdAt,
            'Updated At': safeExpense.updatedAt
          };
        });

        // Convert to CSV string
        const headers = Object.keys(csvData[0]);
        const rows = csvData.map(row => 
          headers.map(fieldName => 
            `"${String(row[fieldName] || '').replace(/"/g, '""')}"`
          ).join(',')
        );
        
        const csvString = [
          headers.join(','),
          ...rows
        ].join('\n');

        res.send(csvString);
      } catch (error) {
        console.error('Error generating CSV:', error);
        // Fallback to JSON if CSV generation fails
        res.json({
          success: false,
          message: 'Error generating CSV',
          error: error.message
        });
      }
    } else {
      // Return JSON format
      res.json({
        success: true,
        data: expenses,
        exportInfo: {
          totalRecords: expenses.length,
          exportDate: new Date().toISOString(),
          filters: { startDate, endDate }
        }
      });
    }
  } catch (error) {
    console.error('Export error:', error);
    if (res.headersSent) {
      // If headers were already sent, end the response
      return res.end();
    }
    sendError(res, 500, 'Server error exporting expenses', error);
  }
});

module.exports = router;