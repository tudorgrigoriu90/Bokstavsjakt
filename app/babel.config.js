// Babel is used by Metro and by jest-expo. `babel-preset-expo` ships with the Expo SDK.
module.exports = function (api) {
  api.cache(true);
  return { presets: ['babel-preset-expo'] };
};
