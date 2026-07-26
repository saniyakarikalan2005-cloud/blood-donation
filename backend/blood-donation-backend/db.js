'use strict';

/**
 * db.js
 * -----
 * Thin data-access layer over Node's built-in SQLite module
 * (node:sqlite, stable-enough "experimental" API since Node 22.5).
 * No external dependencies required - this is intentional so the
 * backend runs with nothing but `node server.js`.
 */

const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'blood_donation.db');
const db = new DatabaseSync(DB_PATH);

const VALID_BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const VALID_URGENCY = ['Normal', 'Urgent', 'Critical'];

db.exec(`
  CREATE TABLE IF NOT EXISTS donors (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    phone        TEXT NOT NULL,
    blood_group  TEXT NOT NULL,
    city         TEXT NOT NULL,
    last_donated TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS requests (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_name TEXT NOT NULL,
    blood_group  TEXT NOT NULL,
    hospital     TEXT NOT NULL,
    city         TEXT NOT NULL,
    contact      TEXT NOT NULL,
    urgency      TEXT NOT NULL DEFAULT 'Normal',
    status       TEXT NOT NULL DEFAULT 'active',
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

db.exec(`CREATE INDEX IF NOT EXISTS idx_donors_bg ON donors(blood_group);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_requests_bg ON requests(blood_group);`);

function seedIfEmpty() {
  const donorCount = db.prepare('SELECT COUNT(*) AS c FROM donors').get().c;
  if (donorCount === 0) {
    const insert = db.prepare(
      `INSERT INTO donors (name, phone, blood_group, city, last_donated) VALUES (?, ?, ?, ?, ?)`
    );
    insert.run('Arun Kumar', '9840012345', 'O+', 'Chennai - Adyar', null);
    insert.run('Priya Raman', '9840098765', 'A+', 'Chennai - Velachery', null);
    insert.run('Mohammed Iqbal', '9840055512', 'B-', 'Chennai - T Nagar', null);
  }

  const requestCount = db.prepare('SELECT COUNT(*) AS c FROM requests').get().c;
  if (requestCount === 0) {
    db.prepare(
      `INSERT INTO requests (patient_name, blood_group, hospital, city, contact, urgency) VALUES (?, ?, ?, ?, ?, ?)`
    ).run('Lakshmi S.', 'O-', 'Apollo Hospital', 'Chennai - Greams Road', '9840011122', 'Critical');
  }
}

seedIfEmpty();

// ---------- Donors ----------

function listDonors({ bloodGroup, city } = {}) {
  let sql = 'SELECT * FROM donors WHERE 1=1';
  const params = [];
  if (bloodGroup && bloodGroup !== 'ALL') {
    sql += ' AND blood_group = ?';
    params.push(bloodGroup);
  }
  if (city) {
    sql += ' AND city LIKE ?';
    params.push(`%${city}%`);
  }
  sql += ' ORDER BY id DESC';
  return db.prepare(sql).all(...params).map(mapDonor);
}

function createDonor({ name, phone, bloodGroup, city, lastDonated }) {
  const info = db
    .prepare(
      `INSERT INTO donors (name, phone, blood_group, city, last_donated) VALUES (?, ?, ?, ?, ?)`
    )
    .run(name, phone, bloodGroup, city, lastDonated || null);
  return getDonor(Number(info.lastInsertRowid));
}

function getDonor(id) {
  const row = db.prepare('SELECT * FROM donors WHERE id = ?').get(id);
  return row ? mapDonor(row) : null;
}

function mapDonor(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    bloodGroup: row.blood_group,
    city: row.city,
    lastDonated: row.last_donated,
    createdAt: row.created_at,
  };
}

// ---------- Requests ----------

function listRequests({ bloodGroup, city, status } = {}) {
  let sql = 'SELECT * FROM requests WHERE 1=1';
  const params = [];
  if (bloodGroup && bloodGroup !== 'ALL') {
    sql += ' AND blood_group = ?';
    params.push(bloodGroup);
  }
  if (city) {
    sql += ' AND city LIKE ?';
    params.push(`%${city}%`);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  sql += ' ORDER BY id DESC';
  return db.prepare(sql).all(...params).map(mapRequest);
}

function createRequest({ patientName, bloodGroup, hospital, city, contact, urgency }) {
  const info = db
    .prepare(
      `INSERT INTO requests (patient_name, blood_group, hospital, city, contact, urgency) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(patientName, bloodGroup, hospital, city, contact, urgency || 'Normal');
  return getRequest(Number(info.lastInsertRowid));
}

function getRequest(id) {
  const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(id);
  return row ? mapRequest(row) : null;
}

function closeRequest(id) {
  db.prepare(`UPDATE requests SET status = 'fulfilled' WHERE id = ?`).run(id);
  return getRequest(id);
}

function mapRequest(row) {
  return {
    id: row.id,
    patientName: row.patient_name,
    bloodGroup: row.blood_group,
    hospital: row.hospital,
    city: row.city,
    contact: row.contact,
    urgency: row.urgency,
    status: row.status,
    createdAt: row.created_at,
  };
}

// ---------- Stats ----------

function getStats() {
  const donorCount = db.prepare('SELECT COUNT(*) AS c FROM donors').get().c;
  const activeRequestCount = db
    .prepare(`SELECT COUNT(*) AS c FROM requests WHERE status = 'active'`)
    .get().c;
  return { donorCount, activeRequestCount };
}

module.exports = {
  VALID_BLOOD_GROUPS,
  VALID_URGENCY,
  listDonors,
  createDonor,
  getDonor,
  listRequests,
  createRequest,
  getRequest,
  closeRequest,
  getStats,
};
