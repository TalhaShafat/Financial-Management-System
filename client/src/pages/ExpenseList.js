import React, { useState } from 'react';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  IconButton,
  Tooltip,
  Fab
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Visibility as ViewIcon,
  FilterList as FilterIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useQuery } from 'react-query';
import { format } from 'date-fns';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';

const ExpenseList = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [filters, setFilters] = useState({
    category: '',
    type: '',
    search: ''
  });

  const { data: expensesResponse, isLoading, error } = useQuery(
    ['expenses', filters],
    async () => {
      const params = new URLSearchParams();
      if (filters.category) params.append('category', filters.category);
      if (filters.type) params.append('type', filters.type);
      if (filters.search) params.append('search', filters.search);
      
      const response = await axios.get(`/api/expenses?${params}`);
      return response.data;
    },
    {
      refetchOnWindowFocus: true,
      staleTime: 15000,
    }
  );

  // Extract expenses array from response
  const expenses = expensesResponse?.data || [];

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };


  const getTypeColor = (type) => {
    return type === 'actual' ? 'primary' : 'secondary';
  };

  if (isLoading) return <Typography>Loading expenses...</Typography>;
  if (error) return <Typography color="error">Error loading expenses</Typography>;

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Expenses
        </Typography>
        {user?.permissions?.canCreateExpenses && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => navigate('/expenses/new')}
          >
            Add Expense
          </Button>
        )}
      </Box>

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            label="Search"
            size="small"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            sx={{ minWidth: 200 }}
          />
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Category</InputLabel>
            <Select
              value={filters.category}
              label="Category"
              onChange={(e) => handleFilterChange('category', e.target.value)}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="Food & Refreshments">Food & Refreshments</MenuItem>
              <MenuItem value="Furniture & Fixtures">Furniture & Fixtures</MenuItem>
              <MenuItem value="Supplies & Equipment">Supplies & Equipment</MenuItem>
              <MenuItem value="Utilities & Rent">Utilities & Rent</MenuItem>
              <MenuItem value="Staff Expenses">Staff Expenses</MenuItem>
              <MenuItem value="Other">Other</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={filters.type}
              label="Type"
              onChange={(e) => handleFilterChange('type', e.target.value)}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="actual">Actual</MenuItem>
              <MenuItem value="forecast">Forecast</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Paper>

      {/* Expenses Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Title</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Date</TableCell>
              <TableCell>Created By</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {expenses?.map((expense) => (
              <TableRow key={expense._id}>
                <TableCell>{expense.title}</TableCell>
                <TableCell>
                  <Chip label={expense.category} size="small" />
                </TableCell>
                <TableCell>
                  <Typography variant="body2" fontWeight="bold">
                    Rs. {expense.amount.toFixed(2)}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Chip
                    label={expense.type}
                    color={getTypeColor(expense.type)}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  {expense.date ? format(new Date(expense.date), 'MMM dd, yyyy') : 'N/A'}
                </TableCell>
                <TableCell>{expense.createdBy?.firstName} {expense.createdBy?.lastName}</TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Tooltip title={user?.role === 'executive' ? "Add Comments" : "View Comments"}>
                      <IconButton
                        size="small"
                        onClick={() => navigate(`/expenses/${expense._id}`)}
                      >
                        <ViewIcon />
                      </IconButton>
                    </Tooltip>
                    {user?.permissions?.canEditExpenses && (
                      <Tooltip title="Edit">
                        <IconButton
                          size="small"
                          onClick={() => navigate(`/expenses/${expense._id}/edit`)}
                        >
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default ExpenseList;


