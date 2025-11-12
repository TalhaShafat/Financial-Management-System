const mongoose = require('mongoose');
require('dotenv').config();

// Import the User model
const User = require('../models/User');

const fixUserBranch = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/financial-management');
    console.log('📦 Connected to MongoDB');

    // Find users without branch field or with null/undefined branch
    const usersWithoutBranch = await User.find({
      $or: [
        { branch: { $exists: false } },
        { branch: null },
        { branch: undefined }
      ]
    });

    console.log(`Found ${usersWithoutBranch.length} users without branch field`);

    // Update each user to have a default branch
    for (const user of usersWithoutBranch) {
      user.branch = 'UK'; // Set default branch
      await user.save();
      console.log(`✅ Updated user: ${user.email} with branch: UK`);
    }

    // Also ensure admin user exists with proper branch
    const adminUser = await User.findOne({ email: 'admin@financialmanagement.com' });
    if (adminUser && !adminUser.branch) {
      adminUser.branch = 'UK';
      await adminUser.save();
      console.log('✅ Updated admin user with branch field');
    }

    console.log('\n🎉 All users updated successfully!');

  } catch (error) {
    console.error('❌ Error fixing user branch:', error);
  } finally {
    await mongoose.disconnect();
    console.log('📦 Disconnected from MongoDB');
  }
};

// Run the script
fixUserBranch();
