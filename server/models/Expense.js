const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Expense title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Description cannot exceed 1000 characters']
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount cannot be negative']
  },
  currency: {
    type: String,
    enum: ['PKR', 'GBP'],
    default: 'PKR'
  },
  category: {
    type: String,
    enum: ['Food & Refreshments', 'Furniture & Fixtures', 'Supplies & Equipment', 'Utilities & Rent', 'Staff Expenses', 'Other'],
    required: [true, 'Category is required']
  },
  type: {
    type: String,
    enum: ['actual', 'forecast'],
    required: [true, 'Expense type is required']
  },
  date: {
    type: Date,
    required: [true, 'Date is required'],
    default: Date.now
  },
  dueDate: {
    type: Date,
    // For forecasted expenses that have a due date
  },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Creator is required']
  },
  receipt: {
    filename: String,
    originalName: String,
    path: String,
    size: Number,
    mimetype: String
  },
  tags: [{
    type: String,
    trim: true
  }],
  vendor: {
    name: String,
    contact: String,
    email: String
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'bank_transfer', 'cheque', 'other'],
    default: 'other'
  },
  reference: {
    type: String,
    trim: true
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [500, 'Notes cannot exceed 500 characters']
  },
  isRecurring: {
    type: Boolean,
    default: false
  },
  recurringFrequency: {
    type: String,
    enum: ['weekly', 'monthly', 'quarterly', 'yearly'],
    default: null
  },
  nextDueDate: {
    type: Date,
    default: null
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
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for formatted amount
expenseSchema.virtual('formattedAmount').get(function() {
  const options = {
    style: 'currency',
    currencyDisplay: 'symbol'
  };
  
  if (this.currency === 'PKR') {
    return new Intl.NumberFormat('ur-PK', {
      ...options,
      currency: 'PKR'
    }).format(this.amount);
  } else if (this.currency === 'GBP') {
    return new Intl.NumberFormat('en-GB', {
      ...options,
      currency: 'GBP'
    }).format(this.amount);
  }
  
  // Default fallback
  return new Intl.NumberFormat('ur-PK', {
    ...options,
    currency: 'PKR'
  }).format(this.amount);
});


// Virtual for type display
expenseSchema.virtual('typeDisplay').get(function() {
  return this.type === 'actual' ? 'Actual Expense' : 'Forecasted Expense';
});

// Compound indexes for common queries
expenseSchema.index({ category: 1, type: 1 });

// Pre-save middleware
expenseSchema.pre('save', function(next) {
  
  // Set nextDueDate for recurring expenses
  if (this.isRecurring && this.recurringFrequency && this.date) {
    const nextDate = new Date(this.date);
    switch (this.recurringFrequency) {
      case 'weekly':
        nextDate.setDate(nextDate.getDate() + 7);
        break;
      case 'monthly':
        nextDate.setMonth(nextDate.getMonth() + 1);
        break;
      case 'quarterly':
        nextDate.setMonth(nextDate.getMonth() + 3);
        break;
      case 'yearly':
        nextDate.setFullYear(nextDate.getFullYear() + 1);
        break;
    }
    this.nextDueDate = nextDate;
  }
  
  next();
});

// Static method to get expenses by category
expenseSchema.statics.getByCategory = function(category) {
  return this.find({ category }).populate('createdBy', 'firstName lastName email');
};

// Static method to get expenses by type
expenseSchema.statics.getByType = function(type) {
  return this.find({ type }).populate('createdBy', 'firstName lastName email');
};


// Static method to get total amount by category
expenseSchema.statics.getTotalByCategory = function(category, startDate, endDate) {
  const match = { category };
  if (startDate && endDate) {
    match.date = { $gte: startDate, $lte: endDate };
  }
  
  return this.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: '$amount' } } }
  ]);
};

// Static method to get expenses summary
expenseSchema.statics.getSummary = function(startDate, endDate) {
  const match = {};
  if (startDate && endDate) {
    match.date = { $gte: startDate, $lte: endDate };
  }
  
  return this.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          category: '$category',
          type: '$type'
        },
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' }
      }
    },
    {
      $group: {
        _id: '$_id.category',
        types: {
          $push: {
            type: '$_id.type',
            count: '$count',
            totalAmount: '$totalAmount'
          }
        }
      }
    }
  ]);
};

// Consolidated indexes for better query performance
expenseSchema.index({ createdBy: 1, status: 1, date: -1 });  // For user dashboard
expenseSchema.index({ status: 1, date: 1 });                // For admin views
expenseSchema.index({ category: 1, date: -1 });             // For category-based reports
expenseSchema.index({ type: 1, date: -1 });                 // For type-based filtering
expenseSchema.index({ 'branch._id': 1, date: -1 });         // For branch-specific reports

// Text index for search functionality
expenseSchema.index({
  title: 'text',
  description: 'text',
  'branch.name': 'text'
}, {
  weights: {
    title: 3,
    'branch.name': 2,
    description: 1
  },
  name: 'expense_search_index'
});

module.exports = mongoose.model('Expense', expenseSchema);
