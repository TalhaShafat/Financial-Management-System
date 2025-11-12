import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  IconButton,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Tooltip,
  Alert,
  CircularProgress
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Lock as LockIcon,
  LockOpen as LockOpenIcon
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

const createValidationSchema = (isEditing) => {
  return yup.object().shape({
    firstName: yup.string().required('First name is required'),
    lastName: yup.string().required('Last name is required'),
    email: yup.string().email('Invalid email').required('Email is required'),
    password: isEditing 
      ? yup.string().min(6, 'Password must be at least 6 characters').optional().transform(value => value === "" ? undefined : value)
      : yup.string().min(6, 'Password must be at least 6 characters').required('Password is required'),
    role: yup.string().required('Role is required'),
    department: yup.string().required('Department is required'),
    branch: yup.string().oneOf(['UK', 'Pakistan'], 'Branch must be UK or Pakistan').required('Branch is required'),
    isActive: yup.boolean()
  });
};

const UserManagement = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [openDialog, setOpenDialog] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [openPasswordDialog, setOpenPasswordDialog] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const { data: users = [], isLoading, error } = useQuery(
    'users',
    async () => {
      const response = await axios.get('/api/users');
      return response.data.data || [];
    },
    {
      retry: 3,
      refetchOnWindowFocus: false
    }
  );

  const { control, handleSubmit, formState: { errors }, reset, setValue } = useForm({
    resolver: yupResolver(createValidationSchema(!!editingUser)),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      role: 'finance',
      department: '',
      branch: 'UK',
      isActive: true
    }
  });

  // Update form when editingUser changes
  useEffect(() => {
    if (editingUser) {
      // Reset form with user data
      reset({
        firstName: editingUser.firstName,
        lastName: editingUser.lastName,
        email: editingUser.email,
        password: '',
        role: editingUser.role,
        department: editingUser.department,
        branch: editingUser.branch || 'UK',
        isActive: editingUser.isActive
      }, {
        context: { isEditing: true }
      });
    } else {
      // Reset form with default values
      reset({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        role: 'finance',
        department: '',
        branch: 'UK',
        isActive: true
      }, {
        context: { isEditing: false }
      });
    }
  }, [editingUser, reset]);

  const createUserMutation = useMutation(
    async (data) => {
      const response = await axios.post('/api/users', data);
      return response.data;
    },
    {
      onSuccess: () => {
        toast.success('User created successfully');
        queryClient.invalidateQueries('users');
        handleCloseDialog();
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to create user');
      }
    }
  );

  const updateUserMutation = useMutation(
    async ({ id, data }) => {
      const response = await axios.put(`/api/users/${id}`, data);
      return response.data;
    },
    {
      onSuccess: () => {
        toast.success('User updated successfully');
        queryClient.invalidateQueries('users');
        handleCloseDialog();
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to update user');
      }
    }
  );

  const deleteUserMutation = useMutation(
    async (userId) => {
      const response = await axios.delete(`/api/users/${userId}`);
      return response.data;
    },
    {
      onSuccess: () => {
        toast.success('User deleted successfully');
        queryClient.invalidateQueries('users');
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to delete user');
      }
    }
  );

  const toggleStatusMutation = useMutation(
    async ({ userId, isActive }) => {
      const response = await axios.patch(`/api/users/${userId}/status`, { isActive });
      return response.data;
    },
    {
      onSuccess: () => {
        toast.success('User status updated successfully');
        queryClient.invalidateQueries('users');
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to update user status');
      }
    }
  );

  const resetPasswordMutation = useMutation(
    async (userId) => {
      const response = await axios.post(`/api/users/${userId}/reset-password`);
      return response.data;
    },
    {
      onSuccess: (data) => {
        setNewPassword(data.data.newPassword);
        toast.success('Password reset successfully');
        queryClient.invalidateQueries('users');
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to reset password');
      }
    }
  );

  const handleOpenDialog = (user = null) => {
    setEditingUser(user);
    if (user) {
      setValue('firstName', user.firstName);
      setValue('lastName', user.lastName);
      setValue('email', user.email);
      setValue('role', user.role);
      setValue('department', user.department || '');
      setValue('branch', user.branch || 'UK');
      setValue('isActive', user.isActive);
      // Set context for validation
      reset({}, { keepValues: true, context: { isEditing: true } });
    } else {
      reset({}, { context: { isEditing: false } });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingUser(null);
    reset();
  };

  const onSubmit = (data) => {
    if (editingUser) {
      // Remove password field when editing (unless it's provided)
      const { password, ...updateData } = data;
      // Only include password if it's provided and not empty
      if (password) {
        updateData.password = password;
      }
      updateUserMutation.mutate({ id: editingUser._id, data: updateData });
    } else {
      // For new users, password is required
      createUserMutation.mutate(data);
    }
  };

  const handleDeleteUser = (userId) => {
    if (window.confirm('Are you sure you want to delete this user?')) {
      deleteUserMutation.mutate(userId);
    }
  };

  const handleToggleStatus = (userId) => {
    const user = users.find(u => u._id === userId);
    if (user) {
      toggleStatusMutation.mutate({ userId, isActive: !user.isActive });
    }
  };

  const handleResetPassword = (userId) => {
    setSelectedUserId(userId);
    setNewPassword('');
    setOpenPasswordDialog(true);
  };

  const confirmResetPassword = () => {
    resetPasswordMutation.mutate(selectedUserId);
  };

  const getRoleDisplayName = (role) => {
    switch (role) {
      case 'admin': return 'Administrator';
      case 'finance': return 'Finance Department';
      case 'executive': return 'Executive';
      default: return role;
    }
  };

  const getRoleColor = (role) => {
    switch (role) {
      case 'admin': return 'error';
      case 'executive': return 'warning';
      case 'finance': return 'primary';
      default: return 'default';
    }
  };

  if (!user?.permissions?.canManageUsers) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          You don't have permission to access user management.
        </Alert>
      </Box>
    );
  }

  if (isLoading) {
    return (
      <Box sx={{ p: 3, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          Failed to load users: {error.message}
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          User Management
        </Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add User
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Department</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Last Login</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {Array.isArray(users) && users.map((userItem) => (
              <TableRow key={userItem._id}>
                <TableCell>
                  {userItem.firstName} {userItem.lastName}
                </TableCell>
                <TableCell>{userItem.email}</TableCell>
                <TableCell>
                  <Chip
                    label={getRoleDisplayName(userItem.role)}
                    color={getRoleColor(userItem.role)}
                    size="small"
                  />
                </TableCell>
                <TableCell>{userItem.department || '-'}</TableCell>
                <TableCell>
                  <Chip
                    label={userItem.isActive ? 'Active' : 'Inactive'}
                    color={userItem.isActive ? 'success' : 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  {userItem.lastLogin
                    ? new Date(userItem.lastLogin).toLocaleDateString()
                    : 'Never'
                  }
                </TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Tooltip title="Edit User">
                      <IconButton
                        size="small"
                        onClick={() => handleOpenDialog(userItem)}
                      >
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Reset Password">
                      <IconButton
                        size="small"
                        onClick={() => handleResetPassword(userItem._id)}
                      >
                        <LockIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={userItem.isActive ? 'Deactivate' : 'Activate'}>
                      <IconButton
                        size="small"
                        onClick={() => handleToggleStatus(userItem._id)}
                      >
                        {userItem.isActive ? <LockIcon /> : <LockOpenIcon />}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete User">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDeleteUser(userItem._id)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Add/Edit User Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingUser ? 'Edit User' : 'Add New User'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <Controller
              name="firstName"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label="First Name"
                  margin="normal"
                  error={!!errors.firstName}
                  helperText={errors.firstName?.message}
                />
              )}
            />
            <Controller
              name="lastName"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label="Last Name"
                  margin="normal"
                  error={!!errors.lastName}
                  helperText={errors.lastName?.message}
                />
              )}
            />
            <Controller
              name="email"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label="Email"
                  margin="normal"
                  error={!!errors.email}
                  helperText={errors.email?.message}
                />
              )}
            />
            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label={editingUser ? "Change Password" : "Password"}
                  margin="normal"
                  type="password"
                  error={!!errors.password}
                  helperText={errors.password?.message || (editingUser ? "Enter new password or leave blank to keep existing password" : "Password is required")}
                />
              )}
            />
            <Controller
              name="role"
              control={control}
              render={({ field }) => (
                <FormControl fullWidth margin="normal">
                  <InputLabel>Role</InputLabel>
                  <Select {...field} label="Role">
                    <MenuItem value="finance">Finance Department</MenuItem>
                    <MenuItem value="executive">Executive</MenuItem>
                    <MenuItem value="admin">Administrator</MenuItem>
                  </Select>
                </FormControl>
              )}
            />
            <Controller
              name="department"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  fullWidth
                  label="Department"
                  margin="normal"
                  error={!!errors.department}
                  helperText={errors.department?.message}
                />
              )}
            />
            <Controller
              name="branch"
              control={control}
              render={({ field }) => (
                <FormControl fullWidth margin="normal">
                  <InputLabel>Branch</InputLabel>
                  <Select {...field} label="Branch">
                    <MenuItem value="UK">UK</MenuItem>
                    <MenuItem value="Pakistan">Pakistan</MenuItem>
                  </Select>
                </FormControl>
              )}
            />
            <Controller
              name="isActive"
              control={control}
              render={({ field }) => (
                <FormControlLabel
                  control={
                    <Switch
                      checked={field.value}
                      onChange={field.onChange}
                    />
                  }
                  label="Active"
                  sx={{ mt: 2 }}
                />
              )}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSubmit(onSubmit)}
            variant="contained"
            disabled={createUserMutation.isLoading || updateUserMutation.isLoading}
          >
            {editingUser ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={openPasswordDialog} onClose={() => setOpenPasswordDialog(false)}>
        <DialogTitle>Reset Password</DialogTitle>
        <DialogContent>
          {newPassword ? (
            <Typography>
              Password reset successful! New password: <strong>{newPassword}</strong>
            </Typography>
          ) : (
            <Typography>
              Are you sure you want to reset the password for this user? A new password will be generated.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenPasswordDialog(false)}>
            {newPassword ? 'Close' : 'Cancel'}
          </Button>
          {!newPassword && (
            <Button
              onClick={confirmResetPassword}
              variant="contained"
              color="warning"
              disabled={resetPasswordMutation.isLoading}
            >
              Reset Password
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default UserManagement;
