const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'medquiz.db');
const QUESTIONS_JSON = path.join(__dirname, 'data', 'questions.json');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'admin')),
      nim TEXT DEFAULT '',
      avatar_color TEXT DEFAULT '#1e3a8a',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      icon TEXT DEFAULT 'stethoscope',
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      nomor INTEGER NOT NULL,
      pertanyaan TEXT NOT NULL,
      pilihan_a TEXT DEFAULT '',
      pilihan_b TEXT DEFAULT '',
      pilihan_c TEXT DEFAULT '',
      pilihan_d TEXT DEFAULT '',
      pilihan_e TEXT DEFAULT '',
      jawaban_benar TEXT,
      pembahasan TEXT DEFAULT 'Pembahasan belum tersedia',
      gambar_json TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      mode TEXT NOT NULL CHECK(mode IN ('latihan', 'simulasi')),
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'completed')),
      total_questions INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      unanswered_count INTEGER NOT NULL DEFAULT 0,
      score REAL NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      selected_option TEXT NOT NULL CHECK(selected_option IN ('A', 'B', 'C', 'D', 'E')),
      is_correct INTEGER,
      answered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(session_id, question_id),
      FOREIGN KEY (session_id) REFERENCES exam_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    );
  `);

  // Seed default users if empty
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount === 0) {
    const insertUser = db.prepare(
      'INSERT INTO users (username, password_hash, name, role, nim, avatar_color) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertUser.run('admin', bcrypt.hashSync('admin123', 10), 'Dr. Admin MEDQUIZ', 'admin', 'ADM-001', '#0f2942');
    insertUser.run('mahasiswa', bcrypt.hashSync('medquiz123', 10), 'dr. Muda Pratama', 'student', '21010001', '#1d4ed8');
    insertUser.run('nadia', bcrypt.hashSync('medquiz123', 10), 'Nadia Kusuma, S.Ked', 'student', '21010042', '#0284c7');
  }

  // Seed 6 categories if empty
  const catCount = db.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  if (catCount === 0) {
    const defaultCats = [
      {
        name: 'UAM 3.3 Calcaneus',
        slug: 'uam-3-3-calcaneus',
        description: 'Ujian Akhir Modul 3.3 Calcaneus — Neuroinfeksi, psikiatri dasar, dan farmakologi sistem saraf.',
        icon: 'bone',
        sort_order: 1,
      },
      {
        name: 'UAS 3.3 Calcaneus',
        slug: 'uas-3-3-calcaneus',
        description: 'Ujian Akhir Semester 3.3 Calcaneus — Kegawatdaruratan neurologi, tetanus, dan kasus klinis terpadu.',
        icon: 'activity',
        sort_order: 2,
      },
      {
        name: 'UAM 3.3 Aldosteron',
        slug: 'uam-3-3-aldosteron',
        description: 'Ujian Akhir Modul 3.3 Aldosteron — Neuroanatomi, jaras motorik, gangguan tidur, dan klinis.',
        icon: 'brain',
        sort_order: 3,
      },
      {
        name: 'UAS 3.3 Aldosteron',
        slug: 'uas-3-3-aldosteron',
        description: 'Ujian Akhir Semester 3.3 Aldosteron — Tekanan intrakranial, antiepilepsi, antidepresan, dan infeksi SSP.',
        icon: 'heart-pulse',
        sort_order: 4,
      },
      {
        name: 'UAM 3.3 Cerebrum',
        slug: 'uam-3-3-cerebrum',
        description: 'Ujian Akhir Modul 3.3 Cerebrum — Stroke iskemik & hemoragik, neuroimaging CT scan, dan parasitologi SSP.',
        icon: 'scan',
        sort_order: 5,
      },
      {
        name: 'UAS 3.3 Cerebrum',
        slug: 'uas-3-3-cerebrum',
        description: 'Ujian Akhir Semester 3.3 Cerebrum — Trauma kepala, tumor otak, LCS, dan neurobiologi molekuler.',
        icon: 'microscope',
        sort_order: 6,
      },
    ];

    const insertCat = db.prepare(
      'INSERT INTO categories (name, slug, description, icon, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    for (const c of defaultCats) {
      insertCat.run(c.name, c.slug, c.description, c.icon, c.sort_order);
    }
  }

  // Seed questions from extracted JSON if empty
  const qCount = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
  if (qCount === 0 && fs.existsSync(QUESTIONS_JSON)) {
    const rawQuestions = JSON.parse(fs.readFileSync(QUESTIONS_JSON, 'utf-8'));
    const catMap = {};
    for (const row of db.prepare('SELECT id, name FROM categories').all()) {
      catMap[row.name] = row.id;
    }

    const insertQ = db.prepare(`
      INSERT INTO questions (
        category_id, nomor, pertanyaan,
        pilihan_a, pilihan_b, pilihan_c, pilihan_d, pilihan_e,
        jawaban_benar, pembahasan, gambar_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN TRANSACTION;');
    try {
      for (const q of rawQuestions) {
        const catId = catMap[q.kategori];
        if (!catId) continue;
        insertQ.run(
          catId,
          q.nomor,
          q.pertanyaan || '',
          q.pilihan?.A || '',
          q.pilihan?.B || '',
          q.pilihan?.C || '',
          q.pilihan?.D || '',
          q.pilihan?.E || '',
          q.jawaban_benar || null,
          q.pembahasan || 'Pembahasan belum tersedia',
          JSON.stringify(q.gambar || [])
        );
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
    console.log(`Seeded ${rawQuestions.length} questions into SQLite.`);
  }
}

module.exports = { db, initDb };
