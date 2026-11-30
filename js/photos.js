// Brew and bean photos: shrinking them, showing them, picking them in a form, and saving them.
import { $, escapeHtml } from './utils.js';
import { state } from './state.js';
import { db, PHOTO_BUCKET, setStatus, uploadPhoto, deletePhotoOnline } from './sync.js';

// ---------- Photos ----------
// Photos are stored as files in Supabase Storage (not in the brew or bean itself, which would make it
// too big to keep in this browser). A brew's or bean's `photo` is the file's name, like "<user id>/<random id>.jpg".
// The storage is private, so each photo is shown through a temporary link from Supabase.
export const photoUrls = new Map(); // file name → link (null while asking for it, '' if the photo is missing)
let photoUrlsSince = Date.now();

// Ask Supabase for links to any photos we can't show yet.
// Returns true when new links arrived, so the caller knows to redraw
export async function loadPhotoUrls() {
  // Links last a week; get fresh ones every day so an open tab never ends up with expired ones
  if (Date.now() - photoUrlsSince > 24 * 60 * 60 * 1000) { photoUrls.clear(); photoUrlsSince = Date.now(); }
  const missing = [...new Set([...state.brews, ...state.beans].map(b => b.photo).filter(p => p && !photoUrls.has(p)))];
  if (!missing.length) return false;
  missing.forEach(p => photoUrls.set(p, null));
  const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(missing, 7 * 24 * 60 * 60);
  if (error) { missing.forEach(p => photoUrls.delete(p)); return false; } // offline: try again next time
  data.forEach(d => photoUrls.set(d.path, d.signedUrl || ''));
  return true;
}

// Photo for the right side of a card ('' if there's none, or it was found missing)
export function cardPhotoHtml(path) {
  const url = path ? photoUrls.get(path) : '';
  return url === '' ? ''
    : `<div class="card-photo">${url ? `<img src="${escapeHtml(url)}" alt="" loading="lazy">` : ''}</div>`;
}

// Phone photos are huge, so shrink them to at most 1200px on the long side and save as JPEG.
// (On iPhone, HEIC photos are converted to JPEG automatically when picked.)
async function shrinkPhoto(file) {
  const MAX = 1200;
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // see-through parts of PNGs become white instead of black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not convert photo')), 'image/jpeg', 0.82));
  } finally {
    URL.revokeObjectURL(src);
  }
}

// A photo picker in a popup form (the brew form and the bean form each have one).
// `path` is the photo's file name. A just-picked photo is kept as a shrunk image (`blob`,
// not uploaded until you press Save) with a link to show it before it's uploaded (`previewUrl`).
// The parts are found by id: "photoAdd", "photoImg"… or "beanPhotoAdd", "beanPhotoImg"…
export function makePhotoPicker(prefix, dlg) {
  const el = (name) => $(prefix + name);
  const p = { path: '', blob: null, previewUrl: '' };

  p.draw = () => {
    const has = !!p.path;
    el('Add').hidden = has;
    el('Preview').hidden = !has;
    const url = p.previewUrl || (has && photoUrls.get(p.path)) || '';
    if (url) el('Img').src = url;
    else el('Img').removeAttribute('src');
  };
  // Throw away a picked photo that was never saved
  p.discard = () => {
    if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
    p.blob = null;
    p.previewUrl = '';
  };
  // When the form opens: show the photo it already has (if any)
  p.start = (path) => { p.discard(); p.path = path || ''; p.draw(); };
  // On Save: hands over the picked image to upload, and shows it on its card straight away
  p.take = () => {
    const blob = p.blob;
    if (blob) {
      photoUrls.set(p.path, p.previewUrl);
      p.blob = null;
      p.previewUrl = '';
    }
    return blob;
  };

  async function pick(file) {
    if (!file) return;
    let blob;
    try { blob = await shrinkPhoto(file); }
    catch { return alert("That photo couldn't be opened. Try a JPEG or PNG."); }
    p.discard();
    p.blob = blob;
    p.previewUrl = URL.createObjectURL(blob);
    p.path = `${state.user.id}/${crypto.randomUUID()}.jpg`; // a fresh name, so the old photo stays until Save
    p.draw();
  }

  el('Add').onclick = el('Change').onclick = () => el('File').click();
  el('File').onchange = (e) => { pick(e.target.files[0]); e.target.value = ''; };
  el('Remove').onclick = () => { p.discard(); p.path = ''; p.draw(); };
  dlg.addEventListener('close', p.discard);

  // On a computer you can also drag a photo onto the form
  const field = el('Field');
  field.ondragover = (e) => { e.preventDefault(); field.classList.add('dragging'); };
  field.ondragleave = () => field.classList.remove('dragging');
  field.ondrop = (e) => {
    e.preventDefault();
    field.classList.remove('dragging');
    pick(e.dataTransfer.files[0]);
  };
  return p;
}

// Saves a new or edited brew or bean. If it has a new photo, that is uploaded first.
// oldPhoto is the photo it had before; it's deleted once it's no longer used.
// find, cache, upload and redraw are the brew or bean versions of those jobs.
export async function saveWithPhoto(item, photoBlob, oldPhoto, { find, cache, upload, redraw }) {
  const photo = item.photo;
  let photoSaved = true;
  if (photoBlob) {
    setStatus('Saving photo…');
    photoSaved = await uploadPhoto(photo, photoBlob);
  }
  // Use the latest copy, in case it was changed or deleted while the photo uploaded
  const latest = find(item.id);
  if (!latest) return;
  if (!photoSaved && latest.photo === photo) {
    latest.photo = oldPhoto; // keep the brew or bean, just without the new photo
    cache();
    redraw();
  }
  if (!await upload([latest])) return;
  if (!photoSaved) return setStatus('Photo not saved: check your connection', true);
  if (oldPhoto && oldPhoto !== latest.photo) deletePhotoOnline(oldPhoto);
}
