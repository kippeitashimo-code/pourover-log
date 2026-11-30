// Month calendar: the date filter's and the forms' date pickers.
import { today, toDisplayDate, toSavedDate } from './utils.js';
import { state } from './state.js';

export const CAL_ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
const pad2 = (n) => String(n).padStart(2, '0');
// Draws a month calendar into `box` and returns { open, close, draw, month }.
//   input:     the yyyy/mm/dd text field it reads the picked day from
//   onlyBrewDays: true → only days with brews are tinted and can be picked
//   clearLabel: text of the button that empties the field
//   onPick(date): called with "YYYY-MM-DD", or '' when cleared
export function makeCalendar(box, { input, onlyBrewDays, clearLabel, onPick }) {
  const cal = { month: '' }; // the month on show, as "YYYY-MM"
  cal.draw = () => {
    const [y, m] = cal.month.split('-').map(Number);
    const brewDays = new Set(state.brews.map(b => b.brewDate).filter(Boolean));
    // The typed day is selected; with no full date typed, today is selected
    const typed = toSavedDate(input().value.trim());
    const picked = /^\d{4}-\d{2}-\d{2}$/.test(typed) ? typed : today();
    const blanks = new Date(y, m - 1, 1).getDay(); // empty cells before the 1st (weeks start on Sunday)
    const daysInMonth = new Date(y, m, 0).getDate();
    const title = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(w => `<span class="wd">${w}</span>`).join('');
    cells += '<span></span>'.repeat(blanks);
    for (let d = 1; d <= daysInMonth; d++) {
      const date = `${y}-${pad2(m)}-${pad2(d)}`;
      const has = onlyBrewDays && brewDays.has(date);
      const off = onlyBrewDays && !has;
      cells += `<button type="button" class="d${has ? ' has' : ''}${date === picked ? ' picked' : ''}" data-date="${date}"${off ? ' disabled' : ''}>${d}</button>`;
    }
    box.classList.toggle('any-day', !onlyBrewDays);
    box.innerHTML = `
      <div class="cal-head">
        <button type="button" data-step="-1" aria-label="Previous month">‹</button>
        <span>${title}</span>
        <button type="button" data-step="1" aria-label="Next month">›</button>
      </div>
      <div class="cal-grid">${cells}</div>
      <div class="cal-foot"><button type="button" data-clear>${clearLabel}</button></div>`;
  };
  cal.open = () => {
    // Start on the typed month, otherwise this month
    const typed = toSavedDate(input().value.trim());
    cal.month = (/^\d{4}-\d{2}/.test(typed) ? typed : today()).slice(0, 7);
    cal.draw();
    box.hidden = false;
  };
  cal.close = () => { box.hidden = true; };
  box.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.step) {
      const [y, m] = cal.month.split('-').map(Number);
      const next = new Date(y, m - 1 + Number(btn.dataset.step), 1);
      cal.month = `${next.getFullYear()}-${pad2(next.getMonth() + 1)}`;
      cal.draw();
      return;
    }
    input().value = btn.dataset.date ? toDisplayDate(btn.dataset.date) : '';
    cal.close();
    onPick(btn.dataset.date || '');
  };
  return cal;
}
