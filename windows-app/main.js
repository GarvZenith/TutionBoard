const { app, BrowserWindow, ipcMain, session, desktopCapturer } = require('electron');
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

const CLOUD_SERVER_URL = 'https://server-production-deed11e6.up.railway.app';

let mainWindow = null;
let hostedServer = null;
let hostedInfo = null;
let localUiBridge = null;
let localUiBridgePort = null;

function resolveServerDir() {
  const bundled = path.join(__dirname, 'bundled-server');
  if (fs.existsSync(path.join(bundled, 'server.js'))) {
    return bundled;
  }
  return path.join(__dirname, '..', 'server');
}

function resolveServerModule() {
  return require(path.join(resolveServerDir(), 'server.js'));
}

function resolveInkModule() {
  return require(path.join(resolveServerDir(), 'ink', 'inkBridge.js'));
}

async function ensureLocalUiBridge() {
  if (localUiBridge && localUiBridgePort) return localUiBridgePort;
  const uiApp = express();
  uiApp.use(express.static(path.join(resolveServerDir(), 'public')));
  localUiBridge = http.createServer(uiApp);
  await new Promise((resolve) => {
    localUiBridge.listen(0, '127.0.0.1', () => {
      localUiBridgePort = localUiBridge.address().port;
      resolve();
    });
  });
  return localUiBridgePort;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'TutionBoard — Live Classroom (Windows)',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(CLOUD_SERVER_URL);

  mainWindow.webContents.on('did-fail-load', async () => {
    try {
      const bridgePort = await ensureLocalUiBridge();
      await mainWindow.loadURL(`http://127.0.0.1:${bridgePort}/index.html?server=${encodeURIComponent(CLOUD_SERVER_URL)}`);
    } catch {
      // ignore
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = [
      'media',
      'audioCapture',
      'videoCapture',
      'display-capture',
      'clipboard-read',
      'clipboard-sanitized-write',
    ];
    callback(allowed.includes(permission));
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
      if (sources.length > 0) {
        callback({ video: sources[0] });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  try {
    const { shutdownInkWorker } = resolveInkModule();
    shutdownInkWorker();
  } catch {
    // ignore
  }
  if (hostedServer) {
    try {
      await hostedServer.stop();
    } catch {
      // ignore
    }
  }
  if (localUiBridge) {
    try {
      localUiBridge.close();
    } catch {
      // ignore
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('server:start-local', async (event, port = 3000) => {
  if (hostedServer && hostedInfo) {
    return { ok: true, ...hostedInfo };
  }
  const { createClassroomServer } = resolveServerModule();
  hostedServer = createClassroomServer({ port });
  hostedInfo = await hostedServer.start();
  return { ok: true, ...hostedInfo };
});

ipcMain.handle('server:get-lan-info', async () => {
  const { getLanAddresses } = resolveServerModule();
  return {
    running: Boolean(hostedServer),
    port: hostedInfo ? hostedInfo.port : 3000,
    addresses: getLanAddresses(),
  };
});

ipcMain.handle('ink:recognize', async (event, payload = {}) => {
  try {
    const { recognizeStrokesWindows } = resolveInkModule();
    const { strokes, lang, aspect } = payload;
    return await recognizeStrokesWindows(strokes, lang || 'en-US', Number(aspect) || 1.6);
  } catch {
    return '';
  }
});

ipcMain.handle('app:open-classroom', async (event, targetUrl) => {
  if (!mainWindow) return;
  const clean = String(targetUrl || '').trim().replace(/\/$/, '');
  if (clean.startsWith('http://localhost') || clean.startsWith('http://127.0.0.1') || clean.startsWith('https://')) {
    await mainWindow.loadURL(clean);
    return;
  }
  // Serve UI on 127.0.0.1 so WebRTC mic/cam stays in a secure context even for LAN http:// servers
  const bridgePort = await ensureLocalUiBridge();
  await mainWindow.loadURL(`http://127.0.0.1:${bridgePort}/index.html?server=${encodeURIComponent(clean)}`);
});
