/* =========================================================================
   database.js — CAPA DE DATOS
   Conector XAMPP MySQL + IndexedDB + LocalStorage
   ========================================================================= */

/* ----- Scripts listos para XAMPP (se muestran en el modal "XAMPP / MySQL") ----- */
const XAMPP_SQL_SCRIPT = `-- Ejecutar en phpMyAdmin (http://localhost/phpmyadmin)
CREATE DATABASE IF NOT EXISTS jaquemate_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jaquemate_ai;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  color_preferido CHAR(1) DEFAULT 'w',
  dificultad INT DEFAULT 2,
  tono_asistente VARCHAR(20) DEFAULT 'sarcastic',
  estilo_detectado VARCHAR(40) DEFAULT 'Equilibrado',
  partidas_jugadas INT DEFAULT 0,
  victorias INT DEFAULT 0,
  derrotas INT DEFAULT 0,
  buenas_jugadas INT DEFAULT 0,
  imprecisiones INT DEFAULT 0,
  errores INT DEFAULT 0,
  errores_graves INT DEFAULT 0,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS partidas (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  color_jugador CHAR(1) NOT NULL,
  dificultad INT NOT NULL,
  resultado VARCHAR(20) NOT NULL,
  razon_fin VARCHAR(30) DEFAULT NULL,
  duracion_seg INT NOT NULL,
  precision_pct INT NOT NULL,
  estilo_detectado VARCHAR(40),
  fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (username) REFERENCES usuarios(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS movimientos_dataset (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partida_id VARCHAR(64) NOT NULL,
  username VARCHAR(50) NOT NULL,
  numero_jugada INT NOT NULL,
  color CHAR(1) NOT NULL,
  notacion_san VARCHAR(16) NOT NULL,
  clasificacion VARCHAR(25) NOT NULL,
  perdida_centipeones INT DEFAULT 0,
  patron_detectado VARCHAR(40) DEFAULT 'ninguno',
  tiempo_analisis_ms INT DEFAULT 0,
  FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE
);`;

