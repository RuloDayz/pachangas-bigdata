// ATASCO PACHANGUERO - Frontend SPA

const SHEET_ID = '1sFgSr5LRr29Ut1FQG0XSr0BphDk9IhtWXIYWaa8xSbY';

const state = {
  data: null,
  dataSource: 'local', // 'live' | 'local'
  playerMap: new Map(),
  matchMap: new Map(),
  resultsByPlayer: new Map(),
  // Clasificación filters
  standingsSearch: '',
  standingsMinMatches: 0,
  standingsOnlyPositiveStreak: false,
  standingsSortKey: 'victorias',
  standingsSortDir: 'desc',
  // Jugadores filters
  playersSearch: '',
  playersSort: 'pachangas',
  // Historial filters
  historySearch: '',
  historyPlayer: '',
  historyLimit: 20,
  // Profile history limit
  profileHistoryLimit: 20,
  // Team generator state
  builderSelected: [],
  builderGuests: [],
  builderSearch: '',
  builderSplits: [],
  builderSplitIdx: 0,
  // Head-to-head state
  h2hPlayerA: '',
  h2hPlayerB: '',
  h2hTab: 'all', // 'all' | 'rivals' | 'teammates'
  // Active popover target
  popoverPlayer: null
};

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #f59e0b, #b45309)',
  'linear-gradient(135deg, #10b981, #047857)',
  'linear-gradient(135deg, #3b82f6, #1d4ed8)',
  'linear-gradient(135deg, #8b5cf6, #5b21b6)',
  'linear-gradient(135deg, #ec4899, #be185d)',
  'linear-gradient(135deg, #06b6d4, #0e7490)',
  'linear-gradient(135deg, #f97316, #c2410c)',
  'linear-gradient(135deg, #6366f1, #4338ca)'
];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getAvatarGradient(name) {
  return AVATAR_GRADIENTS[hashString(name || '') % AVATAR_GRADIENTS.length];
}

function renderAvatar(player, sizeClass = 'avatar-sm') {
  const name = typeof player === 'string' ? player : player?.nombre || '?';
  const pObj = typeof player === 'string' ? state.playerMap.get(player) : player;
  const foto = pObj?.fotoUrl || '';
  const initials = escapeHtml(getInitials(name));
  const bg = getAvatarGradient(name);

  if (foto) {
    return `
      <span class="avatar ${sizeClass}" style="background: ${bg}" aria-label="${escapeHtml(name)}">
        <span class="avatar-initials">${initials}</span>
        <img src="${escapeHtml(foto)}" alt="${escapeHtml(name)}" loading="lazy"
          style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;"
          onerror="this.remove();" />
      </span>
    `;
  }
  return `
    <span class="avatar ${sizeClass}" style="background: ${bg}" aria-label="${escapeHtml(name)}">
      ${initials}
    </span>
  `;
}

function formatDateEs(iso) {
  if (!iso) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])}/${Number(m[2])}/${m[1]}`;
}

function formatDateLongEs(iso) {
  if (!iso) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}

function formatRatio(ratio) {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return '-';
  return `${Number(ratio).toFixed(1)}%`;
}

function renderStreak(streak) {
  const n = Number(streak || 0);
  if (n > 0) {
    return `<span class="streak-pill positive tabular">+${n}</span>`;
  }
  if (n < 0) {
    return `<span class="streak-pill negative tabular">${n}</span>`;
  }
  return `<span class="streak-pill neutral tabular">0</span>`;
}

function playerUrl(name) {
  return `#/jugador/${encodeURIComponent(name)}`;
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function showToast(msg) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2600);
}

// ============================================================================
// Live Google Sheets Sync (GViz JSON) + Local Snapshot Fallback
// ============================================================================
function parseGvizDate(cell) {
  if (!cell) return null;
  const v = cell.v;
  if (typeof v === 'string') {
    const dm = /^Date\((\d+),(\d+),(\d+)/.exec(v);
    if (dm) {
      const y = dm[1];
      const m = String(Number(dm[2]) + 1).padStart(2, '0');
      const d = String(Number(dm[3])).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    const es = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v.trim());
    if (es) {
      return `${es[3]}-${es[2].padStart(2, '0')}-${es[1].padStart(2, '0')}`;
    }
    return v.trim() || null;
  }
  if (cell.f) {
    const es = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(cell.f).trim());
    if (es) {
      return `${es[3]}-${es[2].padStart(2, '0')}-${es[1].padStart(2, '0')}`;
    }
    return String(cell.f).trim();
  }
  return null;
}

async function fetchGvizTab(tabName) {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(tabName)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1) throw new Error('Invalid GViz response');
    const json = JSON.parse(text.slice(start, end + 1));
    if (json.status === 'error' || !json.table) throw new Error('GViz table error');

    const cols = json.table.cols.map((c) => (c.label || '').trim());
    const rows = [];
    for (const r of json.table.rows || []) {
      const obj = {};
      let hasData = false;
      (r.c || []).forEach((cell, idx) => {
        const key = cols[idx];
        if (!key || !cell || (cell.v === null && !cell.f)) return;
        obj[key] = cell;
        hasData = true;
      });
      if (hasData) rows.push(obj);
    }
    return rows;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveGoogleSheet() {
  const [jugRows, pachRows, resRows] = await Promise.all([
    fetchGvizTab('Jugadores'),
    fetchGvizTab('Pachangas'),
    fetchGvizTab('Resultados')
  ]);

  const seen = new Set();
  const jugadores = [];
  for (const row of jugRows) {
    const nombre = String(row['Nombre']?.v ?? '').trim();
    if (!nombre || seen.has(nombre)) continue;
    seen.add(nombre);
    const pachangas = Math.round(Number(row['Pachangas Jugadas']?.v ?? 0));
    const victorias = Math.round(Number(row['Victorias']?.v ?? 0));
    const derrotas = Math.round(Number(row['Derrotas']?.v ?? 0));
    let ratioRaw = Number(row['Ratio Victorias']?.v ?? (pachangas > 0 ? victorias / pachangas : 0));
    if (ratioRaw <= 1) ratioRaw = ratioRaw * 100;
    jugadores.push({
      id: String(row['🔐 Softr Record ID']?.v ?? nombre.toLowerCase()),
      nombre,
      pachangas,
      victorias,
      derrotas,
      ratio: Math.round(ratioRaw * 10) / 10,
      ultimaPachanga: parseGvizDate(row['Última Pachanga']),
      streak: Math.round(Number(row['Racha Victorias']?.v ?? 0)),
      fotoUrl: String(row['Foto URL']?.v ?? '').trim(),
      pichabro: String(row['Pichabro']?.v ?? '').trim()
    });
  }

  const pachangas = [];
  for (const row of pachRows) {
    const id = Math.round(Number(row['ID_Pachanga']?.v ?? 0));
    const eqA = String(row['Equipo A']?.v ?? '').trim();
    const eqB = String(row['Equipo B']?.v ?? '').trim();
    if (!id || (!eqA && !eqB)) continue;
    pachangas.push({
      id,
      fecha: parseGvizDate(row['Fecha']),
      ganador: String(row['Equipo Ganador']?.v ?? '').trim(),
      equipoA: eqA.split(',').map((s) => s.trim()).filter(Boolean),
      equipoB: eqB.split(',').map((s) => s.trim()).filter(Boolean)
    });
  }

  const resultados = [];
  for (const row of resRows) {
    const matchId = Math.round(Number(row['ID_Pachanga']?.v ?? 0));
    const jugador = String(row['Jugador']?.v ?? '').trim();
    if (!matchId || !jugador) continue;
    const comp = String(row['Compañeros']?.v ?? '').trim();
    resultados.push({
      matchId,
      jugador,
      equipo: String(row['Equipo']?.v ?? '').trim(),
      resultado: String(row['Resultado']?.v ?? '').trim(),
      companeros: comp.split(',').map((s) => s.trim()).filter(Boolean),
      fecha: parseGvizDate(row['Fecha'])
    });
  }

  if (jugadores.length === 0 || pachangas.length === 0) {
    throw new Error('Hoja vacía');
  }

  pachangas.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.id - a.id);
  resultados.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.matchId - a.matchId);

  return {
    exportedAt: new Date().toISOString(),
    sourceSheetId: SHEET_ID,
    jugadores,
    pachangas,
    resultados
  };
}

