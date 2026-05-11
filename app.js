const els = {
  themeSwitcher: document.getElementById('theme-switcher'),
  langSwitcher: document.getElementById('lang-switcher'),
  country: document.getElementById('country'),
  marque: document.getElementById('marque'),
  model: document.getElementById('model'),
  emptyState: document.getElementById('empty-state'),
  quickPicksRow: document.getElementById('quick-picks-row'),
  mapEmpty: document.getElementById('map-empty'),
  scopeSummary: document.getElementById('scope-summary'),
  sectionNav: document.getElementById('section-nav'),
  clubsSection: document.getElementById('clubs-section'),
  clubs: document.getElementById('clubs'),
  knowledgebaseSection: document.getElementById('knowledgebase-section'),
  knowledgebase: document.getElementById('knowledgebase'),
  suppliersSection: document.getElementById('suppliers-section'),
  suppliers: document.getElementById('suppliers'),
  partsForm: document.getElementById('parts-form'),
  partsQuery: document.getElementById('parts-query'),
  garagesSection: document.getElementById('garages-section'),
  garagesList: document.getElementById('garages-list'),
  map: document.getElementById('map'),
  marketplacesSection: document.getElementById('marketplaces-section'),
  marketplaces: document.getElementById('marketplaces'),
  disclaimer: document.getElementById('disclaimer'),
  lastUpdated: document.getElementById('last-updated'),
  umbrella: document.getElementById('umbrella'),
  iosHint: document.querySelector('.ios-install-hint'),
};

const STORAGE_KEY = 'cch:lastSelection';
const LANG_KEY = 'cch:lang';
const THEME_KEY = 'cch:theme';
const RECENT_KEY = 'cch:recentPicks';
const RECENT_MAX = 3;
const DEFAULT_COUNTRY = 'uk';
const SUPPORTED_LANGS = ['en', 'fr', 'de'];
const SUPPORTED_THEMES = ['dark', 'light'];
const FALLBACK_LANG = 'en';
const DEFAULT_THEME = 'dark';

let data = null;
let currentLang = FALLBACK_LANG;
let leafletMap = null;
let markerLayer = null;
let garageIcon = null;

const COUNTRY_VIEWS = {
  uk: { center: [54.5, -2.5], zoom: 5 },
  us: { center: [39, -98], zoom: 4 },
  fr: { center: [46.5, 2.5], zoom: 5 },
  de: { center: [51.0, 10.4], zoom: 5 },
};

init().catch(err => {
  console.error('Failed to start app:', err);
  els.emptyState.textContent = data
    ? t('errorLoading')
    : 'Sorry — could not load the data. Please refresh.';
});

async function init() {
  // Apply theme as early as possible to avoid a flash of dark on light visits
  applyTheme(detectTheme());

  // Register the service worker (offline support, app-shell caching).
  // Wrapped so a failure here never blocks the rest of the app from loading.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(err => {
        console.warn('Service worker registration failed:', err);
      });
    });
  }

  const res = await fetch('data.json');
  if (!res.ok) throw new Error(`data.json HTTP ${res.status}`);
  data = await res.json();

  currentLang = detectLanguage();

  populateCountries();
  populateMarques();
  renderQuickPicks();
  applyLanguage();
  maybeShowIosHint();
  restoreSelection();
  renderFooter();

  els.country.addEventListener('change', onCountryChange);
  els.marque.addEventListener('change', onMarqueChange);
  els.model.addEventListener('change', onModelChange);
  els.langSwitcher.addEventListener('click', onLangSwitcherClick);
  els.partsForm.addEventListener('submit', onPartsSubmit);
  els.themeSwitcher.addEventListener('click', onThemeSwitcherClick);
  els.quickPicksRow.addEventListener('click', onQuickPickClick);
}

/* ── Quick picks (first-run examples) ──────────────────────── */

