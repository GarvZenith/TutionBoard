const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function copyDirSync(src, dest, skipNames = new Set(), ignoreBusy = false) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath, skipNames, ignoreBusy);
    } else {
      try {
        fs.copyFileSync(srcPath, destPath);
      } catch (err) {
        if (ignoreBusy && err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
          continue;
        }
        throw err;
      }
    }
  }
}

function findElectronZip(cacheDir) {
  if (!fs.existsSync(cacheDir)) return null;
  for (const entry of fs.readdirSync(cacheDir, { withFileTypes: true })) {
    const full = path.join(cacheDir, entry.name);
    if (entry.isDirectory()) {
      const found = findElectronZip(full);
      if (found) return found;
    } else if (entry.name.endsWith('.zip') && entry.name.includes('electron-')) {
      return full;
    }
  }
  return null;
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  const distDir = path.join(rootDir, 'dist', 'TutionBoard-win32-x64');
  const bundledServer = path.join(rootDir, 'bundled-server');

  if (fs.existsSync(bundledServer)) {
    fs.rmSync(bundledServer, { recursive: true, force: true });
  }
  copyDirSync(path.resolve(rootDir, '..', 'server'), bundledServer, new Set(['node_modules']));

  const newExe = path.join(distDir, 'TutionBoard.exe');
  let runtimeReady = false;

  if (fs.existsSync(newExe)) {
    try {
      fs.rmSync(distDir, { recursive: true, force: true });
    } catch (err) {
      if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
        console.log('TutionBoard.exe is currently open; updating resources/app in place...');
        runtimeReady = true;
      } else {
        throw err;
      }
    }
  }

  if (!runtimeReady) {
    const cacheDir = 'E:\\.build-cache\\electron';
    const zipPath = findElectronZip(cacheDir);
    if (!zipPath) {
      throw new Error(`Electron zip not found under ${cacheDir}. Run npm install first.`);
    }
    fs.mkdirSync(distDir, { recursive: true });
    console.log('Extracting Electron runtime...');
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${distDir.replace(/'/g, "''")}' -Force`,
      ],
      { stdio: 'inherit' }
    );
    const oldExe = path.join(distDir, 'electron.exe');
    if (fs.existsSync(oldExe)) {
      fs.renameSync(oldExe, newExe);
    }
  }

  const appDest = path.join(distDir, 'resources', 'app');
  fs.mkdirSync(appDest, { recursive: true });

  for (const file of ['package.json', 'main.js', 'preload.js', 'launcher.html']) {
    fs.copyFileSync(path.join(rootDir, file), path.join(appDest, file));
  }
  copyDirSync(bundledServer, path.join(appDest, 'bundled-server'), new Set(), runtimeReady);

  const devOnly = new Set(['electron', '@electron', '.bin', 'electron-winstaller', 'extract-zip', 'sumchecker', 'got']);
  copyDirSync(path.join(rootDir, 'node_modules'), path.join(appDest, 'node_modules'), devOnly, runtimeReady);

  console.log('Windows build updated at:', newExe);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
