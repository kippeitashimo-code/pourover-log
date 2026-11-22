// The Brew Log page (the cards, search and date filter) and the add/edit brew form.
// render() lives here too: it redraws every page from your data.
import {
  $, today, toDisplayDate, toSavedDate, TASTES, overallOf, scoreBarHtml, TASTE_MAX, tasteOf, radarSvg,
  factHtml, ratio, escapeHtml, searchKey, formatDate, isValidDate, checkDate, daysSince,
} from './utils.js';
import { state } from './state.js';
import { cacheBrews, uploadBrews, deleteBrewOnline } from './sync.js';
import { loadPhotoUrls, cardPhotoHtml, makePhotoPicker, saveWithPhoto } from './photos.js';
import { CAL_ICON, makeCalendar } from './calendar.js';
import {
  GEAR_CATEGORIES, GEAR_SELECTS, KEEP, ADD, gearLabel, othersLabel, activeGear, renderSetup, openGearForm,
} from './setup.js';
import {
  BEAN_DETAILS, latestBrewOf, beanNamed, activeBeans, beanSub, beanPhoto, renderBeans, openBeanForm,
} from './beans.js';

// ---------- Photos: saving them with a brew or bean, and redrawing when links arrive ----------
const saveBrew = (brew, photoBlob, oldPhoto) => saveWithPhoto(brew, photoBlob, oldPhoto,
  { find: (id) => state.brews.find(b => b.id === id), cache: cacheBrews, upload: uploadBrews, redraw: render });

// Ask for links to any photos we can't show yet, and redraw once they arrive
async function showNewPhotos() {
  if (await loadPhotoUrls()) { render(); formPhoto.draw(); beanPhoto.draw(); }
}

// Coffee-growing countries, used for the Origin suggestions
const COUNTRIES = [
  'Australia', 'Bolivia', 'Brazil', 'Burundi', 'Cameroon', 'China', 'Colombia', 'Costa Rica',
  "Côte d'Ivoire", 'Cuba', 'DR Congo', 'Dominican Republic', 'Ecuador', 'El Salvador', 'Ethiopia',
  'Guatemala', 'Guinea', 'Haiti', 'Honduras', 'India', 'Indonesia', 'Jamaica', 'Japan', 'Kenya',
  'Laos', 'Madagascar', 'Malawi', 'Malaysia', 'Mexico', 'Myanmar', 'Nepal', 'Nicaragua', 'Panama',
  'Papua New Guinea', 'Peru', 'Philippines', 'Puerto Rico', 'Rwanda', 'Sierra Leone', 'Sri Lanka',
  'Taiwan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Uganda', 'United States (Hawaii)',
  'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe', 'Blend'
];
$('countryList').innerHTML = COUNTRIES.map(c => `<option>${c}</option>`).join('');

// Common coffee varieties, used for the Variety suggestions
const VARIETIES = [
  'Gesha', 'Bourbon', 'Red Bourbon', 'Yellow Bourbon', 'Pink Bourbon', 'Typica', 'Caturra', 'Catuai',
  'SL28', 'SL34', 'Ruiru 11', 'Batian', 'Pacas', 'Pacamara', 'Maragogype', 'Mundo Novo', 'Villa Sarchi',
  'Sidra', 'Wush Wush', 'Java', 'Laurina', 'Mokka', 'Castillo', 'Colombia', 'Catimor', 'Sarchimor',
  'Parainema', 'Marsellesa', 'Ethiopian Landrace', '74110', '74158', 'Kurume', 'Eugenioides'
];

// ---------- Drawing the list of recipe cards ----------
// Heading for one day's section, e.g. "2026/10/31 Sat"
function dayTitle(date) {
  if (!date) return 'No date';
  const weekday = new Date(date + 'T00:00').toLocaleDateString('en-US', { weekday: 'short' });
  return `${escapeHtml(toDisplayDate(date))}${weekday === 'Invalid Date' ? '' : ` <span>${weekday}</span>`}`;
}

