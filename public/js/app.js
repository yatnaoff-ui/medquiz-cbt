// MEDQUIZ CBT Application
const state = {
  user: null,
  view: 'login',
  sidebarOpen: false,
  categories: [],
  studentStats: null,
  sessionsHistory: [],
  // Active CBT exam state
  exam: {
    session: null,
    category: null,
    questions: [],
    currentIndex: 0,
    elapsedSeconds: 0,
    timerId: null,
    submitting: false,
  },
  // Result / Review state
  resultData: null,
  showReviewInResult: false,
  // Admin state
  adminStats: null,
  adminUsers: [],
  adminCategories: [],
  adminQuestions: { items: [], total: 0, page: 1, limit: 30, category_id: '', search: '', missing_key: false },
  adminResults: [],
};

// ==================== HELPERS ====================
async function api(url, options = {}) {
  const opts = {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    credentials: 'same-origin',
    ...options,
  };
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
    opts.body = JSON.stringify(opts.body);
  }
  if (opts.body instanceof FormData) {
    delete opts.headers['Content-Type'];
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status}`);
  }
  return data;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toast(msg, type = 'info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function openModal(html, large = false) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box ${large ? 'modal-lg' : ''}">
        ${html}
      </div>
    </div>
  `;
  document.getElementById('modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });
}

function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function formatDate(dt) {
  if (!dt) return '-';
  const d = new Date(dt.replace(' ', 'T') + (dt.includes('Z') ? '' : 'Z'));
  if (isNaN(d.getTime())) return dt;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function initials(name) {
  if (!name) return 'MQ';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

function getCategoryIconSvg(icon) {
  const icons = {
    bone: '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z"/></svg>',
    activity: '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    brain: '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.54"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.54"/></svg>',
    'heart-pulse': '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/></svg>',
    scan: '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="4"/></svg>',
    microscope: '<svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"/><path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/></svg>',
  };
  return icons[icon] || icons.brain;
}

function stopExamTimer() {
  if (state.exam.timerId) {
    clearInterval(state.exam.timerId);
    state.exam.timerId = null;
  }
}

// ==================== INIT & ROUTING ====================
async function init() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user;
    if (state.user.role === 'admin') {
      await navigate('admin-dashboard');
    } else {
      await navigate('dashboard');
    }
  } catch {
    state.user = null;
    state.view = 'login';
    render();
  }
}

async function navigate(view) {
  stopExamTimer();
  state.view = view;
  state.sidebarOpen = false;
  if (!state.user) {
    state.view = 'login';
    render();
    return;
  }
  // Guard admin routes
  if (view.startsWith('admin-') && state.user.role !== 'admin') {
    toast('Akses khusus Admin', 'error');
    state.view = 'dashboard';
  }

  try {
    if (state.view === 'dashboard' || state.view === 'bank-soal') {
      const [catsRes, statsRes] = await Promise.all([api('/api/categories'), api('/api/student/stats')]);
      state.categories = catsRes.categories;
      state.studentStats = statsRes;
    } else if (state.view === 'riwayat') {
      const res = await api('/api/sessions');
      state.sessionsHistory = res.sessions;
    } else if (state.view === 'hasil') {
      const statsRes = await api('/api/student/stats');
      state.studentStats = statsRes;
    } else if (state.view === 'admin-dashboard' || state.view === 'admin-stats') {
      state.adminStats = await api('/api/admin/stats');
    } else if (state.view === 'admin-users') {
      const res = await api('/api/admin/users');
      state.adminUsers = res.users;
    } else if (state.view === 'admin-categories') {
      const res = await api('/api/admin/categories');
      state.adminCategories = res.categories;
    } else if (state.view === 'admin-questions') {
      const [catsRes] = await Promise.all([api('/api/admin/categories')]);
      state.adminCategories = catsRes.categories;
      await loadAdminQuestions();
    } else if (state.view === 'admin-import') {
      const catsRes = await api('/api/admin/categories');
      state.adminCategories = catsRes.categories;
    } else if (state.view === 'admin-results') {
      const res = await api('/api/admin/results');
      state.adminResults = res.results;
    }
  } catch (err) {
    toast(err.message, 'error');
  }
  render();
}

async function loadAdminQuestions() {
  const q = state.adminQuestions;
  const params = new URLSearchParams({
    page: String(q.page),
    limit: String(q.limit),
  });
  if (q.category_id) params.set('category_id', q.category_id);
  if (q.search) params.set('search', q.search);
  if (q.missing_key) params.set('missing_key', '1');
  const res = await api(`/api/admin/questions?${params.toString()}`);
  q.items = res.questions;
  q.total = res.total;
}

// ==================== RENDER ROOT ====================
function render() {
  const app = document.getElementById('app');
  if (state.view === 'login' || !state.user) {
    app.innerHTML = renderLogin();
    bindLoginEvents();
    return;
  }

  const isAdmin = state.user.role === 'admin';
  app.innerHTML = `
    <div class="app-shell">
      ${renderSidebar(isAdmin)}
      <div class="main-wrapper">
        ${renderTopbar()}
        <main class="content-area">
          ${renderCurrentView()}
        </main>
      </div>
    </div>
  `;
  bindShellEvents();
  bindViewEvents();
}

