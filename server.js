const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db, initDb } = require('./db');

initDb();

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN_SECRET = process.env.MEDQUIZ_SECRET || 'medquiz-cbt-secret-key-2026-ub-fk';

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Multer config for question images
const uploadDir = path.join(__dirname, 'public', 'uploads', 'questions');
fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `qimg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Hanya file gambar yang diperbolehkan'));
  },
});

// Signed token helpers
function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const token = req.cookies?.medquiz_token;
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: 'Silakan login terlebih dahulu' });
  const user = db.prepare('SELECT id, username, name, role, nim, avatar_color FROM users WHERE id = ?').get(payload.id);
  if (!user) return res.status(401).json({ error: 'Sesi tidak valid' });
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak: khusus Admin' });
  }
  next();
}

function formatQuestionForClient(row, revealAnswer = false) {
  let gambar = [];
  try {
    gambar = JSON.parse(row.gambar_json || '[]');
  } catch {
    gambar = [];
  }
  const q = {
    id: row.id,
    category_id: row.category_id,
    nomor: row.nomor,
    pertanyaan: row.pertanyaan,
    pilihan: {
      A: row.pilihan_a || '',
      B: row.pilihan_b || '',
      C: row.pilihan_c || '',
      D: row.pilihan_d || '',
      E: row.pilihan_e || '',
    },
    gambar,
    has_key: Boolean(row.jawaban_benar),
  };
  if (revealAnswer) {
    q.jawaban_benar = row.jawaban_benar;
    q.pembahasan = row.pembahasan || 'Pembahasan belum tersedia';
  }
  return q;
}

// ==================== AUTH ROUTES ====================
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username.trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Username atau password salah' });
  }
  const token = signToken({ id: user.id, role: user.role, exp: Date.now() + 7 * 24 * 3600 * 1000 });
  res.cookie('medquiz_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 3600 * 1000,
  });
  res.json({
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      nim: user.nim,
      avatar_color: user.avatar_color,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('medquiz_token');
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.put('/api/auth/profile', requireAuth, (req, res) => {
  const { name, nim, avatar_color, current_password, new_password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });

  let newHash = user.password_hash;
  if (new_password) {
    if (!current_password || !bcrypt.compareSync(current_password, user.password_hash)) {
      return res.status(400).json({ error: 'Password saat ini tidak sesuai' });
    }
    if (new_password.length < 6) {
      return res.status(400).json({ error: 'Password baru minimal 6 karakter' });
    }
    newHash = bcrypt.hashSync(new_password, 10);
  }

  db.prepare(
    'UPDATE users SET name = ?, nim = ?, avatar_color = ?, password_hash = ? WHERE id = ?'
  ).run(
    (name || user.name).trim(),
    nim !== undefined ? nim.trim() : user.nim,
    avatar_color || user.avatar_color,
    newHash,
    user.id
  );

  const updated = db.prepare('SELECT id, username, name, role, nim, avatar_color FROM users WHERE id = ?').get(user.id);
  res.json({ user: updated });
});

// ==================== STUDENT ROUTES ====================
app.get('/api/categories', requireAuth, (req, res) => {
  const cats = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
  const result = cats.map((cat) => {
    const qCount = db.prepare('SELECT COUNT(*) as c FROM questions WHERE category_id = ?').get(cat.id).c;
    const completedCount = db
      .prepare("SELECT COUNT(*) as c FROM exam_sessions WHERE user_id = ? AND category_id = ? AND status = 'completed'")
      .get(req.user.id, cat.id).c;
    const bestRow = db
      .prepare("SELECT MAX(score) as best FROM exam_sessions WHERE user_id = ? AND category_id = ? AND status = 'completed'")
      .get(req.user.id, cat.id);
    const activeSession = db
      .prepare("SELECT id, mode, started_at FROM exam_sessions WHERE user_id = ? AND category_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1")
      .get(req.user.id, cat.id);

    let activeAnswered = 0;
    if (activeSession) {
      activeAnswered = db.prepare('SELECT COUNT(*) as c FROM exam_answers WHERE session_id = ?').get(activeSession.id).c;
    }

    const lastCompleted = db
      .prepare("SELECT score, correct_count, total_questions, completed_at FROM exam_sessions WHERE user_id = ? AND category_id = ? AND status = 'completed' ORDER BY id DESC LIMIT 1")
      .get(req.user.id, cat.id);

    return {
      ...cat,
      question_count: qCount,
      completed_count: completedCount,
      best_score: bestRow?.best !== null && bestRow?.best !== undefined ? Number(bestRow.best.toFixed(1)) : null,
      last_completed: lastCompleted || null,
      active_session: activeSession ? { ...activeSession, answered_count: activeAnswered } : null,
    };
  });
  res.json({ categories: result });
});

app.get('/api/student/stats', requireAuth, (req, res) => {
  const totalQuestions = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
  const totalCategories = db.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  const completedSessions = db
    .prepare("SELECT * FROM exam_sessions WHERE user_id = ? AND status = 'completed' ORDER BY completed_at DESC")
    .all(req.user.id);

  const avgScore =
    completedSessions.length > 0
      ? Number((completedSessions.reduce((s, r) => s + r.score, 0) / completedSessions.length).toFixed(1))
      : 0;

  const uniqueQuestionsAnswered = db
    .prepare(
      `SELECT COUNT(DISTINCT ea.question_id) as c
       FROM exam_answers ea
       JOIN exam_sessions es ON es.id = ea.session_id
       WHERE es.user_id = ?`
    )
    .get(req.user.id).c;

  const categoryProgress = db
    .prepare(
      `SELECT c.id, c.name,
        (SELECT COUNT(*) FROM questions q WHERE q.category_id = c.id) as total_q,
        (SELECT MAX(es.score) FROM exam_sessions es WHERE es.category_id = c.id AND es.user_id = ? AND es.status = 'completed') as best_score,
        (SELECT COUNT(*) FROM exam_sessions es WHERE es.category_id = c.id AND es.user_id = ? AND es.status = 'completed') as attempts
       FROM categories c ORDER BY c.sort_order ASC`
    )
    .all(req.user.id, req.user.id);

  res.json({
    total_questions: totalQuestions,
    total_categories: totalCategories,
    completed_attempts: completedSessions.length,
    unique_answered: uniqueQuestionsAnswered,
    avg_score: avgScore,
    category_progress: categoryProgress,
  });
});

app.post('/api/sessions/start', requireAuth, (req, res) => {
  const { category_id, mode, force_new } = req.body || {};
  if (!category_id || !['latihan', 'simulasi'].includes(mode)) {
    return res.status(400).json({ error: 'Kategori dan mode (latihan/simulasi) wajib valid' });
  }
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(category_id);
  if (!cat) return res.status(404).json({ error: 'Kategori tidak ditemukan' });

  const questionsRows = db
    .prepare('SELECT * FROM questions WHERE category_id = ? ORDER BY nomor ASC, id ASC')
    .all(category_id);

  if (questionsRows.length === 0) {
    return res.status(400).json({ error: 'Kategori ini belum memiliki soal' });
  }

  let session = null;
  if (!force_new) {
    session = db
      .prepare(
        "SELECT * FROM exam_sessions WHERE user_id = ? AND category_id = ? AND mode = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1"
      )
      .get(req.user.id, category_id, mode);
  } else {
    // Mark old in-progress sessions for this category/mode as abandoned or delete empty ones
    db.prepare(
      "DELETE FROM exam_sessions WHERE user_id = ? AND category_id = ? AND status = 'in_progress'"
    ).run(req.user.id, category_id);
  }

  if (!session) {
    const info = db
      .prepare(
        'INSERT INTO exam_sessions (user_id, category_id, mode, total_questions) VALUES (?, ?, ?, ?)'
      )
      .run(req.user.id, category_id, mode, questionsRows.length);
    session = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(info.lastInsertRowid);
  }

  const existingAnswers = db
    .prepare('SELECT * FROM exam_answers WHERE session_id = ?')
    .all(session.id);
  const ansMap = {};
  for (const a of existingAnswers) {
    ansMap[a.question_id] = a;
  }

  const questions = questionsRows.map((row) => {
    const ans = ansMap[row.id];
    const reveal = mode === 'latihan' && Boolean(ans);
    const formatted = formatQuestionForClient(row, reveal);
    if (ans) {
      formatted.selected_option = ans.selected_option;
      if (mode === 'latihan') {
        formatted.is_correct = ans.is_correct === null ? null : Boolean(ans.is_correct);
      }
    }
    return formatted;
  });

  res.json({ session, category: cat, questions });
});

app.post('/api/sessions/:id/answer', requireAuth, (req, res) => {
  const sessionId = Number(req.params.id);
  const { question_id, selected_option } = req.body || {};

  if (!['A', 'B', 'C', 'D', 'E'].includes(selected_option)) {
    return res.status(400).json({ error: 'Pilihan jawaban harus A, B, C, D, atau E' });
  }

  const session = db.prepare('SELECT * FROM exam_sessions WHERE id = ? AND user_id = ?').get(sessionId, req.user.id);
  if (!session) return res.status(404).json({ error: 'Sesi ujian tidak ditemukan' });
  if (session.status === 'completed') {
    return res.status(400).json({ error: 'Sesi ujian sudah selesai' });
  }

  const question = db
    .prepare('SELECT * FROM questions WHERE id = ? AND category_id = ?')
    .get(question_id, session.category_id);
  if (!question) return res.status(404).json({ error: 'Soal tidak ditemukan dalam kategori ini' });

  const existing = db
    .prepare('SELECT * FROM exam_answers WHERE session_id = ? AND question_id = ?')
    .get(sessionId, question_id);

  if (session.mode === 'latihan' && existing) {
    return res.status(400).json({ error: 'Pada mode latihan, jawaban yang sudah dipilih tidak dapat diubah' });
  }

  let isCorrectInt = null;
  if (question.jawaban_benar) {
    isCorrectInt = question.jawaban_benar === selected_option ? 1 : 0;
  }

  if (existing) {
    db.prepare(
      'UPDATE exam_answers SET selected_option = ?, is_correct = ?, answered_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).run(selected_option, isCorrectInt, existing.id);
  } else {
    db.prepare(
      'INSERT INTO exam_answers (session_id, question_id, selected_option, is_correct) VALUES (?, ?, ?, ?)'
    ).run(sessionId, question_id, selected_option, isCorrectInt);
  }

  if (session.mode === 'latihan') {
    return res.json({
      saved: true,
      selected_option,
      has_key: Boolean(question.jawaban_benar),
      is_correct: isCorrectInt === null ? null : Boolean(isCorrectInt),
      jawaban_benar: question.jawaban_benar,
      pembahasan: question.pembahasan || 'Pembahasan belum tersedia',
    });
  }

  res.json({ saved: true, selected_option });
});

app.post('/api/sessions/:id/finish', requireAuth, (req, res) => {
  const sessionId = Number(req.params.id);
  const { duration_seconds } = req.body || {};

  const session = db.prepare('SELECT * FROM exam_sessions WHERE id = ? AND user_id = ?').get(sessionId, req.user.id);
  if (!session) return res.status(404).json({ error: 'Sesi ujian tidak ditemukan' });

  const questionsRows = db
    .prepare('SELECT * FROM questions WHERE category_id = ? ORDER BY nomor ASC, id ASC')
    .all(session.category_id);
  const answersRows = db.prepare('SELECT * FROM exam_answers WHERE session_id = ?').all(sessionId);
  const ansMap = {};
  for (const a of answersRows) ansMap[a.question_id] = a;

  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  for (const q of questionsRows) {
    const ans = ansMap[q.id];
    if (!ans) {
      unansweredCount++;
    } else if (q.jawaban_benar) {
      if (ans.selected_option === q.jawaban_benar) correctCount++;
      else wrongCount++;
    }
  }

  const totalQ = questionsRows.length;
  const score = totalQ > 0 ? Number(((correctCount / totalQ) * 100).toFixed(2)) : 0;
  const dur = Math.max(0, Number(duration_seconds) || 0);

  db.prepare(
    `UPDATE exam_sessions
     SET status = 'completed', total_questions = ?, correct_count = ?, wrong_count = ?,
         unanswered_count = ?, score = ?, duration_seconds = ?, completed_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(totalQ, correctCount, wrongCount, unansweredCount, score, dur, sessionId);

  const updatedSession = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(sessionId);
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(session.category_id);

  const review = questionsRows.map((row) => {
    const formatted = formatQuestionForClient(row, true);
    const ans = ansMap[row.id];
    formatted.selected_option = ans ? ans.selected_option : null;
    formatted.is_correct = ans && row.jawaban_benar ? ans.selected_option === row.jawaban_benar : null;
    return formatted;
  });

  res.json({ session: updatedSession, category: cat, review });
});

