// The My Beans page and the add/edit bean popup.
import { $, toDisplayDate, toSavedDate, escapeHtml, factHtml, formatDate, checkDate, daysSince } from './utils.js';
import { state } from './state.js';
import { cacheBrews, uploadBrews, cacheBeans, uploadBeans, deleteRowOnline, deletePhotoOnline } from './sync.js';
import { cardPhotoHtml, makePhotoPicker, saveWithPhoto } from './photos.js';
import { CAL_ICON, makeCalendar } from './calendar.js';

// Saving or deleting a bean redraws the whole app. The page that owns render() hands it over
// through setRedraw, so this file never imports it (that would make a loop of imports).
let redraw = () => {};
export const setRedraw = (fn) => { redraw = fn; };

// ---------- My Beans ----------
// Each bean looks like { id, name, roaster, origin, variety, process, roastDate, notes, photo, archived }.
// A brew keeps the bean's id (`beanId`) plus its own copy of the details, like it does for gear.
// Beans that past brews use are never erased: deleting one marks it `archived`.

// The details a brew copies from its bean. Picking a bean you've brewed before fills them in
// from My Beans, or else from your latest brew of it.
export const BEAN_DETAILS = ['roaster', 'origin', 'variety', 'process', 'roastDate'];
const BEAN_FIELDS = ['name', ...BEAN_DETAILS]; // copied onto a brew (`name` becomes the brew's `bean`)
const nameKey = (s) => (s || '').trim().toLowerCase();
export const activeBeans = () => state.beans.filter(b => !b.archived)
  .sort((a, b) => (b.roastDate || '').localeCompare(a.roastDate || '') || (a.name || '').localeCompare(b.name || ''));
const brewsWithBean = (bean) => state.brews.filter(b => b.beanId === bean.id);
// The bean in My Beans with this name (ignoring case and extra spaces), if any
export const beanNamed = (name) => nameKey(name) ? activeBeans().find(b => nameKey(b.name) === nameKey(name)) : null;
// The latest brew of a bean, matched by name (ignoring case and extra spaces)
export function latestBrewOf(bean) {
  const name = bean.trim().toLowerCase();
  if (!name) return null;
  return state.brews.filter(b => (b.bean || '').trim().toLowerCase() === name)
    .sort((a, b) => (b.brewDate || '').localeCompare(a.brewDate || ''))[0] || null;
}

// "12 days off roast" ('' if there's no roast date)
function roastAge(bean) {
  const days = daysSince(bean.roastDate);
  return days === null ? '' : days < 0 ? 'Not roasted yet' : `${days} day${days === 1 ? '' : 's'} off roast`;
}
// "Roaster · Origin · 12 days off roast"
export const beanSub = (bean) => [bean.roaster, bean.origin, roastAge(bean)].filter(Boolean).join(' · ');

// Brews with a bean name that isn't linked to My Beans yet, grouped by name
function unlinkedBeanNames() {
  const names = new Map();
  state.brews.forEach(b => {
    if (b.beanId || !nameKey(b.bean)) return;
    const key = nameKey(b.bean);
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(b);
  });
  return names;
}

// The My Beans page: newest roast first, one card per bean (like the Brew Log cards)
export function renderBeans() {
  const items = activeBeans();
  $('beanItems').innerHTML = items.length ? items.map(bean => {
    const used = brewsWithBean(bean).length;
    const photo = cardPhotoHtml(bean.photo);
    return `
      <div class="card${photo ? ' has-side' : ''}" data-bean-id="${escapeHtml(bean.id)}">
        <div class="card-main">
        <h3>${escapeHtml(bean.name)}</h3>
        <div class="sub">${escapeHtml([bean.roaster, bean.origin, bean.variety, bean.process].filter(Boolean).join(' · '))}</div>
        <ul class="facts">
          ${bean.roastDate ? factHtml('roast', escapeHtml(`${toDisplayDate(bean.roastDate)} · ${roastAge(bean)}`)) : ''}
          ${used ? factHtml('cup', `Used in ${used} brew${used > 1 ? 's' : ''}`) : ''}
        </ul>
        </div>
        ${photo ? `<div class="card-side">${photo}</div>` : ''}
      </div>`;
  }).join('') : '<div class="gear-empty">No beans yet</div>';
  $('importBeansBtn').hidden = !unlinkedBeanNames().size;
}
$('beanItems').onclick = (e) => {
  const row = e.target.closest('[data-bean-id]');
  if (row) openBeanForm(state.beans.find(b => b.id === row.dataset.beanId));
};
$('addBeanBtn').onclick = $('beanFabBtn').onclick = () => openBeanForm(null);

// "Add from past brews": one bean per name used in your brews, with the details
// from your latest brew of it. Names already in My Beans are just linked.
$('importBeansBtn').onclick = () => {
  const plan = [...unlinkedBeanNames()].map(([key, list]) => {
    let bean = beanNamed(key), isNew = false;
    if (!bean) {
      const past = latestBrewOf(key);
      bean = { id: crypto.randomUUID(), name: past.bean.trim(), notes: '', archived: false };
      BEAN_DETAILS.forEach(k => bean[k] = past[k] || '');
      isNew = true;
    }
    return { bean, isNew, list };
  });
  const added = plan.filter(p => p.isNew).map(p => p.bean);
  const linked = plan.flatMap(p => p.list);
  if (!linked.length) return;
  if (!confirm(`Add ${added.length} bean(s) to My Beans and link ${linked.length} past brew(s) to them?`)) return;
  plan.forEach(p => p.list.forEach(b => b.beanId = p.bean.id));
  state.beans.push(...added);
  cacheBeans();
  cacheBrews();
  redraw();
  if (added.length) uploadBeans(added);
  uploadBrews(linked);
};

