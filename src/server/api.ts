import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { db, videosDir } from './db';
import { hashStringToColor, parseLabels, formatLabels } from './utils';
import { WebSocketServer } from 'ws';
import { Server } from 'http';
import bcrypt from 'bcryptjs';

const router = express.Router();

// Configure multer for video uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, videosDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB limit
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only video files are allowed.'));
    }
  },
});

// Get all replays
router.get('/api/replays', (req, res) => {
  try {
    const replays = db.prepare(`
      SELECT id, label, video_path, created_at,
        (SELECT COUNT(*) FROM events WHERE replay_id = replays.id) as event_count
      FROM replays
      ORDER BY created_at DESC
    `).all();

    const result = replays.map(replay => ({
      ...replay,
      labelColor: hashStringToColor(replay.label),
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching replays:', error);
    res.status(500).json({ error: 'Failed to fetch replays' });
  }
});

// Get single replay with events
router.get('/api/replays/:id', (req, res) => {
  try {
    const replay = db.prepare('SELECT * FROM replays WHERE id = ?').get(req.params.id);
    if (!replay) {
      return res.status(404).json({ error: 'Replay not found' });
    }

    const events = db.prepare(`
      SELECT id, timestamp, data, labels
      FROM events
      WHERE replay_id = ?
      ORDER BY timestamp ASC
    `).all(req.params.id);

    const result = {
      ...replay,
      labelColor: hashStringToColor(replay.label),
      events: events.map(event => ({
        ...event,
        labels: parseLabels(event.labels),
        primaryLabel: parseLabels(event.labels)[0] || null,
        labelColor: parseLabels(event.labels)[0]
          ? hashStringToColor(parseLabels(event.labels)[0])
          : '#666',
      })),
    };

    res.json(result);
  } catch (error) {
    console.error('Error fetching replay:', error);
    res.status(500).json({ error: 'Failed to fetch replay' });
  }
});

// Upload new replay (for recording or manual upload)
router.post('/api/replays', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No video file provided' });
    }

    const { label } = req.body;
    if (!label) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Label is required' });
    }

    const filename = path.basename(req.file.path);
    const relativePath = `videos/${filename}`;

    const result = db.prepare(`
      INSERT INTO replays (label, video_path)
      VALUES (?, ?)
    `).run(label, relativePath);

    res.json({
      id: result.lastInsertRowid,
      label,
      video_path: req.file.path,
      labelColor: hashStringToColor(label),
    });
  } catch (error) {
    console.error('Error creating replay:', error);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: 'Failed to create replay' });
  }
});

// Delete replay
  router.delete('/api/replays/:id', (req, res) => {
    try {
      const replay = db.prepare('SELECT video_path FROM replays WHERE id = ?').get(req.params.id);
      if (!replay) {
        return res.status(404).json({ error: 'Replay not found' });
      }

      // Delete video file (handle both relative and absolute paths)
      const videoPath = replay.video_path.startsWith('videos/')
        ? path.join(videosDir, path.basename(replay.video_path))
        : replay.video_path;

      if (fs.existsSync(videoPath)) {
        fs.unlinkSync(videoPath);
      }

    // Delete from database (cascade will delete events)
    db.prepare('DELETE FROM replays WHERE id = ?').run(req.params.id);

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting replay:', error);
    res.status(500).json({ error: 'Failed to delete replay' });
  }
});

