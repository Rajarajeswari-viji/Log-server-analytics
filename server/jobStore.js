// Job store: in-memory map of jobs, persisted as JSON files on disk under
// /server/data so results survive a server restart. No external database.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const memory = new Map();

function filePath(id) {
  // Basic sanitization: ids are UUIDs, but never trust a path component.
  return path.join(DATA_DIR, `${id.replace(/[^a-zA-Z0-9_-]/g, '')}.json`);
}

export function saveJob(job) {
  memory.set(job.id, job);
  fs.writeFileSync(filePath(job.id), JSON.stringify(job));
  return job;
}

export function getJob(id) {
  if (memory.has(id)) return memory.get(id);
  const file = filePath(id);
  if (fs.existsSync(file)) {
    try {
      const job = JSON.parse(fs.readFileSync(file, 'utf8'));
      memory.set(id, job);
      return job;
    } catch {
      return null; // corrupt file on disk - treat as missing
    }
  }
  return null;
}

export function listJobs() {
  // Merge anything on disk that isn't in memory (e.g. after a restart).
  for (const file of fs.readdirSync(DATA_DIR)) {
    if (!file.endsWith('.json')) continue;
    const id = file.replace(/\.json$/, '');
    if (!memory.has(id)) {
      try {
        memory.set(id, JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8')));
      } catch {
        // skip unreadable files
      }
    }
  }
  return [...memory.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export function deleteJob(id) {
  memory.delete(id);
  const file = filePath(id);
  if (fs.existsSync(file)) fs.unlinkSync(file);
}
