const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/financial-management', {
      maxPoolSize: 15,        // Reduced from 20 to 15
      minPoolSize: 3,         // Reduced from 5 to 3
      maxIdleTimeMS: 60000,   // Increased from 30s to 60s
      serverSelectionTimeoutMS: 3000, // Reduced from 5s to 3s
      socketTimeoutMS: 30000,  // Reduced from 45s to 30s
      connectTimeoutMS: 10000, // Added explicit connection timeout
    });

    console.log(`📦 MongoDB Connected: ${conn.connection.host}`);
    
    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('MongoDB disconnected');
    });

    // Graceful shutdown
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      console.log('MongoDB connection closed through app termination');
      process.exit(0);
    });

  } catch (error) {
    console.error('Database connection failed:', error);
    process.exit(1);
  }
};

module.exports = connectDB;