const XAMPP_PHP_SCRIPT = `<?php
// Guardar como: C:\\xampp\\htdocs\\jaquemate_ai\\api.php

// CORS: solo localhost / 127.0.0.1 (y 'null' cuando se abre index.html como archivo local)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (preg_match('#^https?://(localhost|127\\.0\\.0\\.1)(:\\d+)?$#', $origin) || $origin === 'null') {
  header("Access-Control-Allow-Origin: $origin");
  header("Vary: Origin");
}
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

function respond($data, $code = 200) {
  http_response_code($code);
  echo json_encode($data);
  exit;
}

try {
  $pdo = new PDO("mysql:host=localhost;dbname=jaquemate_ai;charset=utf8mb4", "root", "", [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
  ]);
} catch (PDOException $e) {
  respond(["ok" => false, "msg" => "No se pudo conectar a la base de datos"], 500);
}

$action = $_GET['action'] ?? '';
$body = json_decode(file_get_contents("php://input"), true) ?? [];

function validUser($u) { return is_string($u) && preg_match('/^[a-z0-9_]{3,20}$/', $u); }

try {
  if ($action === 'ping') {
    respond(["ok" => true, "db" => "MySQL XAMPP Conectado"]);

  } elseif ($action === 'register') {
    $user = $body['username'] ?? '';
    $pass = $body['password'] ?? '';
    if (!validUser($user) || !is_string($pass) || strlen($pass) < 4) {
      respond(["ok" => false, "msg" => "Datos de registro inválidos"], 400);
    }
    $stmt = $pdo->prepare("INSERT IGNORE INTO usuarios (username, password_hash) VALUES (?, ?)");
    $stmt->execute([$user, password_hash($pass, PASSWORD_DEFAULT)]);
    respond(["ok" => true]);

  } elseif ($action === 'login') {
    $stmt = $pdo->prepare("SELECT username, password_hash, partidas_jugadas, victorias, derrotas FROM usuarios WHERE username = ?");
    $stmt->execute([$body['username'] ?? '']);
    $u = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($u && password_verify($body['password'] ?? '', $u['password_hash'])) {
      unset($u['password_hash']);          // nunca se devuelve el hash
      respond(["ok" => true, "user" => $u]);
    }
    respond(["ok" => false, "msg" => "Credenciales inválidas"], 401);

  } elseif ($action === 'save_game') {
    $g = $body['game'] ?? null;
    if (!$g || !validUser($g['username'] ?? '')) respond(["ok" => false, "msg" => "Partida inválida"], 400);

    $pdo->beginTransaction();
    // Garantiza que el usuario exista (por ejemplo jugador_demo, que solo existía en local)
    $pdo->prepare("INSERT IGNORE INTO usuarios (username, password_hash) VALUES (?, '')")->execute([$g['username']]);

    $stmt = $pdo->prepare("INSERT IGNORE INTO partidas (id, username, color_jugador, dificultad, resultado, razon_fin, duracion_seg, precision_pct, estilo_detectado) VALUES (?,?,?,?,?,?,?,?,?)");
    $stmt->execute([$g['id'], $g['username'], $g['playerColor'], $g['difficulty'], $g['result'], $g['reason'] ?? null, $g['durationSec'], $g['accuracy'], $g['styleDetected'] ?? null]);

    $ms = $pdo->prepare("INSERT INTO movimientos_dataset (partida_id, username, numero_jugada, color, notacion_san, clasificacion, perdida_centipeones, patron_detectado, tiempo_analisis_ms) VALUES (?,?,?,?,?,?,?,?,?)");
    foreach (($body['moves'] ?? []) as $m) {
      $ms->execute([$g['id'], $g['username'], $m['ply'], $m['color'], $m['san'], $m['evalLabel'], $m['cpLoss'] ?? 0, $m['pattern'] ?? 'ninguno', $m['analysisMs'] ?? 0]);
    }

    if (!empty($body['stats'])) {
      $s = $body['stats'];
      $up = $pdo->prepare("UPDATE usuarios SET partidas_jugadas=?, victorias=?, derrotas=?, buenas_jugadas=?, imprecisiones=?, errores=?, errores_graves=?, estilo_detectado=? WHERE username=?");
      $up->execute([$s['gamesPlayed'] ?? 0, $s['wins'] ?? 0, $s['losses'] ?? 0, $s['goodMoves'] ?? 0, $s['inaccuracies'] ?? 0, $s['mistakes'] ?? 0, $s['blunders'] ?? 0, $s['styleMetrics']['playstyle'] ?? 'Equilibrado', $g['username']]);
    }
    $pdo->commit();
    respond(["ok" => true]);

  } else {
    respond(["ok" => false, "msg" => "Acción no válida"], 400);
  }
} catch (PDOException $e) {
  if ($pdo->inTransaction()) $pdo->rollBack();
  respond(["ok" => false, "msg" => "Error en la base de datos"], 500);
}
?>`;

/* ----- Constantes ----- */
const DB_NAME = 'JaqueMateAI_DB_v3';
const BACKUP_KEY = 'jaquemate_ai_backup_v3';
const SESSION_KEY = 'jaquemate_ai_user_v3';
const API_URL_KEY = 'jaquemate_ai_xampp_url';

const DEFAULT_STATS = {
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  goodMoves: 0,
  inaccuracies: 0,
  mistakes: 0,
  blunders: 0,
  totalMovesAnalyzed: 0,
  patterns: {
    undefended: 0,
    centerNeglect: 0,
    earlyQueen: 0,
    kingSafety: 0,
    missedTactics: 0
  },
  styleMetrics: {
    capturesMade: 0,
    checksGiven: 0,
    passiveMoves: 0,
    playstyle: 'Equilibrado'
  },
  genetic: null          // población y mejor genoma del algoritmo genético
};


/* ----- Seguridad: hash SHA-256 con sal (no se guardan contraseñas en texto plano) ----- */
const SHA_PRIMES = (() => { const p = []; for (let n = 2; p.length < 64; n++) if (p.every(q => n % q !== 0)) p.push(n); return p; })();
const SHA_FRAC = x => Math.floor((x - Math.floor(x)) * 4294967296);
const SHA_K = SHA_PRIMES.map(p => SHA_FRAC(Math.cbrt(p)));
const SHA_H0 = SHA_PRIMES.slice(0, 8).map(p => SHA_FRAC(Math.sqrt(p)));

function sha256Hex(message) {
  const bytes = new TextEncoder().encode(message);
  const len = bytes.length;
  const total = (((len + 9 + 63) >> 6) << 6);
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor((len * 8) / 4294967296));
  dv.setUint32(total - 4, (len * 8) >>> 0);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const H = SHA_H0.slice();
  const w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}

