// The Coffee Setup page (your equipment) and the add/edit equipment popup.
import { $, escapeHtml, factHtml, searchKey } from './utils.js';
import { state } from './state.js';
import { cacheBrews, uploadBrews, cacheGear, uploadGear, deleteRowOnline } from './sync.js';

// ---------- Coffee Setup (your equipment) ----------
// Each item looks like { id, category, type, brand, name, url, notes, source, archived }.
// `type` is only used for Others (Scale, Server…). Items that past brews use are never
// erased: deleting one marks it `archived`, which hides it but keeps those brews linked.
export const GEAR_CATEGORIES = [
  // `example` fills the grey hint text in the add-equipment form: [search, brand, name]
  { key: 'brewer', label: 'Brewer', plural: 'brewers', example: ['Hario V60', 'Hario', 'V60'] },
  { key: 'grinder', label: 'Grinder', plural: 'grinders', example: ['Mahlkönig EK43', 'Mahlkönig', 'EK43'] },
  { key: 'filter', label: 'Filter', plural: 'filters', example: ['V60 Paper Filters 01', 'Hario', 'V60 Paper Filters 01'] },
  { key: 'other', label: 'Others', plural: 'other gear', example: ['Acaia Pearl', 'Acaia', 'Pearl'] },
];
export const GEAR_SELECTS = ['brewer', 'grinder', 'filter']; // the ones with a dropdown in the brew form
const GEAR_TYPES = ['Scale', 'Kettle', 'Server', 'Thermometer', 'Timer', 'Refractometer', 'Water', 'Cup', 'Tool'];
export const KEEP = 'keep', ADD = 'add'; // special dropdown choices: keep the brew's old name / add new gear

// Saving or deleting gear redraws the whole app. The page that owns render() hands it over
// through setRedraw, so this file never imports it (that would make a loop of imports).
let redraw = () => {};
export const setRedraw = (fn) => { redraw = fn; };

