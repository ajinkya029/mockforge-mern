require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/db');
const { errorHandler } = require('./middleware/error');
const authRoutes = require('./routes/auth');
const projectRoutes = require('./routes/projects');
const endpointRoutes = require('./routes/endpoints');
const logRoutes = require('./routes/logs');
const driftRoutes = require('./routes/drift');
const streamRoutes = require('./routes/stream');
const mockRoutes = require('./routes/mock');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy server/.env.example to server/.env first.');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects/:projectId/endpoints', endpointRoutes.nested);
app.use('/api/projects/:projectId/logs', logRoutes);
app.use('/api/projects/:projectId/drift', driftRoutes.nested);
app.use('/api/endpoints', endpointRoutes.direct);
app.use('/api/drift', driftRoutes.direct);
app.use('/api', streamRoutes);
app.use('/mock', mockRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Serve the built client in production.
const clientDist = path.join(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^\/(?!api|mock).*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);

const PORT = process.env.PORT || 5000;
connectDB(process.env.MONGODB_URI)
  .then(() => app.listen(PORT, () => console.log(`MockForge API listening on http://localhost:${PORT}`)))
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  });
