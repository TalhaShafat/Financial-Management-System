# Financial Management System

A comprehensive financial management application built with the MERN stack (MongoDB, Express.js, React, Node.js) that helps organizations track and manage expenses with role-based access control.

## Features

- **User Authentication**: Secure login with JWT
- **Role-Based Access**: Three user roles - Admin, Manager, Executive
- **Expense Management**: Create, view, update, and delete expenses
- **Comment System**: Add comments to expenses for collaboration
- **File Uploads**: Attach receipts to expenses
- **Dashboard**: Overview of financial metrics
- **Reporting**: Generate and export financial reports

## Prerequisites

- Node.js (v14+)
- npm or yarn
- MongoDB (local or Atlas)

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd project
   ```

2. **Install dependencies**
   ```bash
   # Install server dependencies
   npm install
   
   # Install client dependencies
   cd client
   npm install
   cd ..
   ```

3. **Environment Setup**
   - Copy `.env.example` to `.env`
   - Update the environment variables in `.env`

4. **Start the application**
   ```bash
   # Development mode (runs both client and server with hot-reload)
   npm run dev
   
   # Production build
   npm run build
   npm start
   ```

## Environment Variables

Create a `.env` file in the root directory with the following variables:

```
# Server
NODE_ENV=development
PORT=5000

# Database
MONGODB_URI=mongodb://localhost:27017/financial-management

# JWT
JWT_SECRET=your_jwt_secret
JWT_EXPIRE=24h

# File Uploads
MAX_FILE_SIZE=5242880  # 5MB
UPLOAD_PATH=./uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000  # 15 minutes
RATE_LIMIT_MAX_REQUESTS=100
```

## Project Structure

```
project/
├── client/                 # React frontend
├── server/                 # Express backend
│   ├── config/            # Database configuration
│   ├── middleware/        # Custom middleware
│   ├── models/            # Mongoose models
│   └── routes/            # API routes
├── uploads/               # File uploads
├── .env                  # Environment variables
└── package.json          # Backend dependencies
```

## Available Scripts

- `npm run dev` - Start both client and server in development mode
- `npm run server` - Start the backend server
- `npm run client` - Start the React development server
- `npm run build` - Build the React app for production
- `npm start` - Start the production server

## Deployment

### DigitalOcean

1. **Create a Droplet**
   - Ubuntu 20.04
   - 2GB RAM (minimum)
   - Add your SSH key

2. **Connect to your Droplet**
   ```bash
   ssh root@your-droplet-ip
   ```

3. **Install Dependencies**
   ```bash
   sudo apt update && sudo apt upgrade -y
   sudo apt install -y nodejs npm nginx git
   ```

4. **Install MongoDB**
   ```bash
   sudo apt install -y mongodb
   sudo systemctl enable mongodb
   sudo systemctl start mongodb
   ```

5. **Clone and Setup**
   ```bash
   git clone <repository-url> /var/www/financial-management
   cd /var/www/financial-management
   npm install
   cd client
   npm install
   npm run build
   ```

6. **Configure Nginx**
   ```bash
   sudo nano /etc/nginx/sites-available/financial-management
   ```
   
   Add the following configuration:
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       
       location / {
           root /var/www/financial-management/client/build;
           try_files $uri /index.html;
       }
       
       location /api {
           proxy_pass http://localhost:5000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

7. **Enable the Site**
   ```bash
   sudo ln -s /etc/nginx/sites-available/financial-management /etc/nginx/sites-enabled
   sudo nginx -t
   sudo systemctl restart nginx
   ```

8. **Set Up PM2**
   ```bash
   sudo npm install -g pm2
   cd /var/www/financial-management
   pm2 start server/index.js --name "financial-management"
   pm2 save
   pm2 startup
   ```

## License

MIT

## Support

For support, please open an issue in the repository.