// One recipe card
function cardHtml(b) {
  const photo = cardPhotoHtml(b.photo);
  // Taste chart under the photo, only if at least one taste was scored
  const radar = TASTES.some(([key]) => tasteOf(b, key)) ? radarSvg(b) : '';
  return `
  <div class="card${photo || radar ? ' has-side' : ''}" data-id="${b.id}">
    ${scoreBarHtml(overallOf(b))}
    <div class="card-main">
    <h3>${escapeHtml(b.bean)}</h3>
    <div class="sub">${escapeHtml([b.roaster, b.origin, b.variety, b.process].filter(Boolean).join(' · '))}</div>
    <ul class="facts">
      ${b.brewer ? factHtml('brewer', escapeHtml(b.brewer)) : ''}
      ${b.dose && b.water ? factHtml('ratio', `${b.dose}g : ${b.water}g (${ratio(b.dose, b.water)})`) : ''}
      ${b.temp ? factHtml('temp', `${b.temp}°${b.tempUnit || 'C'}`) : ''}
      ${b.time ? factHtml('time', escapeHtml(b.time)) : ''}
    </ul>
    </div>
    ${photo || radar ? `<div class="card-side">${photo}${radar}</div>` : ''}
  </div>`;
}

export function render() {
  const q = $('q').value.trim().toLowerCase();
  // Date filter: a full date shows that day; a part like "2026/10" shows the whole month
  const day = $('fDate').value.trim();
  // A dot on the filter button reminds you some brews are hidden, even when the panel is closed
  $('filterBtn').classList.toggle('has-badge', !!(q || day));

  let shown = state.brews.filter(b => {
    const haystack = [b.bean, b.roaster, b.origin, b.variety, b.process, b.brewer, b.grinder, b.filter,
      ...(b.others || []).map(o => o.name), b.notes].join(' ').toLowerCase();
    return (!q || haystack.includes(q))
      && (!day || toDisplayDate(b.brewDate).startsWith(day));
  });

  const sort = $('sort').value;
  shown.sort((a, b) =>
    sort === 'rating' ? overallOf(b) - overallOf(a)
    : sort === 'old' ? (a.brewDate || '').localeCompare(b.brewDate || '')
    : (b.brewDate || '').localeCompare(a.brewDate || ''));

  if (!state.brews.length) {
    $('list').innerHTML = `<div class="empty">No brews yet. Click <b>+ New brew</b> to log your first one.</div>`;
  } else if (!shown.length) {
    $('list').innerHTML = `<div class="empty">No brews match your search.</div>`;
  } else {
    // Sorting by score still groups by day (newest first), with the best brew of each day first
    if (sort === 'rating') shown.sort((a, b) => (b.brewDate || '').localeCompare(a.brewDate || '') || overallOf(b) - overallOf(a));
    // Brews without a date go last, in a "No date" section
    shown = [...shown.filter(b => b.brewDate), ...shown.filter(b => !b.brewDate)];
    const days = [];
    for (const b of shown) {
      const last = days[days.length - 1];
      if (last && last.date === (b.brewDate || '')) last.brews.push(b);
      else days.push({ date: b.brewDate || '', brews: [b] });
    }
    $('list').innerHTML = days.map(d => `
      <section class="day">
        <h2 class="day-head">${dayTitle(d.date)}</h2>
        <div class="grid">${d.brews.map(cardHtml).join('')}</div>
      </section>`).join('');
  }

  if (!$('calendar').hidden) filterCal.draw(); // brews may have been added or moved to another day
  refreshDropdowns();
  showNewPhotos();
  renderSetup(); // it shows how many brews use each item
  renderBeans(); // same for each bean
}

// ---------- Date filter (the calendar next to the search box) ----------
// Date filter: only days with brews can be picked
const filterCal = makeCalendar($('calendar'), {
  input: () => $('fDate'), onlyBrewDays: true, clearLabel: 'Show all dates',
  onPick: () => { $('fDateCal').setAttribute('aria-expanded', false); render(); },
});
$('fDateCal').innerHTML = CAL_ICON;
$('fDateCal').onclick = () => {
  if ($('calendar').hidden) filterCal.open(); else filterCal.close();
  $('fDateCal').setAttribute('aria-expanded', !$('calendar').hidden);
};
// Typing a date: slashes are added for you, and the list narrows as you type
$('fDate').oninput = () => {
  $('fDate').value = formatDate($('fDate').value);
  const typed = toSavedDate($('fDate').value);
  if (!$('calendar').hidden && /^\d{4}-\d{2}/.test(typed)) filterCal.month = typed.slice(0, 7);
  render();
};