function getRecentPicks() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function addToRecentPicks(pick) {
  if (!pick.country || !pick.marqueId || !pick.modelId) return;
  let list = getRecentPicks().filter(p =>
    !(p.country === pick.country && p.marqueId === pick.marqueId && p.modelId === pick.modelId)
  );
  list.unshift({ country: pick.country, marqueId: pick.marqueId, modelId: pick.modelId });
  list = list.slice(0, RECENT_MAX);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
  // Rebuild the quick-picks UI so the empty state reflects the latest history
  renderQuickPicks();
}

function renderQuickPicks() {
  const row = els.quickPicksRow;
  if (!row) return;
  row.innerHTML = '';

  const recent = getRecentPicks();
  const featured = data.featuredPicks || [];

  // Recent first, then fill with featured (de-duplicating). Cap at RECENT_MAX.
  const seen = new Set();
  const picks = [];
  const keyOf = p => `${p.country}|${p.marqueId}|${p.modelId}`;
  for (const p of recent) {
    if (!seen.has(keyOf(p))) { seen.add(keyOf(p)); picks.push(p); }
  }
  for (const p of featured) {
    if (picks.length >= RECENT_MAX) break;
    if (!seen.has(keyOf(p))) { seen.add(keyOf(p)); picks.push(p); }
  }

  // Update the label depending on whether we have any recent
  const labelEl = document.querySelector('.quick-picks__label');
  if (labelEl) {
    const key = recent.length > 0 ? 'recentPicksLabel' : 'quickPicksLabel';
    labelEl.dataset.i18n = key;
    labelEl.textContent = t(key);
  }

  for (const pick of picks) {
    const country = data.countries.find(c => c.id === pick.country);
    const marque = data.marques.find(m => m.id === pick.marqueId);
    if (!marque) continue; // stale marque id
    const model = pick.modelId ? marque.models.find(mm => mm.id === pick.modelId) : null;
    if (pick.modelId && !model) continue; // stale model id
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-pick';
    btn.dataset.country = pick.country;
    btn.dataset.marqueId = pick.marqueId;
    if (pick.modelId) btn.dataset.modelId = pick.modelId;
    const flag = country?.flag || '';
    btn.textContent = `${flag} ${marque.name}${model ? ' ' + model.name : ''}`.trim();
    row.appendChild(btn);
  }
}

function onQuickPickClick(e) {
  const btn = e.target.closest('button.quick-pick');
  if (!btn) return;
  const { country, marqueId, modelId } = btn.dataset;
  els.country.value = country;
  els.marque.value = marqueId;
  onMarqueChange(); // populates model dropdown + renders + saves
  if (modelId && [...els.model.options].some(o => o.value === modelId)) {
    els.model.value = modelId;
    onModelChange();
  }
  renderFooter(); // refresh umbrella resources for the new country
}

/* ── Theme ─────────────────────────────────────────────────── */

function detectTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored && SUPPORTED_THEMES.includes(stored)) return stored;
  } catch { /* ignore */ }
  return DEFAULT_THEME;
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  // Reflect on the segmented control's pressed state
  const ts = document.getElementById('theme-switcher');
  if (ts) {
    ts.querySelectorAll('button[data-theme-set]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeSet === theme));
    });
  }
}

function onThemeSwitcherClick(e) {
  const btn = e.target.closest('button[data-theme-set]');
  if (!btn) return;
  const next = btn.dataset.themeSet;
  if (!SUPPORTED_THEMES.includes(next)) return;
  const current = document.documentElement.getAttribute('data-theme') || DEFAULT_THEME;
  if (next === current) return;
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
  if (leafletMap) setTimeout(() => leafletMap.invalidateSize(), 0);
}

/* ── i18n ──────────────────────────────────────────────────── */

function detectLanguage() {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored && SUPPORTED_LANGS.includes(stored)) return stored;
  } catch { /* ignore */ }
  const browser = (navigator.language || '').toLowerCase().split('-')[0];
  if (SUPPORTED_LANGS.includes(browser)) return browser;
  return data?.defaultLanguage || FALLBACK_LANG;
}

