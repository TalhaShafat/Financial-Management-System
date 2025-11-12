const mongoose = require('mongoose');
const User = require('./server/models/User');
const Expense = require('./server/models/Expense');
require('dotenv').config();

async function testDashboard() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/financial-management');
    console.log('Connected to MongoDB');
    
    // Find a finance user
    const financeUser = await User.findOne({ role: 'finance' });
    if (!financeUser) {
      console.log('No finance user found');
      await mongoose.disconnect();
      return;
    }
    
    console.log('Testing with finance user:', financeUser.email);
    
    // Test the filter with proper ObjectId
    const filter = { createdBy: new mongoose.Types.ObjectId(financeUser._id) };
    console.log('Filter:', filter);
    
    const expenses = await Expense.find(filter);
    console.log('Expenses found:', expenses.length);
    
    if (expenses.length > 0) {
      console.log('Sample expense amounts:', expenses.map(e => e.amount));
      
      // Test aggregation
      const summary = await Expense.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$amount' },
            actualAmount: { $sum: { $cond: [{ $eq: ['$type', 'actual'] }, '$amount', 0] } },
            forecastAmount: { $sum: { $cond: [{ $eq: ['$type', 'forecast'] }, '$amount', 0] } }
          }
        }
      ]);
      
      console.log('Aggregation result:', summary);
    }
    
    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

testDashboard();
