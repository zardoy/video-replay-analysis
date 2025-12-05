const pkg = require('./package.json');

module.exports = {
  appId: 'com.vitaly.video-replay-analysis',
  productName: pkg.productName,
  directories: {
    output: 'release',
  },
  files: [
    'dist/**/*',
    'package.json',
    'node_modules/**/*',
  ],
  extraMetadata: {
    main: './dist/main.js',
  },
  win: {
    target: ['nsis'],
    icon: 'assets/icon.ico',
  },
  mac: {
    target: ['dmg'],
    icon: 'assets/icon.icns',
    category: 'public.app-category.video',
  },
  linux: {
    target: ['AppImage'],
    icon: 'assets/icon.png',
    category: 'Video',
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
  },
  publish: {
    provider: 'github',
    owner: 'your-username',
    repo: 'video-replay-analysis',
  },
};

