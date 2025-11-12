const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import the User model
const User = require('../models/User');

const createInitialUsers = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/financial-management');
    console.log('📦 Connected to MongoDB');

    // Check if admin already exists
    const existingAdmin = await User.findOne({ email: 'admin@financialmanagement.com' });
    if (existingAdmin) {
      console.log('⚠️  Admin user already exists');
      return;
    }

    // Create admin user
    const adminUser = new User({
      firstName: 'System',
      lastName: 'Administrator',
      email: 'admin@financialmanagement.com',
      password: 'admin123',
      role: 'admin',
      department: 'IT',
      branch: 'UK',
      isActive: true
    });

    await adminUser.save();
    console.log('✅ Admin user created successfully');

    console.log('\n🎉 Admin user created successfully!');
    console.log('\n📋 Login Credentials:');
    console.log('👑 Admin: admin@financialmanagement.com / admin123');
    console.log('\n📝 Instructions:');
    console.log('1. Login as admin to access the system');
    console.log('2. Use "User Management" to add Finance and Executive users');
    console.log('3. Send credentials to users personally');
    console.log('4. Users can then login with their assigned credentials');

  } catch (error) {
    console.error('❌ Error creating admin user:', error);
  } finally {
    await mongoose.disconnect();
    console.log('📦 Disconnected from MongoDB');
  }
};

// Run the script
createInitialUsers();
