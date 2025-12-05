import { contextBridge } from 'electron';

// Expose API to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  getServerPort: () => 8765,
  platform: process.platform,
});

export {};

