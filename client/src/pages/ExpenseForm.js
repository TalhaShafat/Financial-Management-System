import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Grid,
  Chip,
  Alert,
  CircularProgress,
  FormHelperText
} from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useDropzone } from 'react-dropzone';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

const schema = yup.object().shape({
  title: yup.string().required('Title is required'),
  description: yup.string().required('Description is required'),
  amount: yup.number().positive('Amount must be positive').required('Amount is required'),
  currency: yup.string().required('Currency is required').oneOf(['PKR', 'GBP'], 'Currency must be PKR or GBP'),
  category: yup.string().required('Category is required'),
  type: yup.string().required('Type is required'),
  branch: yup.string().required('Branch is required'),
  date: yup.date().required('Date is required'),
  vendor: yup.string().optional(),
  paymentMethod: yup.string().optional(),
  tags: yup.array().of(yup.string()).optional()
});

const ExpenseForm = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [uploadedFiles, setUploadedFiles] = useState([]);

  const isEditing = Boolean(id);

  const { data: expense, isLoading: loadingExpense } = useQuery(
    ['expense', id],
    async () => {
      const response = await axios.get(`/api/expenses/${id}`);
      return response.data;
    },
    { enabled: isEditing }
  );

  const { control, handleSubmit, formState: { errors }, reset, setValue } = useForm({
    resolver: yupResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      amount: '',
      currency: 'PKR',
      category: '',
      type: 'actual',
      branch: 'UK',
      date: new Date(),
      vendor: '',
      paymentMethod: 'other',
      tags: []
    }
  });

  // Set form values when editing
  React.useEffect(() => {
    if (expense && isEditing) {
      setValue('title', expense.title);
      setValue('description', expense.description);
      setValue('amount', expense.amount);
      setValue('currency', expense.currency || 'PKR');
      setValue('category', expense.category);
      setValue('type', expense.type);
      setValue('branch', expense.branch || 'UK');
      setValue('date', new Date(expense.date));
      setValue('vendor', expense.vendor || '');
      setValue('paymentMethod', expense.paymentMethod || '');
      setValue('tags', expense.tags || []);
    }
  }, [expense, isEditing, setValue]);

  const createMutation = useMutation(
    async (data) => {
      const formData = new FormData();
      Object.keys(data).forEach(key => {
        if (key === 'date') {
          // Date is already in ISO string format from onSubmit
          formData.append(key, data[key]);
        } else if (key === 'tags') {
          formData.append(key, JSON.stringify(data[key]));
        } else {
          formData.append(key, data[key]);
        }
      });
      
      // Add only the first file if any files are uploaded
      if (uploadedFiles.length > 0) {
        formData.append('attachments', uploadedFiles[0]);
      }

      const response = await axios.post('/api/expenses', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return response.data;
    },
    {
      onSuccess: () => {
        toast.success('Expense created successfully');
  // Invalidate relevant queries and navigate to list
  queryClient.invalidateQueries(['expenses']);
  queryClient.invalidateQueries(['recent-expenses']);
  queryClient.invalidateQueries(['dashboard']);
  navigate('/expenses');
      },
      onError: (error) => {
        const errorMessage = error.response?.data?.message || 
                           error.response?.data?.errors?.[0]?.msg || 
                           'Failed to create expense';
        toast.error(errorMessage);
      }
    }
  );

  const updateMutation = useMutation(
    async (data) => {
      const formData = new FormData();
      Object.keys(data).forEach(key => {
        if (key === 'date') {
          // Date is already in ISO string format from onSubmit
          formData.append(key, data[key]);
        } else if (key === 'tags') {
          formData.append(key, JSON.stringify(data[key]));
        } else {
          formData.append(key, data[key]);
        }
      });
      
      // Add only the first file if any files are uploaded
      if (uploadedFiles.length > 0) {
        formData.append('attachments', uploadedFiles[0]);
      }

      const response = await axios.put(`/api/expenses/${id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return response.data;
    },
    {
      onSuccess: () => {
        toast.success('Expense updated successfully');
        queryClient.invalidateQueries(['expenses']);
        queryClient.invalidateQueries(['expense', id]);
        queryClient.invalidateQueries(['dashboard']);
        navigate('/expenses');
      },
      onError: (error) => {
        toast.error(error.response?.data?.message || 'Failed to update expense');
      }
    }
  );

  const onSubmit = (data) => {
    // Ensure date is properly formatted
    const formData = {
      ...data,
      date: data.date instanceof Date ? data.date.toISOString() : data.date
    };
    
    if (isEditing) {
      updateMutation.mutate(formData);
    } else {
      createMutation.mutate(formData);
    }
  };

  const { getRootProps, getInputProps } = useDropzone({
    onDrop: (acceptedFiles) => {
      setUploadedFiles(prev => [...prev, ...acceptedFiles]);
    }
  });

  if (loadingExpense) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Paper sx={{ p: 3 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          {isEditing ? 'Edit Expense' : 'Add New Expense'}
        </Typography>

        <form onSubmit={handleSubmit(onSubmit)}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Controller
                name="title"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Title"
                    fullWidth
                    error={!!errors.title}
                    helperText={errors.title?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <Controller
                name="amount"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Amount"
                    type="number"
                    fullWidth
                    error={!!errors.amount}
                    helperText={errors.amount?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <Controller
                name="currency"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth error={!!errors.currency}>
                    <InputLabel>Currency</InputLabel>
                    <Select {...field} label="Currency">
                      <MenuItem value="PKR">PKR (₨)</MenuItem>
                      <MenuItem value="GBP">GBP (£)</MenuItem>
                    </Select>
                    {errors.currency && (
                      <FormHelperText>{errors.currency.message}</FormHelperText>
                    )}
                  </FormControl>
                )}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <Controller
                name="category"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth error={!!errors.category}>
                    <InputLabel>Category</InputLabel>
                    <Select {...field} label="Category">
                      <MenuItem value="Food & Refreshments">Food & Refreshments</MenuItem>
                      <MenuItem value="Furniture & Fixtures">Furniture & Fixtures</MenuItem>
                      <MenuItem value="Supplies & Equipment">Supplies & Equipment</MenuItem>
                      <MenuItem value="Utilities & Rent">Utilities & Rent</MenuItem>
                      <MenuItem value="Staff Expenses">Staff Expenses</MenuItem>
                      <MenuItem value="Other">Other</MenuItem>
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth error={!!errors.type}>
                    <InputLabel>Type</InputLabel>
                    <Select {...field} label="Type">
                      <MenuItem value="actual">Actual</MenuItem>
                      <MenuItem value="forecast">Forecast</MenuItem>
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <Controller
                name="branch"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth error={!!errors.branch}>
                    <InputLabel>Branch</InputLabel>
                    <Select {...field} label="Branch">
                      <MenuItem value="UK">UK</MenuItem>
                      <MenuItem value="Pakistan">Pakistan</MenuItem>
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <LocalizationProvider dateAdapter={AdapterDateFns}>
                <Controller
                  name="date"
                  control={control}
                  render={({ field }) => (
                    <DatePicker
                      {...field}
                      label="Date"
                      renderInput={(params) => (
                        <TextField {...params} fullWidth error={!!errors.date} helperText={errors.date?.message} />
                      )}
                    />
                  )}
                />
              </LocalizationProvider>
            </Grid>

                         <Grid item xs={12} md={6}>
               <Controller
                 name="vendor"
                 control={control}
                 render={({ field }) => (
                   <TextField
                     {...field}
                     label="Vendor"
                     fullWidth
                   />
                 )}
               />
             </Grid>

             <Grid item xs={12} md={6}>
               <Controller
                 name="paymentMethod"
                 control={control}
                 render={({ field }) => (
                   <FormControl fullWidth>
                     <InputLabel>Payment Method</InputLabel>
                     <Select {...field} label="Payment Method">
                       <MenuItem value="cash">Cash</MenuItem>
                       <MenuItem value="card">Card</MenuItem>
                       <MenuItem value="bank_transfer">Bank Transfer</MenuItem>
                       <MenuItem value="cheque">Cheque</MenuItem>
                       <MenuItem value="other">Other</MenuItem>
                     </Select>
                   </FormControl>
                 )}
               />
             </Grid>

            <Grid item xs={12}>
              <Controller
                name="description"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Description"
                    multiline
                    rows={4}
                    fullWidth
                    error={!!errors.description}
                    helperText={errors.description?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12}>
              <Box>
                <Typography variant="h6" gutterBottom>
                  Attachments
                </Typography>
                <Box
                  {...getRootProps()}
                  sx={{
                    border: '2px dashed #ccc',
                    borderRadius: 2,
                    p: 3,
                    textAlign: 'center',
                    cursor: 'pointer',
                    '&:hover': { borderColor: 'primary.main' }
                  }}
                >
                  <input {...getInputProps()} />
                  <Typography>Drag & drop files here, or click to select files</Typography>
                </Box>
                {uploadedFiles.length > 0 && (
                  <Box sx={{ mt: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Selected Files:
                    </Typography>
                    {uploadedFiles.map((file, index) => (
                      <Chip
                        key={index}
                        label={file.name}
                        onDelete={() => setUploadedFiles(prev => prev.filter((_, i) => i !== index))}
                        sx={{ mr: 1, mb: 1 }}
                      />
                    ))}
                  </Box>
                )}
              </Box>
            </Grid>

            <Grid item xs={12}>
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                <Button
                  variant="outlined"
                  onClick={() => navigate('/expenses')}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  disabled={createMutation.isLoading || updateMutation.isLoading}
                >
                  {createMutation.isLoading || updateMutation.isLoading ? (
                    <CircularProgress size={20} />
                  ) : (
                    isEditing ? 'Update Expense' : 'Create Expense'
                  )}
                </Button>
              </Box>
            </Grid>
          </Grid>
        </form>
      </Paper>
    </Box>
  );
};

export default ExpenseForm;


