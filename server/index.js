// LogMR Express API.
//
//   POST   /api/upload          upload a log file, run all jobs -> jobId
//   POST   /api/sample          generate a ~100k-line sample log, analyze it
//   GET    /api/jobs            list past jobs
//   GET    /api/jobs/:id        full analytics result + metrics
//   GET    /api/jobs/:id/metrics MapReduce metrics only
//   DELETE /api/jobs/:id        delete a job

import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { analyzeLog } from './jobs/runAllJobs.js';
import { generateSampleLog } from './sample/generateLogs.js';
import { saveJob, getJob, listJobs, deleteJob } from './jobStore.js';

const app = express();
const PORT = process.env.PORT || 4000;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

// In-memory upload handling; multer enforces the 100 MB limit.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

app.use(express.json({ limit: '1mb' }));

// Basic CORS so the Vite dev server (different port) can call the API.
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

/** Wrap a log text into a job record: parse + run every analytics job. */
async function createJobFromLog({ logText, fileName, fileSize }) {
  const jobId = randomUUID();
  const started = Date.now();

  try {
    const analytics = await analyzeLog(logText);
    const job = {
      id: jobId,
      fileName,
      fileSize,
      createdAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      ...analytics,
    };
    saveJob(job);
    return job;
  } catch (err) {
    console.error(`Job ${jobId} failed:`, err);
    throw err;
  }
}

function validateJobId(req, res) {
  const { id } = req.params;
  if (!id || typeof id !== 'string' || id.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    res.status(400).json({ error: 'Invalid job id' });
    return null;
  }
  return id;
}

// ---------- Upload ----------
app.post('/api/upload', upload.single('logfile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Send a multipart form field named "logfile".' });
    }
    const name = req.file.originalname || 'uploaded.log';
    if (!/\.(log|txt)$/i.test(name) && req.file.mimetype && !/text|octet-stream/.test(req.file.mimetype)) {
      return res.status(400).json({ error: 'Unsupported file type. Please upload a .log or .txt file.' });
    }
    const logText = req.file.buffer.toString('utf8');
    if (!logText.trim()) {
      return res.status(400).json({ error: 'The uploaded file is empty.' });
    }
    const job = await createJobFromLog({ logText, fileName: name, fileSize: req.file.size });
    return res.status(201).json({ jobId: job.id, durationMs: job.durationMs });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to analyze the uploaded log.', detail: String(err.message || err) });
  }
});

// ---------- Sample data ----------
app.post('/api/sample', async (req, res) => {
  try {
    const lineCount = 100000;
    const logText = generateSampleLog(lineCount);
    const job = await createJobFromLog({
      logText,
      fileName: `sample-${lineCount}.log`,
      fileSize: Buffer.byteLength(logText, 'utf8'),
    });
    return res.status(201).json({ jobId: job.id, durationMs: job.durationMs, lines: lineCount });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to generate or analyze the sample log.', detail: String(err.message || err) });
  }
});

// ---------- Job listing & details ----------
app.get('/api/jobs', (req, res) => {
  res.json({ jobs: listJobs().map(({ id, fileName, fileSize, createdAt, durationMs, kpis }) => ({
    id, fileName, fileSize, createdAt, durationMs, kpis,
  })) });
});

app.get('/api/jobs/:id', (req, res) => {
  const id = validateJobId(req, res);
  if (!id) return;
  const job = getJob(id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  return res.json(job);
});

app.get('/api/jobs/:id/metrics', (req, res) => {
  const id = validateJobId(req, res);
  if (!id) return;
  const job = getJob(id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  return res.json({ jobId: job.id, metrics: job.allMetrics });
});

app.delete('/api/jobs/:id', (req, res) => {
  const id = validateJobId(req, res);
  if (!id) return;
  const job = getJob(id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  deleteJob(id);
  return res.json({ ok: true });
});

app.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large. The limit is 100 MB.' });
  }
  next(err);
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`LogMR API listening on http://localhost:${PORT}`);
  });
}

export default app;