function makeSalt() {
  const arr = new Uint8Array(16);
  const cr = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
  if (cr && cr.getRandomValues) cr.getRandomValues(arr);
  else for (let i = 0; i < 16; i++) arr[i] = Math.floor(Math.random() * 256);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

function hashPassword(salt, password) {
  let h = sha256Hex(`${salt}:${password}`);
  for (let i = 0; i < 999; i++) h = sha256Hex(h + salt);     // 1000 iteraciones
  return h;
}

function makeCredential(password) {
  const salt = makeSalt();
  return { salt, passHash: hashPassword(salt, password) };
}

function verifyCredential(user, password) {
  return Boolean(user && user.salt && user.passHash && hashPassword(user.salt, password) === user.passHash);
}

function freshStats() { return JSON.parse(JSON.stringify(DEFAULT_STATS)); }

/* Garantiza que las estadísticas guardadas tengan todos los campos (usuarios antiguos) */
function ensureStatsShape(stats) {
  const base = freshStats();
  Object.keys(base).forEach(k => { if (!(k in stats)) stats[k] = base[k]; });
  Object.keys(base.patterns).forEach(k => { if (typeof stats.patterns[k] !== 'number') stats.patterns[k] = 0; });
  Object.keys(base.styleMetrics).forEach(k => { if (!(k in stats.styleMetrics)) stats.styleMetrics[k] = base.styleMetrics[k]; });
  return stats;
}

/* ----- Clase principal de base de datos ----- */
class HybridDatabase {
  constructor() {
    this.db = null;
    this.xamppConnected = false;
    this.apiUrl = localStorage.getItem(API_URL_KEY) || 'http://localhost/jaquemate_ai/api.php';
    this.failedLogins = {};
    this.store = {
      users: {},
      games: [],
      moves: []
    };
  }

  async init() {
    this.loadLocalBackup();
    try {
      await this.openIndexedDB();
      await this.syncFromIndexedDB();
    } catch (e) {}

    if (!this.store.users['jugador_demo']) {
      this.store.users['jugador_demo'] = {
        username: 'jugador_demo',
        ...makeCredential('123'),
        preferences: { color: 'w', difficulty: 2, tone: 'sarcastic', engine: 'internal' },
        stats: freshStats()
      };
    }
    await this.migrateCredentials();
    this.saveLocalBackup();

    await this.pingXampp();
  }

  /* Convierte contraseñas guardadas en texto plano (versiones anteriores) a hash con sal */
  async migrateCredentials() {
    for (const u of Object.values(this.store.users)) {
      if (u.password !== undefined) {
        Object.assign(u, makeCredential(String(u.password)));
        delete u.password;
        await this.putRecord('users', u);
      }
    }
  }

  async pingXampp() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1400);
      const res = await fetch(`${this.apiUrl}?action=ping`, { signal: controller.signal });
      clearTimeout(timer);
      const data = await res.json();
      this.xamppConnected = Boolean(data && data.ok);
    } catch (e) {
      this.xamppConnected = false;
    }
    const dot = document.getElementById('db-status-dot');
    if (dot) {
      dot.className = this.xamppConnected ? 'db-dot' : 'db-dot offline';
      dot.title = this.xamppConnected
        ? 'Conectado a MySQL XAMPP'
        : 'Modo Local Activo (XAMPP desconectado)';
    }
    return this.xamppConnected;
  }

  openIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject();
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('users')) db.createObjectStore('users', { keyPath: 'username' });
        if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('moves')) db.createObjectStore('moves', { keyPath: 'moveId' });
      };
      req.onsuccess = (e) => { this.db = e.target.result; resolve(); };
      req.onerror = () => reject();
    });
  }

  readAllStore(name) {
    return new Promise((resolve) => {
      if (!this.db) return resolve([]);
      try {
        const tx = this.db.transaction(name, 'readonly');
        const req = tx.objectStore(name).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }

  putRecord(name, rec) {
    return new Promise((resolve) => {
      if (!this.db) return resolve();
      try {
        const tx = this.db.transaction(name, 'readwrite');
        tx.objectStore(name).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) { resolve(); }
    });
  }

  async syncFromIndexedDB() {
    const users = await this.readAllStore('users');
    const games = await this.readAllStore('games');
    const moves = await this.readAllStore('moves');
    users.forEach(u => { this.store.users[u.username] = u; });
    if (games.length) this.store.games = games;
    if (moves.length) this.store.moves = moves;
    this.saveLocalBackup();
  }

  loadLocalBackup() {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.users) this.store = parsed;
      }
    } catch (e) {}
  }

  saveLocalBackup() {
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify(this.store)); } catch (e) {}
  }

  listUsernames() {
    return Object.keys(this.store.users);
  }

  async registerUser(username, password) {
    const clean = username.trim().toLowerCase();
    const pass = password.trim();
    if (!/^[a-z0-9_]{3,20}$/.test(clean)) return { ok: false, msg: 'Usuario inválido: 3 a 20 caracteres (letras, números o _).' };
    if (pass.length < 4) return { ok: false, msg: 'La contraseña debe tener al menos 4 caracteres.' };
    if (this.store.users[clean]) return { ok: false, msg: 'El usuario ya existe.' };

    const userObj = {
      username: clean,
      ...makeCredential(pass),
      preferences: { color: 'w', difficulty: 2, tone: 'sarcastic', engine: 'internal' },
      stats: freshStats()
    };
    this.store.users[clean] = userObj;
    await this.putRecord('users', userObj);
    this.saveLocalBackup();

    if (this.xamppConnected) {
      fetch(`${this.apiUrl}?action=register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: clean, password: pass })
      }).catch(() => {});
    }
    return { ok: true, username: clean };
  }

  async loginUser(username, password) {
    const clean = username.trim().toLowerCase();
    const now = Date.now();
    const f = this.failedLogins[clean] || { count: 0, until: 0 };
    if (now < f.until) {
      return { ok: false, msg: `Demasiados intentos fallidos. Espera ${Math.ceil((f.until - now) / 1000)} s.` };
    }
    const user = this.store.users[clean];
    if (!user || !verifyCredential(user, password.trim())) {
      f.count++;
      if (f.count >= 5) { f.until = now + 30000; f.count = 0; }
      this.failedLogins[clean] = f;
      return { ok: false, msg: 'Usuario o contraseña incorrectos.' };
    }
    delete this.failedLogins[clean];
    return { ok: true, username: clean };
  }

  getUser(username) {
    if (!this.store.users[username]) {
      this.store.users[username] = {
        username,
        preferences: { color: 'w', difficulty: 2, tone: 'sarcastic', engine: 'internal' },
        stats: freshStats()
      };
    }
    return this.store.users[username];
  }

  getStats(username) {
    const u = this.getUser(username);
    if (!u.stats) u.stats = freshStats();
    return ensureStatsShape(u.stats);
  }

  async saveStats(username, stats) {
    const u = this.getUser(username);
    u.stats = stats;
    await this.putRecord('users', u);
    this.saveLocalBackup();
  }

  getPreferences(username) {
    return this.getUser(username).preferences || { color: 'w', difficulty: 2, tone: 'sarcastic' };
  }

  async savePreferences(username, prefs) {
    const u = this.getUser(username);
    u.preferences = { ...u.preferences, ...prefs };
    await this.putRecord('users', u);
    this.saveLocalBackup();
  }

  async saveCompletedGame(gameRecord, moveRecords, stats = null) {
    this.store.games.unshift(gameRecord);
    await this.putRecord('games', gameRecord);
    for (const m of moveRecords) {
      this.store.moves.push(m);
      await this.putRecord('moves', m);
    }
    this.saveLocalBackup();

    if (this.xamppConnected) {
      fetch(`${this.apiUrl}?action=save_game`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: gameRecord, moves: moveRecords, stats })
      }).catch(() => {});
    }
  }

  getGamesByUser(username) {
    return this.store.games
      .filter(g => g.username === username)
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  getMovesByGame(gameId) {
    return this.store.moves
      .filter(m => m.gameId === gameId)
      .sort((a, b) => a.ply - b.ply);
  }

  async clearUserHistory(username) {
    const ids = new Set(this.getGamesByUser(username).map(g => g.id));
    this.store.games = this.store.games.filter(g => g.username !== username);
    this.store.moves = this.store.moves.filter(m => !ids.has(m.gameId));
    const u = this.getUser(username);
    u.stats = freshStats();
    await this.putRecord('users', u);
    this.saveLocalBackup();
  }
}

/* ----- Instancia global y sesión actual ----- */
const dbClient = new HybridDatabase();
let currentUser = localStorage.getItem(SESSION_KEY) || 'jugador_demo';
