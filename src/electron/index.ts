import { app, BrowserWindow } from 'electron';
import path from 'path';
import { httpServer } from '../server';
import { autoUpdater } from 'electron-updater';

const PORT = 8765;
let mainWindow: BrowserWindow | null = null;

// Start the local server
function startServer() {
  httpServer.listen(PORT, () => {
    console.log(`Local server started on http://localhost:${PORT}`);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Auto-updater configuration
autoUpdater.checkForUpdatesAndNotify();
autoUpdater.on('update-available', () => {
  console.log('Update available');
});
autoUpdater.on('update-downloaded', () => {
  console.log('Update downloaded, will restart');
  autoUpdater.quitAndInstall();
});

app.whenReady().then(() => {
  startServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  // Cleanup server if needed
  if (httpServer) {
    httpServer.close();
  }
});