app.get('/api/sessions', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT es.*, c.name as category_name, c.slug as category_slug
       FROM exam_sessions es
       JOIN categories c ON c.id = es.category_id
       WHERE es.user_id = ? AND es.status = 'completed'
       ORDER BY es.completed_at DESC, es.id DESC`
    )
    .all(req.user.id);
  res.json({ sessions: rows });
});

app.get('/api/sessions/:id', requireAuth, (req, res) => {
  const sessionId = Number(req.params.id);
  const session = db.prepare('SELECT * FROM exam_sessions WHERE id = ?').get(sessionId);
  if (!session) return res.status(404).json({ error: 'Sesi tidak ditemukan' });
  if (session.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak' });
  }
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(session.category_id);
  const student = db.prepare('SELECT id, name, username, nim FROM users WHERE id = ?').get(session.user_id);
  const questionsRows = db
    .prepare('SELECT * FROM questions WHERE category_id = ? ORDER BY nomor ASC, id ASC')
    .all(session.category_id);
  const answersRows = db.prepare('SELECT * FROM exam_answers WHERE session_id = ?').all(sessionId);
  const ansMap = {};
  for (const a of answersRows) ansMap[a.question_id] = a;

  const isCompleted = session.status === 'completed';
  const questions = questionsRows.map((row) => {
    const ans = ansMap[row.id];
    const reveal = isCompleted || (session.mode === 'latihan' && Boolean(ans));
    const formatted = formatQuestionForClient(row, reveal);
    formatted.selected_option = ans ? ans.selected_option : null;
    if (reveal && ans && row.jawaban_benar) {
      formatted.is_correct = ans.selected_option === row.jawaban_benar;
    } else {
      formatted.is_correct = null;
    }
    return formatted;
  });

  res.json({ session, category: cat, student, questions });
});

// ==================== ADMIN ROUTES ====================
app.get('/api/admin/stats', requireAuth, requireAdmin, (req, res) => {
  const totalStudents = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student'").get().c;
  const totalCategories = db.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  const totalQuestions = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
  const totalAttempts = db.prepare("SELECT COUNT(*) as c FROM exam_sessions WHERE status = 'completed'").get().c;
  const avgRow = db.prepare("SELECT AVG(score) as avg_score FROM exam_sessions WHERE status = 'completed'").get();
  const avgScore = avgRow?.avg_score ? Number(avgRow.avg_score.toFixed(1)) : 0;

  const categoryStats = db
    .prepare(
      `SELECT c.id, c.name,
        (SELECT COUNT(*) FROM questions q WHERE q.category_id = c.id) as total_questions,
        (SELECT COUNT(*) FROM exam_sessions es WHERE es.category_id = c.id AND es.status = 'completed') as total_attempts,
        (SELECT AVG(es.score) FROM exam_sessions es WHERE es.category_id = c.id AND es.status = 'completed') as avg_score
       FROM categories c ORDER BY c.sort_order ASC`
    )
    .all();

  const mostMissed = db
    .prepare(
      `SELECT q.id, q.nomor, q.pertanyaan, c.name as category_name,
        COUNT(ea.id) as total_answers,
        SUM(CASE WHEN ea.is_correct = 0 THEN 1 ELSE 0 END) as wrong_answers
       FROM exam_answers ea
       JOIN questions q ON q.id = ea.question_id
       JOIN categories c ON c.id = q.category_id
       WHERE ea.is_correct IS NOT NULL
       GROUP BY q.id
       HAVING wrong_answers > 0
       ORDER BY wrong_answers DESC, (CAST(wrong_answers AS REAL) / total_answers) DESC
       LIMIT 10`
    )
    .all();

  res.json({
    total_students: totalStudents,
    total_categories: totalCategories,
    total_questions: totalQuestions,
    total_attempts: totalAttempts,
    avg_score: avgScore,
    category_stats: categoryStats,
    most_missed: mostMissed,
  });
});

// Admin Users CRUD
app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.username, u.name, u.role, u.nim, u.avatar_color, u.created_at,
        (SELECT COUNT(*) FROM exam_sessions es WHERE es.user_id = u.id AND es.status = 'completed') as attempts,
        (SELECT AVG(es.score) FROM exam_sessions es WHERE es.user_id = u.id AND es.status = 'completed') as avg_score
       FROM users u ORDER BY u.role DESC, u.id ASC`
    )
    .all();
  res.json({ users });
});

