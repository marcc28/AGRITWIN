// Transform the ESM geometry library for Jest's CommonJS runtime.
module.exports = require('babel-jest').createTransformer({
  babelrc: false,
  configFile: false,
  plugins: [
    '@babel/plugin-transform-class-static-block',
    '@babel/plugin-transform-modules-commonjs',
  ],
});
