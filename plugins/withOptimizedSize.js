const { withAppBuildGradle, withGradleProperties } = require('@expo/config-plugins');

const withOptimizedSize = (config) => {
  // 1. Target arm64-v8a in gradle.properties (cuts out x86, x86_64 emulator and 32-bit native libraries)
  config = withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => item.type !== 'property' || item.key !== 'reactNativeArchitectures'
    );
    config.modResults.push({
      type: 'property',
      key: 'reactNativeArchitectures',
      value: 'arm64-v8a',
    });
    return config;
  });

  // 2. Add ndk abiFilters in android/app/build.gradle
  config = withAppBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes("abiFilters 'arm64-v8a'")) {
      config.modResults.contents = config.modResults.contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {\n        ndk {\n            abiFilters 'arm64-v8a'\n        }`
      );
    }
    return config;
  });

  return config;
};

module.exports = withOptimizedSize;