function hydrateData(data, source) {
  state.data = data;
  state.dataSource = source;

  state.playerMap.clear();
  for (const p of data.jugadores) {
    state.playerMap.set(p.nombre, p);
  }

  state.matchMap.clear();
  for (const m of data.pachangas) {
    state.matchMap.set(m.id, m);
  }

  state.resultsByPlayer.clear();
  for (const r of data.resultados) {
    if (!state.resultsByPlayer.has(r.jugador)) {
      state.resultsByPlayer.set(r.jugador, []);
    }
    state.resultsByPlayer.get(r.jugador).push(r);
  }

  // Default H2H players to top 2 by matches played
  if (!state.h2hPlayerA || !state.h2hPlayerB) {
    const topTwo = [...data.jugadores].sort((a, b) => b.pachangas - a.pachangas);
    if (topTwo.length >= 2) {
      state.h2hPlayerA = topTwo[0].nombre;
      state.h2hPlayerB = topTwo[1].nombre;
    }
  }

  const metaEl = document.getElementById('sidebar-meta');
  const dotEl = document.getElementById('sync-dot');
  if (metaEl) {
    const label = source === 'live' ? 'Sheets en directo' : 'Datos locales';
    metaEl.textContent = `${label} · ${data.pachangas.length} pach.`;
  }
  if (dotEl) {
    dotEl.classList.toggle('local', source !== 'live');
  }
}

async function loadData(showFeedback = false) {
  try {
    const liveData = await fetchLiveGoogleSheet();
    hydrateData(liveData, 'live');
    if (showFeedback) showToast('Sincronizado en directo con Google Sheets');
    return;
  } catch (_err) {
    // Sheet is private or offline: fall back seamlessly to local JSON snapshot
  }

  const res = await fetch('./data/pachangas.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('No se pudo cargar pachangas.json');
  const localData = await res.json();
  hydrateData(localData, 'local');
  if (showFeedback) showToast('Usando snapshot local (activa acceso lector en Sheets para modo directo)');
}

// ============================================================================
// Navigation & Router
// ============================================================================
function getRoute() {
  const hash = window.location.hash || '#/';
  const raw = hash.replace(/^#/, '') || '/';
  const [clean, queryStr] = raw.split('?');
  const params = new URLSearchParams(queryStr || '');

  if (clean.startsWith('/jugador/')) {
    return { name: 'perfil', playerName: decodeURIComponent(clean.slice('/jugador/'.length)) };
  }
  if (clean.startsWith('/clasificacion')) return { name: 'clasificacion' };
  if (clean.startsWith('/jugadores')) return { name: 'jugadores' };
  if (clean.startsWith('/historial')) return { name: 'historial' };
  if (clean.startsWith('/equipos')) return { name: 'equipos' };
  if (clean.startsWith('/cara-a-cara')) {
    return { name: 'cara', a: params.get('a'), b: params.get('b') };
  }
  return { name: 'home' };
}

function updateActiveNav(routeName) {
  const navKey = routeName === 'perfil' ? 'jugadores' : routeName;
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === navKey);
  });
}

function closePopover() {
  const pop = document.getElementById('action-popover');
  if (pop) pop.classList.add('hidden');
  state.popoverPlayer = null;
}

