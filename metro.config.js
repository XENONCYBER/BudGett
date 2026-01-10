const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Optimize for smaller bundle size
config.transformer = {
  ...config.transformer,
  minifierPath: 'metro-minify-terser',
  minifierConfig: {
    // Terser options for maximum compression
    compress: {
      drop_console: true, // Remove console.log statements in production
      drop_debugger: true,
      pure_funcs: ['console.log', 'console.info', 'console.debug', 'console.warn'],
    },
    mangle: {
      toplevel: true,
    },
    output: {
      comments: false, // Remove comments
    },
  },
};

// Exclude unnecessary files from bundle
config.resolver = {
  ...config.resolver,
  // Exclude test files and stories
  blockList: [
    /.*\/__tests__\/.*/,
    /.*\.test\.[jt]sx?$/,
    /.*\.spec\.[jt]sx?$/,
    /.*\.stories\.[jt]sx?$/,
  ],
};

module.exports = config;
