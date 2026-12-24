const express = require("express");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const port = process.env.PORT || 3000;
const db = new sqlite3.Database(path.join(__dirname, "data.sqlite"));

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS tugas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama_aplikasi TEXT NOT NULL,
      modul TEXT NOT NULL,
      tugas TEXT NOT NULL,
      keterangan TEXT,
      status TEXT NOT NULL CHECK(status IN ('antri', 'selesai', 'dibatalkan')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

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

app.get("/api/tugas", async (_request, response) => {
  try {
    const rows = await all("SELECT * FROM tugas ORDER BY id DESC");
    response.json(rows);
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.post("/api/tugas", async (request, response) => {
  const { nama_aplikasi, modul, tugas, keterangan = "", status = "antri" } = request.body;
  if (!nama_aplikasi?.trim() || !modul?.trim() || !tugas?.trim()) {
    return response.status(400).json({ error: "Nama aplikasi, modul, dan tugas wajib diisi." });
  }
  if (!["antri", "selesai", "dibatalkan"].includes(status)) {
    return response.status(400).json({ error: "Status tidak valid." });
  }

  try {
    const result = await run(
      `INSERT INTO tugas (nama_aplikasi, modul, tugas, keterangan, status)
       VALUES (?, ?, ?, ?, ?)`,
      [nama_aplikasi.trim(), modul.trim(), tugas.trim(), keterangan.trim(), status]
    );
    response.status(201).json({ id: result.lastID });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.patch("/api/tugas/:id/status", async (request, response) => {
  const { status } = request.body;
  if (!["antri", "selesai", "dibatalkan"].includes(status)) {
    return response.status(400).json({ error: "Status tidak valid." });
  }
  try {
    await run("UPDATE tugas SET status = ? WHERE id = ?", [status, request.params.id]);
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.delete("/api/tugas/:id", async (request, response) => {
  try {
    await run("DELETE FROM tugas WHERE id = ?", [request.params.id]);
    response.json({ ok: true });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.listen(port, () => {
  console.log(`Aplikasi berjalan di http://localhost:${port}`);
});
