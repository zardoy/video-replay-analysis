// Wrapper to load TypeScript config
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs',
  },
});

module.exports = require('./webpack.main.config.ts').mainConfig;

