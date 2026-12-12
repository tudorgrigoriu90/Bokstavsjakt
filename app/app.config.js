// Expo reads this after app.json (whose values arrive as `config`). Two additions, both from env:
// * EXPO_WEB_BASE_URL: the web base path. The Pages workflow builds the browser version for
//   https://kubi.nytta-ai.se/play/ with EXPO_WEB_BASE_URL=/play (own domain, BJ-445).
// * GOOGLE_SERVICES_FILE: the Firebase config (google-services.json) Android needs for push tokens
//   (BJ-458, OQ-84). The release workflow writes it from the GOOGLE_SERVICES_JSON secret; it is
//   never committed (public repo).
// Local `npm run web` and builds without them are unchanged.
module.exports = ({ config }) => {
  let out = config;
  const baseUrl = process.env.EXPO_WEB_BASE_URL;
  if (baseUrl) out = { ...out, experiments: { ...out.experiments, baseUrl } };
  const googleServicesFile = process.env.GOOGLE_SERVICES_FILE;
  if (googleServicesFile) out = { ...out, android: { ...out.android, googleServicesFile } };
  return out;
};
