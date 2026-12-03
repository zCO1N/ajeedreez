/* =========================================================================
   tests.js — PRUEBAS DEL SISTEMA (funcionales, IA, personalidad, seguridad)
   Se ejecutan desde tests.html. Mide: precisión de clasificación (meta del
   Word) y tiempo de análisis (<= 5 s).
   ========================================================================= */

const GOAL_CLASSIFICATION_ACCURACY = 70;   // el Word pide >= 50 %; aquí se exige 70 %

function perft(engine, depth) {
  if (depth === 0) return 1;
  const moves = engine.getLegalMoves(engine.turn);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) {
    const s = engine.cloneState();
    engine.applyRawMove(m);
    n += perft(engine, depth - 1);
    engine.restoreState(s);
  }
  return n;
}

const E = (fen) => new ChessEngine().fromFEN(fen);
const uciList = (eng) => eng.getLegalMoves(eng.turn).map(m => eng.moveToUCI(m));
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/* Casos para medir la precisión del clasificador (jugada del usuario -> categoría esperada) */
const CLASSIFICATION_CASES = [
  { id: 'C1',  desc: 'Apertura e4',                          fen: START_FEN, uci: 'e2e4', expected: ['good'] },
  { id: 'C2',  desc: 'Apertura d4',                          fen: START_FEN, uci: 'd2d4', expected: ['good'] },
  { id: 'C3',  desc: 'Capturar dama sin defensa',            fen: '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', uci: 'd1d5', expected: ['good'] },
  { id: 'C4',  desc: 'Ignorar dama y dejar torre atacada',   fen: '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', uci: 'd1d2', expected: ['blunder'] },
  { id: 'C5',  desc: 'Regalar la dama a un peón',            fen: '4k3/8/2p5/8/8/8/8/3QK3 w - - 0 1', uci: 'd1d5', expected: ['blunder'] },
  { id: 'C6',  desc: 'Jugada pasiva a3 en apertura',         fen: START_FEN, uci: 'a2a3', expected: ['inaccuracy', 'mistake'] },
  { id: 'C7',  desc: 'Capturar caballo libre',               fen: '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', uci: 'e4d5', expected: ['good'] },
  { id: 'C8',  desc: 'Ignorar caballo libre',                fen: '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', uci: 'e4e5', expected: ['mistake', 'blunder'] },
  { id: 'C9',  desc: 'Mate en 1 con negras',                 fen: 'r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', uci: 'a8a1', expected: ['good'] },
  { id: 'C10', desc: 'Perder el mate en 1 con negras',       fen: 'r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1', uci: 'a8a7', expected: ['blunder'] },
  { id: 'C11', desc: 'Coronar a dama',                       fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1', uci: 'a7a8q', expected: ['good'] }
];

function runClassificationCase(c) {
  const eng = E(c.fen);
  const move = eng.findMoveByUCI(c.uci);
  if (!move) return { ok: false, got: 'jugada ilegal', ms: 0 };
  const stats = freshStats();
  const weights = computeAdaptedWeights(stats, 2);
  const t0 = performance.now();
  const r = analyzeMoveInternal(eng, move, weights, ANALYSIS_DEPTH);
  const ms = Math.round(performance.now() - t0);
  const { category } = classifyLoss(r.loss);
  return { ok: c.expected.includes(category), got: `${category} (pérdida ${Math.round(r.loss)})`, ms };
}

const TESTS = [
  /* ---------------- FUNCIONALES: reglas del ajedrez ---------------- */
  { group: 'Funcionales (reglas)', name: 'Posición inicial: 20 / 400 / 8902 jugadas (perft 1-3)', run() {
    const e = E(START_FEN);
    const r = [perft(e, 1), perft(e, 2), perft(e, 3)];
    return { pass: r[0] === 20 && r[1] === 400 && r[2] === 8902, detail: r.join(' / ') };
  } },
  { group: 'Funcionales (reglas)', name: 'Posición compleja (Kiwipete): 48 / 2039 jugadas', run() {
    const e = E('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    const r = [perft(e, 1), perft(e, 2)];
    return { pass: r[0] === 48 && r[1] === 2039, detail: r.join(' / ') };
  } },
  { group: 'Funcionales (reglas)', name: 'Jugada ilegal rechazada (e2e5) y legal aceptada (e2e4)', run() {
    const l = uciList(E(START_FEN));
    return { pass: !l.includes('e2e5') && l.includes('e2e4'), detail: '' };
  } },
  { group: 'Funcionales (reglas)', name: 'El rey no puede moverse a casillas atacadas', run() {
    const l = uciList(E('4k3/8/8/8/8/8/r7/4K3 w - - 0 1'));
    return { pass: l.length === 2 && l.includes('e1d1') && l.includes('e1f1'), detail: l.join(',') };
  } },
  { group: 'Funcionales (reglas)', name: 'Pieza clavada no puede moverse', run() {
    const l = uciList(E('4r1k1/8/8/8/8/8/4B3/4K3 w - - 0 1')).filter(u => u.startsWith('e2'));
    return { pass: l.length === 0, detail: `${l.length} jugadas del alfil clavado` };
  } },
  { group: 'Funcionales (reglas)', name: 'Detección de jaque', run() {
    const e = E('rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2');
    return { pass: e.isInCheck('b') && !e.isInCheck('w'), detail: '' };
  } },
  { group: 'Funcionales (reglas)', name: 'Jaque mate (mate del loco)', run() {
    const o = E('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').getGameOverState();
    return { pass: !!o && o.type === 'checkmate' && o.winner === 'b', detail: o ? o.type : 'ninguno' };
  } },
  { group: 'Funcionales (reglas)', name: 'Tablas por rey ahogado', run() {
    const o = E('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').getGameOverState();
    return { pass: !!o && o.type === 'stalemate', detail: o ? o.type : 'ninguno' };
  } },
  { group: 'Funcionales (reglas)', name: 'Enroque corto y largo permitidos', run() {
    const l = uciList(E('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'));
    return { pass: l.includes('e1g1') && l.includes('e1c1'), detail: '' };
  } },
  { group: 'Funcionales (reglas)', name: 'Enroque prohibido pasando por casilla atacada', run() {
    const l = uciList(E('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1'));
    return { pass: !l.includes('e1g1') && l.includes('e1c1'), detail: '' };
  } },
  { group: 'Funcionales (reglas)', name: 'Captura al paso', run() {
    const e = E('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    const m = e.findMoveByUCI('e5d6');
    return { pass: !!m && m.enPassant === true, detail: '' };
  } },
  { group: 'Funcionales (reglas)', name: 'Promoción de peón (4 opciones)', run() {
    const l = uciList(E('8/P6k/8/8/8/8/8/K7 w - - 0 1')).filter(u => u.startsWith('a7a8'));
    return { pass: l.length === 4, detail: l.join(',') };
  } },
  { group: 'Funcionales (reglas)', name: 'Capturar una torre elimina el derecho de enroque', run() {
    const e = E('4k3/8/8/8/8/8/6b1/4K2R b K - 0 1');
    e.applyRawMove(e.findMoveByUCI('g2h1'));
    return { pass: e.castling.wK === false, detail: '' };
  } },
  { group: 'Funcionales (reglas)', name: 'Tablas por material insuficiente (R+A vs R)', run() {
    const o = E('8/8/8/4k3/8/8/8/4KB2 w - - 0 1').getGameOverState();
    return { pass: !!o && o.type === 'insufficient', detail: o ? o.type : 'ninguno' };
  } },
  { group: 'Funcionales (reglas)', name: 'Tablas por regla de 50 movimientos', run() {
    const o = E('4k3/8/8/8/8/8/4P3/4K3 w - - 100 80').getGameOverState();
    return { pass: !!o && o.type === 'fifty', detail: o ? o.type : 'ninguno' };
  } },
  { group: 'Funcionales (reglas)', name: 'Tablas por triple repetición', run() {
    const e = E(START_FEN);
    ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'].forEach(u => e.executeMove(e.findMoveByUCI(u)));
    const o = e.getGameOverState();
    return { pass: !!o && o.type === 'repetition', detail: o ? o.type : 'ninguno' };
  } },
  { group: 'Funcionales (reglas)', name: 'FEN: exportar e importar la misma posición', run() {
    const e = E(START_FEN);
    e.executeMove(e.findMoveByUCI('e2e4'));
    const f = e.toFEN();
    return { pass: E(f).toFEN() === f, detail: f };
  } },

  /* ---------------- IA: análisis, clasificación, patrones, consejos ---------------- */
  { group: 'IA y análisis', name: 'Suite táctica: la IA (nivel Adaptativo) encuentra la mejor jugada', run() {
    const w = computeAdaptedWeights(freshStats(), 2);
    const fails = [];
    let hits = 0;
    for (const t of TACTICAL_TESTS) {
      const e = E(t.fen);
      const r = minimax(e, 2, -Infinity, Infinity, e.turn === 'w', w);
      const uci = r.move ? e.moveToUCI(r.move) : '-';
      if (t.best.includes(uci)) hits++; else fails.push(`${t.id}:${uci}`);
    }
    const pct = Math.round(hits / TACTICAL_TESTS.length * 100);
    return { pass: pct >= GOAL_CLASSIFICATION_ACCURACY, detail: `${hits}/${TACTICAL_TESTS.length} (${pct} %)${fails.length ? ' fallos: ' + fails.join(' ') : ''}` };
  } },
  { group: 'IA y análisis', name: 'Precisión del clasificador (bueno/imprecisión/error/grave)', run() {
    let ok = 0;
    const bad = [];
    CLASSIFICATION_CASES.forEach(c => { const r = runClassificationCase(c); if (r.ok) ok++; else bad.push(`${c.id}: ${r.got}`); });
    const pct = Math.round(ok / CLASSIFICATION_CASES.length * 100);
    window.__classAccuracy = pct;
    return { pass: pct >= GOAL_CLASSIFICATION_ACCURACY, detail: `${ok}/${CLASSIFICATION_CASES.length} (${pct} %)${bad.length ? ' | ' + bad.join(' ; ') : ''}` };
  } },
  { group: 'IA y análisis', name: 'Tiempo de análisis por jugada <= 5 s', run() {
    let max = 0;
    CLASSIFICATION_CASES.forEach(c => { max = Math.max(max, runClassificationCase(c).ms); });
    const startMs = (() => { const e = E(START_FEN); const t = performance.now(); analyzeMoveInternal(e, e.findMoveByUCI('e2e4'), computeAdaptedWeights(freshStats(), 2)); return Math.round(performance.now() - t); })();
    max = Math.max(max, startMs);
    window.__maxAnalysisMs = max;
    return { pass: max <= MAX_ANALYSIS_MS, detail: `máximo ${max} ms (posición inicial: ${startMs} ms)` };
  } },
  { group: 'IA y análisis', name: 'Actualización de estadísticas tras clasificar jugadas', run() {
    const s = freshStats();
    const mv = { captured: { t: 'P' } };
    recordMoveInStats(s, 'good', mv, { givesCheck: false });
    recordMoveInStats(s, 'blunder', { captured: null }, { givesCheck: true });
    recordMoveInStats(s, 'inaccuracy', { captured: null }, { givesCheck: false });
    const ok = s.goodMoves === 1 && s.blunders === 1 && s.inaccuracies === 1 && s.totalMovesAnalyzed === 3 &&
      s.styleMetrics.capturesMade === 1 && s.styleMetrics.checksGiven === 1 && s.styleMetrics.passiveMoves === 1;
    return { pass: ok, detail: '' };
  } },
  { group: 'IA y análisis', name: 'Detección: pieza sin defender', run() {
    const e = E('4k3/8/2p5/1B6/8/8/8/4K3 b - - 0 1');
    const s = freshStats();
    const d = detectPatterns({ engine: e, color: 'w', record: { pieceType: 'B', ply: 9 }, analysis: null, stats: s, flags: { king: false, center: false } });
    const u = d.find(x => x.key === 'undefended');
    return { pass: !!u && u.piece === 'B' && u.square === 'b5' && s.patterns.undefended === 1, detail: u ? `${u.piece} en ${u.square}` : 'no detectado' };
  } },
  { group: 'IA y análisis', name: 'Detección: dama prematura', run() {
    const e = E('rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2');
    const s = freshStats();
    const d = detectPatterns({ engine: e, color: 'w', record: { pieceType: 'Q', ply: 3 }, analysis: null, stats: s, flags: { king: false, center: false } });
    return { pass: d.some(x => x.key === 'earlyQueen') && s.patterns.earlyQueen === 1, detail: '' };
  } },
  { group: 'IA y análisis', name: 'Detección: rey sin enrocar (una sola vez por partida)', run() {
    const e = E(START_FEN);
    const s = freshStats();
    const flags = { king: false, center: false };
    const a = detectPatterns({ engine: e, color: 'w', record: { pieceType: 'P', ply: 21 }, analysis: null, stats: s, flags });
    const b = detectPatterns({ engine: e, color: 'w', record: { pieceType: 'P', ply: 23 }, analysis: null, stats: s, flags });
    return { pass: a.some(x => x.key === 'kingSafety') && !b.some(x => x.key === 'kingSafety') && s.patterns.kingSafety === 1, detail: '' };
  } },
  { group: 'IA y análisis', name: 'Detección: centro descuidado', run() {
    const e = E('rnbqkbnr/pppppppp/8/8/8/P1P2P1P/1P1PP1P1/RNBQKBNR b KQkq - 0 1');
    const s = freshStats();
    const d = detectPatterns({ engine: e, color: 'w', record: { pieceType: 'P', ply: 13 }, analysis: null, stats: s, flags: { king: true, center: false } });
    return { pass: d.some(x => x.key === 'centerNeglect'), detail: '' };
  } },
  { group: 'IA y análisis', name: 'Detección: táctica perdida (captura ganadora ignorada)', run() {
    const e = E('4k3/8/8/3n4/8/4P3/8/4K3 b - - 0 1');
    const s = freshStats();
    const analysis = { bestMove: { captured: { t: 'N' } }, loss: 330 };
    const d = detectPatterns({ engine: e, color: 'w', record: { pieceType: 'P', ply: 5 }, analysis, stats: s, flags: { king: true, center: true } });
    return { pass: d.some(x => x.key === 'missedTactics') && s.patterns.missedTactics === 1, detail: '' };
  } },
  { group: 'IA y análisis', name: 'Consejos personalizados cambian según los errores del usuario', run() {
    const mk = (patterns) => { const s = freshStats(); s.gamesPlayed = 3; s.totalMovesAnalyzed = 40; Object.assign(s.patterns, patterns); return s; };
    const a = buildAdvice({ category: 'mistake', bestSAN: 'Cf3', detections: [], stats: mk({ undefended: 5 }) });
    const b = buildAdvice({ category: 'mistake', bestSAN: 'Cf3', detections: [], stats: mk({ earlyQueen: 4 }) });
    return { pass: a.personalized && b.personalized && a.tip === PATTERN_TIPS.undefended && b.tip === PATTERN_TIPS.earlyQueen && a.tip !== b.tip, detail: '' };
  } },
  { group: 'IA y análisis', name: 'Pocas partidas: se ofrecen consejos generales', run() {
    const s = freshStats();
    const a = buildAdvice({ category: 'blunder', bestSAN: 'Dxd5', detections: [], stats: s });
    return { pass: a.personalized === false && a.tip.length > 0 && a.explanation.includes('Dxd5'), detail: a.tip };
  } },
  { group: 'IA y análisis', name: 'Jugada buena: sin explicación ni consejo', run() {
    const a = buildAdvice({ category: 'good', bestSAN: 'e4', detections: [], stats: freshStats() });
    return { pass: a.explanation === '' && a.tip === '', detail: '' };
  } },
  { group: 'IA y análisis', name: 'El estilo del jugador cambia los pesos de la IA', run() {
    const s1 = freshStats();
    const s2 = freshStats(); s2.patterns.undefended = 5;
    const w1 = computeAdaptedWeights(s1, 2), w2 = computeAdaptedWeights(s2, 2);
    return { pass: w2.undefendedPenalty > w1.undefendedPenalty, detail: `${w1.undefendedPenalty} -> ${w2.undefendedPenalty}` };
  } },
  { group: 'IA y análisis', name: 'Algoritmo genético: evoluciona y mejora/mantiene la aptitud', async run() {
    const s = freshStats();
    s.patterns.undefended = 4;
    const gen = await evolveGenetic(s, { generations: 3, popSize: 6 });
    const okShape = gen.generation === 3 && gen.history.length === 3 && gen.population.length === 6 && gen.best.fitness >= 0 && gen.best.fitness <= 1;
    const nonDecreasing = gen.history[2] >= gen.history[0] - 1e-9;      // el elitismo evita retroceder
    const w3 = computeAdaptedWeights(s, 3);
    const usesBest = w3.undefendedPenalty === gen.best.genes.undefendedPenalty;
    return { pass: okShape && nonDecreasing && usesBest, detail: `aptitud ${gen.history.join(' → ')}` };
  } },
  { group: 'IA y análisis', name: 'Si el motor falla, el servicio lo reporta (la partida sigue sin consejos)', async run() {
    const svc = new AnalysisService();
    let threw = false;
    try { await svc.analyzeMove({ turn: 'w', cloneState() { throw new Error('boom'); } }, {}, {}); } catch (e) { threw = true; }
    return { pass: threw, detail: 'la app captura el error, avisa y desactiva el análisis' };
  } },

  /* ---------------- PERSONALIDAD ---------------- */
  { group: 'Personalidad', name: 'Sarcástico: comentario de error pertenece al grupo de errores', run() {
    const p = pickNonRepeatingPhrase('sarcastic', 'mistake');
    return { pass: PHRASE_POOLS.sarcastic.mistake.includes(p), detail: p };
  } },
  { group: 'Personalidad', name: 'Amigable: elogio en buena jugada', run() {
    const p = pickNonRepeatingPhrase('friendly', 'good');
    return { pass: PHRASE_POOLS.friendly.good.includes(p), detail: p };
  } },
  { group: 'Personalidad', name: 'Silenciado: no genera comentarios', run() {
    return { pass: pickNonRepeatingPhrase('off', 'blunder') === '', detail: '' };
  } },
  { group: 'Personalidad', name: 'Frases sin repetición hasta agotar el repertorio', run() {
    const n = PHRASE_POOLS.sarcastic.good.length;
    const seen = new Set();
    for (let i = 0; i < n; i++) seen.add(pickNonRepeatingPhrase('sarcastic', 'good'));
    return { pass: seen.size === n, detail: `${seen.size}/${n} distintas` };
  } },

  /* ---------------- SEGURIDAD ---------------- */
  { group: 'Seguridad', name: 'SHA-256: vector de prueba estándar ("abc")', run() {
    const h = sha256Hex('abc');
    return { pass: h === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', detail: h.slice(0, 16) + '…' };
  } },
  { group: 'Seguridad', name: 'Contraseña con hash y sal; verificación correcta e incorrecta', run() {
    const c = makeCredential('secreto');
    const c2 = makeCredential('secreto');
    const ok = c.passHash !== 'secreto' && c.salt !== c2.salt && c.passHash !== c2.passHash &&
      verifyCredential(c, 'secreto') && !verifyCredential(c, 'otra');
    return { pass: ok, detail: '' };
  } },
  { group: 'Seguridad', name: 'Registro: no se guarda la contraseña en texto plano', async run() {
    const db = new HybridDatabase();
    db.store = { users: {}, games: [], moves: [] };
    db.saveLocalBackup = () => {};
    const r = await db.registerUser('usuario_prueba', 'clave1234');
    const u = db.store.users['usuario_prueba'];
    const noPlain = u && u.password === undefined && !JSON.stringify(u).includes('clave1234');
    const login = await db.loginUser('usuario_prueba', 'clave1234');
    const bad = await db.loginUser('usuario_prueba', 'incorrecta');
    return { pass: r.ok && noPlain && login.ok && !bad.ok, detail: '' };
  } },
  { group: 'Seguridad', name: 'Validación de usuario y bloqueo tras 5 intentos fallidos', async run() {
    const db = new HybridDatabase();
    db.store = { users: {}, games: [], moves: [] };
    db.saveLocalBackup = () => {};
    const inv = await db.registerUser('<b>x</b>', 'clave1234');
    await db.registerUser('victima', 'clave1234');
    for (let i = 0; i < 5; i++) await db.loginUser('victima', 'mal');
    const locked = await db.loginUser('victima', 'clave1234');
    return { pass: !inv.ok && !locked.ok && /Espera/.test(locked.msg), detail: locked.msg };
  } }
];

async function runAllTests(onResult) {
  const results = [];
  for (const t of TESTS) {
    let res;
    const t0 = performance.now();
    try { res = await t.run(); } catch (e) { res = { pass: false, detail: 'Excepción: ' + e.message }; }
    const r = { group: t.group, name: t.name, pass: res.pass, detail: res.detail || '', ms: Math.round(performance.now() - t0) };
    results.push(r);
    if (onResult) onResult(r);
    await new Promise(x => setTimeout(x, 0));
  }
  return results;
}

/* ----- Interfaz de tests.html ----- */
if (typeof document !== 'undefined' && document.getElementById('test-results')) {
  const tbody = document.getElementById('test-results');
  const summary = document.getElementById('summary');
  const btn = document.getElementById('btn-run');

  const render = (r, idx) => {
    let html = '';
    if (idx === 0 || TESTS[idx - 1].group !== r.group) html += `<tr class="grp"><td colspan="4">${r.group}</td></tr>`;
    html += `<tr class="${r.pass ? 'ok' : 'fail'}"><td><span class="badge">${r.pass ? 'PASS' : 'FAIL'}</span></td>
      <td>${escapeHtml(r.name)}</td><td class="det">${escapeHtml(r.detail)}</td><td class="ms">${r.ms} ms</td></tr>`;
    tbody.insertAdjacentHTML('beforeend', html);
  };

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    tbody.innerHTML = '';
    summary.textContent = 'Ejecutando pruebas...';
    let idx = 0;
    const results = await runAllTests(r => render(r, idx++));
    const passed = results.filter(r => r.pass).length;
    const byGroup = {};
    results.forEach(r => { byGroup[r.group] = byGroup[r.group] || { p: 0, t: 0 }; byGroup[r.group].t++; if (r.pass) byGroup[r.group].p++; });
    summary.innerHTML = `<strong>${passed} / ${results.length} pruebas superadas (${Math.round(passed / results.length * 100)} %)</strong><br>` +
      Object.entries(byGroup).map(([g, v]) => `${g}: ${v.p}/${v.t}`).join(' · ') +
      `<br>Precisión del clasificador: <strong>${window.__classAccuracy ?? '-'} %</strong> (meta del Word: ≥ 50 %; meta propia: ≥ ${GOAL_CLASSIFICATION_ACCURACY} %)` +
      `<br>Tiempo máximo de análisis: <strong>${window.__maxAnalysisMs ?? '-'} ms</strong> (meta: ≤ ${MAX_ANALYSIS_MS} ms)`;
    btn.disabled = false;
  });
  btn.click();
}
