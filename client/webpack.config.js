const path = require('path');

module.exports = {
  // Use the webpack configuration from react-scripts
  // This file is used to override specific settings
  devServer: {
    // Replace deprecated options with new ones
    setupMiddlewares: (middlewares, devServer) => {
      // You can add your custom middlewares here
      return middlewares;
    },
    // Other dev server options
    hot: true,
    client: {
      overlay: true,
    },
  },
};