// Thin API client for the LogMR backend.

async function handle(res) {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body && body.error) message = body.error;
    } catch {
      // non-JSON error body
    }
    throw new Error(message);
  }
  return res.json();
}

export function listJobs() {
  return fetch('/api/jobs').then(handle);
}

export function getJob(id) {
  return fetch(`/api/jobs/${encodeURIComponent(id)}`).then(handle);
}

export function deleteJob(id) {
  return fetch(`/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(handle);
}

export function analyzeSample() {
  return fetch('/api/sample', { method: 'POST' }).then(handle);
}

export function uploadLogFile(file) {
  const form = new FormData();
  form.append('logfile', file);
  return fetch('/api/upload', { method: 'POST', body: form }).then(handle);
}