function t(key) {
  const cur = data?.translations?.[currentLang] || {};
  const fb = data?.translations?.[FALLBACK_LANG] || {};
  return cur[key] ?? fb[key] ?? key;
}

function tFormat(key, vars) {
  let s = t(key);
  for (const [k, v] of Object.entries(vars)) {
    s = s.split(`{${k}}`).join(v);
  }
  return s;
}

/**
 * Resolve a `notes` value to the current UI language. Accepts either a plain
 * string (legacy / untranslated entries) or a {en, fr, de} object. Falls back
 * to English if the current language doesn't have a translation.
 */
function localizeNotes(notes) {
  if (!notes) return '';
  if (typeof notes === 'string') return notes;
  if (typeof notes === 'object') {
    return notes[currentLang] || notes[FALLBACK_LANG] || '';
  }
  return '';
}

function applyLanguage() {
  document.documentElement.lang = currentLang;

  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });

  els.langSwitcher.setAttribute('aria-label', t('languageSwitcherLabel'));
  els.langSwitcher.querySelectorAll('button[data-lang]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.lang === currentLang));
  });

  if (els.themeSwitcher) {
    els.themeSwitcher.setAttribute('aria-label', t('themeSwitcherLabel'));
  }

  // Country option labels (with translated country names)
  [...els.country.options].forEach(opt => {
    const c = data.countries.find(x => x.id === opt.value);
    if (c) opt.textContent = `${c.flag || ''} ${t('country.' + c.id)}`.trim();
  });

  // Placeholder option texts
  const marquePh = els.marque.querySelector('option[value=""]');
  if (marquePh) marquePh.textContent = t('chooseMarque');
  const modelPh = els.model.querySelector('option[value=""]');
  if (modelPh) modelPh.textContent = t('anyModel');

  // Optgroup labels
  els.marque.querySelectorAll('optgroup[data-origin-key]').forEach(og => {
    og.label = t(og.dataset.originKey);
  });

  // Section nav aria-label
  if (els.sectionNav) els.sectionNav.setAttribute('aria-label', t('sectionNavLabel'));
}

function onLangSwitcherClick(e) {
  const btn = e.target.closest('button[data-lang]');
  if (!btn) return;
  const lang = btn.dataset.lang;
  if (!SUPPORTED_LANGS.includes(lang) || lang === currentLang) return;
  currentLang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
  applyLanguage();
  renderFooter();
  renderResults();
}

/* ── Population ───────────────────────────────────────────── */

