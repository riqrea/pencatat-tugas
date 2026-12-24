const express = require("express");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const port = process.env.PORT || 3000;
const db = new sqlite3.Database(path.join(__dirname, "data.sqlite"));
const STATUSES = ["antri", "progress", "selesai", "publish", "batal", "revisi"];

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (error) {
      if (error) reject(error);
      else resolve(this);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) reject(error);
      else resolve(row);
    });
  });
}

async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS tugas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama_aplikasi TEXT NOT NULL,
      modul TEXT NOT NULL,
      tugas TEXT NOT NULL,
      keterangan TEXT,
      status TEXT NOT NULL CHECK(status IN ('antri', 'progress', 'selesai', 'publish', 'batal', 'revisi')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const schema = await get("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'tugas'");
  if (schema?.sql?.includes("dibatalkan")) {
    await run("ALTER TABLE tugas RENAME TO tugas_legacy");
    await run(`
      CREATE TABLE tugas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nama_aplikasi TEXT NOT NULL,
        modul TEXT NOT NULL,
        tugas TEXT NOT NULL,
        keterangan TEXT,
        status TEXT NOT NULL CHECK(status IN ('antri', 'progress', 'selesai', 'publish', 'batal', 'revisi')),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await run(`
      INSERT INTO tugas (id, nama_aplikasi, modul, tugas, keterangan, status, created_at)
      SELECT id, nama_aplikasi, modul, tugas, keterangan,
             CASE WHEN status = 'dibatalkan' THEN 'batal' ELSE status END,
             created_at
      FROM tugas_legacy
    `);
    await run("DROP TABLE tugas_legacy");
  }

  await run(`
    CREATE TABLE IF NOT EXISTS status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tugas_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('antri', 'progress', 'selesai', 'publish', 'batal', 'revisi')),
      changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tugas_id) REFERENCES tugas(id)
    )
  `);
  await run(`
    INSERT INTO status_history (tugas_id, status)
    SELECT t.id, t.status
    FROM tugas t
    WHERE NOT EXISTS (SELECT 1 FROM status_history h WHERE h.tugas_id = t.id)
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS pembaharuan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isi TEXT NOT NULL,
      nama_aplikasi TEXT NOT NULL,
      tanggal_pembaharuan TEXT NOT NULL,
      keterangan TEXT,
      daftar_commit TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