// Popular equipment, used for the "Find a product" suggestions: [category, brand, name, type for Others]
const GEAR_CATALOG = [
  ['brewer', 'Hario', 'V60 01'], ['brewer', 'Hario', 'V60 02'], ['brewer', 'Hario', 'Switch'],
  ['brewer', 'Kalita', 'Wave 155'], ['brewer', 'Kalita', 'Wave 185'],
  ['brewer', 'Origami', 'Dripper S'], ['brewer', 'Origami', 'Dripper M'],
  ['brewer', 'Chemex', 'Classic 6-Cup'], ['brewer', 'April', 'Brewer'], ['brewer', 'Orea', 'Brewer'],
  ['brewer', 'Kono', 'Meimon Dripper'], ['brewer', 'Cafec', 'Flower Dripper'], ['brewer', 'Clever', 'Coffee Dripper'],
  ['brewer', 'AeroPress', 'Original'], ['brewer', 'AeroPress', 'Go'], ['brewer', 'AeroPress', 'XL'],
  ['brewer', 'Fellow', 'Stagg [X] Dripper'], ['brewer', 'Timemore', 'Crystal Eye Dripper'], ['brewer', 'Bee House', 'Dripper'],
  ['grinder', 'Timemore', 'Chestnut C2'], ['grinder', 'Timemore', 'Chestnut C3'], ['grinder', 'Timemore', 'Chestnut C3S'],
  ['grinder', 'Timemore', 'Sculptor 064S'], ['grinder', 'Timemore', 'Sculptor 078'], ['grinder', 'Timemore', 'Sculptor 078S'],
  ['grinder', 'Comandante', 'C40 MK4'],
  ['grinder', '1Zpresso', 'JX-Pro'], ['grinder', '1Zpresso', 'K-Ultra'], ['grinder', '1Zpresso', 'ZP6 Special'], ['grinder', '1Zpresso', 'Q2'],
  ['grinder', 'Baratza', 'Encore'], ['grinder', 'Baratza', 'Encore ESP'], ['grinder', 'Baratza', 'Virtuoso+'],
  ['grinder', 'Fellow', 'Ode Gen 2'], ['grinder', 'Fellow', 'Opus'],
  ['grinder', 'Hario', 'Skerton Pro'], ['grinder', 'Kinu', 'M47'], ['grinder', 'Kingrinder', 'K6'],
  ['grinder', 'Option-O', 'Lagom P64'], ['grinder', 'Option-O', 'Lagom Mini'],
  ['grinder', 'Niche', 'Zero'], ['grinder', 'Niche', 'Duo'], ['grinder', 'Turin', 'DF64'],
  ['grinder', 'Mahlkönig', 'EK43'], ['grinder', 'Mahlkönig', 'X54'], ['grinder', 'Weber Workshops', 'EG-1'],
  ['grinder', 'Wilfa', 'Uniform'], ['grinder', 'Kalita', 'Nice Cut G'], ['grinder', 'Fuji Royal', 'R-220'],
  ['grinder', 'Eureka', 'Mignon Specialita'],
  ['filter', 'Hario', 'V60 Paper Filters 01'], ['filter', 'Hario', 'V60 Paper Filters 02'],
  ['filter', 'Kalita', 'Wave Filter 155'], ['filter', 'Kalita', 'Wave Filter 185'],
  ['filter', 'Cafec', 'Abaca Paper Filter'], ['filter', 'Cafec', 'T-90 Paper Filter'],
  ['filter', 'Sibarist', 'FAST Cone Filter'], ['filter', 'Chemex', 'Bonded Filters'], ['filter', 'April', 'Paper Filters'],
  ['filter', 'AeroPress', 'Paper Micro-Filters'], ['filter', 'Able', 'Kone'], ['filter', 'Melitta', 'Original Filter Papers 1x4'],
  ['other', 'Fellow', 'Stagg EKG', 'Kettle'], ['other', 'Fellow', 'Stagg EKG Pro', 'Kettle'], ['other', 'Fellow', 'Corvo EKG', 'Kettle'],
  ['other', 'Hario', 'Buono Kettle', 'Kettle'], ['other', 'Hario', 'V60 Drip Kettle Air', 'Kettle'],
  ['other', 'Bonavita', 'Variable Temperature Gooseneck Kettle', 'Kettle'], ['other', 'Brewista', 'Artisan Gooseneck Kettle', 'Kettle'],
  ['other', 'Timemore', 'Fish Smart Electric Kettle', 'Kettle'], ['other', 'Cosori', 'Gooseneck Electric Kettle', 'Kettle'],
  ['other', 'OXO', 'Adjustable Temperature Pour-Over Kettle', 'Kettle'],
  ['other', 'Acaia', 'Pearl', 'Scale'], ['other', 'Acaia', 'Lunar', 'Scale'], ['other', 'Felicita', 'Arc', 'Scale'],
  ['other', 'Timemore', 'Black Mirror Basic 2', 'Scale'], ['other', 'Hario', 'V60 Drip Scale', 'Scale'], ['other', 'Fellow', 'Tally Pro', 'Scale'],
  ['other', 'Hario', 'V60 Range Server', 'Server'], ['other', 'ThermoWorks', 'Thermapen ONE', 'Thermometer'],
  ['other', 'DiFluid', 'R2 Extract', 'Refractometer'], ['other', 'Melodrip', 'Melodrip', 'Tool'],
  ['other', 'Third Wave Water', 'Mineral Packets', 'Water'],
].map(([category, brand, name, type = '']) => ({ category, brand, name, type }));

// "Hario" + "V60 02" → "Hario V60 02" (without repeating the brand if the name already starts with it)
export function gearLabel(g) {
  const brand = (g.brand || '').trim(), name = (g.name || '').trim();
  return brand && !name.toLowerCase().startsWith(brand.toLowerCase()) ? `${brand} ${name}`.trim() : name || brand;
}
export const othersLabel = (g) => g.type ? `${gearLabel(g)} (${g.type})` : gearLabel(g);
export const activeGear = (category) => state.gear.filter(g => g.category === category && !g.archived)
  .sort((a, b) => gearLabel(a).localeCompare(gearLabel(b)));
