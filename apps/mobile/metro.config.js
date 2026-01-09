const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// In this monorepo, Expo's default config adds other apps (web/api) to watchFolders.
// That can cause Metro to crawl unrelated node_modules and fail on broken symlinks.
// Keep Metro focused on the mobile app + hoisted dependencies.
config.watchFolders = [path.join(workspaceRoot, 'node_modules')];
config.resolver.nodeModulesPaths = [
  path.join(projectRoot, 'node_modules'),
  path.join(workspaceRoot, 'node_modules'),
];
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
