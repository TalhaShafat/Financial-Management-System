import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  Card,
  CardContent,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress
} from '@mui/material';
import {
  Download as DownloadIcon,
  FilterList as FilterIcon
} from '@mui/icons-material';
import { useQuery } from 'react-query';
import { format } from 'date-fns';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
} from 'chart.js';
import { Line, Doughnut, Bar } from 'react-chartjs-2';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  ArcElement
);

const Reports = () => {
  const { user } = useAuth();
  const [filters, setFilters] = useState({
    period: '6months',
    category: '',
    type: '',
    branch: ''
  });

  const { data: dashboardData, isLoading: loadingDashboard } = useQuery(
    ['reports-dashboard', filters],
    async () => {
      const params = new URLSearchParams();
      if (filters.period) params.append('period', filters.period);
      if (filters.category) params.append('category', filters.category);
      if (filters.type) params.append('type', filters.type);
      if (filters.branch) params.append('branch', filters.branch);
      
      const response = await axios.get(`/api/reports/expenses?${params}`);
      return response.data;
    },
    {
      refetchOnWindowFocus: true,
      staleTime: 30000,
    }
  );

  const { data: expenseReport, isLoading: loadingExpenseReport } = useQuery(
    ['expense-report', filters],
    async () => {
      const params = new URLSearchParams();
      if (filters.period) params.append('period', filters.period);
      if (filters.category) params.append('category', filters.category);
      if (filters.type) params.append('type', filters.type);
      if (filters.branch) params.append('branch', filters.branch);
      
      const response = await axios.get(`/api/reports/expenses?${params}`);
      return response.data;
    }
  );

  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const handleExport = async (format) => {
    // Only allow CSV and JSON formats
    if (format !== 'csv' && format !== 'json') {
      return;
    }
    
    try {
      const params = new URLSearchParams();
      if (filters.period) params.append('period', filters.period);
      if (filters.category) params.append('category', filters.category);
      if (filters.type) params.append('type', filters.type);
      if (filters.branch) params.append('branch', filters.branch);
      params.append('format', format);
      
      const response = await axios.get(`/api/reports/export?${params}`, {
        responseType: 'blob'
      });
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `expense-report-${format}.${format}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      // Optionally show error to user, but do not log to console per user request
    }
  };

  const getPeriodLabel = (period) => {
    switch (period) {
      case '1month': return 'Last Month';
      case '3months': return 'Last 3 Months';
      case '6months': return 'Last 6 Months';
      case '1year': return 'Last Year';
      default: return 'All Time';
    }
  };

  if (loadingDashboard || loadingExpenseReport) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
      <Paper sx={{ p: 4, maxWidth: 500, width: '100%', textAlign: 'center' }}>
        <Typography variant="h4" component="h1" gutterBottom>
          Export Reports
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
          Download expense reports in your preferred format
        </Typography>
        <Box sx={{ display: 'flex', gap: 3, justifyContent: 'center' }}>
          {(user?.role === 'finance' || user?.role === 'executive') && (
            <>
              <Button
                variant="contained"
                size="large"
                startIcon={<DownloadIcon />}
                onClick={() => handleExport('csv')}
              >
                Export CSV
              </Button>
              <Button
                variant="contained"
                size="large"
                color="secondary"
                startIcon={<DownloadIcon />}
                onClick={() => handleExport('json')}
              >
                Export JSON
              </Button>
            </>
          )}
        </Box>
      </Paper>
    </Box>
  );
};

export default Reports;
