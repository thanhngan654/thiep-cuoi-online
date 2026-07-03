const fs = require('fs');
const path = require('path');

const STORAGE_DIR = process.env.STORAGE_DIR || path.join(__dirname, '..');
const DB_PATH = path.join(STORAGE_DIR, 'data', 'db.json');

function ensureDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify({ invitations: {} }, null, 2));
  }
}

function readDB() {
  ensureDB();
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

function writeDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function getInvitation(id) {
  const db = readDB();
  return db.invitations[id] || null;
}

function saveInvitation(id, data) {
  const db = readDB();
  db.invitations[id] = data;
  writeDB(db);
  return data;
}

function deleteInvitation(id) {
  const db = readDB();
  delete db.invitations[id];
  writeDB(db);
}

module.exports = { getInvitation, saveInvitation, deleteInvitation, readDB, writeDB };
