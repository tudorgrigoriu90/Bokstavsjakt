// Expo reads this after app.json (whose values arrive as `config`). The only addition is the web
// base path: the Pages workflow builds the browser version for
// https://tudorgrigoriu90.github.io/Bokstavsjakt/play/ with EXPO_WEB_BASE_URL=/Bokstavsjakt/play.
// Native builds and local `npm run web` leave it unset and are unchanged.
module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_WEB_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
