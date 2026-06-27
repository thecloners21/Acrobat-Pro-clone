/* =====================================================================
   api.js — comunicazione col backend PHP (best-effort; fallback offline)
   ===================================================================== */
import { state } from './state.js';

const base = () => (state.serverUrl || '').replace(/\/$/, '');

async function jget(url) {
  const r = await fetch(base() + url, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
async function jpost(url, body) {
  const r = await fetch(base() + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export async function listProjects() {
  try { const d = await jget('/api/project_list.php'); return d.projects || []; }
  catch { return []; }
}
export async function saveProject(payload) {
  return jpost('/api/project_save.php', payload);
}
export async function loadProject(id) {
  return jget('/api/project_load.php?id=' + encodeURIComponent(id));
}

/* carica i bytes del PDF sul server (per render/compress server-side) */
export async function uploadPdf(bytes, name = 'documento.pdf') {
  const fd = new FormData();
  fd.append('file', new Blob([bytes], { type: 'application/pdf' }), name);
  const r = await fetch(base() + '/api/upload.php', { method: 'POST', body: fd });
  return r.json();
}

/* compressione server (Ghostscript) — ritorna {ok, path} */
export async function compressServer(serverPath, quality = 'ebook') {
  return jpost('/api/process.php', { op: 'compress', path: serverPath, quality });
}
export async function protectServer(serverPath, userPw, ownerPw) {
  return jpost('/api/process.php', { op: 'protect', path: serverPath, user: userPw, owner: ownerPw });
}
