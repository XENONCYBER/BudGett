module.exports = ({ config }) => {
  if (process.env.BUDGETT_ANDROID_ARM64 !== '1') return config;

  return {
    ...config,
    plugins: config.plugins.map((plugin) => {
      if (!Array.isArray(plugin) || plugin[0] !== 'expo-build-properties') return plugin;
      const [name, options] = plugin;
      return [name, { ...options, android: { ...options.android, buildArchs: ['arm64-v8a'] } }];
    }),
  };
};
