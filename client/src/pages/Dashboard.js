import React, { useState } from 'react';
import { useQuery } from 'react-query';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  Alert,
  Chip,
  Avatar,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Divider,
  Button
} from '@mui/material';
import {
  TrendingUp,
  TrendingDown,
  AccountBalance,
  Receipt,
  Schedule,
  CheckCircle,
  Warning,
  Person
} from '@mui/icons-material';
import { Line, Doughnut } from 'react-chartjs-2';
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

import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';

// Register Chart.js components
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

const Dashboard = () => {
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState('month');

  // Fetch dashboard data
  const { data: dashboardData, isLoading, error, refetch: refetchDashboard } = useQuery(
    ['dashboard'],
    async () => {
      const response = await axios.get(`/api/reports/dashboard?startDate=${getStartDate(dateRange)}`);
      return response.data.data;
    },
    {
      refetchInterval: 120000, // Increased from 45s to 120s for dashboard data
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      refetchOnMount: true,
      staleTime: 60000, // Increased from 15s to 60s
      cacheTime: 600000, // Increased from 5min to 10min
      retry: 2,
      retryDelay: 1000
    }
  );

  // Fetch recent expenses
  const { data: recentExpensesData, refetch: refetchRecentExpenses } = useQuery(
    ['recent-expenses', user?.id],
    async () => {
      const response = await axios.get('/api/expenses?limit=5&sort=createdAt');
      return response.data.data || [];
    },
    {
      refetchInterval: 180000, // Increased from 30s to 180s for recent expenses
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      staleTime: 120000, // Increased from 20s to 120s
      cacheTime: 600000, // Increased from 5min to 10min
      retry: 2,
      retryDelay: 1000
    }
  );


  const getStartDate = (range) => {
    const now = new Date();
    switch (range) {
      case 'week':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      case 'month':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
      case 'quarter':
        return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
      default:
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    }
  };

  const formatCurrency = (amount, currency = 'PKR') => {
    const options = {
      style: 'currency',
      currencyDisplay: 'symbol'
    };
    
    if (currency === 'PKR') {
      return new Intl.NumberFormat('ur-PK', {
        ...options,
        currency: 'PKR'
      }).format(amount);
    } else if (currency === 'GBP') {
      return new Intl.NumberFormat('en-GB', {
        ...options,
        currency: 'GBP'
      }).format(amount);
    }
    
    // Default fallback
    return new Intl.NumberFormat('ur-PK', {
      ...options,
      currency: 'PKR'
    }).format(amount);
  };


  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        Failed to load dashboard data. Please try again.
      </Alert>
    );
  }

  const summary = dashboardData?.summary || {};
  const categoryBreakdown = dashboardData?.categoryBreakdown || [];
  const monthlyTrend = dashboardData?.monthlyTrend || [];
  const recentExpenses = recentExpensesData || [];

  // Chart data for monthly trend
  const lineChartData = {
    labels: monthlyTrend.map(item => `${item._id.year}-${item._id.month}`),
    datasets: [
      {
        label: 'Actual Expenses',
        data: monthlyTrend.map(item => item.actualAmount),
        borderColor: 'rgb(75, 192, 192)',
        backgroundColor: 'rgba(75, 192, 192, 0.5)',
        tension: 0.1
      },
      {
        label: 'Forecasted Expenses',
        data: monthlyTrend.map(item => item.forecastAmount),
        borderColor: 'rgb(255, 99, 132)',
        backgroundColor: 'rgba(255, 99, 132, 0.5)',
        tension: 0.1
      }
    ]
  };

  // Chart data for category breakdown
  const doughnutChartData = {
    labels: categoryBreakdown.map(item => item._id),
    datasets: [
      {
        data: categoryBreakdown.map(item => item.totalAmount),
        backgroundColor: [
          '#FF6384',
          '#36A2EB',
          '#FFCE56',
          '#4BC0C0',
          '#9966FF'
        ],
        borderWidth: 2
      }
    ]
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Financial Dashboard
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Welcome back, {user?.firstName}! Here's your real-time financial overview and recent activities.
      </Typography>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography color="text.secondary" gutterBottom>
                    Total Expenses
                  </Typography>
                  <Typography variant="h4" sx={{ wordBreak: 'break-word', fontSize: { xs: '1.5rem', sm: '2rem' } }}>
                    Rs {(summary.totalAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: 'primary.main' }}>
                  <AccountBalance />
                </Avatar>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography color="text.secondary" gutterBottom>
                    Actual Expenses
                  </Typography>
                  <Typography variant="h4" color="success.main" sx={{ wordBreak: 'break-word', fontSize: { xs: '1.5rem', sm: '2rem' } }}>
                    Rs {(summary.actualAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: 'success.main' }}>
                  <TrendingUp />
                </Avatar>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography color="text.secondary" gutterBottom>
                    Forecasted
                  </Typography>
                  <Typography variant="h4" color="warning.main" sx={{ wordBreak: 'break-word', fontSize: { xs: '1.5rem', sm: '2rem' } }}>
                    Rs {(summary.forecastAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Typography>
                </Box>
                <Avatar sx={{ bgcolor: 'warning.main' }}>
                  <TrendingDown />
                </Avatar>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Charts and Lists */}
      <Grid container spacing={3}>
        {/* Monthly Trend Chart */}
        <Grid item xs={12} lg={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Monthly Expense Trend
              </Typography>
              <Box sx={{ height: 300 }}>
                <Line
                  data={lineChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'top',
                      },
                    },
                    scales: {
                      y: {
                        beginAtZero: true,
                        ticks: {
                          callback: function(value) {
                            return formatCurrency(value);
                          }
                        }
                      }
                    }
                  }}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Category Breakdown */}
        <Grid item xs={12} lg={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Expenses by Category
              </Typography>
              <Box sx={{ height: 300 }}>
                <Doughnut
                  data={doughnutChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'bottom',
                      },
                    }
                  }}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Recent Expenses */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Recent Expenses
              </Typography>
              <List>
                {recentExpenses.map((expense, index) => (
                  <React.Fragment key={expense._id}>
                    <ListItem>
                      <ListItemAvatar>
                        <Avatar>
                          <Receipt />
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primary={expense.title}
                        secondary={`${formatCurrency(expense.amount)} • ${expense.category}`}
                      />
                      <Chip
                        label={expense.type}
                        size="small"
                        color={expense.type === 'actual' ? 'success' : 'warning'}
                      />
                    </ListItem>
                    {index < recentExpenses.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
              </List>
            </CardContent>
          </Card>
        </Grid>

      </Grid>
    </Box>
  );
};

export default Dashboard;


