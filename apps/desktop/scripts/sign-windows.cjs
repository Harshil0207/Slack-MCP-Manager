const { execFileSync } = require('node:child_process');
const path = require('node:path');

// Electron Builder calls this hook before embedding the app and NSIS uninstaller,
// and again for each completed download. Pass paths as arguments to preserve spaces.
exports.sign = ({ path: file }) => {
  execFileSync('pwsh', [
    '-NoProfile', '-NonInteractive', '-File',
    path.join(__dirname, 'sign-windows.ps1'), '-Path', file,
  ], { stdio: 'inherit' });
};
