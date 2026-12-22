// Metro (the bundler) settings on top of Expo's defaults.
//
// three.js: its CommonJS entry (build/three.cjs, what a plain `require('three')` gets) calls Node's
// `process.emitWarning` as soon as it loads. That function doesn't exist on iPhone or Android, so the
// load throws and the app crashes (build 14 crashed on open). Point every `three` import at the
// ES-module build instead, which is the same library without that call.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const threeModule = path.resolve(__dirname, 'node_modules/three/build/three.module.js');
const upstream = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: threeModule };
  return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