app.post('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const { username, password, name, role, nim, avatar_color } = req.body || {};
  if (!username || !password || !name) {
    return res.status(400).json({ error: 'Username, password, dan nama wajib diisi' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username.trim());
  if (exists) return res.status(400).json({ error: 'Username sudah digunakan' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO users (username, password_hash, name, role, nim, avatar_color) VALUES (?, ?, ?, ?, ?, ?)')
    .run(username.trim(), hash, name.trim(), role === 'admin' ? 'admin' : 'student', (nim || '').trim(), avatar_color || '#1d4ed8');
  const created = db.prepare('SELECT id, username, name, role, nim, avatar_color, created_at FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ user: created });
});

app.put('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Pengguna tidak ditemukan' });

  const { username, password, name, role, nim, avatar_color } = req.body || {};
  const newUsername = (username || existing.username).trim();
  const dup = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(newUsername, id);
  if (dup) return res.status(400).json({ error: 'Username sudah digunakan' });

  const newHash = password ? bcrypt.hashSync(password, 10) : existing.password_hash;
  db.prepare(
    'UPDATE users SET username = ?, password_hash = ?, name = ?, role = ?, nim = ?, avatar_color = ? WHERE id = ?'
  ).run(
    newUsername,
    newHash,
    (name || existing.name).trim(),
    role === 'admin' ? 'admin' : 'student',
    nim !== undefined ? nim.trim() : existing.nim,
    avatar_color || existing.avatar_color,
    id
  );
  const updated = db.prepare('SELECT id, username, name, role, nim, avatar_color, created_at FROM users WHERE id = ?').get(id);
  res.json({ user: updated });
});

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Tidak dapat menghapus akun sendiri' });
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Admin Categories CRUD
app.get('/api/admin/categories', requireAuth, requireAdmin, (req, res) => {
  const cats = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM questions q WHERE q.category_id = c.id) as question_count
       FROM categories c ORDER BY c.sort_order ASC, c.id ASC`
    )
    .all();
  res.json({ categories: cats });
});

app.post('/api/admin/categories', requireAuth, requireAdmin, (req, res) => {
  const { name, description, icon, sort_order } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Nama kategori wajib diisi' });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  try {
    const info = db
      .prepare('INSERT INTO categories (name, slug, description, icon, sort_order) VALUES (?, ?, ?, ?, ?)')
      .run(name.trim(), slug, (description || '').trim(), icon || 'stethoscope', Number(sort_order) || 99);
    const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ category: created });
  } catch (err) {
    res.status(400).json({ error: 'Nama atau slug kategori sudah ada' });
  }
});

app.put('/api/admin/categories/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Kategori tidak ditemukan' });
  const { name, description, icon, sort_order } = req.body || {};
  db.prepare('UPDATE categories SET name = ?, description = ?, icon = ?, sort_order = ? WHERE id = ?').run(
    (name || existing.name).trim(),
    description !== undefined ? description.trim() : existing.description,
    icon || existing.icon,
    sort_order !== undefined ? Number(sort_order) : existing.sort_order,
    id
  );
  const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  res.json({ category: updated });
});

app.delete('/api/admin/categories/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Admin Questions CRUD
app.get('/api/admin/questions', requireAuth, requireAdmin, (req, res) => {
  const { category_id, search, missing_key, page = 1, limit = 50 } = req.query;
  const where = [];
  const params = [];

  if (category_id) {
    where.push('q.category_id = ?');
    params.push(Number(category_id));
  }
  if (search) {
    where.push('(q.pertanyaan LIKE ? OR CAST(q.nomor AS TEXT) = ?)');
    params.push(`%${search.trim()}%`, search.trim());
  }
  if (missing_key === '1') {
    where.push('(q.jawaban_benar IS NULL OR q.jawaban_benar = "")');
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as c FROM questions q ${whereSql}`).get(...params).c;

  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const offset = (Math.max(1, Number(page) || 1) - 1) * lim;

  const rows = db
    .prepare(
      `SELECT q.*, c.name as category_name
       FROM questions q
       JOIN categories c ON c.id = q.category_id
       ${whereSql}
       ORDER BY q.category_id ASC, q.nomor ASC, q.id ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, lim, offset);

  const questions = rows.map((r) => ({
    ...formatQuestionForClient(r, true),
    category_name: r.category_name,
  }));

  res.json({ questions, total, page: Number(page), limit: lim });
});

app.post('/api/admin/questions', requireAuth, requireAdmin, (req, res) => {
  const { category_id, nomor, pertanyaan, pilihan, jawaban_benar, pembahasan, gambar } = req.body || {};
  if (!category_id || !pertanyaan) {
    return res.status(400).json({ error: 'Kategori dan teks pertanyaan wajib diisi' });
  }
  let nextNomor = Number(nomor);
  if (!nextNomor) {
    const maxRow = db.prepare('SELECT MAX(nomor) as m FROM questions WHERE category_id = ?').get(Number(category_id));
    nextNomor = (maxRow?.m || 0) + 1;
  }

  const validKey = ['A', 'B', 'C', 'D', 'E'].includes(jawaban_benar) ? jawaban_benar : null;
  const info = db
    .prepare(
      `INSERT INTO questions (category_id, nomor, pertanyaan, pilihan_a, pilihan_b, pilihan_c, pilihan_d, pilihan_e, jawaban_benar, pembahasan, gambar_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(category_id),
      nextNomor,
      pertanyaan.trim(),
      (pilihan?.A || '').trim(),
      (pilihan?.B || '').trim(),
      (pilihan?.C || '').trim(),
      (pilihan?.D || '').trim(),
      (pilihan?.E || '').trim(),
      validKey,
      (pembahasan || '').trim() || 'Pembahasan belum tersedia',
      JSON.stringify(Array.isArray(gambar) ? gambar : [])
    );
  const created = db.prepare('SELECT * FROM questions WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ question: formatQuestionForClient(created, true) });
});

app.put('/api/admin/questions/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Soal tidak ditemukan' });

  const { category_id, nomor, pertanyaan, pilihan, jawaban_benar, pembahasan, gambar } = req.body || {};
  const validKey =
    jawaban_benar === '' || jawaban_benar === null
      ? null
      : ['A', 'B', 'C', 'D', 'E'].includes(jawaban_benar)
        ? jawaban_benar
        : existing.jawaban_benar;

  db.prepare(
    `UPDATE questions
     SET category_id = ?, nomor = ?, pertanyaan = ?,
         pilihan_a = ?, pilihan_b = ?, pilihan_c = ?, pilihan_d = ?, pilihan_e = ?,
         jawaban_benar = ?, pembahasan = ?, gambar_json = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(
    category_id ? Number(category_id) : existing.category_id,
    nomor ? Number(nomor) : existing.nomor,
    pertanyaan !== undefined ? pertanyaan.trim() : existing.pertanyaan,
    pilihan?.A !== undefined ? pilihan.A.trim() : existing.pilihan_a,
    pilihan?.B !== undefined ? pilihan.B.trim() : existing.pilihan_b,
    pilihan?.C !== undefined ? pilihan.C.trim() : existing.pilihan_c,
    pilihan?.D !== undefined ? pilihan.D.trim() : existing.pilihan_d,
    pilihan?.E !== undefined ? pilihan.E.trim() : existing.pilihan_e,
    validKey,
    pembahasan !== undefined ? pembahasan.trim() || 'Pembahasan belum tersedia' : existing.pembahasan,
    gambar !== undefined ? JSON.stringify(Array.isArray(gambar) ? gambar : []) : existing.gambar_json,
    id
  );

  const updated = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  res.json({ question: formatQuestionForClient(updated, true) });
});

app.delete('/api/admin/questions/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM questions WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/admin/upload-image', requireAuth, requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File gambar tidak ditemukan' });
  res.json({ url: `/uploads/questions/${req.file.filename}` });
});

app.post('/api/admin/import-questions', requireAuth, requireAdmin, (req, res) => {
  const { category_id, questions } = req.body || {};
  if (!category_id || !Array.isArray(questions)) {
    return res.status(400).json({ error: 'category_id dan array questions wajib diisi' });
  }
  const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(Number(category_id));
  if (!cat) return res.status(404).json({ error: 'Kategori tidak ditemukan' });

  const maxRow = db.prepare('SELECT MAX(nomor) as m FROM questions WHERE category_id = ?').get(Number(category_id));
  let nextNomor = (maxRow?.m || 0) + 1;

  const insertQ = db.prepare(`
    INSERT INTO questions (category_id, nomor, pertanyaan, pilihan_a, pilihan_b, pilihan_c, pilihan_d, pilihan_e, jawaban_benar, pembahasan, gambar_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let imported = 0;
  db.exec('BEGIN TRANSACTION;');
  try {
    for (const q of questions) {
      if (!q.pertanyaan) continue;
      const num = Number(q.nomor) || nextNomor++;
      const validKey = ['A', 'B', 'C', 'D', 'E'].includes(q.jawaban_benar) ? q.jawaban_benar : null;
      insertQ.run(
        Number(category_id),
        num,
        String(q.pertanyaan).trim(),
        String(q.pilihan?.A || '').trim(),
        String(q.pilihan?.B || '').trim(),
        String(q.pilihan?.C || '').trim(),
        String(q.pilihan?.D || '').trim(),
        String(q.pilihan?.E || '').trim(),
        validKey,
        String(q.pembahasan || '').trim() || 'Pembahasan belum tersedia',
        JSON.stringify(Array.isArray(q.gambar) ? q.gambar : [])
      );
      imported++;
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    return res.status(500).json({ error: 'Gagal mengimpor soal: ' + err.message });
  }

  res.json({ imported });
});

app.get('/api/admin/results', requireAuth, requireAdmin, (req, res) => {
  const rows = db
    .prepare(
      `SELECT es.*, u.name as student_name, u.username, u.nim, c.name as category_name
       FROM exam_sessions es
       JOIN users u ON u.id = es.user_id
       JOIN categories c ON c.id = es.category_id
       WHERE es.status = 'completed'
       ORDER BY es.completed_at DESC, es.id DESC
       LIMIT 200`
    )
    .all();
  res.json({ results: rows });
});

// Fallback SPA route
app.get('/{*splat}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`MEDQUIZ CBT server running on http://localhost:${PORT}`);
});