function populateCountries() {
  for (const c of data.countries || []) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${c.flag || ''} ${c.name}`.trim();
    els.country.appendChild(opt);
  }
  els.country.value = DEFAULT_COUNTRY;
}

function populateMarques() {
  const ph = document.createElement('option');
  ph.value = '';
  els.marque.appendChild(ph);

  // Group by origin and render in a fixed order
  const groups = {};
  for (const m of data.marques) {
    const origin = m.origin || 'british';
    (groups[origin] = groups[origin] || []).push(m);
  }
  for (const key of Object.keys(groups)) {
    groups[key].sort((a, b) => a.name.localeCompare(b.name));
  }
  const order = [
    ['british',  'originBritish'],
    ['american', 'originAmerican'],
    ['german',   'originGerman'],
  ];
  for (const [key, labelKey] of order) {
    const list = groups[key];
    if (!list || list.length === 0) continue;
    const og = document.createElement('optgroup');
    og.label = t(labelKey);
    og.dataset.originKey = labelKey;
    for (const m of list) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name;
      og.appendChild(opt);
    }
    els.marque.appendChild(og);
  }

  // Model placeholder
  const modelPh = document.createElement('option');
  modelPh.value = '';
  els.model.appendChild(modelPh);
}

/* ── Event handlers ───────────────────────────────────────── */

function onCountryChange() {
  renderFooter();
  renderResults();
  saveSelection();
}

function onMarqueChange() {
  const marque = currentMarque();
  // Clear, then re-add the placeholder + models
  els.model.innerHTML = '';
  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = t('anyModel');
  els.model.appendChild(ph);
  if (!marque) {
    els.model.disabled = true;
    hideResults();
    saveSelection();
    return;
  }
  els.model.disabled = false;
  for (const model of marque.models) {
    const opt = document.createElement('option');
    opt.value = model.id;
    opt.textContent = `${model.name} (${model.years})`;
    els.model.appendChild(opt);
  }
  renderResults();
  saveSelection();
}

function onModelChange() {
  renderResults();
  saveSelection();
}

/* ── Rendering ────────────────────────────────────────────── */

function renderResults() {
  const marque = currentMarque();
  if (!marque) { hideResults(); return; }
  const country = currentCountry();
  const modelId = els.model.value || null;
  const model = modelId ? marque.models.find(m => m.id === modelId) : null;

  const clubsForCountry = filterByCountry(marque.clubs, country);
  const suppliersForCountry = filterByCountry(marque.suppliers, country);
  const filteredClubs = filterByCovers(clubsForCountry, modelId);
  const filteredSuppliers = filterByCovers(suppliersForCountry, modelId);

  els.emptyState.hidden = true;
  els.clubsSection.hidden = false;
  els.suppliersSection.hidden = false;

  renderResources(els.clubs, filteredClubs);

  // Suppliers list: when a parts query is active, transform each row into a
  // "Search 'X' on Supplier" link. When empty, show the regular supplier list.
  els.partsQuery.placeholder = t('partsPlaceholder');
  const query = (els.partsQuery.value || '').trim();
  const supplierItems = query
    ? filteredSuppliers.map(s => ({
        name: tFormat('searchOnMarketplace', { term: query, site: s.name }),
        url: buildSupplierSearchUrl(s, query),
        notes: s.notes || '',
      }))
    : filteredSuppliers;
  renderResources(els.suppliers, supplierItems);

  renderKnowledgebase(marque, modelId);

  els.garagesSection.hidden = false;
  renderGarages(marque, country, modelId);

  if (model) {
    renderMarketplaces(marque, model, country);
    els.marketplacesSection.hidden = false;
  } else {
    els.marketplacesSection.hidden = true;
  }

  // Counts for the scope summary and the section-nav pills
  const filteredGarages = filterByCovers(filterByCountry(marque.garages || [], country), modelId);
  const filteredArticles = (marque.articles || []).filter(a =>
    a.covers.includes('all') || (model && a.covers.includes(model.id))
  );
  const marketplaces = filterByCountry(data.marketplaces || [], country);
  const clubClassifieds = filteredClubs.filter(c =>
    c.classifiedsUrl && (c.covers.includes('all') || (model && c.covers.includes(model.id)))
  );
  const marketplacesTotal = model ? (marketplaces.length + clubClassifieds.length) : 0;

  renderScopeSummary(marque, country, model, {
    clubs: filteredClubs,
    suppliers: filteredSuppliers,
  });
  renderSectionNav(marque, model, {
    clubs: filteredClubs.length,
    knowledgebase: filteredArticles.length,
    suppliers: filteredSuppliers.length,
    workshops: filteredGarages.length,
    marketplaces: marketplacesTotal,
  });
}

function hideResults() {
  els.scopeSummary.hidden = true;
  els.sectionNav.hidden = true;
  els.clubsSection.hidden = true;
  els.knowledgebaseSection.hidden = true;
  els.suppliersSection.hidden = true;
  els.garagesSection.hidden = true;
  els.marketplacesSection.hidden = true;
  els.emptyState.hidden = false;
}

function filterByCountry(items, country) {
  // Items tagged with "any" are global (e.g. RockAuto ships everywhere).
  return items.filter(item => item.country === country || item.country === 'any');
}

function filterByCovers(items, modelId) {
  return items.filter(item => {
    if (item.covers.includes('all')) return true;
    if (modelId && item.covers.includes(modelId)) return true;
    return false;
  });
}

function renderResources(listEl, items, emptyKey = 'emptyResources') {
  listEl.innerHTML = '';
  if (items.length === 0) {
    const li = document.createElement('li');
    li.textContent = t(emptyKey);
    listEl.appendChild(li);
    return;
  }
  for (const item of items) {
    listEl.appendChild(buildResourceItem(item));
  }
}

function buildResourceItem(item) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.href = item.url;
  a.textContent = item.name;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  li.appendChild(a);
  const noteText = localizeNotes(item.notes);
  if (noteText) {
    const p = document.createElement('p');
    p.textContent = noteText;
    li.appendChild(p);
  }
  return li;
}

function renderMarketplaces(marque, model, country) {
  const marketplaces = filterByCountry(data.marketplaces || [], country);
  const term = `${cleanForSearch(marque.name)} ${cleanForSearch(model.name)}`.trim();
  const query = encodeURIComponent(term);

  const clubsInCountry = filterByCountry(marque.clubs, country);
  const clubItems = clubsInCountry
    .filter(c => c.classifiedsUrl && (c.covers.includes('all') || c.covers.includes(model.id)))
    .map(c => ({
      name: `${c.name} — ${t('classifiedsSuffix')}`,
      url: c.classifiedsUrl,
      notes: t('classifiedsNote'),
    }));

  const marketItems = marketplaces.map(mp => ({
    name: tFormat('searchOnMarketplace', { term, site: mp.name }),
    url: mp.urlTemplate.replace('{query}', query),
    notes: mp.notes || '',
  }));

  renderResources(els.marketplaces, [...clubItems, ...marketItems]);
}

function cleanForSearch(s) {
  return s.split(/[\/(]/)[0].trim();
}

/* ── Scope summary + section nav ───────────────────────────── */

function renderScopeSummary(marque, country, model, lists) {
  const el = els.scopeSummary;
  el.innerHTML = '';

  const countryObj = data.countries.find(c => c.id === country);
  const flag = countryObj?.flag || '';
  const countryName = `${flag} ${t('country.' + country)}`.trim();

  const title = document.createElement('span');
  title.className = 'scope-summary__title';
  title.textContent = model ? `${marque.name} ${model.name}` : marque.name;
  el.appendChild(title);

  el.appendChild(makeSep('—'));
  const cn = document.createElement('span');
  cn.textContent = countryName;
  el.appendChild(cn);

  const counts = [];
  if (lists.clubs.length)     counts.push(`${lists.clubs.length} ${t('scopeClubs')}`);
  if (lists.suppliers.length) counts.push(`${lists.suppliers.length} ${t('scopeSuppliers')}`);

  const garages = filterByCovers(filterByCountry(marque.garages || [], country), model?.id || null);
  if (garages.length) counts.push(`${garages.length} ${t('scopeWorkshops')}`);

  const articles = (marque.articles || []).filter(a =>
    a.covers.includes('all') || (model && a.covers.includes(model.id))
  );
  if (articles.length) counts.push(`${articles.length} ${t('scopeArticles')}`);

  if (model) {
    const mps = filterByCountry(data.marketplaces || [], country);
    const clubClassifieds = lists.clubs.filter(c =>
      c.classifiedsUrl && (c.covers.includes('all') || c.covers.includes(model.id))
    );
    const total = mps.length + clubClassifieds.length;
    if (total > 0) counts.push(`${total} ${t('scopeMarketplaces')}`);
  }

  for (const c of counts) {
    el.appendChild(makeSep('·'));
    const span = document.createElement('span');
    span.textContent = c;
    el.appendChild(span);
  }
  el.hidden = false;
}

function makeSep(ch) {
  const sep = document.createElement('span');
  sep.className = 'scope-summary__sep';
  sep.textContent = ch;
  return sep;
}

function renderSectionNav(marque, model, counts) {
  const el = els.sectionNav;
  el.innerHTML = '';

  const sections = [
    { id: 'clubs-section', labelKey: 'navClubs', count: counts.clubs },
  ];
  if (counts.knowledgebase > 0) {
    sections.push({ id: 'knowledgebase-section', labelKey: 'navKnowledgebase', count: counts.knowledgebase });
  }
  sections.push({ id: 'suppliers-section', labelKey: 'navSuppliers', count: counts.suppliers });
  sections.push({ id: 'garages-section',   labelKey: 'navWorkshops', count: counts.workshops });
  if (model) {
    sections.push({ id: 'marketplaces-section', labelKey: 'navMarketplaces', count: counts.marketplaces });
  }

  for (const s of sections) {
    const a = document.createElement('a');
    a.href = `#${s.id}`;
    const label = document.createElement('span');
    label.textContent = t(s.labelKey);
    a.appendChild(label);
    const countEl = document.createElement('span');
    countEl.className = 'section-nav__count';
    countEl.textContent = String(s.count);
    a.appendChild(countEl);
    if (s.count === 0) a.classList.add('section-nav__a--empty');
    el.appendChild(a);
  }
  el.hidden = false;
}