// ==================== LOGIN VIEW ====================
function renderLogin() {
  return `
    <div class="login-page">
      <div class="login-hero">
        <div class="brand-lockup">
          <div class="brand-icon">M+</div>
          <div class="brand-text">MEDQUIZ</div>
        </div>
        <div class="login-hero-body">
          <h1>Platform CBT Bank Soal Kedokteran</h1>
          <p>Latihan soal modul kedokteran terstruktur dengan koreksi jawaban langsung, pembahasan klinis, dan simulasi ujian berbasis komputer.</p>
          <div class="hero-features">
            <div class="hero-feature-item">
              <div class="hero-feature-badge">✓</div>
              <div>6 Modul Utama: Calcaneus, Aldosteron & Cerebrum (376 Soal)</div>
            </div>
            <div class="hero-feature-item">
              <div class="hero-feature-badge">✓</div>
              <div>Mode Latihan dengan Koreksi Centang Hijau & Silang Merah Instan</div>
            </div>
            <div class="hero-feature-item">
              <div class="hero-feature-badge">✓</div>
              <div>Mode Simulasi Ujian, Riwayat Nilai & Dashboard Admin Lengkap</div>
            </div>
          </div>
        </div>
        <div class="login-hero-footer">
          MEDQUIZ &bull; Computer Based Test Platform untuk Mahasiswa Kedokteran
        </div>
      </div>

      <div class="login-form-panel">
        <div class="login-card">
          <div class="brand-lockup" style="margin-bottom: 18px;">
            <div class="brand-icon">M+</div>
            <div class="brand-text" style="color: var(--navy-900);">MEDQUIZ</div>
          </div>
          <h2>Masuk ke Akun Anda</h2>
          <p class="subtitle">Gunakan username dan password Mahasiswa atau Admin.</p>
          <div id="login-error" class="alert-error" style="display:none;"></div>
          <form id="login-form">
            <div class="form-group">
              <label for="login-username">Username</label>
              <input id="login-username" class="form-control" type="text" placeholder="Masukkan username" required autocomplete="username" />
            </div>
            <div class="form-group">
              <label for="login-password">Password</label>
              <input id="login-password" class="form-control" type="password" placeholder="Masukkan password" required autocomplete="current-password" />
            </div>
            <button type="submit" class="btn btn-primary btn-block" id="login-submit-btn">Masuk</button>
          </form>

          <div class="demo-box">
            <p>Akses Cepat Demo</p>
            <div class="demo-actions">
              <button type="button" class="btn btn-outline btn-sm" id="demo-student-btn">Login Mahasiswa</button>
              <button type="button" class="btn btn-outline btn-sm" id="demo-admin-btn">Login Admin</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindLoginEvents() {
  const form = document.getElementById('login-form');
  const errEl = document.getElementById('login-error');

  async function doLogin(username, password) {
    errEl.style.display = 'none';
    const btn = document.getElementById('login-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Memproses...';
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      state.user = res.user;
      toast(`Selamat datang, ${res.user.name}!`, 'success');
      if (res.user.role === 'admin') await navigate('admin-dashboard');
      else await navigate('dashboard');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
      btn.disabled = false;
      btn.textContent = 'Masuk';
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    doLogin(
      document.getElementById('login-username').value.trim(),
      document.getElementById('login-password').value
    );
  });

  document.getElementById('demo-student-btn').addEventListener('click', () => {
    document.getElementById('login-username').value = 'mahasiswa';
    document.getElementById('login-password').value = 'medquiz123';
    doLogin('mahasiswa', 'medquiz123');
  });

  document.getElementById('demo-admin-btn').addEventListener('click', () => {
    document.getElementById('login-username').value = 'admin';
    document.getElementById('login-password').value = 'admin123';
    doLogin('admin', 'admin123');
  });
}

// ==================== SHELL (SIDEBAR & TOPBAR) ====================
function renderSidebar(isAdmin) {
  const studentMenu = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'bank-soal', label: 'Bank Soal' },
    { id: 'riwayat', label: 'Riwayat Ujian' },
    { id: 'hasil', label: 'Hasil Belajar' },
    { id: 'profil', label: 'Profil Saya' },
  ];
  const adminMenu = [
    { id: 'admin-dashboard', label: 'Dashboard' },
    { id: 'admin-users', label: 'Manajemen Mahasiswa' },
    { id: 'admin-categories', label: 'Manajemen Kategori' },
    { id: 'admin-questions', label: 'Manajemen Soal' },
    { id: 'admin-import', label: 'Import Soal' },
    { id: 'admin-results', label: 'Hasil Ujian' },
    { id: 'admin-stats', label: 'Statistik' },
  ];
  const items = isAdmin ? adminMenu : studentMenu;

  return `
    <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}" id="sidebar">
      <div class="sidebar-brand">
        <div class="brand-lockup">
          <div class="brand-icon" style="width:34px;height:34px;font-size:0.95rem;">M+</div>
          <div class="brand-text" style="font-size:1.15rem;">MEDQUIZ</div>
        </div>
        <span class="sidebar-role-badge">${isAdmin ? 'Admin' : 'Mahasiswa'}</span>
      </div>
      <nav class="sidebar-nav">
        ${items
          .map(
            (m) => `
          <button class="nav-item ${state.view === m.id ? 'active' : ''}" data-nav="${m.id}">
            <span>${escapeHtml(m.label)}</span>
          </button>
        `
          )
          .join('')}
        <button class="nav-item logout-btn" id="sidebar-logout-btn">
          <span>Logout</span>
        </button>
      </nav>
    </aside>
  `;
}

function renderTopbar() {
  const titles = {
    dashboard: 'Dashboard Mahasiswa',
    'bank-soal': 'Bank Soal Kedokteran',
    exam: 'Sesi Pengerjaan Soal',
    result: 'Hasil Pengerjaan',
    riwayat: 'Riwayat Ujian',
    hasil: 'Hasil Belajar',
    profil: 'Profil Saya',
    'admin-dashboard': 'Dashboard Admin',
    'admin-users': 'Manajemen Mahasiswa',
    'admin-categories': 'Manajemen Kategori',
    'admin-questions': 'Manajemen Soal',
    'admin-import': 'Import Soal',
    'admin-results': 'Hasil Ujian Mahasiswa',
    'admin-stats': 'Statistik & Analisis Soal',
  };
  return `
    <header class="topbar">
      <div class="topbar-left">
        <button class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Menu">☰</button>
        <div class="topbar-title">${titles[state.view] || 'MEDQUIZ'}</div>
      </div>
      <div class="topbar-user">
        <div class="user-meta">
          <div class="user-name">${escapeHtml(state.user.name)}</div>
          <div class="user-sub">${state.user.role === 'admin' ? 'Administrator' : escapeHtml(state.user.nim || state.user.username)}</div>
        </div>
        <div class="avatar" style="background:${escapeHtml(state.user.avatar_color || '#1d4ed8')}">
          ${initials(state.user.name)}
        </div>
        <button class="btn btn-outline btn-sm" id="topbar-logout-btn">Logout</button>
      </div>
    </header>
  `;
}

function bindShellEvents() {
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  const doLogout = async () => {
    stopExamTimer();
    await api('/api/auth/logout', { method: 'POST' });
    state.user = null;
    state.view = 'login';
    render();
  };
  document.getElementById('sidebar-logout-btn')?.addEventListener('click', doLogout);
  document.getElementById('topbar-logout-btn')?.addEventListener('click', doLogout);
  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });
}

// ==================== VIEW DISPATCHER ====================
function renderCurrentView() {
  switch (state.view) {
    case 'dashboard':
    case 'bank-soal':
      return renderStudentDashboard();
    case 'exam':
      return renderExamView();
    case 'result':
      return renderResultView();
    case 'riwayat':
      return renderHistoryView();
    case 'hasil':
      return renderLearningResultsView();
    case 'profil':
      return renderProfileView();
    case 'admin-dashboard':
      return renderAdminDashboard();
    case 'admin-users':
      return renderAdminUsers();
    case 'admin-categories':
      return renderAdminCategories();
    case 'admin-questions':
      return renderAdminQuestions();
    case 'admin-import':
      return renderAdminImport();
    case 'admin-results':
      return renderAdminResults();
    case 'admin-stats':
      return renderAdminStatsView();
    default:
      return '<div class="card">Halaman tidak ditemukan.</div>';
  }
}

// ==================== STUDENT DASHBOARD & BANK SOAL ====================
function renderStudentDashboard() {
  const st = state.studentStats || { total_questions: 0, unique_answered: 0, avg_score: 0, completed_attempts: 0 };
  return `
    ${
      state.view === 'dashboard'
        ? `
      <div class="welcome-banner">
        <h1>Selamat Datang di MEDQUIZ</h1>
        <p>Asah kemampuan dan persiapkan ujian kedokteranmu.</p>
      </div>
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Total Bank Soal</div>
          <div class="stat-value">${st.total_questions}</div>
          <div class="stat-sub">${state.categories.length} Kategori Modul</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Soal Dikerjakan</div>
          <div class="stat-value">${st.unique_answered}</div>
          <div class="stat-sub">${st.completed_attempts} sesi selesai</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Rata-rata Nilai</div>
          <div class="stat-value">${st.avg_score}%</div>
          <div class="stat-sub">Evaluasi keseluruhan</div>
        </div>
      </div>
    `
        : ''
    }

    <div class="section-header">
      <h2>Pilih Kategori Bank Soal (${state.categories.length} Bagian)</h2>
    </div>

    <div class="categories-grid">
      ${state.categories
        .map((cat) => {
          const best = cat.best_score !== null ? cat.best_score : 0;
          const progressText = cat.last_completed
            ? `Nilai terbaik: ${best}% (${cat.completed_count}x selesai)`
            : 'Belum pernah dikerjakan';
          return `
            <div class="category-card">
              <div>
                <div class="cat-top">
                  <div class="cat-icon">${getCategoryIconSvg(cat.icon)}</div>
                  <span class="cat-badge">${cat.question_count} Soal</span>
                </div>
                <div class="cat-title">${escapeHtml(cat.name)}</div>
                <p class="cat-desc">${escapeHtml(cat.description)}</p>
              </div>
              <div>
                <div class="cat-progress">
                  <div class="progress-meta">
                    <span>Progress</span>
                    <span>${progressText}</span>
                  </div>
                  <div class="progress-bar-bg">
                    <div class="progress-bar-fill" style="width:${best}%"></div>
                  </div>
                </div>
                <button class="btn btn-primary btn-block start-cat-btn" data-cat-id="${cat.id}">
                  MULAI LATIHAN
                </button>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function showStartModeModal(catId) {
  const cat = state.categories.find((c) => c.id === Number(catId));
  if (!cat) return;

  const activeNote = cat.active_session
    ? `<div class="alert-error" style="background:var(--blue-50);color:var(--navy-900);border-color:var(--blue-100);">
         Terdapat sesi <strong>${cat.active_session.mode === 'latihan' ? 'Latihan' : 'Simulasi'}</strong> yang belum selesai (${cat.active_session.answered_count} soal terjawab).
       </div>`
    : '';

  openModal(`
    <div class="modal-header">
      <h3>${escapeHtml(cat.name)}</h3>
      <button class="modal-close" onclick="closeModal()">&times;</button>
    </div>
    <p style="color:var(--text-muted);margin-bottom:16px;font-size:0.93rem;">
      Total <strong>${cat.question_count} soal</strong>. Pilih mode pengerjaan CBT yang diinginkan:
    </p>
    ${activeNote}
    <div style="display:grid;gap:12px;">
      <div class="card" style="margin:0;padding:16px;border-color:var(--green-600);background:var(--green-50);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="color:var(--green-700);">MODE 1: LATIHAN (Koreksi Langsung)</strong>
          <span class="badge badge-green">Direkomendasikan</span>
        </div>
        <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:12px;">
          Jawaban langsung dikoreksi saat diklik (✓ Hijau / ✕ Merah) dan pembahasan langsung muncul di bawah soal.
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            cat.active_session?.mode === 'latihan'
              ? `<button class="btn btn-primary btn-sm" id="resume-latihan-btn">Lanjutkan Sesi</button>`
              : ''
          }
          <button class="btn btn-accent btn-sm" id="start-latihan-btn">Mulai Latihan Baru</button>
        </div>
      </div>

      <div class="card" style="margin:0;padding:16px;border-color:var(--blue-600);background:var(--blue-50);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="color:var(--navy-900);">MODE 2: SIMULASI UJIAN</strong>
          <span class="badge badge-blue">CBT Tryout</span>
        </div>
        <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:12px;">
          Tanpa koreksi langsung. Kunci jawaban dan pembahasan hanya ditampilkan setelah ujian selesai.
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            cat.active_session?.mode === 'simulasi'
              ? `<button class="btn btn-primary btn-sm" id="resume-simulasi-btn">Lanjutkan Sesi</button>`
              : ''
          }
          <button class="btn btn-primary btn-sm" id="start-simulasi-btn">Mulai Simulasi Baru</button>
        </div>
      </div>
    </div>
  `);

  document.getElementById('start-latihan-btn')?.addEventListener('click', () => startExam(cat.id, 'latihan', true));
  document.getElementById('resume-latihan-btn')?.addEventListener('click', () => startExam(cat.id, 'latihan', false));
  document.getElementById('start-simulasi-btn')?.addEventListener('click', () => startExam(cat.id, 'simulasi', true));
  document.getElementById('resume-simulasi-btn')?.addEventListener('click', () => startExam(cat.id, 'simulasi', false));
}

async function startExam(categoryId, mode, forceNew) {
  closeModal();
  try {
    const res = await api('/api/sessions/start', {
      method: 'POST',
      body: { category_id: categoryId, mode, force_new: forceNew },
    });
    state.exam = {
      session: res.session,
      category: res.category,
      questions: res.questions,
      currentIndex: 0,
      elapsedSeconds: 0,
      timerId: null,
      submitting: false,
    };
    state.view = 'exam';
    render();
    state.exam.timerId = setInterval(() => {
      state.exam.elapsedSeconds++;
      const el = document.getElementById('cbt-timer');
      if (el) el.textContent = formatDuration(state.exam.elapsedSeconds);
    }, 1000);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ==================== CBT EXAM VIEW ====================
function renderExamView() {
  const { session, category, questions, currentIndex } = state.exam;
  if (!session || !questions.length) return '<div class="card">Tidak ada soal.</div>';

  const q = questions[currentIndex];
  const isLatihan = session.mode === 'latihan';
  const answeredCount = questions.filter((item) => item.selected_option).length;
  const pct = Math.round((answeredCount / questions.length) * 100);

  const isAnswered = Boolean(q.selected_option);
  const showFeedback = isLatihan && isAnswered;

  const opts = ['A', 'B', 'C', 'D', 'E'].filter((l) => q.pilihan[l] && q.pilihan[l].trim() !== '');

  return `
    <div class="cbt-container">
      <div class="cbt-topbar">
        <div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="font-size:1.05rem;color:var(--navy-900);">${escapeHtml(category.name)}</strong>
            <span class="cbt-mode-pill ${session.mode}">
              ${isLatihan ? 'Mode Latihan (Koreksi Langsung)' : 'Mode Simulasi Ujian'}
            </span>
          </div>
          <div style="font-size:0.83rem;color:var(--text-muted);margin-top:4px;">
            Progress: ${answeredCount} / ${questions.length} soal terjawab (${pct}%)
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="cbt-timer" id="cbt-timer">${formatDuration(state.exam.elapsedSeconds)}</div>
          <button class="btn btn-danger btn-sm" id="finish-exam-btn">Selesai Mengerjakan</button>
        </div>
      </div>

      <div class="cbt-grid">
        <div class="question-card">
          <div class="q-header">
            <span class="q-number-badge">Soal ${currentIndex + 1} dari ${questions.length} (No. ${q.nomor})</span>
            ${!q.has_key ? '<span class="badge badge-amber">Belum ada kunci jawaban</span>' : ''}
          </div>

          <div class="q-stem">${escapeHtml(q.pertanyaan)}</div>

          ${
            q.gambar && q.gambar.length
              ? `<div class="q-images">
                  ${q.gambar
                    .map(
                      (src) =>
                        `<img src="${escapeHtml(src)}" alt="Gambar Soal ${q.nomor}" class="q-image-thumb" onclick="zoomImage('${escapeHtml(src)}')" />`
                    )
                    .join('')}
                 </div>`
              : ''
          }

          <div class="options-list">
            ${opts
              .map((letter) => {
                let cls = '';
                let statusHtml = '';
                const isSelected = q.selected_option === letter;

                if (showFeedback) {
                  if (q.has_key) {
                    if (letter === q.jawaban_benar && isSelected) {
                      cls = 'correct';
                      statusHtml = '<span class="option-status correct">✓ BENAR</span>';
                    } else if (letter === q.jawaban_benar) {
                      cls = 'correct';
                      statusHtml = '<span class="option-status correct">✓ JAWABAN BENAR</span>';
                    } else if (isSelected) {
                      cls = 'wrong';
                      statusHtml = '<span class="option-status wrong">✕</span>';
                    }
                  } else if (isSelected) {
                    cls = 'selected';
                  }
                } else if (isSelected) {
                  cls = 'selected';
                }

                const disabled = isLatihan && isAnswered ? 'disabled' : '';
                return `
                  <button class="option-btn ${cls}" data-opt="${letter}" ${disabled}>
                    <span class="option-letter">${letter}</span>
                    <span class="option-text">${escapeHtml(q.pilihan[letter])}</span>
                    ${statusHtml}
                  </button>
                `;
              })
              .join('')}
          </div>

          ${
            showFeedback
              ? `
                ${
                  !q.has_key
                    ? `<div class="feedback-banner nokey">! Soal ini belum memiliki kunci jawaban resmi.</div>`
                    : q.is_correct
                      ? `<div class="feedback-banner correct">✓ BENAR! Jawaban Anda tepat.</div>`
                      : `<div class="feedback-banner wrong">✕ KURANG TEPAT! Jawaban yang benar adalah ${escapeHtml(q.jawaban_benar)}.</div>`
                }
                <div class="explanation-box">
                  <h4>Pembahasan</h4>
                  <p>${escapeHtml(q.pembahasan || 'Pembahasan belum tersedia')}</p>
                </div>
              `
              : ''
          }

          <div class="q-footer-nav">
            <button class="btn btn-outline" id="prev-q-btn" ${currentIndex === 0 ? 'disabled' : ''}>
              &larr; Soal Sebelumnya
            </button>
            ${
              currentIndex < questions.length - 1
                ? `<button class="btn btn-primary" id="next-q-btn">Soal Berikutnya &rarr;</button>`
                : `<button class="btn btn-accent" id="finish-exam-btn-bottom">Selesai Mengerjakan</button>`
            }
          </div>
        </div>

        <aside class="nav-panel">
          <h3>Navigasi Nomor Soal</h3>
          <div class="q-num-grid">
            ${questions
              .map((item, idx) => {
                let cls = '';
                if (idx === currentIndex) cls += ' current';
                if (item.selected_option) {
                  if (isLatihan && item.has_key) {
                    cls += item.is_correct ? ' correct' : ' wrong';
                  } else {
                    cls += ' answered';
                  }
                }
                return `<button class="q-num-btn ${cls}" data-qidx="${idx}">${idx + 1}</button>`;
              })
              .join('')}
          </div>
          <div class="nav-legend">
            ${
              isLatihan
                ? `
              <span><i class="legend-dot" style="background:var(--green-600)"></i>Benar</span>
              <span><i class="legend-dot" style="background:var(--red-600)"></i>Salah</span>
              <span><i class="legend-dot" style="background:#fff;border:1px solid #cbd5e1"></i>Belum</span>
            `
                : `
              <span><i class="legend-dot" style="background:var(--blue-600)"></i>Dijawab</span>
              <span><i class="legend-dot" style="background:#fff;border:1px solid #cbd5e1"></i>Belum</span>
            `
            }
          </div>
        </aside>
      </div>
    </div>
  `;
}

window.zoomImage = function (src) {
  openModal(
    `<div class="modal-header">
       <h3>Gambar Soal</h3>
       <button class="modal-close" onclick="closeModal()">&times;</button>
     </div>
     <div style="text-align:center;">
       <img src="${escapeHtml(src)}" style="max-width:100%;max-height:75vh;border-radius:8px;" />
     </div>`,
    true
  );
};

// ==================== RESULT & REVIEW VIEW ====================
function renderResultView() {
  const { session, category, review } = state.resultData;
  const total = session.total_questions || 1;
  const pct = Number(session.score || 0).toFixed(1);
  const r = 64;
  const circ = 2 * Math.PI * r;
  const correctLen = (session.correct_count / total) * circ;

  return `
    <div class="card">
      <div class="result-hero">
        <div class="donut-wrap">
          <svg width="160" height="160" viewBox="0 0 160 160">
            <circle cx="80" cy="80" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="16" />
            <circle cx="80" cy="80" r="${r}" fill="none" stroke="${Number(pct) >= 70 ? '#059669' : '#0284c7'}"
              stroke-width="16" stroke-dasharray="${correctLen} ${circ}" stroke-linecap="round"
              transform="rotate(-90 80 80)" />
            <text x="80" y="76" text-anchor="middle" font-size="26" font-weight="800" fill="#0f2942">${pct}%</text>
            <text x="80" y="98" text-anchor="middle" font-size="12" fill="#64748b">Nilai Akhir</text>
          </svg>
        </div>
        <div>
          <span class="badge badge-blue" style="margin-bottom:8px;">${escapeHtml(category.name)} &bull; ${session.mode === 'latihan' ? 'Mode Latihan' : 'Simulasi Ujian'}</span>
          <h2 style="font-size:1.55rem;margin-bottom:6px;">Hasil Pengerjaan: ${escapeHtml(state.user.name)}</h2>
          <p style="color:var(--text-muted);margin-bottom:16px;">Waktu pengerjaan: <strong>${formatDuration(session.duration_seconds)}</strong></p>
          <div class="stats-grid" style="margin-bottom:16px;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));">
            <div class="stat-card" style="padding:12px;">
              <div class="stat-label">Total Soal</div>
              <div class="stat-value" style="font-size:1.35rem;">${session.total_questions}</div>
            </div>
            <div class="stat-card" style="padding:12px;border-color:var(--green-600);background:var(--green-50);">
              <div class="stat-label" style="color:var(--green-700);">Benar</div>
              <div class="stat-value" style="font-size:1.35rem;color:var(--green-700);">${session.correct_count}</div>
            </div>
            <div class="stat-card" style="padding:12px;border-color:var(--red-600);background:var(--red-50);">
              <div class="stat-label" style="color:var(--red-700);">Salah</div>
              <div class="stat-value" style="font-size:1.35rem;color:var(--red-700);">${session.wrong_count}</div>
            </div>
            <div class="stat-card" style="padding:12px;">
              <div class="stat-label">Kosong</div>
              <div class="stat-value" style="font-size:1.35rem;">${session.unanswered_count}</div>
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-accent" id="toggle-review-btn">
              ${state.showReviewInResult ? 'Sembunyikan Pembahasan' : 'Lihat Pembahasan'}
            </button>
            <button class="btn btn-primary" id="retry-exam-btn">Ulangi Latihan</button>
            <button class="btn btn-outline" id="back-dashboard-btn">Kembali ke Dashboard</button>
          </div>
        </div>
      </div>
    </div>

    ${
      state.showReviewInResult
        ? `
      <div class="section-header"><h2>Pembahasan Lengkap (${review.length} Soal)</h2></div>
      <div style="display:grid;gap:16px;">
        ${review
          .map((q, idx) => {
            const opts = ['A', 'B', 'C', 'D', 'E'].filter((l) => q.pilihan[l] && q.pilihan[l].trim() !== '');
            return `
              <div class="question-card">
                <div class="q-header">
                  <span class="q-number-badge">Soal ${idx + 1} (No. ${q.nomor})</span>
                  ${
                    !q.has_key
                      ? '<span class="badge badge-amber">Belum ada kunci</span>'
                      : !q.selected_option
                        ? '<span class="badge badge-amber">Tidak dijawab</span>'
                        : q.is_correct
                          ? '<span class="badge badge-green">✓ Benar</span>'
                          : '<span class="badge badge-red">✕ Salah</span>'
                  }
                </div>
                <div class="q-stem">${escapeHtml(q.pertanyaan)}</div>
                ${
                  q.gambar?.length
                    ? `<div class="q-images">${q.gambar.map((s) => `<img src="${escapeHtml(s)}" class="q-image-thumb" onclick="zoomImage('${escapeHtml(s)}')" />`).join('')}</div>`
                    : ''
                }
                <div class="options-list">
                  ${opts
                    .map((l) => {
                      let cls = '';
                      let badge = '';
                      if (q.has_key) {
                        if (l === q.jawaban_benar) {
                          cls = 'correct';
                          badge = '<span class="option-status correct">✓ JAWABAN BENAR</span>';
                        } else if (l === q.selected_option) {
                          cls = 'wrong';
                          badge = '<span class="option-status wrong">✕ PILIHAN ANDA</span>';
                        }
                      } else if (l === q.selected_option) {
                        cls = 'selected';
                      }
                      return `
                        <div class="option-btn ${cls}" style="cursor:default;">
                          <span class="option-letter">${l}</span>
                          <span class="option-text">${escapeHtml(q.pilihan[l])}</span>
                          ${badge}
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <div class="explanation-box">
                  <h4>Pembahasan</h4>
                  <p>${escapeHtml(q.pembahasan || 'Pembahasan belum tersedia')}</p>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
        : ''
    }
  `;
}

// ==================== RIWAYAT, HASIL BELAJAR, PROFIL ====================
function renderHistoryView() {
  return `
    <div class="card">
      <div class="section-header"><h2>Riwayat Ujian & Latihan</h2></div>
      ${
        state.sessionsHistory.length === 0
          ? '<p style="color:var(--text-muted);">Belum ada riwayat pengerjaan. Mulai latihan dari Dashboard!</p>'
          : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Kategori</th>
                <th>Mode</th>
                <th>Benar / Total</th>
                <th>Nilai</th>
                <th>Durasi</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${state.sessionsHistory
                .map(
                  (s) => `
                <tr>
                  <td>${formatDate(s.completed_at)}</td>
                  <td><strong>${escapeHtml(s.category_name)}</strong></td>
                  <td><span class="badge ${s.mode === 'latihan' ? 'badge-green' : 'badge-blue'}">${s.mode === 'latihan' ? 'Latihan' : 'Simulasi'}</span></td>
                  <td>${s.correct_count} / ${s.total_questions}</td>
                  <td><strong>${Number(s.score).toFixed(1)}%</strong></td>
                  <td>${formatDuration(s.duration_seconds)}</td>
                  <td><button class="btn btn-outline btn-sm view-session-btn" data-sid="${s.id}">Lihat Pembahasan</button></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function renderLearningResultsView() {
  const prog = state.studentStats?.category_progress || [];
  return `
    <div class="card">
      <div class="section-header"><h2>Evaluasi Hasil Belajar per Kategori</h2></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Kategori Modul</th>
              <th>Total Soal</th>
              <th>Jumlah Percobaan</th>
              <th>Nilai Terbaik</th>
              <th>Progress</th>
            </tr>
          </thead>
          <tbody>
            ${prog
              .map((p) => {
                const best = p.best_score !== null ? Number(p.best_score).toFixed(1) : '0.0';
                return `
                  <tr>
                    <td><strong>${escapeHtml(p.name)}</strong></td>
                    <td>${p.total_q}</td>
                    <td>${p.attempts}x</td>
                    <td><strong>${best}%</strong></td>
                    <td style="min-width:180px;">
                      <div class="progress-bar-bg">
                        <div class="progress-bar-fill" style="width:${best}%"></div>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderProfileView() {
  const u = state.user;
  return `
    <div class="card" style="max-width:560px;">
      <div class="section-header"><h2>Profil Saya</h2></div>
      <form id="profile-form">
        <div class="form-group">
          <label>Username</label>
          <input class="form-control" value="${escapeHtml(u.username)}" disabled />
        </div>
        <div class="form-group">
          <label>Nama Lengkap</label>
          <input id="prof-name" class="form-control" value="${escapeHtml(u.name)}" required />
        </div>
        <div class="form-group">
          <label>NIM / ID Mahasiswa</label>
          <input id="prof-nim" class="form-control" value="${escapeHtml(u.nim || '')}" />
        </div>
        <div class="form-group">
          <label>Warna Avatar</label>
          <input id="prof-color" type="color" class="form-control" style="height:44px;padding:4px;" value="${escapeHtml(u.avatar_color || '#1d4ed8')}" />
        </div>
        <hr style="border:none;border-top:1px solid var(--border);margin:20px 0;" />
        <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px;">Kosongkan jika tidak ingin mengganti password.</p>
        <div class="form-group">
          <label>Password Saat Ini</label>
          <input id="prof-cur-pw" type="password" class="form-control" />
        </div>
        <div class="form-group">
          <label>Password Baru</label>
          <input id="prof-new-pw" type="password" class="form-control" />
        </div>
        <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
      </form>
    </div>
  `;
}

// ==================== ADMIN VIEWS ====================
function renderAdminDashboard() {
  const st = state.adminStats || {};
  return `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Mahasiswa Terdaftar</div>
        <div class="stat-value">${st.total_students || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Kategori Soal</div>
        <div class="stat-value">${st.total_categories || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Bank Soal</div>
        <div class="stat-value">${st.total_questions || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Pengerjaan</div>
        <div class="stat-value">${st.total_attempts || 0}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Rata-rata Nilai</div>
        <div class="stat-value">${st.avg_score || 0}%</div>
      </div>
    </div>

    ${renderAdminStatsView()}
  `;
}

function renderAdminStatsView() {
  const st = state.adminStats || {};
  const cats = st.category_stats || [];
  const missed = st.most_missed || [];
  return `
    <div class="card">
      <div class="section-header"><h2>Statistik per Kategori Soal</h2></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Kategori</th>
              <th>Jumlah Soal</th>
              <th>Total Pengerjaan</th>
              <th>Rata-rata Nilai</th>
            </tr>
          </thead>
          <tbody>
            ${cats
              .map(
                (c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td>${c.total_questions}</td>
                <td>${c.total_attempts}</td>
                <td>${c.avg_score !== null ? Number(c.avg_score).toFixed(1) + '%' : '-'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="section-header"><h2>Soal Paling Banyak Dijawab Salah</h2></div>
      ${
        missed.length === 0
          ? '<p style="color:var(--text-muted);">Belum ada data jawaban salah.</p>'
          : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kategori</th>
                <th>No.</th>
                <th>Pertanyaan</th>
                <th>Salah / Total</th>
              </tr>
            </thead>
            <tbody>
              ${missed
                .map(
                  (m) => `
                <tr>
                  <td><span class="badge badge-blue">${escapeHtml(m.category_name)}</span></td>
                  <td>#${m.nomor}</td>
                  <td>${escapeHtml(m.pertanyaan.slice(0, 110))}${m.pertanyaan.length > 110 ? '...' : ''}</td>
                  <td><span class="badge badge-red">${m.wrong_answers} / ${m.total_answers}</span></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
      }
    </div>
  `;
}

function renderAdminUsers() {
  return `
    <div class="card">
      <div class="toolbar">
        <h2>Daftar Pengguna & Mahasiswa (${state.adminUsers.length})</h2>
        <button class="btn btn-primary" id="add-user-btn">+ Tambah Mahasiswa / Akun</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Username</th>
              <th>Nama</th>
              <th>NIM</th>
              <th>Role</th>
              <th>Pengerjaan</th>
              <th>Rata-rata</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.adminUsers
              .map(
                (u) => `
              <tr>
                <td><strong>${escapeHtml(u.username)}</strong></td>
                <td>${escapeHtml(u.name)}</td>
                <td>${escapeHtml(u.nim || '-')}</td>
                <td><span class="badge ${u.role === 'admin' ? 'badge-amber' : 'badge-blue'}">${u.role}</span></td>
                <td>${u.attempts || 0}x</td>
                <td>${u.avg_score !== null ? Number(u.avg_score).toFixed(1) + '%' : '-'}</td>
                <td>
                  <button class="btn btn-outline btn-sm edit-user-btn" data-uid="${u.id}">Edit</button>
                  ${
                    u.id !== state.user.id
                      ? `<button class="btn btn-danger btn-sm del-user-btn" data-uid="${u.id}">Hapus</button>`
                      : ''
                  }
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminCategories() {
  return `
    <div class="card">
      <div class="toolbar">
        <h2>Manajemen Kategori Soal (${state.adminCategories.length})</h2>
        <button class="btn btn-primary" id="add-cat-btn">+ Tambah Kategori</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Urutan</th>
              <th>Nama Kategori</th>
              <th>Deskripsi</th>
              <th>Jumlah Soal</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.adminCategories
              .map(
                (c) => `
              <tr>
                <td>${c.sort_order}</td>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td>${escapeHtml(c.description)}</td>
                <td><span class="badge badge-blue">${c.question_count} Soal</span></td>
                <td>
                  <button class="btn btn-outline btn-sm edit-cat-btn" data-cid="${c.id}">Edit</button>
                  <button class="btn btn-danger btn-sm del-cat-btn" data-cid="${c.id}">Hapus</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminQuestions() {
  const qState = state.adminQuestions;
  const totalPages = Math.max(1, Math.ceil(qState.total / qState.limit));
  return `
    <div class="card">
      <div class="toolbar">
        <div class="toolbar-filters">
          <select id="aq-cat-filter" class="form-control" style="width:auto;min-width:200px;">
            <option value="">Semua Kategori</option>
            ${state.adminCategories
              .map(
                (c) =>
                  `<option value="${c.id}" ${String(qState.category_id) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
              )
              .join('')}
          </select>
          <input id="aq-search" class="form-control" style="width:240px;" placeholder="Cari nomor atau teks soal..." value="${escapeHtml(qState.search)}" />
          <label style="display:flex;align-items:center;gap:6px;font-size:0.86rem;cursor:pointer;">
            <input type="checkbox" id="aq-missing-key" ${qState.missing_key ? 'checked' : ''} />
            Belum ada kunci
          </label>
          <button class="btn btn-outline btn-sm" id="aq-search-btn">Cari</button>
        </div>
        <button class="btn btn-primary" id="add-question-btn">+ Tambah Soal</button>
      </div>

      <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px;">
        Menampilkan ${qState.items.length} dari ${qState.total} soal (Halaman ${qState.page} / ${totalPages})
      </p>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Kategori</th>
              <th>No.</th>
              <th>Pertanyaan</th>
              <th>Kunci</th>
              <th>Gambar</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${qState.items
              .map(
                (q) => `
              <tr>
                <td><span class="badge badge-blue">${escapeHtml(q.category_name)}</span></td>
                <td><strong>${q.nomor}</strong></td>
                <td style="max-width:420px;">${escapeHtml(q.pertanyaan.slice(0, 120))}${q.pertanyaan.length > 120 ? '...' : ''}</td>
                <td>${q.jawaban_benar ? `<span class="badge badge-green">${q.jawaban_benar}</span>` : '<span class="badge badge-amber">Kosong</span>'}</td>
                <td>${q.gambar?.length ? `${q.gambar.length} img` : '-'}</td>
                <td>
                  <button class="btn btn-outline btn-sm edit-q-btn" data-qid="${q.id}">Edit</button>
                  <button class="btn btn-danger btn-sm del-q-btn" data-qid="${q.id}">Hapus</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;">
        <button class="btn btn-outline btn-sm" id="aq-prev-page" ${qState.page <= 1 ? 'disabled' : ''}>&larr; Sebelumnya</button>
        <span style="font-size:0.86rem;">Halaman ${qState.page} dari ${totalPages}</span>
        <button class="btn btn-outline btn-sm" id="aq-next-page" ${qState.page >= totalPages ? 'disabled' : ''}>Berikutnya &rarr;</button>
      </div>
    </div>
  `;
}

function renderAdminImport() {
  return `
    <div class="card" style="max-width:780px;">
      <div class="section-header"><h2>Import Kumpulan Soal (JSON)</h2></div>
      <p style="color:var(--text-muted);font-size:0.92rem;margin-bottom:16px;">
        Pilih kategori tujuan dan tempelkan array JSON soal (atau unggah file <code>.json</code>) sesuai format standar MEDQUIZ.
      </p>
      <div class="form-group">
        <label>Kategori Tujuan</label>
        <select id="import-cat" class="form-control">
          ${state.adminCategories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Unggah File JSON (Opsional)</label>
        <input type="file" id="import-file" accept=".json" class="form-control" />
      </div>
      <div class="form-group">
        <label>Data JSON Soal</label>
        <textarea id="import-json" class="form-control" rows="10" placeholder='[
  {
    "pertanyaan": "Isi pertanyaan...",
    "pilihan": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },
    "jawaban_benar": "B",
    "pembahasan": "Penjelasan jawaban..."
  }
]'></textarea>
      </div>
      <button class="btn btn-primary" id="import-submit-btn">Import Soal Sekarang</button>
    </div>
  `;
}

function renderAdminResults() {
  return `
    <div class="card">
      <div class="section-header"><h2>Hasil Ujian Seluruh Mahasiswa</h2></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Mahasiswa</th>
              <th>NIM</th>
              <th>Kategori</th>
              <th>Mode</th>
              <th>Benar / Total</th>
              <th>Nilai</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.adminResults
              .map(
                (r) => `
              <tr>
                <td>${formatDate(r.completed_at)}</td>
                <td><strong>${escapeHtml(r.student_name)}</strong></td>
                <td>${escapeHtml(r.nim || '-')}</td>
                <td>${escapeHtml(r.category_name)}</td>
                <td><span class="badge ${r.mode === 'latihan' ? 'badge-green' : 'badge-blue'}">${r.mode}</span></td>
                <td>${r.correct_count} / ${r.total_questions}</td>
                <td><strong>${Number(r.score).toFixed(1)}%</strong></td>
                <td><button class="btn btn-outline btn-sm view-session-btn" data-sid="${r.id}">Detail</button></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ==================== VIEW EVENT BINDINGS ====================
function bindViewEvents() {
  // Student Dashboard / Bank Soal
  document.querySelectorAll('.start-cat-btn').forEach((btn) => {
    btn.addEventListener('click', () => showStartModeModal(btn.dataset.catId));
  });

  // CBT Exam
  if (state.view === 'exam') {
    document.querySelectorAll('.option-btn[data-opt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const opt = btn.dataset.opt;
        const q = state.exam.questions[state.exam.currentIndex];
        if (state.exam.session.mode === 'latihan' && q.selected_option) return;

        try {
          const res = await api(`/api/sessions/${state.exam.session.id}/answer`, {
            method: 'POST',
            body: { question_id: q.id, selected_option: opt },
          });
          q.selected_option = opt;
          if (state.exam.session.mode === 'latihan') {
            q.is_correct = res.is_correct;
            q.jawaban_benar = res.jawaban_benar;
            q.pembahasan = res.pembahasan;
          }
          render();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.getElementById('prev-q-btn')?.addEventListener('click', () => {
      if (state.exam.currentIndex > 0) {
        state.exam.currentIndex--;
        render();
      }
    });
    document.getElementById('next-q-btn')?.addEventListener('click', () => {
      if (state.exam.currentIndex < state.exam.questions.length - 1) {
        state.exam.currentIndex++;
        render();
      }
    });
    document.querySelectorAll('.q-num-btn[data-qidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exam.currentIndex = Number(btn.dataset.qidx);
        render();
      });
    });

    const finishHandler = async () => {
      const unanswered = state.exam.questions.filter((q) => !q.selected_option).length;
      if (unanswered > 0 && !confirm(`Masih ada ${unanswered} soal yang belum dijawab. Yakin ingin menyelesaikan ujian?`)) {
        return;
      }
      stopExamTimer();
      try {
        const res = await api(`/api/sessions/${state.exam.session.id}/finish`, {
          method: 'POST',
          body: { duration_seconds: state.exam.elapsedSeconds },
        });
        state.resultData = res;
        state.showReviewInResult = false;
        state.view = 'result';
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    document.getElementById('finish-exam-btn')?.addEventListener('click', finishHandler);
    document.getElementById('finish-exam-btn-bottom')?.addEventListener('click', finishHandler);
  }

  // Result View
  if (state.view === 'result') {
    document.getElementById('toggle-review-btn')?.addEventListener('click', () => {
      state.showReviewInResult = !state.showReviewInResult;
      render();
    });
    document.getElementById('retry-exam-btn')?.addEventListener('click', () => {
      const catId = state.resultData.category.id;
      const mode = state.resultData.session.mode;
      startExam(catId, mode, true);
    });
    document.getElementById('back-dashboard-btn')?.addEventListener('click', () => navigate('dashboard'));
  }

  // History / Admin Results -> View Detail Session
  document.querySelectorAll('.view-session-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api(`/api/sessions/${btn.dataset.sid}`);
        state.resultData = { session: res.session, category: res.category, review: res.questions };
        state.showReviewInResult = true;
        state.view = 'result';
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Profile
  document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/auth/profile', {
        method: 'PUT',
        body: {
          name: document.getElementById('prof-name').value,
          nim: document.getElementById('prof-nim').value,
          avatar_color: document.getElementById('prof-color').value,
          current_password: document.getElementById('prof-cur-pw').value || undefined,
          new_password: document.getElementById('prof-new-pw').value || undefined,
        },
      });
      state.user = res.user;
      toast('Profil berhasil diperbarui', 'success');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  // Admin Users
  document.getElementById('add-user-btn')?.addEventListener('click', () => showUserModal(null));
  document.querySelectorAll('.edit-user-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const u = state.adminUsers.find((x) => x.id === Number(b.dataset.uid));
      showUserModal(u);
    });
  });
  document.querySelectorAll('.del-user-btn').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm('Hapus pengguna ini?')) return;
      try {
        await api(`/api/admin/users/${b.dataset.uid}`, { method: 'DELETE' });
        toast('Pengguna dihapus', 'success');
        await navigate('admin-users');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Admin Categories
  document.getElementById('add-cat-btn')?.addEventListener('click', () => showCategoryModal(null));
  document.querySelectorAll('.edit-cat-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const c = state.adminCategories.find((x) => x.id === Number(b.dataset.cid));
      showCategoryModal(c);
    });
  });
  document.querySelectorAll('.del-cat-btn').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm('Hapus kategori beserta seluruh soalnya?')) return;
      try {
        await api(`/api/admin/categories/${b.dataset.cid}`, { method: 'DELETE' });
        toast('Kategori dihapus', 'success');
        await navigate('admin-categories');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Admin Questions
  if (state.view === 'admin-questions') {
    const applyFilter = async () => {
      state.adminQuestions.category_id = document.getElementById('aq-cat-filter').value;
      state.adminQuestions.search = document.getElementById('aq-search').value;
      state.adminQuestions.missing_key = document.getElementById('aq-missing-key').checked;
      state.adminQuestions.page = 1;
      await loadAdminQuestions();
      render();
    };
    document.getElementById('aq-cat-filter')?.addEventListener('change', applyFilter);
    document.getElementById('aq-missing-key')?.addEventListener('change', applyFilter);
    document.getElementById('aq-search-btn')?.addEventListener('click', applyFilter);
    document.getElementById('aq-search')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') applyFilter();
    });
    document.getElementById('aq-prev-page')?.addEventListener('click', async () => {
      state.adminQuestions.page--;
      await loadAdminQuestions();
      render();
    });
    document.getElementById('aq-next-page')?.addEventListener('click', async () => {
      state.adminQuestions.page++;
      await loadAdminQuestions();
      render();
    });
    document.getElementById('add-question-btn')?.addEventListener('click', () => showQuestionModal(null));
    document.querySelectorAll('.edit-q-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const q = state.adminQuestions.items.find((x) => x.id === Number(b.dataset.qid));
        showQuestionModal(q);
      });
    });
    document.querySelectorAll('.del-q-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        if (!confirm('Hapus soal ini?')) return;
        try {
          await api(`/api/admin/questions/${b.dataset.qid}`, { method: 'DELETE' });
          toast('Soal dihapus', 'success');
          await loadAdminQuestions();
          render();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
  }

  // Admin Import
  if (state.view === 'admin-import') {
    document.getElementById('import-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        document.getElementById('import-json').value = reader.result;
      };
      reader.readAsText(file);
    });
    document.getElementById('import-submit-btn')?.addEventListener('click', async () => {
      try {
        const category_id = Number(document.getElementById('import-cat').value);
        const raw = JSON.parse(document.getElementById('import-json').value);
        const res = await api('/api/admin/import-questions', {
          method: 'POST',
          body: { category_id, questions: raw },
        });
        toast(`Berhasil mengimpor ${res.imported} soal!`, 'success');
        document.getElementById('import-json').value = '';
      } catch (err) {
        toast('Format JSON tidak valid atau gagal: ' + err.message, 'error');
      }
    });
  }
}

// ==================== ADMIN MODALS ====================
function showUserModal(user) {
  openModal(`
    <div class="modal-header">
      <h3>${user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}</h3>
      <button class="modal-close" onclick="closeModal()">&times;</button>
    </div>
    <form id="user-modal-form">
      <div class="form-group">
        <label>Username</label>
        <input id="mu-username" class="form-control" value="${escapeHtml(user?.username || '')}" required />
      </div>
      <div class="form-group">
        <label>Nama Lengkap</label>
        <input id="mu-name" class="form-control" value="${escapeHtml(user?.name || '')}" required />
      </div>
      <div class="form-group">
        <label>NIM / ID</label>
        <input id="mu-nim" class="form-control" value="${escapeHtml(user?.nim || '')}" />
      </div>
      <div class="form-group">
        <label>Role</label>
        <select id="mu-role" class="form-control">
          <option value="student" ${user?.role !== 'admin' ? 'selected' : ''}>Mahasiswa (student)</option>
          <option value="admin" ${user?.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </div>
      <div class="form-group">
        <label>Password ${user ? '(kosongkan jika tidak diubah)' : ''}</label>
        <input id="mu-password" type="password" class="form-control" ${user ? '' : 'required'} />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary">Simpan</button>
      </div>
    </form>
  `);
  document.getElementById('user-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      username: document.getElementById('mu-username').value.trim(),
      name: document.getElementById('mu-name').value.trim(),
      nim: document.getElementById('mu-nim').value.trim(),
      role: document.getElementById('mu-role').value,
      password: document.getElementById('mu-password').value || undefined,
    };
    try {
      if (user) await api(`/api/admin/users/${user.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/users', { method: 'POST', body: payload });
      closeModal();
      toast('Data pengguna disimpan', 'success');
      await navigate('admin-users');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function showCategoryModal(cat) {
  openModal(`
    <div class="modal-header">
      <h3>${cat ? 'Edit Kategori' : 'Tambah Kategori'}</h3>
      <button class="modal-close" onclick="closeModal()">&times;</button>
    </div>
    <form id="cat-modal-form">
      <div class="form-group">
        <label>Nama Kategori</label>
        <input id="mc-name" class="form-control" value="${escapeHtml(cat?.name || '')}" required />
      </div>
      <div class="form-group">
        <label>Deskripsi</label>
        <textarea id="mc-desc" class="form-control" rows="3">${escapeHtml(cat?.description || '')}</textarea>
      </div>
      <div class="form-group">
        <label>Urutan Tampil</label>
        <input id="mc-order" type="number" class="form-control" value="${cat?.sort_order ?? 1}" />
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary">Simpan</button>
      </div>
    </form>
  `);
  document.getElementById('cat-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById('mc-name').value.trim(),
      description: document.getElementById('mc-desc').value.trim(),
      sort_order: Number(document.getElementById('mc-order').value),
    };
    try {
      if (cat) await api(`/api/admin/categories/${cat.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/categories', { method: 'POST', body: payload });
      closeModal();
      toast('Kategori disimpan', 'success');
      await navigate('admin-categories');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function showQuestionModal(q) {
  let currentImages = [...(q?.gambar || [])];

  const renderImgList = () => {
    const el = document.getElementById('mq-img-list');
    if (!el) return;
    el.innerHTML = currentImages
      .map(
        (src, i) => `
      <div style="display:inline-flex;flex-direction:column;align-items:center;gap:4px;border:1px solid var(--border);padding:6px;border-radius:8px;">
        <img src="${escapeHtml(src)}" style="width:90px;height:70px;object-fit:cover;border-radius:4px;" />
        <button type="button" class="btn btn-danger btn-sm" onclick="removeQImg(${i})">Hapus</button>
      </div>
    `
      )
      .join('');
  };
  window.removeQImg = (i) => {
    currentImages.splice(i, 1);
    renderImgList();
  };

  openModal(
    `
    <div class="modal-header">
      <h3>${q ? `Edit Soal No. ${q.nomor}` : 'Tambah Soal Baru'}</h3>
      <button class="modal-close" onclick="closeModal()">&times;</button>
    </div>
    <form id="q-modal-form">
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:12px;">
        <div class="form-group">
          <label>Kategori</label>
          <select id="mq-cat" class="form-control">
            ${state.adminCategories
              .map(
                (c) =>
                  `<option value="${c.id}" ${(q?.category_id || state.adminQuestions.category_id) == c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Nomor Soal</label>
          <input id="mq-nomor" type="number" class="form-control" value="${q?.nomor || ''}" placeholder="Otomatis" />
        </div>
      </div>
      <div class="form-group">
        <label>Pertanyaan</label>
        <textarea id="mq-pertanyaan" class="form-control" rows="4" required>${escapeHtml(q?.pertanyaan || '')}</textarea>
      </div>
      <div style="display:grid;gap:8px;margin-bottom:16px;">
        ${['A', 'B', 'C', 'D', 'E']
          .map(
            (l) => `
          <div style="display:flex;gap:8px;align-items:center;">
            <strong style="width:22px;">${l}.</strong>
            <input id="mq-opt-${l}" class="form-control" value="${escapeHtml(q?.pilihan?.[l] || '')}" placeholder="Pilihan ${l}" />
          </div>
        `
          )
          .join('')}
      </div>
      <div class="form-group">
        <label>Kunci Jawaban</label>
        <select id="mq-key" class="form-control">
          <option value="">-- Belum ada kunci jawaban --</option>
          ${['A', 'B', 'C', 'D', 'E']
            .map((l) => `<option value="${l}" ${q?.jawaban_benar === l ? 'selected' : ''}>${l}</option>`)
            .join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Pembahasan</label>
        <textarea id="mq-pembahasan" class="form-control" rows="3">${escapeHtml(q?.pembahasan || 'Pembahasan belum tersedia')}</textarea>
      </div>
      <div class="form-group">
        <label>Gambar Soal (Histopatologi / Radiologi / Anatomi)</label>
        <input type="file" id="mq-img-upload" accept="image/*" class="form-control" />
        <div id="mq-img-list" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;"></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Batal</button>
        <button type="submit" class="btn btn-primary">Simpan Soal</button>
      </div>
    </form>
  `,
    true
  );

  renderImgList();

  document.getElementById('mq-img-upload').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await api('/api/admin/upload-image', { method: 'POST', body: fd });
      currentImages.push(res.url);
      renderImgList();
      toast('Gambar berhasil diunggah', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.getElementById('q-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      category_id: Number(document.getElementById('mq-cat').value),
      nomor: Number(document.getElementById('mq-nomor').value) || undefined,
      pertanyaan: document.getElementById('mq-pertanyaan').value.trim(),
      pilihan: {
        A: document.getElementById('mq-opt-A').value.trim(),
        B: document.getElementById('mq-opt-B').value.trim(),
        C: document.getElementById('mq-opt-C').value.trim(),
        D: document.getElementById('mq-opt-D').value.trim(),
        E: document.getElementById('mq-opt-E').value.trim(),
      },
      jawaban_benar: document.getElementById('mq-key').value || null,
      pembahasan: document.getElementById('mq-pembahasan').value.trim(),
      gambar: currentImages,
    };
    try {
      if (q) await api(`/api/admin/questions/${q.id}`, { method: 'PUT', body: payload });
      else await api('/api/admin/questions', { method: 'POST', body: payload });
      closeModal();
      toast('Soal berhasil disimpan', 'success');
      await loadAdminQuestions();
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

// Start app
init();