function openPopover(buttonEl, playerName) {
  const pop = document.getElementById('action-popover');
  if (!pop) return;
  state.popoverPlayer = playerName;
  const rect = buttonEl.getBoundingClientRect();
  pop.classList.remove('hidden');

  const popWidth = pop.offsetWidth || 170;
  const left = Math.min(window.innerWidth - popWidth - 12, Math.max(12, rect.right - popWidth));
  const top = Math.min(window.innerHeight - 64, rect.bottom + 6);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function render() {
  closePopover();
  if (!state.data) return;

  const route = getRoute();
  updateActiveNav(route.name);

  const main = document.getElementById('main-content');
  if (route.name === 'home') {
    main.innerHTML = renderHome();
    bindHomeEvents();
  } else if (route.name === 'clasificacion') {
    main.innerHTML = renderStandings();
    bindStandingsEvents();
  } else if (route.name === 'jugadores') {
    main.innerHTML = renderPlayers();
    bindPlayersEvents();
  } else if (route.name === 'historial') {
    main.innerHTML = renderHistory();
    bindHistoryEvents();
  } else if (route.name === 'equipos') {
    main.innerHTML = renderTeamBuilder();
    bindTeamBuilderEvents();
  } else if (route.name === 'cara') {
    if (route.a && state.playerMap.has(route.a)) state.h2hPlayerA = route.a;
    if (route.b && state.playerMap.has(route.b)) state.h2hPlayerB = route.b;
    main.innerHTML = renderHeadToHead();
    bindHeadToHeadEvents();
  } else if (route.name === 'perfil') {
    state.profileHistoryLimit = 20;
    main.innerHTML = renderProfile(route.playerName);
    bindProfileEvents(route.playerName);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ============================================================================
// View 1: Home / Landing Page ("ATASCO PACHANGUERO")
// ============================================================================
function renderHome() {
  const { jugadores, pachangas } = state.data;
  const topWins = [...jugadores].sort((a, b) => b.victorias - a.victorias || b.ratio - a.ratio)[0];
  const topStreak = [...jugadores].sort((a, b) => b.streak - a.streak || b.pachangas - a.pachangas)[0];
  const latestMatch = pachangas[0];
  const photoPlayers = jugadores.filter((p) => p.fotoUrl).slice(0, 5);

  return `
    <div class="view-enter">
      <section class="hero-banner">
        <div class="hero-badge">
          <span>Pachangas Big Data</span>
        </div>
        <h1 class="hero-title">ATASCO PACHANGUERO</h1>
        <p class="hero-desc">
          El cuartel general de nuestras pachangas: clasificación, perfiles de cada jugador, historial, generador de equipos equilibrados y duelos cara a cara.
        </p>

        <div class="hero-kpis">
          <div class="kpi-tile clickable" data-go="#/historial">
            <div class="kpi-label">Pachangas Jugadas</div>
            <div class="kpi-value tabular">${pachangas.length}</div>
            <div class="kpi-sub">Última: ${formatDateEs(latestMatch?.fecha)}</div>
          </div>
          <div class="kpi-tile clickable" data-go="#/jugadores">
            <div class="kpi-label">Pachangueros</div>
            <div class="kpi-value tabular">${jugadores.length}</div>
            <div class="kpi-sub">${jugadores.filter((p) => p.pachangas >= 10).length} habituales (10+)</div>
          </div>
          <div class="kpi-tile clickable" data-go="${playerUrl(topWins.nombre)}">
            <div class="kpi-label">Líder de Victorias</div>
            <div class="kpi-value">${escapeHtml(topWins.nombre)}</div>
            <div class="kpi-sub tabular">${topWins.victorias} victorias (${formatRatio(topWins.ratio)})</div>
          </div>
          <div class="kpi-tile clickable" data-go="${playerUrl(topStreak.nombre)}">
            <div class="kpi-label">Mejor Racha Activa</div>
            <div class="kpi-value">${escapeHtml(topStreak.nombre)}</div>
            <div class="kpi-sub tabular">+${topStreak.streak} victorias seguidas</div>
          </div>
        </div>
      </section>

      <section class="section-grid">
        <a href="#/clasificacion" class="feature-card">
          <div>
            <div class="feature-icon-wrap">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
                <path d="M4 22h16"/>
                <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
              </svg>
            </div>
            <h2>Clasificación</h2>
            <p>Donde los #factos hablan</p>
          </div>
          <div class="feature-card-footer">
            <span>#1 actual: ${escapeHtml(topWins.nombre)}</span>
            <span>Ver tabla &rarr;</span>
          </div>
        </a>

        <a href="#/jugadores" class="feature-card">
          <div>
            <div class="feature-icon-wrap emerald">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
            </div>
            <h2>Jugadores</h2>
            <p>Listado de pachangueros</p>
          </div>
          <div class="feature-card-footer">
            <div class="avatar-stack">
              ${photoPlayers.map((p) => `<img class="mini-avatar" src="${escapeHtml(p.fotoUrl)}" alt="${escapeHtml(p.nombre)}" loading="lazy" onerror="this.style.display='none'">`).join('')}
            </div>
            <span>Ver perfiles &rarr;</span>
          </div>
        </a>

        <a href="#/historial" class="feature-card">
          <div>
            <div class="feature-icon-wrap sky">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="3"/>
                <path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>
                <path d="M8 14h8"/><path d="M8 18h5"/>
              </svg>
            </div>
            <h2>Historial de pachangas</h2>
            <p>Para que se lo enseñes a tus nietos</p>
          </div>
          <div class="feature-card-footer">
            <span>Pachanga #${latestMatch?.id || '-'}</span>
            <span>Ver historial &rarr;</span>
          </div>
        </a>
      </section>

      <section class="h2h-cards-grid" style="margin-bottom: 30px;">
        <a href="#/equipos" class="feature-card" style="min-height: 170px;">
          <div>
            <div class="feature-icon-wrap emerald" style="width: 46px; height: 46px; margin-bottom: 14px;">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 3v18"/><path d="M5 7l7-4 7 4"/>
                <path d="M3 14h6l-3 5-3-5Z"/><path d="M15 14h6l-3 5-3-5Z"/>
              </svg>
            </div>
            <h2>Generador de Equipos</h2>
            <p>Reparte 5 vs 5 equilibrados según ratio histórico y racha, listo para copiar a WhatsApp.</p>
          </div>
          <div class="feature-card-footer">
            <span>Balanceo inteligente</span>
            <span>Crear equipos &rarr;</span>
          </div>
        </a>

        <a href="#/cara-a-cara" class="feature-card" style="min-height: 170px;">
          <div>
            <div class="feature-icon-wrap" style="width: 46px; height: 46px; margin-bottom: 14px;">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14.5 17.5L3 6V3h3l11.5 11.5"/>
                <path d="M9.5 17.5L21 6V3h-3L6.5 14.5"/>
              </svg>
            </div>
            <h2>Cara a cara</h2>
            <p>Compara a dos pachangueros: quién domina como rival y qué tal funcionan como dúo.</p>
          </div>
          <div class="feature-card-footer">
            <span>Rivalidad y química</span>
            <span>Comparar &rarr;</span>
          </div>
        </a>
      </section>

      ${latestMatch ? `
        <section>
          <div class="section-heading-row">
            <h3>Última Pachanga</h3>
            <a href="#/historial" class="text-link">Ver todas (${pachangas.length}) &rarr;</a>
          </div>
          ${renderMatchPill(latestMatch)}
        </section>
      ` : ''}
    </div>
  `;
}

function bindHomeEvents() {
  document.querySelectorAll('[data-go]').forEach((el) => {
    el.addEventListener('click', () => {
      window.location.hash = el.dataset.go;
    });
  });
}

// ============================================================================
// View 2: Clasificación ("Donde los #factos hablan")
// ============================================================================
function getFilteredStandings() {
  const q = normalizeText(state.standingsSearch);
  let list = state.data.jugadores.filter((p) => {
    if (q && !normalizeText(p.nombre).includes(q)) return false;
    if (p.pachangas < state.standingsMinMatches) return false;
    if (state.standingsOnlyPositiveStreak && p.streak <= 0) return false;
    return true;
  });

  const key = state.standingsSortKey;
  const dir = state.standingsSortDir === 'asc' ? 1 : -1;

  list.sort((a, b) => {
    let va = a[key];
    let vb = b[key];
    if (key === 'nombre') {
      return dir * String(va).localeCompare(String(vb), 'es');
    }
    if (key === 'ultimaPachanga') {
      return dir * String(va || '').localeCompare(String(vb || ''));
    }
    va = Number(va || 0);
    vb = Number(vb || 0);
    if (va !== vb) return dir * (va - vb);
    if (b.victorias !== a.victorias) return b.victorias - a.victorias;
    return b.ratio - a.ratio;
  });

  return list;
}

function sortArrow(colKey) {
  if (state.standingsSortKey !== colKey) return '';
  return `<span class="sort-arrow">${state.standingsSortDir === 'desc' ? '&#9660;' : '&#9650;'}</span>`;
}

function renderStandingsRows(list) {
  if (list.length === 0) {
    return `
      <tr>
        <td colspan="9">
          <div class="empty-state">No hay jugadores que coincidan con este filtro.</div>
        </td>
      </tr>
    `;
  }

  return list.map((p, idx) => {
    const rank = idx + 1;
    const rankClass = rank <= 3 ? `rank-${rank}` : '';
    return `
      <tr data-player="${escapeHtml(p.nombre)}">
        <td><span class="rank-badge ${rankClass} tabular">${rank}</span></td>
        <td>
          <div class="player-cell">
            ${renderAvatar(p, 'avatar-sm')}
            <span class="player-name">${escapeHtml(p.nombre)}</span>
          </div>
        </td>
        <td class="tabular"><strong>${p.pachangas}</strong></td>
        <td class="tabular stat-wins">${p.victorias}</td>
        <td class="tabular stat-losses">${p.derrotas}</td>
        <td>
          <div class="ratio-cell tabular">
            <div class="ratio-bar">
              <div class="ratio-fill" style="width: ${Math.min(100, Math.max(0, p.ratio))}%"></div>
            </div>
            <strong>${formatRatio(p.ratio)}</strong>
          </div>
        </td>
        <td>${renderStreak(p.streak)}</td>
        <td class="tabular" style="color: var(--text-secondary)">${formatDateEs(p.ultimaPachanga)}</td>
        <td style="text-align: right;">
          <button type="button" class="row-menu-btn" data-menu-player="${escapeHtml(p.nombre)}" aria-label="Opciones de ${escapeHtml(p.nombre)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"/>
              <circle cx="12" cy="12" r="2"/>
              <circle cx="19" cy="12" r="2"/>
            </svg>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function renderStandings() {
  const list = getFilteredStandings();
  return `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <div class="page-kicker">FACTOS</div>
          <h1 class="page-title">Clasificación</h1>
          <p class="page-subtitle">Donde los #factos hablan</p>
        </div>
        <div class="summary-chip">
          <span>Mostrando</span>
          <strong id="standings-count" class="tabular">${list.length}</strong>
          <span>de ${state.data.jugadores.length} jugadores</span>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input type="search" id="standings-search" class="search-input" placeholder="Buscar jugador..." value="${escapeHtml(state.standingsSearch)}">
        </div>

        <div class="pill-group">
          <button type="button" class="filter-pill ${state.standingsMinMatches === 0 && !state.standingsOnlyPositiveStreak ? 'active' : ''}" data-min="0">Todos</button>
          <button type="button" class="filter-pill ${state.standingsMinMatches === 10 ? 'active' : ''}" data-min="10">Mín. 10</button>
          <button type="button" class="filter-pill ${state.standingsMinMatches === 20 ? 'active' : ''}" data-min="20">Mín. 20</button>
          <button type="button" class="filter-pill ${state.standingsOnlyPositiveStreak ? 'active' : ''}" id="streak-filter-btn">En racha (+)</button>
        </div>
      </div>

      <div class="table-card">
        <div class="table-scroll">
          <table class="standings-table">
            <thead>
              <tr>
                <th>#</th>
                <th class="sortable ${state.standingsSortKey === 'nombre' ? 'sorted' : ''}" data-sort="nombre">Nombre ${sortArrow('nombre')}</th>
                <th class="sortable ${state.standingsSortKey === 'pachangas' ? 'sorted' : ''}" data-sort="pachangas">Pachangas ${sortArrow('pachangas')}</th>
                <th class="sortable ${state.standingsSortKey === 'victorias' ? 'sorted' : ''}" data-sort="victorias">Victorias ${sortArrow('victorias')}</th>
                <th class="sortable ${state.standingsSortKey === 'derrotas' ? 'sorted' : ''}" data-sort="derrotas">Derrotas ${sortArrow('derrotas')}</th>
                <th class="sortable ${state.standingsSortKey === 'ratio' ? 'sorted' : ''}" data-sort="ratio">Ratio Victorias ${sortArrow('ratio')}</th>
                <th class="sortable ${state.standingsSortKey === 'streak' ? 'sorted' : ''}" data-sort="streak">Streak ${sortArrow('streak')}</th>
                <th class="sortable ${state.standingsSortKey === 'ultimaPachanga' ? 'sorted' : ''}" data-sort="ultimaPachanga">Última Pachanga ${sortArrow('ultimaPachanga')}</th>
                <th style="width: 52px;"></th>
              </tr>
            </thead>
            <tbody id="standings-tbody">
              ${renderStandingsRows(list)}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function bindStandingsRowClicks() {
  document.querySelectorAll('#standings-tbody tr[data-player]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.row-menu-btn')) return;
      window.location.hash = playerUrl(row.dataset.player);
    });
  });

  document.querySelectorAll('.row-menu-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const name = btn.dataset.menuPlayer;
      if (state.popoverPlayer === name) {
        closePopover();
      } else {
        openPopover(btn, name);
      }
    });
  });
}

function updateStandingsBody() {
  const list = getFilteredStandings();
  const tbody = document.getElementById('standings-tbody');
  const countEl = document.getElementById('standings-count');
  if (tbody) tbody.innerHTML = renderStandingsRows(list);
  if (countEl) countEl.textContent = String(list.length);
  bindStandingsRowClicks();
}