// ----- The add/edit bean popup -----
export const beanPhoto = makePhotoPicker('beanPhoto', $('beanDlg'));
const saveBean = (bean, photoBlob, oldPhoto) => saveWithPhoto(bean, photoBlob, oldPhoto,
  { find: (id) => state.beans.find(b => b.id === id), cache: cacheBeans, upload: uploadBeans, redraw });

const beanForm = $('beanForm');
const beanField = (name) => beanForm.elements.namedItem(name);
let editingBeanId = null;
let beanDone = null; // when opened from the brew form: told about the new bean (or null if none)

// The roast date gets its own calendar, like the brew form's date fields
const beanCal = makeCalendar($('beanCal'), {
  input: () => beanField('roastDate'), onlyBrewDays: false, clearLabel: 'Clear',
  onPick: () => checkDate(beanField('roastDate')),
});
beanForm.querySelectorAll('.date-field').forEach(field => {
  const cal = document.createElement('span');
  cal.className = 'cal';
  cal.innerHTML = `<button type="button" title="Pick from calendar" aria-label="Pick from calendar" aria-controls="beanCal">${CAL_ICON}</button>`;
  cal.querySelector('button').onclick = () => $('beanCal').hidden ? beanCal.open() : beanCal.close();
  field.appendChild(cal);
});
beanForm.addEventListener('input', (e) => {
  if (!e.target.classList.contains('date-input')) return;
  e.target.value = formatDate(e.target.value);
  checkDate(e.target);
});

// `onDone` is for adding a bean from the brew form: onDone(newBean) is called once,
// on Save (or with null if the popup is closed without saving)
export function openBeanForm(item, onDone = null) {
  beanForm.reset();
  beanDone = onDone;
  editingBeanId = item ? item.id : null;
  $('beanTitle').textContent = item ? 'Edit bean' : 'Add bean';
  $('beanDeleteBtn').hidden = !item;
  const data = item || {};
  for (const el of beanForm.elements) {
    if (el.name && el.name in data) el.value = data[el.name] ?? '';
  }
  beanField('roastDate').value = toDisplayDate(beanField('roastDate').value);
  checkDate(beanField('roastDate'));
  beanPhoto.start(data.photo);
  beanCal.close();
  $('beanDlg').showModal();
}

// After changing a bean, offer to change the copy saved on past brews too
function updateBeanInBrews(before, item) {
  if (BEAN_FIELDS.every(k => (before[k] || '') === (item[k] || ''))) return;
  const used = brewsWithBean(item);
  if (!used.length || !confirm(`Also update the bean details on ${used.length} past brew(s)?`)) return;
  used.forEach(b => {
    b.bean = item.name;
    BEAN_DETAILS.forEach(k => b[k] = item[k] || '');
  });
  cacheBrews();
  uploadBrews(used);
}

beanForm.onsubmit = () => {
  const f = Object.fromEntries(new FormData(beanForm));
  for (const k in f) f[k] = f[k].trim();
  f.roastDate = toSavedDate(f.roastDate);
  f.photo = beanPhoto.path;
  const photoBlob = beanPhoto.take();
  let item, oldPhoto = '';
  if (editingBeanId) {
    const i = state.beans.findIndex(b => b.id === editingBeanId);
    if (i < 0) return;
    const before = state.beans[i];
    oldPhoto = before.photo || '';
    item = state.beans[i] = { ...before, ...f };
    updateBeanInBrews(before, item);
  } else {
    item = { id: crypto.randomUUID(), ...f, archived: false };
    state.beans.push(item);
  }
  cacheBeans();
  redraw();
  saveBean(item, photoBlob, oldPhoto);
  finishBeanForm(editingBeanId ? null : item);
};

$('beanDeleteBtn').onclick = () => {
  const item = state.beans.find(b => b.id === editingBeanId);
  if (!item) return;
  const used = brewsWithBean(item).length;
  const question = used
    ? `Remove "${item.name}" from My Beans? The ${used} brew(s) that used it will still show it.`
    : `Delete "${item.name}"?`;
  if (!confirm(question)) return;
  $('beanDlg').close();
  if (used) item.archived = true; // hidden, but kept so old brews stay linked
  else state.beans = state.beans.filter(b => b !== item);
  cacheBeans();
  redraw();
  if (used) uploadBeans([item]);
  else deleteRowOnline('beans', item.id).then(ok => { if (ok) deletePhotoOnline(item.photo); });
};
function finishBeanForm(item) {
  const done = beanDone;
  beanDone = null;
  if (done) done(item);
}
$('beanCloseBtn').onclick = () => { finishBeanForm(null); $('beanDlg').close(); };
$('beanDlg').addEventListener('close', () => finishBeanForm(null)); // e.g. closed with Esc