/* ── Knowledge base ────────────────────────────────────────── */

const TYPE_KEYS = {
  article: 'typeArticle',
  video:   'typeVideo',
  guide:   'typeGuide',
  manual:  'typeManual',
};

function renderKnowledgebase(marque, modelId) {
  const items = (marque.articles || []).filter(a => {
    if (a.covers.includes('all')) return true;
    if (modelId && a.covers.includes(modelId)) return true;
    return false;
  });
  // Hide the section entirely when there's nothing to show — keeps the
  // UI clean for the many marques that don't have curated articles yet.
  if (items.length === 0) {
    els.knowledgebaseSection.hidden = true;
    return;
  }
  els.knowledgebaseSection.hidden = false;
  els.knowledgebase.innerHTML = '';
  for (const item of items) {
    els.knowledgebase.appendChild(buildArticleItem(item));
  }
}

function buildArticleItem(item) {
  const li = document.createElement('li');

  const head = document.createElement('div');
  head.className = 'kb-head';

  const chip = document.createElement('span');
  chip.className = `kb-chip kb-chip--${item.type || 'article'}`;
  chip.textContent = t(TYPE_KEYS[item.type] || 'typeArticle');
  head.appendChild(chip);

  if (item.source) {
    const src = document.createElement('span');
    src.className = 'kb-source';
    src.textContent = item.source;
    head.appendChild(src);
  }
  li.appendChild(head);

  const a = document.createElement('a');
  a.href = item.url;
  a.textContent = item.title;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  li.appendChild(a);

  if (item.notes) {
    const p = document.createElement('p');
    p.textContent = item.notes;
    li.appendChild(p);
  }
  return li;
}