app.get("/api/tugas", async (_request, response) => {
  try {
    const rows = await all("SELECT * FROM tugas ORDER BY id DESC");
    const histories = await all("SELECT * FROM status_history ORDER BY changed_at ASC, id ASC");
    response.json(rows.map((task) => ({
      ...task,
      history: histories.filter((item) => item.tugas_id === task.id)
    })));
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.post("/api/tugas", async (request, response) => {
  const { nama_aplikasi, modul, tugas, keterangan = "", status = "antri" } = request.body;
  if (!nama_aplikasi?.trim() || !modul?.trim() || !tugas?.trim()) {
    return response.status(400).json({ error: "Nama aplikasi, modul, dan tugas wajib diisi." });
  }
  if (!STATUSES.includes(status)) {
    return response.status(400).json({ error: "Status tidak valid." });
  }

  try {
    const result = await run(
      `INSERT INTO tugas (nama_aplikasi, modul, tugas, keterangan, status)
       VALUES (?, ?, ?, ?, ?)`,
      [nama_aplikasi.trim(), modul.trim(), tugas.trim(), keterangan.trim(), status]
    );
    await run("INSERT INTO status_history (tugas_id, status) VALUES (?, ?)", [result.lastID, status]);
    response.status(201).json({ id: result.lastID });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.put("/api/tugas/:id", async (request, response) => {
  const { nama_aplikasi, modul, tugas, keterangan = "", status } = request.body;
  if (!nama_aplikasi?.trim() || !modul?.trim() || !tugas?.trim()) {
    return response.status(400).json({ error: "Nama aplikasi, modul, dan tugas wajib diisi." });
  }
  if (!STATUSES.includes(status)) {
    return response.status(400).json({ error: "Status tidak valid." });
  }

  try {
    const current = await get("SELECT status FROM tugas WHERE id = ?", [request.params.id]);
    if (!current) return response.status(404).json({ error: "Tugas tidak ditemukan." });
    await run(
      `UPDATE tugas SET nama_aplikasi = ?, modul = ?, tugas = ?, keterangan = ?, status = ?
       WHERE id = ?`,
      [nama_aplikasi.trim(), modul.trim(), tugas.trim(), keterangan.trim(), status, request.params.id]
    );
    if (current.status !== status) {
      await run("INSERT INTO status_history (tugas_id, status) VALUES (?, ?)", [request.params.id, status]);
    }
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.patch("/api/tugas/:id/status", async (request, response) => {
  const { status } = request.body;
  if (!STATUSES.includes(status)) {
    return response.status(400).json({ error: "Status tidak valid." });
  }
  try {
    const task = await get("SELECT status FROM tugas WHERE id = ?", [request.params.id]);
    if (!task) return response.status(404).json({ error: "Tugas tidak ditemukan." });
    if (task.status !== status) {
      await run("UPDATE tugas SET status = ? WHERE id = ?", [status, request.params.id]);
      await run("INSERT INTO status_history (tugas_id, status) VALUES (?, ?)", [request.params.id, status]);
    }
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.delete("/api/tugas/:id", async (request, response) => {
  try {
    await run("DELETE FROM status_history WHERE tugas_id = ?", [request.params.id]);
    await run("DELETE FROM tugas WHERE id = ?", [request.params.id]);
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.get("/api/pembaharuan", async (_request, response) => {
  try {
    response.json(await all("SELECT * FROM pembaharuan ORDER BY tanggal_pembaharuan DESC, id DESC"));
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.post("/api/pembaharuan", async (request, response) => {
  const { isi, nama_aplikasi, tanggal_pembaharuan, keterangan = "", daftar_commit = "" } = request.body;
  if (!isi?.trim() || !nama_aplikasi?.trim() || !tanggal_pembaharuan) {
    return response.status(400).json({ error: "Isi, aplikasi, dan tanggal pembaharuan wajib diisi." });
  }
  try {
    const result = await run(
      `INSERT INTO pembaharuan (isi, nama_aplikasi, tanggal_pembaharuan, keterangan, daftar_commit)
       VALUES (?, ?, ?, ?, ?)`,
      [isi.trim(), nama_aplikasi.trim(), tanggal_pembaharuan, keterangan.trim(), daftar_commit.trim()]
    );
    response.status(201).json({ id: result.lastID });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.put("/api/pembaharuan/:id", async (request, response) => {
  const { isi, nama_aplikasi, tanggal_pembaharuan, keterangan = "", daftar_commit = "" } = request.body;
  if (!isi?.trim() || !nama_aplikasi?.trim() || !tanggal_pembaharuan) {
    return response.status(400).json({ error: "Isi, aplikasi, dan tanggal pembaharuan wajib diisi." });
  }
  try {
    const current = await get("SELECT id FROM pembaharuan WHERE id = ?", [request.params.id]);
    if (!current) return response.status(404).json({ error: "Pembaharuan tidak ditemukan." });
    await run(
      `UPDATE pembaharuan SET isi = ?, nama_aplikasi = ?, tanggal_pembaharuan = ?, keterangan = ?, daftar_commit = ?
       WHERE id = ?`,
      [isi.trim(), nama_aplikasi.trim(), tanggal_pembaharuan, keterangan.trim(), daftar_commit.trim(), request.params.id]
    );
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.delete("/api/pembaharuan/:id", async (request, response) => {
  try {
    await run("DELETE FROM pembaharuan WHERE id = ?", [request.params.id]);
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

initializeDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`Aplikasi berjalan di http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Gagal memuat database:", error);
    process.exit(1);
  });
