import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  Chip,
  Button,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  TextField,
  IconButton,
  Card,
  CardContent,
  Link,
  CircularProgress
} from '@mui/material';
import {
  Edit as EditIcon,
  ArrowBack as ArrowBackIcon,
  AttachFile as AttachFileIcon,
  Download as DownloadIcon
} from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { format } from 'date-fns';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

// Helper function to safely format dates
const safeFormatDate = (dateValue, formatString) => {
  if (!dateValue) return 'N/A';
  try {
    const date = new Date(dateValue);
    if (isNaN(date.getTime())) return 'N/A';
    return format(date, formatString);
  } catch (error) {
    return 'N/A';
  }
};

const ExpenseDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [newComment, setNewComment] = useState('');

  const { data: expense, isLoading, refetch: refetchExpense } = useQuery(
    ['expense', id],
    async () => {
      const response = await axios.get(`/api/expenses/${id}`);
      return response.data.data; // return actual expense object
    },
    {
      refetchInterval: 60000, // Reduced from 30s to 60s
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      staleTime: 30000, // Increased from 10s to 30s
      cacheTime: 600000, // Increased from 5min to 10min
      retry: 2,
      retryDelay: 1000
    }
  );

  const { data: commentsData } = useQuery(
    ['comments', id],
    async () => {
      const response = await axios.get(`/api/comments/expense/${id}`);
      return response.data.data; // return array of comments
    },
    {
      refetchInterval: 120000, // Increased from 60s to 120s for comments
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      staleTime: 60000, // 1 minute stale time for comments
      cacheTime: 600000, // 10 minutes cache time
      retry: 2,
      retryDelay: 1000
    }
  );
  
  // Ensure comments is always an array
  const comments = Array.isArray(commentsData) ? commentsData : [];
  


  const addCommentMutation = useMutation(
    async ({ content, expense }) => {
      const response = await axios.post('/api/comments', {
        content,
        expense, // Changed from expenseId to expense to match server expectation
      });
      return response.data.data;
    },
    {
      onMutate: async (newComment) => {
        // Cancel any outgoing refetches
        await queryClient.cancelQueries(['comments', id]);
        
        // Snapshot the previous value
        const previousComments = queryClient.getQueryData(['comments', id]) || [];
        
        // Optimistically update to the new value
        queryClient.setQueryData(['comments', id], (old) => [...(old || []), {
          ...newComment,
          _id: Date.now().toString(), // Temporary ID
          user: { name: user.name },
          createdAt: new Date().toISOString(),
          isOptimistic: true
        }]);
        
        return { previousComments };
      },
      onError: (err, newComment, context) => {
        // Rollback on error
        queryClient.setQueryData(['comments', id], context.previousComments);
      },
      onSettled: () => {
        // Always refetch after error or success
        queryClient.invalidateQueries(['comments', id]);
      },
      onSuccess: () => {
        setNewComment('');
        // Invalidate both comments and expense to update comment count
        queryClient.invalidateQueries(['expense', id]);
      }
    }
  );


  const handleAddComment = async () => {
    if (!newComment.trim()) return;
    
    try {
      await addCommentMutation.mutateAsync({
        content: newComment.trim(),
        expense: id  // Changed from expenseId to expense
      });
    } catch (error) {
      console.error('Error adding comment:', error);
      const errorMessage = error.response?.data?.message || 'Failed to add comment';
      toast.error(errorMessage);
    }
  };



  const getTypeColor = (type) => {
    return type === 'actual' ? 'primary' : 'secondary';
  };

  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <Typography>Loading expense details...</Typography>
      </Box>
    );
  }

  if (!expense) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Expense not found</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/expenses')}
        >
          Back to Expenses
        </Button>
        <Box sx={{ display: 'flex', gap: 2 }}>
          {user?.permissions?.canEditExpenses && (
            <Button
              variant="contained"
              startIcon={<EditIcon />}
              onClick={() => navigate(`/expenses/${id}/edit`)}
            >
              Edit Expense
            </Button>
          )}
          {user?.role === 'finance' && (
            <Button
              variant="contained"
              color="error"
              onClick={() => {
                if (window.confirm('Are you sure you want to delete this expense?')) {
                  axios.delete(`/api/expenses/${id}`)
                      .then(() => {
                      toast.success('Expense deleted successfully');
                      queryClient.invalidateQueries(['expenses']);
                      queryClient.invalidateQueries(['dashboard']);
                      queryClient.invalidateQueries(['reports-dashboard']);
                      queryClient.invalidateQueries(['recent-expenses']);
                      navigate('/expenses');
                    })
                    .catch(error => {
                      toast.error(error.response?.data?.message || 'Failed to delete expense');
                    });
                  }
                }}
              >
                Delete
              </Button>
          )}
        </Box>
      </Box>

      {/* Simplified view - only description and comments */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Expense Description
        </Typography>
        <Typography variant="body1">
          {expense?.description || 'No description provided'}
        </Typography>
      </Paper>

      {/* Comments Section */}
      <Paper sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>
            {user?.role === 'executive' || user?.role === 'admin' ? 'Add Comments' : 'Comments'}
          </Typography>

          {/* Only executives and admins can add comments */}
          {(user?.role === 'executive' || user?.role === 'admin') && (
            <Box sx={{ mb: 3 }}>
              <TextField
                fullWidth
                multiline
                rows={3}
                placeholder="Add a comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                sx={{ mb: 2 }}
              />
              <Button
                variant="contained"
                onClick={handleAddComment}
                disabled={addCommentMutation.isLoading || !newComment.trim()}
              >
                {addCommentMutation.isLoading ? (
                  <CircularProgress size={20} />
                ) : (
                  'Add Comment'
                )}
              </Button>
            </Box>
          )}

          <Box>
            {comments.length === 0 ? (
              <Typography color="text.secondary">
                No comments yet.
              </Typography>
            ) : (
              comments.map((comment) => (
                <Box
                  key={comment._id}
                  sx={{
                    p: 2,
                    mb: 2,
                    bgcolor: 'grey.50',
                    borderRadius: 1,
                    borderLeft: '4px solid',
                    borderLeftColor: 'primary.main'
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                    <Typography variant="subtitle2" fontWeight="bold">
                      {comment.author?.firstName} {comment.author?.lastName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {safeFormatDate(comment.createdAt, 'MMM dd, yyyy HH:mm')}
                    </Typography>
                  </Box>
                  <Typography variant="body2">
                    {comment.content}
                  </Typography>
                </Box>
              ))
            )}
          </Box>
        </Paper>
    </Box>
  );
};

export default ExpenseDetail;







