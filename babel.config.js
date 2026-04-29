module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    'react-native-reanimated/plugin', 
    'react-native-worklets-core/plugin',// 👈 required for VisionCamera
  ],
    plugins: [
    // This plugin is REQUIRED for react-native-vision-camera v3/v4
    ['react-native-worklets-core/plugin'],
  ],
};
