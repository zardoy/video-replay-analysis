import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const isElectron = typeof process.versions.electron !== 'undefined';

let dbDir: string;
if (isElectron) {
  try {
    // Dynamic import for Electron (only available in Electron context)
    const { app } = require('electron');
    dbDir = path.join(app.getPath('userData'), 'replay-data');
  } catch (error) {
    // Fallback if electron is not available
    dbDir = path.join(process.cwd(), 'data');
  }
} else {
  dbDir = path.join(process.cwd(), 'data');
}

// Ensure data directory exists
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'replays.db');
const videosDir = path.join(dbDir, 'videos');

// Ensure videos directory exists
if (!fs.existsSync(videosDir)) {
  fs.mkdirSync(videosDir, { recursive: true });
}

export const db = new Database(dbPath);

// Initialize database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS replays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    video_path TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    replay_id INTEGER NOT NULL,
    timestamp REAL NOT NULL,
    data TEXT NOT NULL,
    labels TEXT NOT NULL,
    FOREIGN KEY (replay_id) REFERENCES replays(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS external_servers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    connected BOOLEAN DEFAULT 0,
    last_connected DATETIME
  );
`);

export { dbPath, videosDir, dbDir };
