// Metro in an npm-workspaces monorepo (https://docs.expo.dev/guides/monorepos/).
// Watch the whole repo so `@bokstavsjakt/*` workspace packages (TypeScript sources) resolve, and
// look modules up in the app's and the root's node_modules.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