function brewsUsing(item) {
  return state.brews.filter(b => item.category === 'other'
    ? (b.others || []).some(o => o.id === item.id)
    : b[item.category + 'Id'] === item.id);
}

// The Coffee Setup page: one section per category, each a grid of cards (like the Brew Log)
export function renderSetup() {
  $('gearGroups').innerHTML = GEAR_CATEGORIES.map(c => {
    const items = activeGear(c.key);
    return `
      <section class="day">
        <h2 class="day-head">${c.label}${items.length ? `<span>${items.length}</span>` : ''}</h2>
        ${items.length ? `<div class="grid">${items.map(g => {
          const used = brewsUsing(g).length;
          return `
            <div class="card" data-gear-id="${escapeHtml(g.id)}">
              <h3>${escapeHtml(gearLabel(g))}</h3>
              ${g.type ? `<div class="sub">${escapeHtml(g.type)}</div>` : ''}
              <ul class="facts">
                ${factHtml('cup', used ? `Used in ${used} brew${used > 1 ? 's' : ''}` : 'Not used yet')}
              </ul>
            </div>`;
        }).join('')}</div>` : `<div class="gear-empty">No ${c.plural} yet</div>`}
      </section>`;
  }).join('');
}
// One add button for every category: the category is chosen first in the popup
$('addGearBtn').onclick = $('gearFabBtn').onclick = () => openGearForm(null, GEAR_CATEGORIES[0].key);
$('gearGroups').onclick = (e) => {
  const row = e.target.closest('[data-gear-id]');
  if (row) openGearForm(state.gear.find(g => g.id === row.dataset.gearId));
};

// ----- The add/edit equipment popup -----
const gearForm = $('gearForm');
const gearField = (name) => gearForm.elements.namedItem(name);
let editingGearId = null;
let gearSource = 'manual'; // becomes 'catalog' when a suggestion is picked
let gearDone = null;       // when opened from the brew form: told about the new gear (or null if none)

$('gearCategory').innerHTML = GEAR_CATEGORIES.map(c => `<option value="${c.key}">${c.label}</option>`).join('');
$('gearTypeList').innerHTML = GEAR_TYPES.map(t => `<option>${t}</option>`).join('');

// "Type" (Scale, Server…) is only asked for Others, and the grey examples match the category
function updateGearType() {
  const c = GEAR_CATEGORIES.find(c => c.key === $('gearCategory').value);
  $('gearTypeField').hidden = c.key !== 'other';
  const [search, brand, name] = c.example;
  $('gearQ').placeholder = `e.g. ${search}`;
  gearField('brand').placeholder = `e.g. ${brand}`;
  gearField('name').placeholder = `e.g. ${name}`;
}
$('gearCategory').onchange = () => { updateGearType(); drawGearResults(); };

// `onDone` is for adding gear from the brew form: the category is fixed, and
// onDone(newGear) is called once, on Save (or with null if the popup is closed without saving)
export function openGearForm(item, category, onDone = null) {
  gearForm.reset();
  gearDone = onDone;
  editingGearId = item ? item.id : null;
  gearSource = item?.source || 'manual';
  $('gearTitle').textContent = item ? 'Edit equipment' : 'Add equipment';
  $('gearDeleteBtn').hidden = !item;
  $('gearSearch').hidden = !!item; // searching is for adding new gear
  const data = item || { category };
  for (const el of gearForm.elements) {
    if (el.name && el.name in data) el.value = data[el.name] ?? '';
  }
  // Gear that past brews use stays in its category, so those brews stay linked correctly
  $('gearCategory').disabled = !!onDone || (!!item && brewsUsing(item).length > 0);
  updateGearType();
  drawGearResults();
  $('gearDlg').showModal();
}

