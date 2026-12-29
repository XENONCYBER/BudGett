const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

module.exports = config => withAndroidManifest(config, config => {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
  application.profileable = [{ $: { "android:shell": "true" } }];
  return config;
});