// Get events for a replay with optional label filter
router.get('/api/replays/:id/events', (req, res) => {
  try {
    const { label } = req.query;
    let query = 'SELECT * FROM events WHERE replay_id = ?';
    const params: any[] = [req.params.id];

    if (label) {
      query += ' AND labels LIKE ?';
      params.push(`%"${label}"%`);
    }

    query += ' ORDER BY timestamp ASC';

    const events = db.prepare(query).all(...params);

    const result = events.map(event => ({
      ...event,
      labels: parseLabels(event.labels),
      primaryLabel: parseLabels(event.labels)[0] || null,
      labelColor: parseLabels(event.labels)[0]
        ? hashStringToColor(parseLabels(event.labels)[0])
        : '#666',
    }));

    res.json(result);
  } catch (error) {
    console.error('Error fetching events:', error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

// Create event (for recording via WebSocket or manual)
router.post('/api/replays/:id/events', (req, res) => {
  try {
    const { timestamp, data, labels } = req.body;

    if (typeof timestamp !== 'number' || !data || !labels) {
      return res.status(400).json({ error: 'Invalid event data' });
    }

    const labelsStr = Array.isArray(labels) ? formatLabels(labels) : labels;

    const result = db.prepare(`
      INSERT INTO events (replay_id, timestamp, data, labels)
      VALUES (?, ?, ?, ?)
    `).run(req.params.id, timestamp, typeof data === 'string' ? data : JSON.stringify(data), labelsStr);

    res.json({
      id: result.lastInsertRowid,
      timestamp,
      data,
      labels: parseLabels(labelsStr),
    });
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

// External server management
router.post('/api/external-servers/connect', async (req, res) => {
  try {
    const { url, password } = req.body;

    // Test connection and authenticate
    // For now, simplified - in production use proper auth
    const passwordHash = await bcrypt.hash(password, 10);

    const existing = db.prepare('SELECT * FROM external_servers WHERE url = ?').get(url);

    if (existing) {
      db.prepare('UPDATE external_servers SET connected = 1, last_connected = CURRENT_TIMESTAMP WHERE url = ?')
        .run(url);
    } else {
      db.prepare(`
        INSERT INTO external_servers (url, password_hash, connected)
        VALUES (?, ?, 1)
      `).run(url, passwordHash);
    }

    res.json({ success: true, connected: true });
  } catch (error) {
    console.error('Error connecting to external server:', error);
    res.status(500).json({ error: 'Failed to connect to external server' });
  }
});

router.post('/api/external-servers/disconnect', (req, res) => {
  try {
    const { url } = req.body;
    db.prepare('UPDATE external_servers SET connected = 0 WHERE url = ?').run(url);
    res.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting from external server:', error);
    res.status(500).json({ error: 'Failed to disconnect' });
  }
});

router.get('/api/external-servers', (req, res) => {
  try {
    const servers = db.prepare('SELECT url, connected, last_connected FROM external_servers').all();
    res.json(servers);
  } catch (error) {
    console.error('Error fetching external servers:', error);
    res.status(500).json({ error: 'Failed to fetch external servers' });
  }
});

// Serve video files
router.get('/api/videos/:filename', (req, res) => {
  const filename = req.params.filename;
  // Security: prevent path traversal
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    return res.status(400).json({ error: 'Invalid filename' });
  }

  const videoPath = path.join(videosDir, filename);
  if (!fs.existsSync(videoPath)) {
    return res.status(404).json({ error: 'Video not found' });
  }

  // Set proper headers for video streaming
  res.setHeader('Content-Type', 'video/webm');
  res.setHeader('Accept-Ranges', 'bytes');
  res.sendFile(videoPath);
});

// Static endpoint for WebSocket-based recording
export function setupWebSocketServer(httpServer: Server, port: number) {
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/api/logEvent'
  });

  interface RecordingSession {
    replayId: number | null;
    videoStream: fs.WriteStream | null;
    startTime: number;
    chunks: Buffer[];
  }

  const sessions = new Map<string, RecordingSession>();

  wss.on('connection', (ws, req) => {
    const sessionId = Date.now().toString();
    const session: RecordingSession = {
      replayId: null,
      videoStream: null,
      startTime: Date.now(),
      chunks: [],
    };
    sessions.set(sessionId, session);

    ws.on('message', async (message: Buffer) => {
      try {
        const data = JSON.parse(message.toString());

        if (data.type === 'start') {
          // Create new replay entry
          const { label } = data;
          const videoFilename = `${sessionId}.webm`;
          const videoPath = path.join(videosDir, videoFilename);
          // Store relative path for serving
          const relativePath = `videos/${videoFilename}`;
          const result = db.prepare(`
            INSERT INTO replays (label, video_path)
            VALUES (?, ?)
          `).run(label, relativePath);

          session.replayId = result.lastInsertRowid as number;

          ws.send(JSON.stringify({
            type: 'started',
            replayId: session.replayId
          }));
        } else if (data.type === 'video-chunk') {
          // Handle video chunk
          if (session.replayId) {
            const videoPath = path.join(videosDir, `${sessionId}.webm`);
            if (!session.videoStream) {
              session.videoStream = fs.createWriteStream(videoPath);
            }
            session.videoStream.write(Buffer.from(data.chunk, 'base64'));
          }
        } else if (data.type === 'event') {
          // Log event
          if (session.replayId) {
            const timestamp = (Date.now() - session.startTime) / 1000; // seconds
            const labelsStr = Array.isArray(data.labels)
              ? formatLabels(data.labels)
              : data.labels;

            db.prepare(`
              INSERT INTO events (replay_id, timestamp, data, labels)
              VALUES (?, ?, ?, ?)
            `).run(
              session.replayId,
              timestamp,
              typeof data.data === 'string' ? data.data : JSON.stringify(data.data),
              labelsStr
            );
          }
        } else         if (data.type === 'stop') {
          // Finalize recording
          if (session.videoStream) {
            session.videoStream.end();
          }

          if (session.replayId) {
            const videoFilename = `${sessionId}.webm`;
            const relativePath = `videos/${videoFilename}`;
            db.prepare('UPDATE replays SET video_path = ? WHERE id = ?')
              .run(relativePath, session.replayId);

            ws.send(JSON.stringify({
              type: 'stopped',
              replayId: session.replayId
            }));
          }
        }
      } catch (error) {
        console.error('WebSocket error:', error);
        ws.send(JSON.stringify({ type: 'error', error: String(error) }));
      }
    });

    ws.on('close', () => {
      if (session.videoStream) {
        session.videoStream.end();
      }
      sessions.delete(sessionId);
    });
  });

  return wss;
}

export default router;