// Suggestions from GEAR_CATALOG as you type; every word typed must appear.
// Accents, spaces and symbols are ignored, so "mahlkonig" or "v60-02" still match.
// Only products in the chosen category are shown.
function drawGearResults() {
  const words = $('gearQ').value.split(/\s+/).map(searchKey).filter(Boolean);
  $('gearResults').hidden = !words.length;
  if (!words.length) return;
  const category = $('gearCategory').value;
  const matches = GEAR_CATALOG
    .map((p, i) => ({ ...p, i }))
    .filter(p => p.category === category
      && words.every(w => searchKey(`${p.brand} ${p.name} ${p.type}`).includes(w)))
    .slice(0, 8);
  $('gearResults').innerHTML = matches.length
    ? matches.map(p => `
        <button type="button" class="gear-result" data-i="${p.i}">
          <span>${escapeHtml(gearLabel(p))}</span>
          <span class="gear-sub">${escapeHtml(p.type || GEAR_CATEGORIES.find(c => c.key === p.category).label)}</span>
        </button>`).join('')
    : '<div class="gear-empty">No matches. Fill in the details below instead.</div>';
}

// Picking a suggestion fills in the form; everything stays editable
function pickCatalogItem(p) {
  gearField('category').value = p.category;
  gearField('brand').value = p.brand;
  gearField('name').value = p.name;
  gearField('type').value = p.type;
  gearSource = 'catalog';
  $('gearQ').value = '';
  updateGearType();
  drawGearResults();
}

$('gearQ').oninput = drawGearResults;
// Enter picks the top suggestion instead of saving the form
$('gearQ').onkeydown = (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  $('gearResults').querySelector('[data-i]')?.click();
};
$('gearResults').onclick = (e) => {
  const btn = e.target.closest('[data-i]');
  if (btn) pickCatalogItem(GEAR_CATALOG[btn.dataset.i]);
};

// After renaming gear, offer to change the name saved on past brews too
function renameInBrews(before, item) {
  const name = gearLabel(item);
  if (name === gearLabel(before) && (item.type || '') === (before.type || '')) return;
  const used = brewsUsing(item);
  if (!used.length || !confirm(`Also change the name on ${used.length} past brew(s) to "${name}"?`)) return;
  used.forEach(b => {
    if (item.category === 'other') b.others = b.others.map(o => o.id === item.id ? { ...o, name, type: item.type || '' } : o);
    else b[item.category] = name;
  });
  cacheBrews();
  uploadBrews(used);
}

gearForm.onsubmit = () => {
  const f = Object.fromEntries(new FormData(gearForm));
  for (const k in f) f[k] = f[k].trim();
  let item;
  if (editingGearId) {
    const i = state.gear.findIndex(g => g.id === editingGearId);
    if (i < 0) return;
    const before = state.gear[i];
    item = state.gear[i] = { ...before, ...f };
    if (item.category !== 'other') item.type = '';
    renameInBrews(before, item);
  } else {
    // The category is read directly: when it's fixed (disabled), the form leaves it out
    item = { id: crypto.randomUUID(), ...f, category: $('gearCategory').value, source: gearSource, archived: false };
    if (item.category !== 'other') item.type = '';
    state.gear.push(item);
  }
  cacheGear();
  redraw();
  uploadGear([item]);
  finishGearForm(editingGearId ? null : item);
};

$('gearDeleteBtn').onclick = () => {
  const item = state.gear.find(g => g.id === editingGearId);
  if (!item) return;
  const used = brewsUsing(item).length;
  const question = used
    ? `Remove "${gearLabel(item)}" from your setup? The ${used} brew(s) that used it will still show it.`
    : `Delete "${gearLabel(item)}"?`;
  if (!confirm(question)) return;
  $('gearDlg').close();
  if (used) item.archived = true; // hidden, but kept so old brews stay linked
  else state.gear = state.gear.filter(g => g !== item);
  cacheGear();
  redraw();
  if (used) uploadGear([item]);
  else deleteRowOnline('equipment', item.id);
};
function finishGearForm(item) {
  const done = gearDone;
  gearDone = null;
  if (done) done(item);
}
$('gearCloseBtn').onclick = () => { finishGearForm(null); $('gearDlg').close(); };
$('gearDlg').addEventListener('close', () => finishGearForm(null)); // e.g. closed with Esc