/* ── Parts finder (federated supplier search) ─────────────── */

function onPartsSubmit(e) {
  e.preventDefault();
  if (!currentMarque()) return;
  // Re-render results — the supplier list will pick up the new query.
  renderResults();
  // Anchor-jump so the user sees the suppliers section after submitting.
  els.suppliersSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildSupplierSearchUrl(supplier, query) {
  const q = encodeURIComponent(query);
  if (supplier.searchUrlTemplate) {
    return supplier.searchUrlTemplate.replace('{query}', q);
  }
  // Fallback: Google site search — works for any supplier without us guessing
  // their internal search URL format.
  let domain = '';
  try {
    domain = new URL(supplier.url).hostname.replace(/^www\./, '');
  } catch { /* leave domain blank */ }
  const siteFilter = domain ? `+site%3A${domain}` : '';
  return `https://www.google.com/search?q=${q}${siteFilter}`;
}

/* ── Map (Leaflet) ─────────────────────────────────────────── */

function ensureMap() {
  if (leafletMap || typeof L === 'undefined') return;
  leafletMap = L.map(els.map, {
    center: [54, -2],
    zoom: 5,
    scrollWheelZoom: true,
    worldCopyJump: true,
  });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  }).addTo(leafletMap);
  markerLayer = L.layerGroup().addTo(leafletMap);
  garageIcon = L.divIcon({
    className: 'garage-marker',
    html: '<span class="garage-marker__pin"></span>',
    iconSize: [22, 30],
    iconAnchor: [11, 30],
    popupAnchor: [0, -28],
  });
}

