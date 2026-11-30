// Everything that talks to Supabase (the online database and photo storage)
// and to the copy kept in this browser. Nothing here draws the page,
// apart from the sync status on the Account page.
import { $ } from './utils.js';
import { state } from './state.js';

// ---------- Connection to the online database (Supabase) ----------
// These two values are safe to be public: the database only lets each
// signed-in user read and change their own brews (see supabase/setup.sql).
const SUPABASE_URL = 'https://ixiyhlvcobbdbevhxgok.supabase.co';
const SUPABASE_KEY = 'sb_publishable_5QIBbcSz1AZT5Sjk5YUH3w_adVdt-ix';
export const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Where brews were kept before syncing existed (only used for the one-time upload)
const OLD_STORAGE_KEY = 'pourover-log-v1';

// A copy of your brews and equipment is also kept in this browser, so the app opens instantly
export const cacheKey = () => `pourover-log-cache-${state.user.id}`;
export const gearCacheKey = () => `pourover-log-gear-${state.user.id}`;
export const beanCacheKey = () => `pourover-log-beans-${state.user.id}`;
export function loadCache(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; }
  catch { return []; }
}
export function cacheBrews() {
  try { localStorage.setItem(cacheKey(), JSON.stringify(state.brews)); } catch {}
}
export function cacheGear() {
  try { localStorage.setItem(gearCacheKey(), JSON.stringify(state.gear)); } catch {}
}
export function cacheBeans() {
  try { localStorage.setItem(beanCacheKey(), JSON.stringify(state.beans)); } catch {}
}

export function setStatus(text, isError = false) {
  $('syncStatus').textContent = text;
  $('syncStatus').className = isError ? 'err' : '';
  // The status lives on the Account page, so flag problems on its tab too
  $('tab-account').classList.toggle('has-badge', isError);
}

// ---------- Reading & writing brews, equipment and beans online ----------
// All tables keep each item's details in a `data` column, next to its id
// Returns true when the brews arrived, so the caller knows to redraw
export async function fetchAll() {
  setStatus('Syncing…');
  const [b, g, bn] = await Promise.all([
    db.from('brews').select('id, data'),
    db.from('equipment').select('id, data'),
    db.from('beans').select('id, data'),
  ]);
  if (b.error) {
    setStatus('Offline: showing the last synced copy', true);
    return false;
  }
  state.brews = b.data.map(row => ({ ...row.data, id: row.id }));
  cacheBrews();
  if (!g.error) {
    state.gear = g.data.map(row => ({ ...row.data, id: row.id }));
    moveKettlesToOthers();
    cacheGear();
  }
  if (!bn.error) {
    state.beans = bn.data.map(row => ({ ...row.data, id: row.id }));
    cacheBeans();
  }
  if (g.error) setStatus('Coffee Setup not synced: check your connection', true);
  else if (bn.error) setStatus('My Beans not synced: check your connection', true);
  else setStatus('Synced');
  return true;
}

async function uploadRows(table, list) {
  setStatus('Saving…');
  const rows = list.map(({ id, ...data }) => ({ id, data, updated_at: new Date().toISOString() }));
  const { error } = await db.from(table).upsert(rows);
  if (error) {
    setStatus('Not saved: check your connection', true);
    return false;
  }
  setStatus('Synced');
  return true;
}
// Kettles used to be their own category; now they're Others with the type "Kettle".
// Moves any saved the old way (gear and brews), and saves the moved ones.
function moveKettlesToOthers() {
  const oldGear = state.gear.filter(g => g.category === 'kettle');
  oldGear.forEach(g => { g.category = 'other'; g.type = 'Kettle'; });
  const oldBrews = state.brews.filter(b => b.kettle || b.kettleId);
  oldBrews.forEach(b => {
    if (b.kettleId) b.others = [...(b.others || []), { id: b.kettleId, name: b.kettle || '', type: 'Kettle' }];
    delete b.kettle;
    delete b.kettleId;
  });
  if (oldBrews.length) { cacheBrews(); uploadBrews(oldBrews); }
  if (oldGear.length) uploadGear(oldGear);
}

export function uploadBrews(list) { return uploadRows('brews', list); }
export function uploadGear(list) { return uploadRows('equipment', list); }
export function uploadBeans(list) { return uploadRows('beans', list); }

// Deletes one equipment item or bean
export async function deleteRowOnline(table, id) {
  setStatus('Saving…');
  const { error } = await db.from(table).delete().eq('id', id);
  setStatus(error ? 'Delete failed: check your connection' : 'Synced', !!error);
  return !error;
}

export async function deleteBrewOnline(id, photo) {
  setStatus('Saving…');
  const { error } = await db.from('brews').delete().eq('id', id);
  setStatus(error ? 'Delete failed: check your connection' : 'Synced', !!error);
  if (!error) deletePhotoOnline(photo);
}

// ---------- Photos (the files in Supabase Storage) ----------
export const PHOTO_BUCKET = 'brew-photos';

export async function uploadPhoto(path, blob) {
  const { error } = await db.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  return !error;
}

export async function deletePhotoOnline(path) {
  // If this fails, the only harm is an unused file left in storage
  if (path) await db.storage.from(PHOTO_BUCKET).remove([path]);
}

// First sign-in on a browser that already has brews saved: offer to upload them
export async function offerLocalUpload() {
  let local = [];
  try { local = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY)) || []; } catch {}
  if (!local.length) return;
  if (!confirm(`Found ${local.length} brew(s) saved in this browser. Upload them to your account?`)) return;
  if (await uploadBrews(local)) {
    // Keep a backup copy under a new name instead of deleting it outright
    try {
      localStorage.setItem(OLD_STORAGE_KEY + '-uploaded', JSON.stringify(local));
      localStorage.removeItem(OLD_STORAGE_KEY);
    } catch {}
  }
}
