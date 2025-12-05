import express from 'express';
import cors from 'cors';
import path from 'path';
import { createServer } from 'http';
import apiRouter, { setupWebSocketServer } from './api';
import './db'; // Initialize database

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 8765;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// API routes
app.use(apiRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', port: PORT });
});

// Create HTTP server for WebSocket support
const httpServer = createServer(app);

// Setup WebSocket server
setupWebSocketServer(httpServer, PORT);

// Start server
if (require.main === module) {
  httpServer.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`WebSocket endpoint: ws://localhost:${PORT}/api/logEvent`);
  });
}

export { app, httpServer };

