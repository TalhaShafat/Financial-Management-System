import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Card,
  CardContent,
  Grid,
  Divider,
  Stepper,
  Step,
  StepLabel
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  Person as PersonIcon,
  AccountBalance as FinanceIcon,
  Business as ExecutiveIcon,
  Security as SecurityIcon,
  Work as WorkIcon
} from '@mui/icons-material';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

const schema = yup.object().shape({
  email: yup.string().email('Please enter a valid email').required('Email is required'),
  password: yup.string().required('Password is required')
});

const LoginPage = () => {
  const { login, error, loading, clearError } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedRole, setSelectedRole] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm({
    resolver: yupResolver(schema)
  });

  const onSubmit = async (data) => {
    // Get the selected role ID from either the category or role
    const selectedRoleId = selectedRole?.id || selectedCategory?.id;
  const result = await login(data.email, data.password, selectedRoleId);
    if (result.success) {
      // navigate based on role
      const role = result.user.role;
      if (role === 'admin') navigate('/users');
      else navigate('/dashboard');
    } else {
      // stay on the page and show error (error is provided by context)
      // Ensure previous errors are cleared on next attempt
      setTimeout(() => clearError(), 5000);
    }
  };

  const categories = [
    {
      id: 'admin',
      title: 'System Administrator',
      icon: <SecurityIcon sx={{ fontSize: 40 }} />,
      description: 'Manage users and system access',
      color: 'error.main',
      credentials: { email: 'admin@financialmanagement.com', password: 'admin123' }
    },
    {
      id: 'finance',
      title: 'Finance Professional',
      icon: <WorkIcon sx={{ fontSize: 40 }} />,
      description: 'Financial data management and reporting',
      color: 'primary.main',
      roles: [
        {
          id: 'finance',
          title: 'Finance Department',
          icon: <FinanceIcon />,
          description: 'Enter and manage expenses, view reports',
          credentials: { note: 'Contact your administrator for credentials' }
        },
        {
          id: 'executive',
          title: 'Executive',
          icon: <ExecutiveIcon />,
          description: 'Review expenses, add comments, approve/reject',
          credentials: { note: 'Contact your administrator for credentials' }
        }
      ]
    }
  ];

  const handleCategorySelect = (category) => {
    setSelectedCategory(category);
    setSelectedRole(null);
  };

  const handleRoleSelect = (role) => {
    setSelectedRole(role);
  };

  const handleBackToCategories = () => {
    setSelectedCategory(null);
    setSelectedRole(null);
  };

  const handleBackToRoles = () => {
    setSelectedRole(null);
  };

  const getCredentials = () => {
    if (selectedCategory?.id === 'admin') {
      return selectedCategory.credentials;
    }
    return selectedRole?.credentials;
  };

  const renderCategorySelection = () => (
    <Box>
      <Typography variant="h5" component="h2" gutterBottom textAlign="center" fontWeight="bold">
        Choose Your Professional Category
      </Typography>
      <Typography variant="body1" color="textSecondary" textAlign="center" sx={{ mb: 4 }}>
        Select your role category to proceed with login
      </Typography>
      
      <Grid container spacing={3}>
        {categories.map((category) => (
          <Grid item xs={12} md={6} key={category.id}>
            <Card 
              variant="outlined" 
              sx={{ 
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                  borderColor: category.color
                }
              }}
              onClick={() => handleCategorySelect(category)}
            >
              <CardContent sx={{ textAlign: 'center', p: 3 }}>
                <Box sx={{ color: category.color, mb: 2 }}>
                  {category.icon}
                </Box>
                <Typography variant="h6" component="h3" gutterBottom fontWeight="bold">
                  {category.title}
                </Typography>
                <Typography variant="body2" color="textSecondary">
                  {category.description}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );

  const renderRoleSelection = () => (
    <Box>
      <Typography variant="h5" component="h2" gutterBottom textAlign="center" fontWeight="bold">
        Select Your Role
      </Typography>
      <Typography variant="body1" color="textSecondary" textAlign="center" sx={{ mb: 4 }}>
        Choose your specific role within {selectedCategory.title}
      </Typography>
      
      <Grid container spacing={3}>
        {selectedCategory.roles.map((role) => (
          <Grid item xs={12} md={6} key={role.id}>
            <Card 
              variant="outlined" 
              sx={{ 
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                  borderColor: 'primary.main'
                }
              }}
              onClick={() => handleRoleSelect(role)}
            >
              <CardContent sx={{ textAlign: 'center', p: 3 }}>
                <Box sx={{ color: 'primary.main', mb: 2 }}>
                  {role.icon}
                </Box>
                <Typography variant="h6" component="h3" gutterBottom fontWeight="bold">
                  {role.title}
                </Typography>
                <Typography variant="body2" color="textSecondary">
                  {role.description}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
      
      <Box sx={{ mt: 3, textAlign: 'center' }}>
        <Button 
          variant="outlined" 
          onClick={handleBackToCategories}
          sx={{ mt: 2 }}
        >
          ← Back to Categories
        </Button>
      </Box>
    </Box>
  );

  const renderLoginForm = () => {
    const credentials = getCredentials();
    const isAdmin = selectedCategory?.id === 'admin';
    
    return (
      <Box>
        <Typography variant="h5" component="h2" gutterBottom textAlign="center" fontWeight="bold">
          Login as {selectedRole?.title || selectedCategory?.title}
        </Typography>
        <Typography variant="body1" color="textSecondary" textAlign="center" sx={{ mb: 4 }}>
          Enter your credentials to access the system
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)}>
          <TextField
            {...register('email')}
            fullWidth
            label="Email Address"
            variant="outlined"
            margin="normal"
            error={!!errors.email}
            helperText={errors.email?.message}
            defaultValue={credentials?.email || ''}
            InputProps={{
              startAdornment: <PersonIcon sx={{ mr: 1, color: 'text.secondary' }} />
            }}
          />

          <TextField
            {...register('password')}
            fullWidth
            label="Password"
            type={showPassword ? 'text' : 'password'}
            variant="outlined"
            margin="normal"
            error={!!errors.password}
            helperText={errors.password?.message}
            defaultValue={credentials?.password || ''}
            InputProps={{
              startAdornment: <PersonIcon sx={{ mr: 1, color: 'text.secondary' }} />,
              endAdornment: (
                <Button
                  onClick={() => setShowPassword(!showPassword)}
                  sx={{ minWidth: 'auto', p: 1 }}
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </Button>
              )
            }}
          />

          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={loading}
            sx={{ mt: 3, mb: 2, py: 1.5 }}
          >
            {loading ? <CircularProgress size={24} /> : 'Sign In'}
          </Button>
        </form>

        {credentials?.note && (
          <Alert severity="info" sx={{ mt: 2 }}>
            <Typography variant="body2">
              {credentials.note}
            </Typography>
          </Alert>
        )}

        <Box sx={{ mt: 3, textAlign: 'center' }}>
          {!isAdmin && (
            <Button 
              variant="outlined" 
              onClick={handleBackToRoles}
              sx={{ mr: 2 }}
            >
              ← Back to Roles
            </Button>
          )}
          <Button 
            variant="outlined" 
            onClick={handleBackToCategories}
          >
            ← Back to Categories
          </Button>
        </Box>
      </Box>
    );
  };

  const getCurrentStep = () => {
    if (!selectedCategory) return 0;
    if (!selectedRole && selectedCategory.id === 'finance') return 1;
    return 2;
  };

  const steps = ['Choose Category', 'Select Role', 'Login'];
  const isAdmin = selectedCategory?.id === 'admin';

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        p: 2
      }}
    >
      <Paper
        elevation={8}
        sx={{
          p: 4,
          maxWidth: 600,
          width: '100%',
          borderRadius: 2
        }}
      >
        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Typography variant="h4" component="h1" gutterBottom fontWeight="bold">
            Financial Management
          </Typography>
          <Typography variant="h6" color="textSecondary" gutterBottom>
            Financial Management System
          </Typography>
          <Typography variant="body2" color="textSecondary">
            Professional Access Portal
          </Typography>
        </Box>

        {/* Stepper for multi-step process - only show for finance professionals */}
        {selectedCategory && !isAdmin && (
          <Box sx={{ mb: 4 }}>
            <Stepper activeStep={getCurrentStep()} alternativeLabel>
              {steps.map((label) => (
                <Step key={label}>
                  <StepLabel>{label}</StepLabel>
                </Step>
              ))}
            </Stepper>
          </Box>
        )}

        <Divider sx={{ mb: 4 }} />

        {/* Dynamic content based on step */}
        {!selectedCategory && renderCategorySelection()}
        {selectedCategory && !selectedRole && selectedCategory.id === 'finance' && renderRoleSelection()}
        {selectedRole && renderLoginForm()}
        {selectedCategory && selectedCategory.id === 'admin' && renderLoginForm()}

        <Typography variant="body2" color="textSecondary" sx={{ mt: 3, textAlign: 'center' }}>
          Forgot your password? Contact your administrator.
        </Typography>
        
        {/* Copyright inside the white container */}
        <Typography variant="body2" color="textSecondary" sx={{ mt: 2, textAlign: 'center' }}>
          © 2024 Financial Management System. All rights reserved.
        </Typography>
      </Paper>
    </Box>
  );
};

export default LoginPage;