function bindStandingsEvents() {
  const searchEl = document.getElementById('standings-search');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      state.standingsSearch = e.target.value;
      updateStandingsBody();
    });
  }

  document.querySelectorAll('.filter-pill[data-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.standingsMinMatches = Number(btn.dataset.min);
      if (state.standingsMinMatches === 0) state.standingsOnlyPositiveStreak = false;
      render();
    });
  });

  const streakBtn = document.getElementById('streak-filter-btn');
  if (streakBtn) {
    streakBtn.addEventListener('click', () => {
      state.standingsOnlyPositiveStreak = !state.standingsOnlyPositiveStreak;
      render();
    });
  }

  document.querySelectorAll('th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (state.standingsSortKey === key) {
        state.standingsSortDir = state.standingsSortDir === 'desc' ? 'asc' : 'desc';
      } else {
        state.standingsSortKey = key;
        state.standingsSortDir = key === 'nombre' ? 'asc' : 'desc';
      }
      render();
    });
  });

  bindStandingsRowClicks();
}

// ============================================================================
// View 3: Jugadores ("Listado de pachangueros")
// ============================================================================
function getFilteredPlayers() {
  const q = normalizeText(state.playersSearch);
  const list = state.data.jugadores.filter((p) => {
    if (!q) return true;
    return normalizeText(p.nombre).includes(q) || normalizeText(p.pichabro).includes(q);
  });

  const s = state.playersSort;
  list.sort((a, b) => {
    if (s === 'nombre') return a.nombre.localeCompare(b.nombre, 'es');
    if (s === 'victorias') return b.victorias - a.victorias || b.ratio - a.ratio;
    if (s === 'ratio') return b.ratio - a.ratio || b.pachangas - a.pachangas;
    return b.pachangas - a.pachangas || b.victorias - a.victorias;
  });
  return list;
}

function renderPlayerCards(list) {
  if (list.length === 0) {
    return `<div class="empty-state" style="grid-column: 1 / -1;">No se encontró ningún pachanguero con ese nombre.</div>`;
  }

  return list.map((p) => `
    <article class="player-card" data-player="${escapeHtml(p.nombre)}">
      <div class="player-card-top">
        ${renderAvatar(p, 'avatar-md')}
        <div class="player-card-head">
          <div class="player-card-name-row">
            <h3 class="player-card-name">${escapeHtml(p.nombre)}</h3>
            ${renderStreak(p.streak)}
          </div>
          <div class="player-card-last">Última pachanga: ${formatDateEs(p.ultimaPachanga)}</div>
        </div>
      </div>

      <div class="player-stats-mini tabular">
        <div class="mini-stat">
          <span class="mini-stat-val">${p.pachangas}</span>
          <span class="mini-stat-lbl">Jugados</span>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-val" style="color: var(--emerald)">${p.victorias}</span>
          <span class="mini-stat-lbl">Victorias</span>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-val" style="color: var(--text-secondary)">${p.derrotas}</span>
          <span class="mini-stat-lbl">Derrotas</span>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-val" style="color: var(--gold-bright)">${formatRatio(p.ratio)}</span>
          <span class="mini-stat-lbl">Ratio</span>
        </div>
      </div>

      <div class="player-card-bottom">
        <span class="pichabro-tag" title="Pichabro: ${escapeHtml(p.pichabro || '-')}">
          Pichabro: ${escapeHtml(p.pichabro || '-')}
        </span>
        <span style="color: var(--gold); font-weight: 700; font-size: 13px; flex-shrink: 0;">Perfil &rarr;</span>
      </div>
    </article>
  `).join('');
}

function renderPlayers() {
  const list = getFilteredPlayers();
  return `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <div class="page-kicker">PLANTILLA</div>
          <h1 class="page-title">Jugadores</h1>
          <p class="page-subtitle">Listado de pachangueros</p>
        </div>
        <div class="summary-chip">
          <strong id="players-count" class="tabular">${list.length}</strong>
          <span>pachangueros</span>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input type="search" id="players-search" class="search-input" placeholder="Buscar por nombre o pichabro..." value="${escapeHtml(state.playersSearch)}">
        </div>

        <select id="players-sort" class="select-input" aria-label="Ordenar jugadores">
          <option value="pachangas" ${state.playersSort === 'pachangas' ? 'selected' : ''}>Ordenar: Más pachangas</option>
          <option value="victorias" ${state.playersSort === 'victorias' ? 'selected' : ''}>Ordenar: Más victorias</option>
          <option value="ratio" ${state.playersSort === 'ratio' ? 'selected' : ''}>Ordenar: Mejor ratio</option>
          <option value="nombre" ${state.playersSort === 'nombre' ? 'selected' : ''}>Ordenar: Alfabético</option>
        </select>
      </div>

      <div class="players-grid" id="players-grid">
        ${renderPlayerCards(list)}
      </div>
    </div>
  `;
}

function bindPlayerCardClicks() {
  document.querySelectorAll('.player-card[data-player]').forEach((card) => {
    card.addEventListener('click', () => {
      window.location.hash = playerUrl(card.dataset.player);
    });
  });
}

function bindPlayersEvents() {
  const searchEl = document.getElementById('players-search');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      state.playersSearch = e.target.value;
      const list = getFilteredPlayers();
      const grid = document.getElementById('players-grid');
      const countEl = document.getElementById('players-count');
      if (grid) grid.innerHTML = renderPlayerCards(list);
      if (countEl) countEl.textContent = String(list.length);
      bindPlayerCardClicks();
    });
  }

  const sortEl = document.getElementById('players-sort');
  if (sortEl) {
    sortEl.addEventListener('change', (e) => {
      state.playersSort = e.target.value;
      const list = getFilteredPlayers();
      const grid = document.getElementById('players-grid');
      if (grid) grid.innerHTML = renderPlayerCards(list);
      bindPlayerCardClicks();
    });
  }

  bindPlayerCardClicks();
}

// ============================================================================
// View 4: Perfil del Jugador
// ============================================================================
function computeChemistry(playerName) {
  const results = state.resultsByPlayer.get(playerName) || [];
  const partners = new Map();
  for (const r of results) {
    const isWin = r.resultado === 'Victoria';
    for (const mate of r.companeros || []) {
      if (!mate || mate === playerName) continue;
      if (!partners.has(mate)) partners.set(mate, { name: mate, played: 0, wins: 0 });
      const entry = partners.get(mate);
      entry.played += 1;
      if (isWin) entry.wins += 1;
    }
  }
  return [...partners.values()]
    .sort((a, b) => b.played - a.played || b.wins - a.wins)
    .slice(0, 3)
    .map((p) => ({
      ...p,
      rate: p.played > 0 ? Math.round((p.wins / p.played) * 1000) / 10 : 0
    }));
}

