#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('Setting up Financial Management System...\n');

// Check Node.js and npm versions
try {
  const nodeVersion = execSync('node --version', { encoding: 'utf8' }).trim();
  const npmVersion = execSync('npm --version', { encoding: 'utf8' }).trim();
  console.log(`✅ Node.js version: ${nodeVersion}`);
  console.log(`✅ npm version: ${npmVersion}\n`);
} catch (error) {
  console.error('❌ Error checking Node.js/npm versions:', error.message);
  process.exit(1);
}

// Install backend dependencies
console.log('Installing backend dependencies...');
try {
  execSync('npm install', { stdio: 'inherit' });
  console.log('✅ Backend dependencies installed successfully\n');
} catch (error) {
  console.error('❌ Error installing backend dependencies:', error.message);
  process.exit(1);
}

// Install frontend dependencies
console.log('Installing frontend dependencies...');
try {
  execSync('cd client && npm install', { stdio: 'inherit' });
  console.log('✅ Frontend dependencies installed successfully\n');
} catch (error) {
  console.error('❌ Error installing frontend dependencies:', error.message);
  process.exit(1);
}

// Create .env file if it doesn't exist
const envPath = path.join(__dirname, '.env');
if (!fs.existsSync(envPath)) {
  console.log('Creating .env file...');
  const envContent = `# Server Configuration
PORT=5000
NODE_ENV=development

# Database Configuration
MONGODB_URI=mongodb://localhost:27017/financial-management

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRE=24h

# File Upload Configuration
MAX_FILE_SIZE=5242880
UPLOAD_PATH=uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# CORS Configuration
CORS_ORIGIN=http://localhost:3000

# Development Settings
LOG_LEVEL=debug
ENABLE_LOGGING=true
`;
  
  fs.writeFileSync(envPath, envContent);
  console.log('✅ .env file created successfully\n');
} else {
  console.log('✅ .env file already exists\n');
}

// Create uploads directory
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  console.log('Creating uploads directory...');
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log('✅ Uploads directory created successfully\n');
} else {
  console.log('✅ Uploads directory already exists\n');
}

// Create initial admin user
console.log('Creating initial admin user...');
try {
  execSync('node server/scripts/createAdmin.js', { stdio: 'inherit' });
  console.log('✅ Admin user created successfully\n');
} catch (error) {
  console.error('❌ Error creating admin user:', error.message);
  console.log('⚠️  You can create admin manually later using: node server/scripts/createAdmin.js\n');
}

console.log('Setup completed successfully!\n');
console.log('Next steps:');
console.log('1. Make sure MongoDB is running on your system');
console.log('2. Update the .env file with your configuration if needed');
console.log('3. Run "npm run dev" to start the development server');
console.log('4. Access the application at http://localhost:3000');
console.log('\n📋 Admin Login Credentials:');
console.log('👑 Admin: admin@financialmanagement.com / admin123');
console.log('\n📝 Workflow:');
console.log('1. Login as admin to access the system');
console.log('2. Use "User Management" to add Finance and Executive users');
console.log('3. Send credentials to users personally');
console.log('4. Users can then login with their assigned credentials');
console.log('\nFor more information, see the README.md file');