const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('glb');

// three 0.187 loads `require('three')` through build/three.cjs, which first calls
// process.emitWarning: that is a Node.js API missing on React Native, so the
// release APK crashed on the first 3D screen. three.cjs only re-exports the ES
// module, so every platform loads the ES module directly.
const THREE_MODULE = path.join(
  __dirname,
  'node_modules',
  'three',
  'build',
  'three.module.js',
);
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') {
    return { type: 'sourceFile', filePath: THREE_MODULE };
  }
  return resolveRequest
    ? resolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