function renderProfileMatchCard(res, playerName) {
  const match = state.matchMap.get(res.matchId);
  const isWin = res.resultado === 'Victoria';
  const ganador = match?.ganador || (isWin ? res.equipo : (res.equipo === 'Equipo A' ? 'Equipo B' : 'Equipo A'));
  const winnerRoster = ganador === 'Equipo A' ? (match?.equipoA || []) : (match?.equipoB || []);

  return `
    <article class="match-pill ${isWin ? 'win-accent' : 'loss-accent'}">
      <div class="match-pill-header">
        <div class="match-date-wrap">
          <span class="match-number tabular">#${res.matchId}</span>
          <span class="match-date">${formatDateLongEs(res.fecha)}</span>
          <span style="font-size: 13px; color: var(--text-muted)">(${formatDateEs(res.fecha)})</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span class="result-badge ${isWin ? 'win' : 'loss'}">${escapeHtml(res.resultado)} · ${escapeHtml(res.equipo)}</span>
          <span class="winner-badge">Ganador: ${escapeHtml(ganador)}</span>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px;">
        <div class="team-box">
          <div class="team-box-head">
            <span class="team-label ${res.equipo === 'Equipo A' ? 'team-a' : 'team-b'}">Equipo con (${escapeHtml(res.equipo)})</span>
          </div>
          <div class="team-chips">
            ${(res.companeros || []).map((mate) => `
              <a href="${playerUrl(mate)}" class="chip-link">${escapeHtml(mate)}</a>
            `).join('')}
          </div>
        </div>

        <div class="team-box is-winner">
          <div class="team-box-head">
            <span class="team-label ${ganador === 'Equipo A' ? 'team-a' : 'team-b'}">Equipo Ganador (${escapeHtml(ganador)})</span>
            <span class="team-winner-crown">Campeón</span>
          </div>
          <div class="team-chips">
            ${winnerRoster.map((name) => `
              <a href="${playerUrl(name)}" class="chip-link ${name === playerName ? 'self' : ''}">${escapeHtml(name)}</a>
            `).join('')}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderProfile(playerName) {
  const player = state.playerMap.get(playerName);
  if (!player) {
    return `
      <div class="view-enter">
        <button type="button" class="back-btn" id="profile-back-btn">&larr; Volver</button>
        <div class="empty-state">
          <h2>Jugador no encontrado</h2>
          <p>No existe ningún jugador llamado "${escapeHtml(playerName)}".</p>
        </div>
      </div>
    `;
  }

  const history = state.resultsByPlayer.get(player.nombre) || [];
  const lastFive = history.slice(0, 5);
  const chemistry = computeChemistry(player.nombre);
  const rank = [...state.data.jugadores]
    .sort((a, b) => b.victorias - a.victorias || b.ratio - a.ratio)
    .findIndex((p) => p.nombre === player.nombre) + 1;

  const pichabros = (player.pichabro || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const visibleHistory = history.slice(0, state.profileHistoryLimit);

  return `
    <div class="view-enter">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 20px;">
        <button type="button" class="back-btn" id="profile-back-btn" style="margin-bottom: 0;">&larr; Volver</button>
        <a href="#/cara-a-cara?a=${encodeURIComponent(player.nombre)}" class="btn-ghost">Comparar cara a cara &rarr;</a>
      </div>

      <section class="profile-hero">
        <div class="profile-identity">
          ${renderAvatar(player, 'avatar-lg')}
          <div class="profile-title-wrap">
            <div class="page-kicker" style="margin-bottom: 4px;">PERFIL DEL JUGADOR</div>
            <h1>${escapeHtml(player.nombre)}</h1>
            <div class="profile-badges">
              <span class="rank-badge ${rank <= 3 ? `rank-${rank}` : ''}" style="width: auto; padding: 0 11px;">#${rank} en Victorias</span>
              ${renderStreak(player.streak)}
            </div>
          </div>
        </div>

        ${lastFive.length ? `
          <div class="form-strip">
            <span class="form-label">Últimos ${lastFive.length} partidos</span>
            <div class="form-dots">
              ${lastFive.map((r) => `
                <span class="form-dot ${r.resultado === 'Victoria' ? 'win' : 'loss'}" title="${formatDateEs(r.fecha)}: ${escapeHtml(r.resultado)}">
                  ${r.resultado === 'Victoria' ? 'V' : 'D'}
                </span>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>

      <section class="profile-stats-grid tabular">
        <div class="stat-card">
          <div class="stat-card-label">Pachangas Jugadas</div>
          <div class="stat-card-value">${player.pachangas}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Victorias</div>
          <div class="stat-card-value emerald">${player.victorias}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Derrotas</div>
          <div class="stat-card-value red">${player.derrotas}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Ratio Victorias</div>
          <div class="stat-card-value gold">${formatRatio(player.ratio)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Pichabro</div>
          <div class="pichabro-links">
            ${pichabros.length
              ? pichabros.map((pb) => `<a href="${playerUrl(pb)}" class="chip-link">${escapeHtml(pb)}</a>`).join('')
              : '<span class="stat-card-value small-text">-</span>'
            }
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Última Pachanga</div>
          <div class="stat-card-value small-text">${formatDateEs(player.ultimaPachanga)}</div>
        </div>
      </section>

      ${chemistry.length ? `
        <section style="margin-bottom: 28px;">
          <div class="section-heading-row">
            <h3>Socios más frecuentes</h3>
          </div>
          <div class="chemistry-grid">
            ${chemistry.map((c) => `
              <a href="${playerUrl(c.name)}" class="chem-card">
                <div class="player-cell">
                  ${renderAvatar(c.name, 'avatar-sm')}
                  <div>
                    <div class="player-name">${escapeHtml(c.name)}</div>
                    <div class="chem-meta tabular">${c.played} juntos · ${c.wins} victorias</div>
                  </div>
                </div>
                <div class="chem-rate tabular">${formatRatio(c.rate)}</div>
              </a>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <section>
        <div class="section-heading-row">
          <h3>Historial de Pachangas (${history.length})</h3>
        </div>
        <div class="matches-list" id="profile-matches-list">
          ${visibleHistory.length
            ? visibleHistory.map((r) => renderProfileMatchCard(r, player.nombre)).join('')
            : '<div class="empty-state">Este jugador todavía no tiene pachangas registradas.</div>'
          }
        </div>
        ${history.length > state.profileHistoryLimit ? `
          <div class="load-more-wrap">
            <button type="button" class="btn-secondary" id="profile-load-more">
              Cargar más (${history.length - state.profileHistoryLimit} restantes)
            </button>
          </div>
        ` : ''}
      </section>
    </div>
  `;
}

function bindProfileEvents(playerName) {
  const backBtn = document.getElementById('profile-back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.hash = '#/jugadores';
      }
    });
  }

  const moreBtn = document.getElementById('profile-load-more');
  if (moreBtn) {
    moreBtn.addEventListener('click', () => {
      state.profileHistoryLimit += 25;
      const main = document.getElementById('main-content');
      main.innerHTML = renderProfile(playerName);
      bindProfileEvents(playerName);
    });
  }
}

// ============================================================================
// View 5: Historial de Pachangas ("Para que se lo enseñes a tus nietos")
// ============================================================================
function renderMatchPill(m, highlightPlayer = '') {
  const aWon = m.ganador === 'Equipo A';
  const bWon = m.ganador === 'Equipo B';

  return `
    <article class="match-pill">
      <div class="match-pill-header">
        <div class="match-date-wrap">
          <span class="match-number tabular">#${m.id}</span>
          <span class="match-date">${formatDateLongEs(m.fecha)}</span>
          <span style="font-size: 13px; color: var(--text-muted)">(${formatDateEs(m.fecha)})</span>
        </div>
        <span class="winner-badge">Ganador: ${escapeHtml(m.ganador || '-')}</span>
      </div>

      <div class="teams-versus">
        <div class="team-box ${aWon ? 'is-winner' : ''}">
          <div class="team-box-head">
            <span class="team-label team-a">Equipo A</span>
            ${aWon ? '<span class="team-winner-crown">Ganador</span>' : ''}
          </div>
          <div class="team-chips">
            ${m.equipoA.map((name) => `
              <a href="${playerUrl(name)}" class="chip-link ${highlightPlayer && name === highlightPlayer ? 'self' : ''}">${escapeHtml(name)}</a>
            `).join('')}
          </div>
        </div>

        <div class="vs-divider">VS</div>

        <div class="team-box ${bWon ? 'is-winner' : ''}">
          <div class="team-box-head">
            <span class="team-label team-b">Equipo B</span>
            ${bWon ? '<span class="team-winner-crown">Ganador</span>' : ''}
          </div>
          <div class="team-chips">
            ${m.equipoB.map((name) => `
              <a href="${playerUrl(name)}" class="chip-link ${highlightPlayer && name === highlightPlayer ? 'self' : ''}">${escapeHtml(name)}</a>
            `).join('')}
          </div>
        </div>
      </div>
    </article>
  `;
}

function getFilteredHistory() {
  const q = normalizeText(state.historySearch);
  const selectedPlayer = state.historyPlayer;
  return state.data.pachangas.filter((m) => {
    const allPlayers = [...m.equipoA, ...m.equipoB];
    if (selectedPlayer && !allPlayers.includes(selectedPlayer)) return false;
    if (q) {
      const hay = normalizeText(`${m.id} ${formatDateEs(m.fecha)} ${m.ganador} ${allPlayers.join(' ')}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderHistory() {
  const list = getFilteredHistory();
  const visible = list.slice(0, state.historyLimit);
  const winsA = list.filter((m) => m.ganador === 'Equipo A').length;
  const winsB = list.filter((m) => m.ganador === 'Equipo B').length;
  const sortedNames = [...state.data.jugadores]
    .map((p) => p.nombre)
    .sort((a, b) => a.localeCompare(b, 'es'));

  return `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <div class="page-kicker">RESULTADOS</div>
          <h1 class="page-title">Historial de pachangas</h1>
          <p class="page-subtitle">Para que se lo enseñes a tus nietos</p>
        </div>
      </div>

      <div class="match-summary-bar tabular">
        <div class="summary-chip">Total: <strong>${list.length}</strong></div>
        <div class="summary-chip"><span style="color: var(--sky)">Equipo A:</span> <strong>${winsA}</strong></div>
        <div class="summary-chip"><span style="color: var(--gold)">Equipo B:</span> <strong>${winsB}</strong></div>
      </div>

      <div class="toolbar">
        <div class="search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input type="search" id="history-search" class="search-input" placeholder="Buscar por jugador, fecha o número..." value="${escapeHtml(state.historySearch)}">
        </div>

        <select id="history-player-select" class="select-input" aria-label="Filtrar por jugador">
          <option value="">Todos los jugadores</option>
          ${sortedNames.map((n) => `
            <option value="${escapeHtml(n)}" ${state.historyPlayer === n ? 'selected' : ''}>${escapeHtml(n)}</option>
          `).join('')}
        </select>
      </div>

      <div class="matches-list" id="history-list">
        ${visible.length
          ? visible.map((m) => renderMatchPill(m, state.historyPlayer)).join('')
          : '<div class="empty-state">No hay pachangas que coincidan con la búsqueda.</div>'
        }
      </div>

      ${list.length > state.historyLimit ? `
        <div class="load-more-wrap">
          <button type="button" class="btn-secondary" id="history-load-more">
            Mostrar más pachangas (${list.length - state.historyLimit} restantes)
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

function bindHistoryEvents() {
  const searchEl = document.getElementById('history-search');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      state.historySearch = e.target.value;
      state.historyLimit = 20;
      const list = getFilteredHistory();
      const visible = list.slice(0, state.historyLimit);
      const container = document.getElementById('history-list');
      if (container) {
        container.innerHTML = visible.length
          ? visible.map((m) => renderMatchPill(m, state.historyPlayer)).join('')
          : '<div class="empty-state">No hay pachangas que coincidan con la búsqueda.</div>';
      }
    });
  }

  const selectEl = document.getElementById('history-player-select');
  if (selectEl) {
    selectEl.addEventListener('change', (e) => {
      state.historyPlayer = e.target.value;
      state.historyLimit = 20;
      render();
    });
  }

  const moreBtn = document.getElementById('history-load-more');
  if (moreBtn) {
    moreBtn.addEventListener('click', () => {
      state.historyLimit += 25;
      render();
    });
  }
}

// ============================================================================
// View 6: Generador de Equipos Equilibrados ("Equipos")
// ============================================================================
function getPlayerPowerRating(name) {
  const p = state.playerMap.get(name);
  if (!p || p.pachangas === 0) return 50.0;
  // Bayesian-smoothed win rate (prior of 3 wins in 6 matches) + small streak adjustment
  const smoothed = ((p.victorias + 3) / (p.pachangas + 6)) * 100;
  const streakBonus = Math.max(-3.5, Math.min(3.5, (p.streak || 0) * 1.1));
  return Math.round((smoothed + streakBonus) * 10) / 10;
}

function computeBalancedSplits(selectedNames) {
  const n = selectedNames.length;
  if (n < 4) return [];

  const pool = selectedNames.map((name) => ({
    name,
    rating: getPlayerPowerRating(name),
    player: state.playerMap.get(name) || null
  }));
  const teamASize = Math.floor(n / 2);
  const splits = [];

  if (n <= 14) {
    // Exact search fixing player 0 in Team A to avoid mirrored duplicates
    const rest = pool.slice(1);
    const need = teamASize - 1;
    const choose = (start, picked) => {
      if (picked.length === need) {
        const teamA = [pool[0], ...picked];
        const setA = new Set(teamA.map((x) => x.name));
        const teamB = pool.filter((x) => !setA.has(x.name));
        const avgA = teamA.reduce((s, x) => s + x.rating, 0) / teamA.length;
        const avgB = teamB.reduce((s, x) => s + x.rating, 0) / teamB.length;
        const diff = Math.abs(avgA - avgB);
        splits.push({ teamA, teamB, avgA, avgB, diff });
        return;
      }
      for (let i = start; i < rest.length; i++) {
        picked.push(rest[i]);
        choose(i + 1, picked);
        picked.pop();
      }
    };
    choose(0, []);
    splits.sort((a, b) => a.diff - b.diff);
    return splits.slice(0, 6);
  }

  // Greedy snake draft for >14 players
  const sorted = [...pool].sort((a, b) => b.rating - a.rating);
  const teamA = [];
  const teamB = [];
  sorted.forEach((item, idx) => {
    const sumA = teamA.reduce((s, x) => s + x.rating, 0);
    const sumB = teamB.reduce((s, x) => s + x.rating, 0);
    if (teamA.length < teamASize && (sumA <= sumB || teamB.length >= n - teamASize)) {
      teamA.push(item);
    } else {
      teamB.push(item);
    }
  });
  const avgA = teamA.reduce((s, x) => s + x.rating, 0) / teamA.length;
  const avgB = teamB.reduce((s, x) => s + x.rating, 0) / teamB.length;
  return [{ teamA, teamB, avgA, avgB, diff: Math.abs(avgA - avgB) }];
}

function renderBuilderPickerGrid() {
  const q = normalizeText(state.builderSearch);
  const all = [...state.data.jugadores].sort((a, b) => b.pachangas - a.pachangas);
  const filtered = all.filter((p) => !q || normalizeText(p.nombre).includes(q));
  const selectedSet = new Set(state.builderSelected);

  return filtered.map((p) => {
    const isSel = selectedSet.has(p.nombre);
    return `
      <button type="button" class="picker-item ${isSel ? 'selected' : ''}" data-pick="${escapeHtml(p.nombre)}">
        ${renderAvatar(p, 'avatar-sm')}
        <div class="picker-item-info">
          <div class="picker-item-name">${escapeHtml(p.nombre)}</div>
          <div class="picker-item-meta tabular">${formatRatio(p.ratio)} · ${p.pachangas}p</div>
        </div>
      </button>
    `;
  }).join('');
}

function renderGeneratedResult() {
  if (state.builderSelected.length < 4) {
    return `
      <div class="empty-state">
        <p style="margin: 0 0 6px; font-weight: 700; color: var(--text-primary);">Selecciona al menos 4 jugadores</p>
        <p style="margin: 0; font-size: 13px;">Elige los 10 de hoy (o pulsa "Cargar última pachanga") y generaremos los dos equipos más parejos.</p>
      </div>
    `;
  }

  const split = state.builderSplits[state.builderSplitIdx];
  if (!split) return '';

  const balancePct = Math.max(50, Math.min(100, Math.round(100 - split.diff * 3.5)));

  return `
    <div class="balance-banner">
      <div>
        <div class="kpi-label">Equilibrio estimado</div>
        <div style="font-size: 13px; color: var(--text-secondary); margin-top: 2px;">
          Opción ${state.builderSplitIdx + 1} de ${state.builderSplits.length} · Diferencia de media: ${split.diff.toFixed(1)} pts
        </div>
      </div>
      <div class="balance-score tabular">${balancePct}%</div>
    </div>

    <div class="generated-teams-stack">
      <div class="gen-team-card team-a-card">
        <div class="gen-team-header">
          <span class="team-label team-a">Equipo A (${split.teamA.length})</span>
          <span class="gen-team-rating tabular">Media: ${split.avgA.toFixed(1)}</span>
        </div>
        ${split.teamA.map((item) => `
          <div class="gen-player-row">
            <div class="player-cell">
              ${renderAvatar(item.name, 'avatar-sm')}
              <span class="player-name">${escapeHtml(item.name)}</span>
            </div>
            <span class="tabular" style="font-size: 12px; color: var(--text-secondary);">
              ${item.player ? `${formatRatio(item.player.ratio)} (${item.player.pachangas}p)` : 'Invitado'}
            </span>
          </div>
        `).join('')}
      </div>

      <div class="gen-team-card team-b-card">
        <div class="gen-team-header">
          <span class="team-label team-b">Equipo B (${split.teamB.length})</span>
          <span class="gen-team-rating tabular">Media: ${split.avgB.toFixed(1)}</span>
        </div>
        ${split.teamB.map((item) => `
          <div class="gen-player-row">
            <div class="player-cell">
              ${renderAvatar(item.name, 'avatar-sm')}
              <span class="player-name">${escapeHtml(item.name)}</span>
            </div>
            <span class="tabular" style="font-size: 12px; color: var(--text-secondary);">
              ${item.player ? `${formatRatio(item.player.ratio)} (${item.player.pachangas}p)` : 'Invitado'}
            </span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="builder-actions">
      <button type="button" class="btn-primary" id="copy-wa-btn">Copiar para WhatsApp</button>
      ${state.builderSplits.length > 1 ? `
        <button type="button" class="btn-secondary" id="alt-split-btn">Otra combinación</button>
      ` : ''}
    </div>
  `;
}

function renderTeamBuilder() {
  return `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <div class="page-kicker">BALANCEADOR</div>
          <h1 class="page-title">Generador de Equipos</h1>
          <p class="page-subtitle">Equilibra los 5 vs 5 con el ratio histórico y la racha actual</p>
        </div>
        <div class="pill-group">
          <button type="button" class="btn-ghost" id="load-last-match-btn">Cargar última pachanga</button>
          <button type="button" class="btn-ghost" id="clear-builder-btn">Limpiar</button>
        </div>
      </div>

      <div class="builder-layout">
        <section class="panel-card">
          <div class="panel-head">
            <h2>Convocados (<span class="tabular" id="selected-count">${state.builderSelected.length}</span>)</h2>
            <span style="font-size: 12px; color: var(--text-muted);">Ideal: 10 jugadores</span>
          </div>

          <div class="picker-selected-bar" id="selected-bar">
            ${state.builderSelected.length
              ? state.builderSelected.map((name) => `
                  <button type="button" class="selected-chip" data-remove="${escapeHtml(name)}" title="Quitar">
                    <span>${escapeHtml(name)}</span>
                    <span aria-hidden="true">&times;</span>
                  </button>
                `).join('')
              : '<span style="font-size: 13px; color: var(--text-muted);">Toca los jugadores de abajo para convocarlos...</span>'
            }
          </div>

          <div class="search-box" style="max-width: none; margin-bottom: 12px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <input type="search" id="builder-search" class="search-input" placeholder="Filtrar jugadores..." value="${escapeHtml(state.builderSearch)}">
          </div>

          <div class="picker-grid" id="builder-picker-grid">
            ${renderBuilderPickerGrid()}
          </div>

          <form class="guest-row" id="guest-form">
            <input type="text" id="guest-input" class="search-input" style="padding-left: 14px;" placeholder="Añadir invitado (ej. Amigo de Didac)...">
            <button type="submit" class="btn-secondary" style="white-space: nowrap;">+ Invitado</button>
          </form>
        </section>

        <section class="panel-card">
          <div class="panel-head">
            <h2>Alineación sugerida</h2>
            <button type="button" class="btn-primary" id="generate-teams-btn" ${state.builderSelected.length < 4 ? 'disabled' : ''}>
              Equilibrar equipos
            </button>
          </div>
          <div id="generated-result">
            ${renderGeneratedResult()}
          </div>
        </section>
      </div>
    </div>
  `;
}

function refreshBuilderSplits(autoCompute = true) {
  if (autoCompute && state.builderSelected.length >= 4) {
    state.builderSplits = computeBalancedSplits(state.builderSelected);
    state.builderSplitIdx = 0;
  } else if (state.builderSelected.length < 4) {
    state.builderSplits = [];
    state.builderSplitIdx = 0;
  }
}

function bindTeamBuilderEvents() {
  const togglePlayer = (name) => {
    const idx = state.builderSelected.indexOf(name);
    if (idx >= 0) {
      state.builderSelected.splice(idx, 1);
    } else {
      state.builderSelected.push(name);
    }
    refreshBuilderSplits(true);
    render();
  };

  document.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => togglePlayer(btn.dataset.pick));
  });

  document.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', () => togglePlayer(btn.dataset.remove));
  });

  const searchEl = document.getElementById('builder-search');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      state.builderSearch = e.target.value;
      const grid = document.getElementById('builder-picker-grid');
      if (grid) {
        grid.innerHTML = renderBuilderPickerGrid();
        grid.querySelectorAll('[data-pick]').forEach((btn) => {
          btn.addEventListener('click', () => togglePlayer(btn.dataset.pick));
        });
      }
    });
  }

  const lastBtn = document.getElementById('load-last-match-btn');
  if (lastBtn) {
    lastBtn.addEventListener('click', () => {
      const latest = state.data.pachangas[0];
      if (!latest) return;
      state.builderSelected = [...new Set([...latest.equipoA, ...latest.equipoB])];
      refreshBuilderSplits(true);
      render();
    });
  }

  const clearBtn = document.getElementById('clear-builder-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      state.builderSelected = [];
      state.builderSplits = [];
      state.builderSplitIdx = 0;
      render();
    });
  }

  const guestForm = document.getElementById('guest-form');
  if (guestForm) {
    guestForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('guest-input');
      const name = (input?.value || '').trim();
      if (!name) return;
      if (!state.builderSelected.includes(name)) {
        state.builderSelected.push(name);
      }
      refreshBuilderSplits(true);
      render();
    });
  }

  const genBtn = document.getElementById('generate-teams-btn');
  if (genBtn) {
    genBtn.addEventListener('click', () => {
      refreshBuilderSplits(true);
      render();
    });
  }

  bindGeneratedResultButtons();
}

function bindGeneratedResultButtons() {
  const altBtn = document.getElementById('alt-split-btn');
  if (altBtn) {
    altBtn.onclick = () => {
      if (state.builderSplits.length > 1) {
        state.builderSplitIdx = (state.builderSplitIdx + 1) % state.builderSplits.length;
        const container = document.getElementById('generated-result');
        if (container) {
          container.innerHTML = renderGeneratedResult();
          bindGeneratedResultButtons();
        }
      }
    };
  }

  const copyBtn = document.getElementById('copy-wa-btn');
  if (copyBtn) {
    copyBtn.onclick = async () => {
      const split = state.builderSplits[state.builderSplitIdx];
      if (!split) return;
      const lines = [
        'ATASCO PACHANGUERO - Equipos de hoy',
        '',
        `Equipo A: ${split.teamA.map((x) => x.name).join(', ')}`,
        `Equipo B: ${split.teamB.map((x) => x.name).join(', ')}`
      ];
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        showToast('Equipos copiados para WhatsApp');
      } catch (_e) {
        showToast('No se pudo copiar al portapapeles');
      }
    };
  }
}

// ============================================================================
// View 7: Cara a cara (Rivalidad y Dúos)
// ============================================================================
function computeHeadToHead(nameA, nameB) {
  let togetherPlayed = 0;
  let togetherWins = 0;
  let againstPlayed = 0;
  let aWinsAgainst = 0;
  let bWinsAgainst = 0;
  const sharedMatches = [];

  for (const m of state.data.pachangas) {
    const aInA = m.equipoA.includes(nameA);
    const aInB = m.equipoB.includes(nameA);
    const bInA = m.equipoA.includes(nameB);
    const bInB = m.equipoB.includes(nameB);

    const aPlayed = aInA || aInB;
    const bPlayed = bInA || bInB;
    if (!aPlayed || !bPlayed) continue;

    const aTeam = aInA ? 'Equipo A' : 'Equipo B';
    const bTeam = bInA ? 'Equipo A' : 'Equipo B';
    const sameTeam = aTeam === bTeam;

    if (sameTeam) {
      togetherPlayed += 1;
      const won = m.ganador === aTeam;
      if (won) togetherWins += 1;
      sharedMatches.push({ match: m, relation: 'teammates', wonTogether: won });
    } else {
      againstPlayed += 1;
      const aWon = m.ganador === aTeam;
      if (aWon) aWinsAgainst += 1;
      else if (m.ganador === bTeam) bWinsAgainst += 1;
      sharedMatches.push({ match: m, relation: 'rivals', winnerName: aWon ? nameA : nameB });
    }
  }

  return {
    togetherPlayed,
    togetherWins,
    togetherLosses: togetherPlayed - togetherWins,
    togetherRate: togetherPlayed > 0 ? Math.round((togetherWins / togetherPlayed) * 1000) / 10 : 0,
    againstPlayed,
    aWinsAgainst,
    bWinsAgainst,
    sharedMatches
  };
}

function renderCompareRow(label, valA, valB, displayA, displayB) {
  const numA = Math.max(0, Number(valA || 0));
  const numB = Math.max(0, Number(valB || 0));
  const total = numA + numB || 1;
  const pctA = Math.round((numA / total) * 100);
  const pctB = 100 - pctA;

  return `
    <div class="compare-row">
      <div class="compare-row-head tabular">
        <span style="color: var(--sky)">${displayA}</span>
        <span class="compare-row-label">${label}</span>
        <span style="color: var(--gold-bright)">${displayB}</span>
      </div>
      <div class="dual-bar">
        <div class="dual-bar-a" style="width: ${pctA}%"></div>
        <div class="dual-bar-b" style="width: ${pctB}%"></div>
      </div>
    </div>
  `;
}

function renderHeadToHead() {
  const sortedNames = [...state.data.jugadores]
    .sort((a, b) => b.pachangas - a.pachangas)
    .map((p) => p.nombre);

  const nameA = state.h2hPlayerA || sortedNames[0];
  const nameB = state.h2hPlayerB || sortedNames[1] || sortedNames[0];
  const pA = state.playerMap.get(nameA);
  const pB = state.playerMap.get(nameB);
  const samePlayer = nameA === nameB;
  const h2h = !samePlayer && pA && pB ? computeHeadToHead(nameA, nameB) : null;

  const filteredMatches = h2h
    ? h2h.sharedMatches.filter((item) => state.h2hTab === 'all' || item.relation === state.h2hTab)
    : [];

  return `
    <div class="view-enter">
      <div class="page-header">
        <div>
          <div class="page-kicker">RIVALIDAD Y QUÍMICA</div>
          <h1 class="page-title">Cara a cara</h1>
          <p class="page-subtitle">Compara dos pachangueros como rivales y como compañeros</p>
        </div>
      </div>

      <section class="h2h-selector-card">
        <div class="h2h-select-group">
          <label for="h2h-select-a">Jugador 1</label>
          <select id="h2h-select-a" class="select-input">
            ${sortedNames.map((n) => `<option value="${escapeHtml(n)}" ${n === nameA ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
          </select>
        </div>

        <button type="button" class="icon-btn" id="h2h-swap-btn" title="Intercambiar jugadores" aria-label="Intercambiar jugadores" style="width: 42px; height: 42px; align-self: end;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8 3 4 7l4 4"/><path d="M4 7h16"/>
            <path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>
          </svg>
        </button>

        <div class="h2h-select-group">
          <label for="h2h-select-b">Jugador 2</label>
          <select id="h2h-select-b" class="select-input">
            ${sortedNames.map((n) => `<option value="${escapeHtml(n)}" ${n === nameB ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
          </select>
        </div>
      </section>

      ${samePlayer ? `
        <div class="empty-state">Selecciona dos jugadores distintos para ver su cara a cara.</div>
      ` : `
        <section class="h2h-hero">
          <a href="${playerUrl(pA.nombre)}" class="h2h-fighter">
            ${renderAvatar(pA, 'avatar-lg')}
            <h2 style="color: var(--sky)">${escapeHtml(pA.nombre)}</h2>
            ${renderStreak(pA.streak)}
          </a>

          <div class="h2h-center-score">
            <span class="h2h-score-caption">Balance como rivales</span>
            <div class="h2h-score-big tabular">
              <span style="color: var(--sky)">${h2h.aWinsAgainst}</span>
              <span style="color: var(--text-muted); margin: 0 8px;">-</span>
              <span style="color: var(--gold-bright)">${h2h.bWinsAgainst}</span>
            </div>
            <span style="font-size: 13px; color: var(--text-secondary);">
              ${h2h.againstPlayed} enfrentamientos directos
            </span>
          </div>

          <a href="${playerUrl(pB.nombre)}" class="h2h-fighter">
            ${renderAvatar(pB, 'avatar-lg')}
            <h2 style="color: var(--gold-bright)">${escapeHtml(pB.nombre)}</h2>
            ${renderStreak(pB.streak)}
          </a>
        </section>

        <section class="h2h-cards-grid">
          <div class="panel-card">
            <div class="panel-head">
              <h2>Como compañeros (Química)</h2>
              <span class="result-badge win tabular">${formatRatio(h2h.togetherRate)}</span>
            </div>
            <div class="player-stats-mini tabular" style="grid-template-columns: repeat(3, 1fr);">
              <div class="mini-stat">
                <span class="mini-stat-val">${h2h.togetherPlayed}</span>
                <span class="mini-stat-lbl">Juntos</span>
              </div>
              <div class="mini-stat">
                <span class="mini-stat-val" style="color: var(--emerald)">${h2h.togetherWins}</span>
                <span class="mini-stat-lbl">Victorias</span>
              </div>
              <div class="mini-stat">
                <span class="mini-stat-val" style="color: #fb7185">${h2h.togetherLosses}</span>
                <span class="mini-stat-lbl">Derrotas</span>
              </div>
            </div>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <h2>Como rivales (Némesis)</h2>
              <span class="winner-badge">
                ${h2h.againstPlayed === 0
                  ? 'Sin duelos'
                  : h2h.aWinsAgainst > h2h.bWinsAgainst
                    ? `Domina ${escapeHtml(pA.nombre)}`
                    : h2h.bWinsAgainst > h2h.aWinsAgainst
                      ? `Domina ${escapeHtml(pB.nombre)}`
                      : 'Empate técnico'
                }
              </span>
            </div>
            <div class="player-stats-mini tabular" style="grid-template-columns: repeat(3, 1fr);">
              <div class="mini-stat">
                <span class="mini-stat-val">${h2h.againstPlayed}</span>
                <span class="mini-stat-lbl">En contra</span>
              </div>
              <div class="mini-stat">
                <span class="mini-stat-val" style="color: var(--sky)">${h2h.aWinsAgainst}</span>
                <span class="mini-stat-lbl">Gana ${escapeHtml(pA.nombre)}</span>
              </div>
              <div class="mini-stat">
                <span class="mini-stat-val" style="color: var(--gold-bright)">${h2h.bWinsAgainst}</span>
                <span class="mini-stat-lbl">Gana ${escapeHtml(pB.nombre)}</span>
              </div>
            </div>
          </div>
        </section>

        <section class="compare-bars-card">
          <div class="panel-head">
            <h2>Comparativa histórica</h2>
          </div>
          ${renderCompareRow('Pachangas jugadas', pA.pachangas, pB.pachangas, pA.pachangas, pB.pachangas)}
          ${renderCompareRow('Victorias totales', pA.victorias, pB.victorias, pA.victorias, pB.victorias)}
          ${renderCompareRow('Ratio de victorias', pA.ratio, pB.ratio, formatRatio(pA.ratio), formatRatio(pB.ratio))}
        </section>

        <section>
          <div class="section-heading-row" style="flex-wrap: wrap; gap: 12px;">
            <h3>Pachangas compartidas (${h2h.sharedMatches.length})</h3>
            <div class="pill-group">
              <button type="button" class="filter-pill ${state.h2hTab === 'all' ? 'active' : ''}" data-h2h-tab="all">Todas (${h2h.sharedMatches.length})</button>
              <button type="button" class="filter-pill ${state.h2hTab === 'rivals' ? 'active' : ''}" data-h2h-tab="rivals">Rivales (${h2h.againstPlayed})</button>
              <button type="button" class="filter-pill ${state.h2hTab === 'teammates' ? 'active' : ''}" data-h2h-tab="teammates">Compañeros (${h2h.togetherPlayed})</button>
            </div>
          </div>

          <div class="matches-list">
            ${filteredMatches.length
              ? filteredMatches.slice(0, 20).map((item) => renderMatchPill(item.match)).join('')
              : '<div class="empty-state">No hay pachangas en esta categoría todavía.</div>'
            }
          </div>
        </section>
      `}
    </div>
  `;
}

function bindHeadToHeadEvents() {
  const selA = document.getElementById('h2h-select-a');
  const selB = document.getElementById('h2h-select-b');
  const swapBtn = document.getElementById('h2h-swap-btn');

  if (selA) {
    selA.addEventListener('change', (e) => {
      state.h2hPlayerA = e.target.value;
      render();
    });
  }

  if (selB) {
    selB.addEventListener('change', (e) => {
      state.h2hPlayerB = e.target.value;
      render();
    });
  }

  if (swapBtn) {
    swapBtn.addEventListener('click', () => {
      const tmp = state.h2hPlayerA;
      state.h2hPlayerA = state.h2hPlayerB;
      state.h2hPlayerB = tmp;
      render();
    });
  }

  document.querySelectorAll('[data-h2h-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.h2hTab = btn.dataset.h2hTab;
      render();
    });
  });
}

// ============================================================================
// App Initialization
// ============================================================================
async function init() {
  const shell = document.getElementById('app-shell');
  const toggleBtn = document.getElementById('sidebar-toggle');
  if (toggleBtn && shell) {
    toggleBtn.addEventListener('click', () => {
      shell.classList.toggle('sidebar-collapsed');
    });
  }

  // Click sync pill to force re-check Google Sheets
  const syncPill = document.getElementById('sync-status-pill');
  if (syncPill) {
    syncPill.addEventListener('click', async () => {
      await loadData(true);
      render();
    });
  }

  const popBtn = document.getElementById('popover-profile-btn');
  if (popBtn) {
    popBtn.addEventListener('click', () => {
      if (state.popoverPlayer) {
        const target = playerUrl(state.popoverPlayer);
        closePopover();
        window.location.hash = target;
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#action-popover') && !e.target.closest('.row-menu-btn')) {
      closePopover();
    }
  });

  window.addEventListener('hashchange', render);

  try {
    await loadData(false);
    render();
  } catch (err) {
    console.error(err);
    document.getElementById('main-content').innerHTML = `
      <div class="empty-state">
        <h2>Error cargando datos</h2>
        <p>${escapeHtml(err.message)}</p>
      </div>
    `;
  }
}

init();