// Fill the variety and bean autocompletes with values you've used before
function refreshDropdowns() {
  const unique = (key) => [...new Set(state.brews.map(b => b[key]).filter(Boolean))].sort();
  $('varietyList').innerHTML = [...new Set([...unique('variety'), ...VARIETIES])].map(v => `<option>${escapeHtml(v)}</option>`).join('');
  // Beans: most recently brewed first, with the roaster and origin as a hint
  const beans = new Map();
  [...state.brews].sort((a, b) => (b.brewDate || '').localeCompare(a.brewDate || ''))
    .forEach(b => { if (b.bean && !beans.has(b.bean.trim().toLowerCase())) beans.set(b.bean.trim().toLowerCase(), b); });
  $('beanList').innerHTML = [...beans.values()].map(b =>
    `<option value="${escapeHtml(b.bean.trim())}">${escapeHtml([b.roaster, b.origin].filter(Boolean).join(' · '))}</option>`).join('');
}

// ---------- The add/edit form ----------
const form = $('form');
let editingId = null;
let formOrig = {}; // the brew as it was when the form opened (to keep its equipment names)
let scores = {}; // tasting scores picked in the form, e.g. { overall: 8, body: 6 }

function addPourRow(p = {}) {
  const row = document.createElement('div');
  row.className = 'pour';
  row.innerHTML = `
    <input class="time-input" inputmode="numeric" placeholder="0:00" value="${escapeHtml(p.t)}">
    <input type="number" inputmode="numeric" placeholder="50" value="${escapeHtml(p.g)}">
    <input placeholder="bloom, swirl…" value="${escapeHtml(p.note)}">
    <button type="button" title="Remove">✕</button>`;
  row.querySelector('button').onclick = () => row.remove();
  $('pours').appendChild(row);
}

// Tasting score lines: drag the dot with a finger or the mouse, or tap a spot on the line.
// Tapping the current score again clears it. Arrow keys work too.
// Overall goes up to 10, the other scores up to 5
const scaleMax = (key) => key === 'overall' ? 10 : TASTE_MAX;
$('scales').innerHTML = [...TASTES, ['overall', 'Overall']].map(([key, label]) => `
  <div class="scale-row${key === 'overall' ? ' overall' : ''}">
    <span class="name">${label}</span>
    <div class="scale" data-key="${key}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="${scaleMax(key)}">
      <div class="rail"><span class="line"></span><span class="fill"></span>
        <span class="marks">${'<i></i>'.repeat(scaleMax(key))}</span><span class="dot"></span></div>
    </div>
    <span class="value"></span>
  </div>`).join('');

function drawScales() {
  $('scales').querySelectorAll('.scale').forEach(bar => {
    const n = scores[bar.dataset.key] || 0;
    // Score 1 sits at the left end of the line, the top score at the right end
    const max = scaleMax(bar.dataset.key);
    bar.style.setProperty('--at', `${(Math.max(n, 1) - 1) / (max - 1) * 100}%`);
    bar.classList.toggle('unset', !n);
    bar.querySelectorAll('.marks i').forEach((mark, i) => mark.classList.toggle('on', i < n));
    bar.setAttribute('aria-valuenow', n);
    bar.nextElementSibling.textContent = n || '–';
  });
  // The chart at the top of the form follows the sliders as you drag them
  $('formRadar').innerHTML = radarSvg({ ...scores, tasteScale: TASTE_MAX }, true);
}

