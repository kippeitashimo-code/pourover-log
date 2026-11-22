// Small helpers used all over the app.
// None of them touch your brews, beans or equipment, so any file can use them.

export const $ = (id) => document.getElementById(id);

// Today's date on this device as "YYYY-MM-DD" (not UTC, which can already be tomorrow)
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Dates are saved as 2026-10-23 (sorts correctly) but shown as 2026/10/23
export const toDisplayDate = (d) => (d || '').replaceAll('-', '/');
export const toSavedDate = (d) => (d || '').replaceAll('/', '-');
// Date fields: type digits only and the slashes are added for you.
// "20261023" → 2026/10/23
export function formatDate(value) {
  const d = value.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join('/');
}
export function isValidDate(value) {
  if (!value) return true; // empty is fine
  const m = value.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!m) return false;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`);
  return date.getMonth() + 1 === Number(m[2]) && date.getDate() === Number(m[3]);
}
export function checkDate(input) {
  input.setCustomValidity(isValidDate(input.value) ? '' : 'Enter a full date, like 2026/10/23');
}
// Whole days from a "YYYY-MM-DD" date to today (or to another date)
export function daysSince(date, until = today()) {
  if (!date) return null;
  return Math.round((new Date(until + 'T00:00:00') - new Date(date + 'T00:00:00')) / 86400000);
}
// Tasting scores, each 1–10 (0 = not scored yet)
export const TASTES = [['body', 'Body'], ['acidity', 'Acidity'], ['sweetness', 'Sweetness'], ['bitterness', 'Bitterness'], ['clarity', 'Clarity']];
const SHORT_TASTES = { sweetness: 'Sweet', bitterness: 'Bitter' }; // shorter names for the small chart on the cards
// Older brews had a 1–5 star "rating" instead of "overall", so double it
export const overallOf = (b) => 'overall' in b ? b.overall || 0 : (b.rating || 0) * 2;
// Overall score as a bar along the card's top edge (nothing when not scored)
// Its colour slides from red (0) through yellow to green (10)
export const scoreBarHtml = (n) => !n ? '' : `<div class="score-bar" role="img" aria-label="Overall ${n}/10" title="Overall ${n}/10"><span style="width:${n * 10}%; background:hsl(${n * 12} 72% 46%)"></span></div>`;
// Tasting scores (all but Overall) are 1–5. Older brews scored them 1–10, so halve those
export const TASTE_MAX = 5;
export const tasteOf = (b, key) => b.tasteScale === TASTE_MAX ? b[key] || 0 : Math.ceil((b[key] || 0) / 2);
const tasteLine = (b) => TASTES.filter(([key]) => tasteOf(b, key)).map(([key, label]) => `${label} ${tasteOf(b, key)}`).join(' · ');
// Pentagon chart of the five tasting scores. Corners go clockwise from the top
// (Body, Acidity, Sweetness, Bitterness, Clarity); 5 is the outer edge, unscored sits in the middle.
export function radarSvg(b, big = false) {
  const R = 70;
  const at = (i, n) => {
    const angle = -Math.PI / 2 + i * 2 * Math.PI / TASTES.length;
    return [Math.cos(angle) * R * n / TASTE_MAX, Math.sin(angle) * R * n / TASTE_MAX];
  };
  const polygon = (n) => TASTES.map((_, i) => at(i, typeof n === 'function' ? n(i) : n).map(v => v.toFixed(1)).join(',')).join(' ');
  const value = (i) => Math.min(TASTE_MAX, Math.max(0, Number(tasteOf(b, TASTES[i][0])) || 0));
  const rings = (big ? [1, 2, 3, 4, 5] : [2.5, 5]).map(n => `<polygon class="ring" points="${polygon(n)}"/>`).join('');
  const spokes = TASTES.map((_, i) => { const [x, y] = at(i, TASTE_MAX); return `<line class="spoke" x1="0" y1="0" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const dots = TASTES.map((_, i) => { if (!value(i)) return ''; const [x, y] = at(i, value(i)); return `<circle class="pt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`; }).join('');
  // Names just outside each corner: with the score in the large version, name only on the cards
  const names = TASTES.map(([key, label], i) => {
    if (!big) {
      label = SHORT_TASTES[key] || label;
      const [x, y] = at(i, TASTE_MAX);
      const side = y < 0 && Math.abs(x) > 5; // the two upper side corners: put the name beside them
      const tx = side ? x + Math.sign(x) * 8 : x;
      const ty = side ? y : y + Math.sign(y) * 14;
      // the bottom two names point away from each other so long names don't touch
      const anchor = Math.abs(x) < 5 ? 'middle' : x > 0 ? 'start' : 'end';
      return `<text x="${(side ? tx : tx - Math.sign(x) * 12).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle">${label}</text>`;
    }
    const [x, y] = at(i, TASTE_MAX * 1.15);
    const anchor = x > 5 ? 'start' : x < -5 ? 'end' : 'middle';
    const dy = y < -R ? -4 : y > R / 2 ? 8 : 0;
    return `<text x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle">${label} <tspan>${value(i) || '–'}</tspan></text>`;
  }).join('');
  const viewBox = big ? '-140 -95 280 180' : '-142 -94 284 178';
  return `<svg class="radar" viewBox="${viewBox}" role="img" aria-label="${escapeHtml(tasteLine(b) || 'No tasting scores yet')}">
    ${rings}${spokes}<polygon class="shape" points="${polygon(value)}"/>${dots}${names}</svg>`;
}
// Small line icons for the brewer / ratio / temperature / time list on the cards
const FACT_ICONS = {
  // A cone dripper sitting on a cup rim
  brewer: '<path d="M4 5h16l-5 9H9z"/><path d="M9 14v3h6v-3"/><path d="M5 20h14"/>',
  // A balance scale: coffee against water
  ratio: '<path d="M12 4v16"/><path d="M8 20h8"/><path d="M5 7h14"/><path d="M5 7l-3 6a3 3 0 0 0 6 0z"/><path d="M19 7l-3 6a3 3 0 0 0 6 0z"/>',
  // A thermometer
  temp: '<path d="M14 14.8V4.5a2 2 0 0 0-4 0v10.3a4 4 0 1 0 4 0z"/><path d="M12 11v6"/>',
  // A clock
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  // A flame (roast date, on My Beans)
  roast: '<path d="M12 3c1 3 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 0 2 1 3 2 3 0-3-1-5.5.5-8z"/>',
  // A cup (how many brews used the bean, on My Beans)
  cup: '<path d="M4 9h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M5 21h11"/>',
};
export const factHtml = (icon, text) => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${FACT_ICONS[icon]}</svg><span>${text}</span></li>`;
export const ratio = (dose, water) => (dose > 0 && water > 0) ? `1:${(water / dose).toFixed(1)}` : '—';
export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Makes search forgiving: "Mahlkönig V60-02" → "mahlkonigv6002" (no accents, spaces or symbols)
export const searchKey = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
