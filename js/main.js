// The app starts here: signing in and out, the + menu, the filter panel,
// switching pages, and backup (export / import). index.html loads this file.
import { $, today } from './utils.js';
import { state } from './state.js';
import {
  db, loadCache, cacheKey, gearCacheKey, beanCacheKey,
  cacheBrews, fetchAll, uploadBrews, offerLocalUpload,
} from './sync.js';
import { photoUrls } from './photos.js';
import { setRedraw } from './setup.js';
import { setRedraw as setBeansRedraw } from './beans.js';
import { render, openForm } from './brews.js';

// Saving or deleting gear or a bean redraws everything
setRedraw(render);
setBeansRedraw(render);

// ---------- Signing in & out ----------
// Get the latest brews, equipment and beans from the server, and redraw if they arrived
async function refresh() {
  if (await fetchAll()) render();
}

async function showSignedIn() {
  $('authView').hidden = true;
  $('appView').hidden = false;
  $('userEmail').textContent = state.user.email;
  showPage();
  state.brews = loadCache(cacheKey());
  state.gear = loadCache(gearCacheKey());
  state.beans = loadCache(beanCacheKey());
  render();
  await offerLocalUpload();
  await refresh();
}

function showSignedOut() {
  $('appView').hidden = true;
  $('authView').hidden = false;
  state.brews = [];
  state.gear = [];
  state.beans = [];
  photoUrls.clear();
  // Start the next sign-in on the Brew Log page
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

db.auth.onAuthStateChange((event, session) => {
  const newUser = session?.user || null;
  // A token refresh for the same person: nothing to do (but always draw the first screen)
  if (event !== 'INITIAL_SESSION' && newUser?.id === state.user?.id) return;
  state.user = newUser;
  // setTimeout lets Supabase finish its own work before we query the database
  setTimeout(() => state.user ? showSignedIn() : showSignedOut(), 0);
});

function authMessage(text, isError = false) {
  $('authMsg').textContent = text;
  $('authMsg').className = 'msg' + (isError ? ' err' : '');
}

$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  authMessage('Signing in…');
  const { error } = await db.auth.signInWithPassword({
    email: $('authEmail').value.trim(),
    password: $('authPassword').value,
  });
  authMessage(error ? error.message : '', !!error);
};

$('signUpBtn').onclick = async () => {
  if (!$('authForm').reportValidity()) return;
  authMessage('Creating account…');
  const { data, error } = await db.auth.signUp({
    email: $('authEmail').value.trim(),
    password: $('authPassword').value,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) return authMessage(error.message, true);
  if (!data.session) authMessage('Almost done! Check your email and click the confirmation link, then sign in here.');
};

$('logoutBtn').onclick = async () => {
  try {
    localStorage.removeItem(cacheKey());
    localStorage.removeItem(gearCacheKey());
    localStorage.removeItem(beanCacheKey());
  } catch {}
  await db.auth.signOut();
};

// When you come back to the app (e.g. switch tabs or reopen it on your phone), grab the latest brews
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.user) refresh();
});

// ---------- Floating + button (phones) ----------
function setFabOpen(open) {
  $('fab').classList.toggle('open', open);
  $('fabBtn').setAttribute('aria-expanded', open);
  $('fabBtn').setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  document.querySelectorAll('.fab-item').forEach(item => item.tabIndex = open ? 0 : -1);
}
$('fabBtn').onclick = () => setFabOpen(!$('fab').classList.contains('open'));
$('fabNew').onclick = () => { setFabOpen(false); openForm(null, 'new'); };
$('fabImport').onclick = () => { setFabOpen(false); $('importFile').click(); };

// ---------- Search & filter panel ----------
function setFiltersOpen(open) {
  $('filterPanel').classList.toggle('open', open);
  $('filterPanel').inert = !open; // while folded away, its fields can't be tabbed into
  $('filterBtn').setAttribute('aria-expanded', open);
  // With a mouse, jump straight to the search box (skipped on phones so the keyboard doesn't pop up)
  if (open && matchMedia('(pointer: fine)').matches) $('q').focus({ preventScroll: true });
}
$('filterBtn').onclick = () => setFiltersOpen(!$('filterPanel').classList.contains('open'));

// ---------- Pages & bottom navigation bar ----------
// The page you're on is kept in the address (#log, #beans, #setup, #account), so the back
// button and reloading the page work as you'd expect. Anything else shows the Brew Log.
const PAGES = ['log', 'beans', 'setup', 'account'];
const scrollPositions = {};
let currentPage = null;

function showPage() {
  const hash = location.hash.slice(1);
  const page = PAGES.includes(hash) ? hash : 'log';
  if (currentPage) scrollPositions[currentPage] = scrollY;
  PAGES.forEach(p => {
    $(`page-${p}`).hidden = p !== page;
    if (p === page) $(`tab-${p}`).setAttribute('aria-current', 'page');
    else $(`tab-${p}`).removeAttribute('aria-current');
  });
  setFabOpen(false);
  setBrandAway(false);
  // Come back to where you were on each page (e.g. halfway down the brew list)
  if (page !== currentPage) scrollTo(0, scrollPositions[page] || 0);
  currentPage = page;
}
window.addEventListener('hashchange', showPage);

// The Brewbook logo at the top hides while you scroll down and comes back as soon as you scroll up
function setBrandAway(away) { document.body.classList.toggle('brand-away', away); }
let lastScrollY = scrollY, scrollQueued = false;
window.addEventListener('scroll', () => {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => {
    scrollQueued = false;
    const y = scrollY, moved = y - lastScrollY;
    if (y < 60) setBrandAway(false);           // near the top: always shown
    else if (moved > 8) setBrandAway(true);    // scrolling down
    else if (moved < -8) setBrandAway(false);  // scrolling up
    else return;                             // tiny move: wait until it adds up
    lastScrollY = y;
  });
}, { passive: true });

// Tapping anywhere else, or pressing Escape, closes the + menu
document.addEventListener('click', (e) => {
  if (!$('fab').contains(e.target)) setFabOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setFabOpen(false);
});
$('list').onclick = (e) => {
  const item = e.target.closest('[data-id]');
  if (item) openForm(state.brews.find(b => b.id === item.dataset.id), 'edit');
};
['q', 'sort'].forEach(id => $(id).oninput = render);

// ---------- Backup: export / import ----------
$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(state.brews, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `brewbook-${today()}.json`;
  a.click();
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const incoming = JSON.parse(await file.text());
    const known = new Set(state.brews.map(b => b.id));
    const added = incoming.filter(b => b.id && !known.has(b.id));
    state.brews.push(...added);
    cacheBrews();
    render();
    if (added.length) uploadBrews(added);
    alert(`Imported ${added.length} brew(s).`);
  } catch {
    alert('That file could not be read.');
  }
  e.target.value = '';
};