$('scales').querySelectorAll('.scale').forEach(bar => {
  const key = bar.dataset.key, max = scaleMax(key);
  let before = 0, moved = false;
  // Which mark is closest to the finger or mouse
  const scoreAt = (x) => {
    const box = bar.querySelector('.rail').getBoundingClientRect();
    return Math.min(max, Math.max(1, Math.round((x - box.left) / box.width * (max - 1)) + 1));
  };
  const set = (n) => { scores[key] = n; drawScales(); };
  bar.onpointerdown = (e) => {
    bar.setPointerCapture(e.pointerId);
    before = scores[key] || 0;
    moved = false;
    set(scoreAt(e.clientX));
  };
  bar.onpointermove = (e) => {
    if (!bar.hasPointerCapture(e.pointerId)) return;
    const n = scoreAt(e.clientX);
    if (n !== scores[key]) { moved = true; set(n); }
  };
  bar.onpointerup = () => { if (!moved && scores[key] === before) set(0); };
  // The browser took over to scroll the form: put the score back
  bar.onpointercancel = () => set(before);
  bar.onkeydown = (e) => {
    const n = scores[key] || 0;
    const next = { ArrowRight: n + 1, ArrowUp: n + 1, ArrowLeft: n - 1, ArrowDown: n - 1, Delete: 0, Backspace: 0 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    set(Math.min(max, Math.max(0, next)));
  };
});

// Time fields: type digits only and they fill in from the right, like a microwave.
// "45" → 0:45, "130" → 1:30, "1030" → 10:30
function formatTime(value) {
  const digits = value.replace(/\D/g, '').replace(/^0+/, '').slice(-4);
  if (!digits) return '';
  const padded = digits.padStart(3, '0');
  return `${Number(padded.slice(0, -2))}:${padded.slice(-2)}`;
}

form.addEventListener('input', (e) => {
  const el = e.target;
  if (el.classList.contains('time-input')) el.value = formatTime(el.value);
  if (el.classList.contains('date-input')) {
    el.value = formatDate(el.value);
    checkDate(el);
    // An open calendar follows a full date as you type it
    if (!$('formCal').hidden && calField === el && isValidDate(el.value) && el.value) {
      formCal.month = toSavedDate(el.value).slice(0, 7);
      formCal.draw();
    }
  }
});

// Picking a bean you've brewed before fills in its details (roaster, origin…)
// from My Beans, or else from your latest brew of it. Only empty fields are filled, so nothing you typed is lost.
form.bean.addEventListener('input', () => {
  // Typing a name yourself unlinks the bean picked from My Beans (Save links it again if the name matches)
  if (form.beanId.value) { form.beanId.value = ''; drawBeanPickBtn(); }
  const past = beanNamed(form.bean.value) || latestBrewOf(form.bean.value);
  if (!past) return;
  BEAN_DETAILS.forEach(key => {
    if (form[key].value || !past[key]) return;
    form[key].value = key === 'roastDate' ? toDisplayDate(past[key]) : past[key];
  });
  checkDate(form.roastDate);
});

// Add a calendar button next to each date field. Both fields share one calendar,
// shown under the date row; it fills in whichever field's button was pressed.
let calField = null; // the date field the calendar is filling in
const formCal = makeCalendar($('formCal'), {
  input: () => calField, onlyBrewDays: false, clearLabel: 'Clear',
  onPick: () => checkDate(calField),
});
form.querySelectorAll('.date-field').forEach(field => {
  const text = field.querySelector('.date-input');
  const cal = document.createElement('span');
  cal.className = 'cal';
  cal.innerHTML = `<button type="button" title="Pick from calendar" aria-label="Pick from calendar" aria-controls="formCal">${CAL_ICON}</button>`;
  cal.querySelector('button').onclick = () => {
    // Pressing the same button again closes it; the other field's button switches over
    if (!$('formCal').hidden && calField === text) return formCal.close();
    calField = text;
    formCal.open();
    $('formCal').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  field.appendChild(cal);
});

// Switching °C/°F converts the number already typed in
$('tempUnit').onchange = () => {
  const t = Number(form.temp.value);
  if (!form.temp.value || isNaN(t)) return;
  form.temp.value = form.tempUnit.value === 'F'
    ? Math.round(t * 9 / 5 + 32)
    : Math.round((t - 32) * 5 / 9 * 2) / 2;
};

function updateRatio() {
  $('ratioOut').textContent = ratio(Number(form.dose.value), Number(form.water.value));
}
form.dose.oninput = form.water.oninput = updateRatio;

const formPhoto = makePhotoPicker('photo', $('dlg'));

export function openForm(brew, mode) {
  form.reset();
  $('pours').innerHTML = '';
  // "Brew again" starts without a photo: each photo belongs to one brew
  formPhoto.start(mode === 'edit' ? brew.photo : '');
  editingId = mode === 'edit' ? brew.id : null;
  // Editing shows the bean's name, and how long after roasting the brew was made
  $('dlgTitle').textContent = mode === 'edit' ? brew.bean || 'Edit brew' : 'New brew';
  const roastDays = mode === 'edit' && brew.roastDate ? daysSince(brew.roastDate, brew.brewDate || today()) : null;
  $('dlgSub').textContent = roastDays === null || roastDays < 0 ? '' : `${roastDays} day${roastDays === 1 ? '' : 's'} off roast`;
  $('dlgSub').hidden = !$('dlgSub').textContent;
  $('deleteBtn').style.display = $('dupBtn').style.display = mode === 'edit' ? '' : 'none';

  formCal.close();
  // New brews start in °F (switching to °C converts the number)
  const data = brew || { brewDate: today(), tempUnit: 'F', pours: [{ t: '0:00', g: '', note: 'bloom' }], ...lastGearChoice() };
  for (const el of form.elements) {
    if (el.name && el.name in data) el.value = data[el.name] ?? '';
  }
  // Equipment dropdowns and tick boxes, filled from your Coffee Setup
  formOrig = data;
  form.beanId.value = data.beanId || ''; // reset() leaves hidden fields alone
  drawBeanPickBtn();
  GEAR_SELECTS.forEach(category => fillGearSelect(category, startingGear(data, category)));
  fillOthers((data.others || []).map(o => o.id));
  if (mode === 'copy') form.brewDate.value = today();
  form.querySelectorAll('.date-input').forEach(el => { el.value = toDisplayDate(el.value); checkDate(el); });
  (data.pours || []).forEach(addPourRow);
  // "Brew again" starts unscored: it's a new cup to taste
  scores = mode === 'copy' ? {} : Object.fromEntries(TASTES.map(([key]) => [key, tasteOf(data, key)]));
  if (mode !== 'copy') scores.overall = overallOf(data);
  drawScales();
  updateRatio();
  $('dlg').showModal();
}

function readForm() {
  const f = Object.fromEntries(new FormData(form));
  ['dose', 'water', 'temp'].forEach(k => f[k] = f[k] === '' ? '' : Number(f[k]));
  f.roastDate = toSavedDate(f.roastDate);
  f.brewDate = toSavedDate(f.brewDate);
  f.pours = [...$('pours').children].map(row => {
    const [t, g, note] = row.querySelectorAll('input');
    return { t: t.value, g: g.value, note: note.value };
  }).filter(p => p.t || p.g || p.note);
  ['overall', ...TASTES.map(([key]) => key)].forEach(key => f[key] = scores[key] || 0);
  f.tasteScale = TASTE_MAX; // marks the scores as 1–5, see tasteOf()
  f.photo = formPhoto.path;
  // A typed bean name that matches one in My Beans gets linked to it
  if (!f.beanId) f.beanId = beanNamed(f.bean)?.id || '';
  // Equipment: each brew keeps the gear's id and a copy of its name, so the brew still
  // reads correctly if the gear is later renamed or removed from your setup
  GEAR_SELECTS.forEach(category => {
    const id = f[category + 'Id'];
    const origId = formOrig[category + 'Id'] || '', origName = formOrig[category] || '';
    const item = state.gear.find(g => g.id === id);
    if (id === KEEP) { f[category] = origName; f[category + 'Id'] = origId; }
    else if (!item) { f[category] = ''; f[category + 'Id'] = ''; }
    else f[category] = id === origId && origName ? origName : gearLabel(item);
  });
  f.others = [...$('othersPick').querySelectorAll('input:checked')].map(box => {
    const old = (formOrig.others || []).find(o => o.id === box.value);
    const item = state.gear.find(g => g.id === box.value);
    return old?.name ? old : item ? { id: item.id, name: gearLabel(item), type: item.type || '' } : null;
  }).filter(Boolean);
  return f;
}

form.onsubmit = () => {
  const data = readForm();
  const photoBlob = formPhoto.take();
  let brew, oldPhoto = '';
  if (editingId) {
    const i = state.brews.findIndex(b => b.id === editingId);
    oldPhoto = state.brews[i].photo || '';
    brew = state.brews[i] = { ...state.brews[i], ...data };
    delete brew.rating; // replaced by "overall"
  } else {
    brew = { id: crypto.randomUUID(), ...data };
    state.brews.push(brew);
  }
  cacheBrews();
  render();
  saveBrew(brew, photoBlob, oldPhoto);
};

$('deleteBtn').onclick = () => {
  if (!confirm('Delete this brew?')) return;
  const id = editingId;
  const photo = state.brews.find(b => b.id === id)?.photo;
  state.brews = state.brews.filter(b => b.id !== id);
  cacheBrews();
  $('dlg').close();
  render();
  deleteBrewOnline(id, photo);
};

$('dupBtn').onclick = () => {
  const original = state.brews.find(b => b.id === editingId);
  $('dlg').close();
  openForm(original, 'copy');
};

$('closeBtn').onclick = () => $('dlg').close();
$('addPour').onclick = () => addPourRow();
$('newBtn').onclick = () => openForm(null, 'new');

// ----- Equipment in the brew form -----
const option = (value, text) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`;

// New brews start with the gear from your last brew (if it's still in your setup)
function lastGearChoice() {
  const last = state.brews[state.brews.length - 1] || {};
  const active = (id) => state.gear.some(g => g.id === id && !g.archived);
  const choice = { others: (last.others || []).filter(o => active(o.id)).map(o => ({ id: o.id })) };
  GEAR_SELECTS.forEach(category => {
    if (active(last[category + 'Id'])) choice[category + 'Id'] = last[category + 'Id'];
  });
  return choice;
}

// Which dropdown choice a brew starts with. Brews from before Coffee Setup only
// have a typed name: pick the gear with that name if there is one, else keep the name.
function startingGear(data, category) {
  if (data[category + 'Id']) return data[category + 'Id'];
  if (!data[category]) return '';
  return activeGear(category).find(g => gearLabel(g) === data[category])?.id || KEEP;
}

// Fill one equipment dropdown and choose `selected` (a gear id, KEEP or '').
// If this brew's gear is no longer in your setup, it still gets a choice, so saving doesn't lose it.
function fillGearSelect(category, selected) {
  const c = GEAR_CATEGORIES.find(c => c.key === category);
  const sel = form.elements.namedItem(category + 'Id');
  const items = activeGear(category);
  const origId = formOrig[category + 'Id'] || '', origName = formOrig[category] || '';
  const old = state.gear.find(g => g.id === origId);
  let extra = '';
  if (!items.some(g => g.id === origId)) {
    if (old) extra = option(old.id, `${origName || gearLabel(old)} (removed from setup)`);
    else if (origName) extra = option(KEEP, `${origName} (not in your setup)`);
  }
  sel.innerHTML = option('', items.length ? 'None' : `No ${c.plural} yet`)
    + items.map(g => option(g.id, gearLabel(g))).join('')
    + extra
    + option(ADD, `+ Add a ${c.label.toLowerCase()}…`);
  sel.value = selected;
  if (sel.selectedIndex < 0) sel.value = selected === origId && origName ? KEEP : '';
  sel.dataset.value = sel.value; // to go back to if adding new gear is cancelled
}

// "+ Add…" in the brew form opens the add-equipment popup on top; the new gear is then chosen
GEAR_SELECTS.forEach(category => {
  const sel = form.elements.namedItem(category + 'Id');
  sel.onchange = () => {
    if (sel.value !== ADD) { sel.dataset.value = sel.value; return; }
    const before = sel.dataset.value;
    sel.value = before; // until the new gear is saved
    openGearForm(null, category, item => fillGearSelect(category, item ? item.id : before));
  };
});

// The Others tick boxes; `checked` is a list of gear ids
function fillOthers(checked) {
  const items = activeGear('other');
  const gone = (formOrig.others || []).filter(o => o.name && !items.some(g => g.id === o.id));
  const box = (id, text) =>
    `<label class="check"><input type="checkbox" value="${escapeHtml(id)}"${checked.includes(id) ? ' checked' : ''}>${escapeHtml(text)}</label>`;
  $('othersPick').innerHTML = (items.map(g => box(g.id, othersLabel(g))).join('')
    + gone.map(o => box(o.id, `${o.name} (removed from setup)`)).join(''))
    || '<span class="gear-sub">No other gear yet</span>';
}
$('addOther').onclick = () => {
  const checked = [...$('othersPick').querySelectorAll('input:checked')].map(box => box.value);
  openGearForm(null, 'other', item => { if (item) fillOthers([...checked, item.id]); });
};

// ----- Choosing a bean in the brew form -----
// The button shows which bean is linked
function drawBeanPickBtn() {
  const bean = state.beans.find(b => b.id === form.beanId.value);
  $('beanPickBtn').textContent = bean
    ? `My Beans: ${bean.name}${bean.archived ? ' (removed)' : ''} ▾`
    : 'Choose from My Beans';
}

// Fills the Coffee fields from the bean (replacing what's there) and links it
function pickBean(bean) {
  form.beanId.value = bean ? bean.id : '';
  if (bean) {
    form.bean.value = bean.name;
    BEAN_DETAILS.forEach(k => form[k].value = k === 'roastDate' ? toDisplayDate(bean[k]) : bean[k] || '');
    checkDate(form.roastDate);
  }
  drawBeanPickBtn();
}

// Your beans, narrowed by the search box (accents, spaces and symbols are ignored)
function drawBeanPicks() {
  const words = $('beanPickQ').value.split(/\s+/).map(searchKey).filter(Boolean);
  const matches = activeBeans().filter(b =>
    words.every(w => searchKey(`${b.name} ${b.roaster} ${b.origin} ${b.variety} ${b.process}`).includes(w)));
  $('beanPickList').innerHTML = matches.length
    ? matches.map(b => {
        const sub = beanSub(b);
        return `
          <button type="button" class="gear-result${b.id === form.beanId.value ? ' current' : ''}" data-bean-id="${escapeHtml(b.id)}">
            <span class="gear-name">${escapeHtml(b.name)}</span>
            ${sub ? `<span class="gear-sub">${escapeHtml(sub)}</span>` : ''}
          </button>`;
      }).join('')
    : `<div class="gear-empty">${state.beans.some(b => !b.archived) ? 'No matches' : 'No beans yet. Add one below.'}</div>`;
}

$('beanPickBtn').onclick = () => {
  $('beanPickQ').value = '';
  drawBeanPicks();
  $('beanPickDlg').showModal();
};
$('beanPickQ').oninput = drawBeanPicks;
// Enter picks the top bean
$('beanPickQ').onkeydown = (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  $('beanPickList').querySelector('[data-bean-id]')?.click();
};
$('beanPickList').onclick = (e) => {
  const btn = e.target.closest('[data-bean-id]');
  if (!btn) return;
  pickBean(state.beans.find(b => b.id === btn.dataset.beanId));
  $('beanPickDlg').close();
};
$('beanPickNone').onclick = () => { pickBean(null); $('beanPickDlg').close(); };
$('beanPickCloseBtn').onclick = () => $('beanPickDlg').close();
// "+ Add a new bean" opens the bean form on top; the new bean is then picked
$('beanPickNew').onclick = () => {
  $('beanPickDlg').close();
  openBeanForm(null, item => { if (item) pickBean(item); });
};