function renderGarages(marque, country, modelId) {
  ensureMap();

  const garages = (marque.garages || [])
    .filter(g => g.country === country)
    .filter(g => modelId ? (g.covers.includes('all') || g.covers.includes(modelId)) : true);

  if (markerLayer) markerLayer.clearLayers();

  if (leafletMap && markerLayer) {
    const markers = [];
    for (const g of garages) {
      const m = L.marker([g.lat, g.lng], { icon: garageIcon }).bindPopup(buildGaragePopup(g));
      markerLayer.addLayer(m);
      markers.push(m);
    }
    if (markers.length > 0) {
      const group = L.featureGroup(markers);
      leafletMap.fitBounds(group.getBounds(), { padding: [40, 40], maxZoom: 9 });
    } else {
      const view = COUNTRY_VIEWS[country] || COUNTRY_VIEWS.uk;
      leafletMap.setView(view.center, view.zoom);
    }
    // Show the "no workshops here" overlay when there's nothing to see
    if (els.mapEmpty) els.mapEmpty.hidden = markers.length > 0;
    // Recompute size in case the section just became visible
    setTimeout(() => leafletMap && leafletMap.invalidateSize(), 0);
  }

  // Fallback list (also helps offline / accessibility)
  const listItems = garages.map(g => ({
    name: g.name,
    url: g.url,
    notes: [g.address, localizeNotes(g.notes)].filter(Boolean).join(' — '),
  }));
  renderResources(els.garagesList, listItems, 'emptyGarages');
}

function buildGaragePopup(g) {
  const wrap = document.createElement('div');
  wrap.className = 'garage-popup';
  const a = document.createElement('a');
  a.href = g.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = g.name;
  const title = document.createElement('strong');
  title.appendChild(a);
  wrap.appendChild(title);
  if (g.address) {
    const addr = document.createElement('p');
    addr.className = 'garage-popup__addr';
    addr.textContent = g.address;
    wrap.appendChild(addr);
  }
  const noteText = localizeNotes(g.notes);
  if (noteText) {
    const notes = document.createElement('p');
    notes.className = 'garage-popup__notes';
    notes.textContent = noteText;
    wrap.appendChild(notes);
  }
  return wrap;
}

function renderFooter() {
  els.disclaimer.innerHTML = '';
  for (const para of t('disclaimer').split('\n\n')) {
    const p = document.createElement('p');
    p.textContent = para;
    els.disclaimer.appendChild(p);
  }
  els.lastUpdated.textContent = data.lastUpdated || '';
  const country = currentCountry();
  const list = filterByCountry(data.umbrellaResources || [], country);
  renderResources(els.umbrella, list, 'emptyUmbrella');
}

/* ── State helpers ─────────────────────────────────────────── */

function currentCountry() {
  return els.country.value || DEFAULT_COUNTRY;
}

function currentMarque() {
  const id = els.marque.value;
  return id ? data.marques.find(m => m.id === id) : null;
}

function saveSelection() {
  const country = els.country.value || DEFAULT_COUNTRY;
  const marque = els.marque.value || '';
  const model = els.model.value || '';
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ country, marque, model }));
  } catch { /* ignore */ }
  // Track full (country, marque, model) tuples in the recent-picks history
  if (country && marque && model) {
    addToRecentPicks({ country, marqueId: marque, modelId: model });
  }
}

function restoreSelection() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); }
  catch { saved = null; }
  if (!saved) return;
  if (saved.country && [...els.country.options].some(o => o.value === saved.country)) {
    els.country.value = saved.country;
  }
  if (saved.marque && [...els.marque.options].some(o => o.value === saved.marque)) {
    els.marque.value = saved.marque;
    onMarqueChange();
    if (saved.model && [...els.model.options].some(o => o.value === saved.model)) {
      els.model.value = saved.model;
      onModelChange();
    }
  }
}

function maybeShowIosHint() {
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (isIos && !isStandalone) {
    els.iosHint.hidden = false;
  }
}
