/* =========================================================================
   aiGenetic.js — CAPA DE INTELIGENCIA ARTIFICIAL
   1. Evaluación y minimax (motor interno)
   2. Análisis de jugadas: compara la jugada del usuario con la mejor
      alternativa (motor interno o Stockfish opcional)
   3. Algoritmo genético real (población, aptitud, selección, cruce, mutación)
   4. Frases del asistente (personalidad) sin repetición
   ========================================================================= */

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

/* Parámetros del análisis */
const ANALYSIS_DEPTH = 2;                 // profundidad del análisis de jugadas
const MAX_ANALYSIS_MS = 5000;             // meta del Word: análisis básico <= 5 s
const LOSS_THRESHOLDS = { inaccuracy: 60, mistake: 150, blunder: 300 };  // en centipeones

const PST = {
  P: [[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
  N: [[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
  B: [[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,10,10,5,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
  R: [[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
  Q: [[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
  K: [[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]
};

function detectPlayerStyle(stats) {
  const m = stats.styleMetrics || { capturesMade: 0, checksGiven: 0, passiveMoves: 0 };
  const p = stats.patterns || {};
  const total = Math.max(1, stats.totalMovesAnalyzed || 1);
  const aggressionRate = (m.capturesMade + m.checksGiven) / total;

  if (p.earlyQueen >= 2 || aggressionRate > 0.34) {
    return { code: 'aggressive', label: 'Ofensivo / Arriesgado', desc: 'Alta tasa de capturas y jaques. La IA refuerza seguridad del rey.' };
  }
  if (p.kingSafety >= 2 || p.undefended >= 3) {
    return { code: 'tactical_vuln', label: 'En Desarrollo Táctico', desc: 'Frecuentes piezas sin defensa. La IA presiona piezas sueltas.' };
  }
  if (m.passiveMoves / total > 0.78 && total >= 12) {
    return { code: 'positional', label: 'Posicional / Cauteloso', desc: 'Juego lento y sólido. La IA prioriza dominio central.' };
  }
  return { code: 'balanced', label: 'Equilibrado', desc: 'Balance entre desarrollo, centro y táctica.' };
}

/* ----- Pesos de evaluación según nivel ----- */
function computeAdaptedWeights(stats, difficulty) {
  // Nivel 1 (Principiante): pesos neutros, sin adaptación
  if (difficulty <= 1) {
    return { material: 1.0, position: 1.0, kingSafety: 1.0, centerControl: 1.0, undefendedPenalty: 1.0 };
  }
  // Nivel 3 (Avanzado): usa el mejor genoma evolucionado por el algoritmo genético
  if (difficulty >= 3 && stats.genetic && stats.genetic.best) {
    return genomeToWeights(stats.genetic.best.genes);
  }
  // Nivel 2 (Adaptativo): reglas según el estilo detectado
  const style = detectPlayerStyle(stats);
  const weights = {
    material: 1.0,
    position: difficulty >= 3 ? 1.25 : 1.0,
    kingSafety: 1.15,
    centerControl: 1.1,
    undefendedPenalty: 1.15
  };
  if (style.code === 'aggressive') { weights.kingSafety = 1.45; weights.undefendedPenalty = 1.35; }
  else if (style.code === 'tactical_vuln') { weights.undefendedPenalty = 1.55; weights.material = 1.12; }
  else if (style.code === 'positional') { weights.centerControl = 1.45; weights.position = 1.35; }
  return weights;
}

function evaluatePosition(engine, weights) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = engine.board[r][c];
      if (!p) continue;
      const sign = p.c === 'w' ? 1 : -1;
      const pstRow = p.c === 'w' ? r : (7 - r);
      score += sign * PIECE_VALUES[p.t] * weights.material;
      score += sign * PST[p.t][pstRow][c] * weights.position;
      if ((r === 3 || r === 4) && (c === 3 || c === 4)) score += sign * 22 * weights.centerControl;
      if (p.t !== 'K') {
        const opp = p.c === 'w' ? 'b' : 'w';
        if (engine.isSquareAttacked(r, c, opp) && !engine.isSquareAttacked(r, c, p.c)) {
          score -= sign * 45 * weights.undefendedPenalty;
        }
      }
    }
  }
  const wK = engine.findKing('w');
  if (wK && wK.r === 7 && (wK.c === 6 || wK.c === 2)) score += 35 * weights.kingSafety;
  const bK = engine.findKing('b');
  if (bK && bK.r === 0 && (bK.c === 6 || bK.c === 2)) score -= 35 * weights.kingSafety;
  return score;
}

/* Minimax con poda alfa-beta. En las hojas solo se generan jugadas legales
   si el bando está en jaque (para detectar el mate), lo que lo hace mucho más rápido. */
function minimax(engine, depth, alpha, beta, maximizingWhite, weights) {
  if (depth === 0) {
    if (engine.isInCheck(engine.turn) && engine.getLegalMoves(engine.turn).length === 0) {
      return { score: engine.turn === 'b' ? 99999 : -99999, move: null };
    }
    return { score: evaluatePosition(engine, weights), move: null };
  }

  const moves = engine.getLegalMoves(engine.turn);
  if (moves.length === 0) {
    if (engine.isInCheck(engine.turn)) {
      return { score: engine.turn === 'b' ? (99999 + depth) : (-99999 - depth), move: null };
    }
    return { score: 0, move: null };
  }
  moves.sort((a, b) => (b.captured ? PIECE_VALUES[b.captured.t] : 0) - (a.captured ? PIECE_VALUES[a.captured.t] : 0));

  let bestMove = moves[0];
  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const m of moves) {
      const snap = engine.cloneState();
      engine.applyRawMove(m);
      const res = minimax(engine, depth - 1, alpha, beta, false, weights);
      engine.restoreState(snap);
      if (res.score > maxEval) { maxEval = res.score; bestMove = m; }
      alpha = Math.max(alpha, res.score);
      if (beta <= alpha) break;
    }
    return { score: maxEval, move: bestMove };
  } else {
    let minEval = Infinity;
    for (const m of moves) {
      const snap = engine.cloneState();
      engine.applyRawMove(m);
      const res = minimax(engine, depth - 1, alpha, beta, true, weights);
      engine.restoreState(snap);
      if (res.score < minEval) { minEval = res.score; bestMove = m; }
      beta = Math.min(beta, res.score);
      if (beta <= alpha) break;
    }
    return { score: minEval, move: bestMove };
  }
}

/* =========================================================================
   ANÁLISIS DE JUGADAS: jugada del usuario vs. mejor alternativa
   ========================================================================= */
function classifyLoss(loss) {
  if (loss >= LOSS_THRESHOLDS.blunder) return { category: 'blunder', badge: 'Error grave' };
  if (loss >= LOSS_THRESHOLDS.mistake) return { category: 'mistake', badge: 'Error' };
  if (loss >= LOSS_THRESHOLDS.inaccuracy) return { category: 'inaccuracy', badge: 'Imprecisión' };
  return { category: 'good', badge: 'Buena jugada' };
}

/* Debe llamarse ANTES de ejecutar la jugada (el engine está en la posición previa). */
function analyzeMoveInternal(engine, move, weights, depth = ANALYSIS_DEPTH) {
  const maxW = engine.turn === 'w';
  const best = minimax(engine, depth, -Infinity, Infinity, maxW, weights);
  const snap = engine.cloneState();
  engine.applyRawMove(move);
  const played = minimax(engine, depth - 1, -Infinity, Infinity, !maxW, weights);
  engine.restoreState(snap);
  const rawLoss = maxW ? best.score - played.score : played.score - best.score;
  return { bestMove: best.move, bestScore: best.score, playedScore: played.score, loss: Math.max(0, Math.min(2000, rawLoss)) };
}

/* ----- Cliente opcional de Stockfish (Web Worker, protocolo UCI) -----
   Requiere colocar un build de Stockfish.js en js/stockfish.js y abrir el
   proyecto desde un servidor (XAMPP), porque los Workers no funcionan con file://  */
class StockfishClient {
  constructor(path = 'js/stockfish.js') {
    this.path = path;
    this.worker = null;
    this.ready = false;
    this.listeners = [];
  }

  _send(cmd) { this.worker.postMessage(cmd); }

  _waitFor(pred, timeout, errMsg) {
    return new Promise((resolve, reject) => {
      const handler = (line) => {
        if (pred(line)) {
          clearTimeout(timer);
          this.listeners = this.listeners.filter(f => f !== handler);
          resolve(line);
        }
      };
      const timer = setTimeout(() => {
        this.listeners = this.listeners.filter(f => f !== handler);
        reject(new Error(errMsg));
      }, timeout);
      this.listeners.push(handler);
    });
  }

  async init() {
    if (typeof Worker === 'undefined') throw new Error('Este navegador no soporta Web Workers');
    this.worker = new Worker(this.path);
    this.worker.onmessage = (e) => {
      const data = typeof e.data === 'string' ? e.data : (e.data && e.data.data) || '';
      String(data).split('\n').forEach(l => { if (l.trim()) this.listeners.slice().forEach(fn => fn(l.trim())); });
    };
    this.worker.onerror = () => { this.ready = false; };
    this._send('uci');
    await this._waitFor(l => l === 'uciok', 5000, 'Stockfish no respondió');
    this._send('isready');
    await this._waitFor(l => l === 'readyok', 5000, 'Stockfish no está listo');
    this.ready = true;
    return true;
  }

  async analyze(fen, movetime = 250, skill = 20) {
    this._send(`setoption name Skill Level value ${skill}`);
    let last = { cp: 0, mate: null };
    const infoHandler = (line) => {
      if (line.startsWith('info') && line.includes(' score ')) {
        const m = line.match(/score (cp|mate) (-?\d+)/);
        if (m) last = m[1] === 'cp' ? { cp: parseInt(m[2], 10), mate: null } : { cp: 0, mate: parseInt(m[2], 10) };
      }
    };
    this.listeners.push(infoHandler);
    try {
      this._send('position fen ' + fen);
      this._send('go movetime ' + movetime);
      const line = await this._waitFor(l => l.startsWith('bestmove'), movetime + 4000, 'Stockfish tardó demasiado');
      const bestUci = line.split(/\s+/)[1];
      const cp = last.mate !== null ? (last.mate > 0 ? 10000 - last.mate : -10000 - last.mate) : last.cp;
      return { bestUci: bestUci && bestUci !== '(none)' ? bestUci : null, cp };   // cp: punto de vista del bando que mueve
    } finally {
      this.listeners = this.listeners.filter(f => f !== infoHandler);
    }
  }

  terminate() { try { this.worker && this.worker.terminate(); } catch (e) {} this.ready = false; }
}

/* ----- Servicio de análisis: elige motor y mide el tiempo ----- */
class AnalysisService {
  constructor() {
    this.mode = 'internal';      // 'internal' | 'stockfish'
    this.sf = null;
    this.lastMs = 0;
    this.lastEngine = 'Motor interno';
  }

  async setMode(mode) {
    if (mode === 'stockfish') {
      try {
        if (this.sf) this.sf.terminate();
        this.sf = new StockfishClient();
        await this.sf.init();
        this.mode = 'stockfish';
        return { ok: true };
      } catch (e) {
        this.sf = null;
        this.mode = 'internal';
        return { ok: false, msg: `No se pudo iniciar Stockfish (${e.message}). Se usará el motor interno.` };
      }
    }
    this.mode = 'internal';
    return { ok: true };
  }

  _now() { return (typeof performance !== 'undefined' ? performance : Date).now(); }

  /* engine debe estar en la posición ANTERIOR a la jugada */
  async analyzeMove(engine, move, weights) {
    const t0 = this._now();
    let res;
    if (this.mode === 'stockfish' && this.sf && this.sf.ready) {
      const before = await this.sf.analyze(engine.toFEN(), 250, 20);
      const snap = engine.cloneState();
      engine.applyRawMove(move);
      const fenAfter = engine.toFEN();
      engine.restoreState(snap);
      const after = await this.sf.analyze(fenAfter, 250, 20);
      const playedCp = -after.cp;                          // punto de vista de quien movió
      res = {
        bestMove: before.bestUci ? engine.findMoveByUCI(before.bestUci) : null,
        loss: Math.max(0, Math.min(2000, before.cp - playedCp)),
        engine: 'Stockfish'
      };
    } else {
      const r = analyzeMoveInternal(engine, move, weights, ANALYSIS_DEPTH);
      res = { bestMove: r.bestMove, loss: r.loss, engine: 'Motor interno' };
    }
    res.ms = Math.round(this._now() - t0);
    this.lastMs = res.ms;
    this.lastEngine = res.engine;
    return res;
  }

  /* Jugada de la IA con Stockfish (null si no está disponible) */
  async getAIMove(engine, difficulty) {
    if (!(this.mode === 'stockfish' && this.sf && this.sf.ready)) return null;
    const skill = { 1: 1, 2: 8, 3: 15 }[difficulty] ?? 8;
    const time = { 1: 80, 2: 200, 3: 500 }[difficulty] ?? 200;
    const r = await this.sf.analyze(engine.toFEN(), time, skill);
    return r.bestUci ? engine.findMoveByUCI(r.bestUci) : null;
  }
}

/* =========================================================================
   ALGORITMO GENÉTICO
   Individuo (genoma) = pesos de la función de evaluación.
   Aptitud = 60 % acierto en posiciones tácticas de prueba (ataque / protección)
           + 40 % afinidad con el perfil del jugador (errores frecuentes).
   Operadores: selección por torneo, cruce aritmético, mutación gaussiana, elitismo.
   ========================================================================= */
const GENE_KEYS = ['material', 'position', 'kingSafety', 'centerControl', 'undefendedPenalty'];
const GENE_BOUNDS = {
  material: [0.8, 1.3],
  position: [0.6, 1.8],
  kingSafety: [0.6, 1.8],
  centerControl: [0.6, 1.8],
  undefendedPenalty: [0.6, 1.8]
};

/* Posiciones tácticas con su(s) mejor(es) jugada(s) en notación UCI */
const TACTICAL_TESTS = [
  { id: 'T1', desc: 'Mate de pasillo en 1',          fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',  best: ['a1a8'] },
  { id: 'T2', desc: 'Capturar la dama sin defensa',  fen: '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1',      best: ['d1d5'] },
  { id: 'T3', desc: 'Capturar caballo con peón',     fen: '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1',     best: ['e4d5'] },
  { id: 'T4', desc: 'Dama atacada: capturar el peón', fen: '4k3/8/8/3q4/2P5/8/8/4K3 b - - 0 1',    best: ['d5c4'] },
  { id: 'T5', desc: 'Mate de pasillo (negras)',      fen: 'r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1',     best: ['a8a1'] },
  { id: 'T6', desc: 'Coronar el peón a dama',        fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1',          best: ['a7a8q'] },
  { id: 'T7', desc: 'Capturar torre con el alfil',   fen: '4k3/8/8/8/3r4/4B3/8/4K3 w - - 0 1',     best: ['e3d4'] },
  { id: 'T8', desc: 'Desarrollo sensato en apertura', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', best: ['f1c4', 'f1b5', 'd2d4', 'b1c3'] }
];

function genomeToWeights(g) {
  return { material: g.material, position: g.position, kingSafety: g.kingSafety, centerControl: g.centerControl, undefendedPenalty: g.undefendedPenalty };
}

function clampGene(key, v) {
  const [lo, hi] = GENE_BOUNDS[key];
  return Math.min(hi, Math.max(lo, v));
}

function baselineGenome() {
  return { material: 1.0, position: 1.0, kingSafety: 1.15, centerControl: 1.1, undefendedPenalty: 1.15 };
}

function randomGenome() {
  const g = {};
  GENE_KEYS.forEach(k => { const [lo, hi] = GENE_BOUNDS[k]; g[k] = lo + Math.random() * (hi - lo); });
  return g;
}

/* Pesos "ideales" según los errores frecuentes del jugador */
function profileTargets(stats) {
  const p = stats.patterns || {};
  const total = Math.max(1, stats.totalMovesAnalyzed || 1);
  const passive = (stats.styleMetrics && stats.styleMetrics.passiveMoves) || 0;
  return {
    material: 1.0 + Math.min(0.15, (p.undefended || 0) / 40),
    position: 1.0 + Math.min(0.5, (passive / total) * 0.5),
    kingSafety: 1.1 + Math.min(0.6, ((p.kingSafety || 0) + (p.earlyQueen || 0)) / 8),
    centerControl: 1.1 + Math.min(0.5, (p.centerNeglect || 0) / 6),
    undefendedPenalty: 1.1 + Math.min(0.7, (p.undefended || 0) / 8)
  };
}

function genomeFromProfile(stats) {
  const t = profileTargets(stats);
  const g = {};
  GENE_KEYS.forEach(k => { g[k] = clampGene(k, t[k]); });
  return g;
}

function profileAlignment(genes, stats) {
  const t = profileTargets(stats);
  let err = 0;
  GENE_KEYS.forEach(k => {
    const range = GENE_BOUNDS[k][1] - GENE_BOUNDS[k][0];
    err += Math.min(1, Math.abs(genes[k] - t[k]) / range);
  });
  return 1 - err / GENE_KEYS.length;
}

function tacticalScore(genes) {
  const weights = genomeToWeights(genes);
  let hits = 0;
  for (const t of TACTICAL_TESTS) {
    const eng = new ChessEngine().fromFEN(t.fen);
    const res = minimax(eng, 1, -Infinity, Infinity, eng.turn === 'w', weights);
    if (res.move && t.best.includes(eng.moveToUCI(res.move))) hits++;
  }
  return hits / TACTICAL_TESTS.length;
}

function fitnessOf(genes, stats) {
  return 0.6 * tacticalScore(genes) + 0.4 * profileAlignment(genes, stats);
}

function tournamentSelect(pop, k = 3) {
  let best = null;
  for (let i = 0; i < k; i++) {
    const cand = pop[Math.floor(Math.random() * pop.length)];
    if (!best || cand.fitness > best.fitness) best = cand;
  }
  return best;
}

function crossoverGenes(a, b) {
  const child = {};
  GENE_KEYS.forEach(k => {
    const alpha = Math.random();
    child[k] = clampGene(k, alpha * a[k] + (1 - alpha) * b[k]);
  });
  return child;
}

function gaussian() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
}

function mutateGenes(g, rate = 0.25, sigma = 0.12) {
  const out = { ...g };
  GENE_KEYS.forEach(k => { if (Math.random() < rate) out[k] = clampGene(k, out[k] + gaussian() * sigma); });
  return out;
}

const yieldToUI = () => new Promise(r => setTimeout(r, 0));

/* Evoluciona la población guardada en stats.genetic. Es asíncrona para no congelar la interfaz. */
async function evolveGenetic(stats, opts = {}, onProgress = null) {
  const popSize = opts.popSize || 10;
  const generations = opts.generations || 4;
  if (!stats.genetic) stats.genetic = { generation: 0, population: [], best: null, history: [] };
  const gen = stats.genetic;

  if (gen.population.length === 0) {
    gen.population.push({ genes: baselineGenome() }, { genes: genomeFromProfile(stats) });
    while (gen.population.length < popSize) gen.population.push({ genes: randomGenome() });
  }

  for (let g = 0; g < generations; g++) {
    for (const ind of gen.population) {          // 1) evaluar aptitud
      ind.fitness = fitnessOf(ind.genes, stats);
      await yieldToUI();
    }
    gen.population.sort((a, b) => b.fitness - a.fitness);
    gen.best = { genes: { ...gen.population[0].genes }, fitness: gen.population[0].fitness };
    gen.generation++;
    gen.history.push(Number(gen.best.fitness.toFixed(4)));
    if (gen.history.length > 40) gen.history.shift();
    if (onProgress) onProgress(gen);

    if (g < generations - 1) {                   // 2) selección, cruce y mutación
      const next = [
        { genes: { ...gen.population[0].genes } },    // elitismo
        { genes: { ...gen.population[1].genes } }
      ];
      while (next.length < popSize) {
        const pa = tournamentSelect(gen.population);
        const pb = tournamentSelect(gen.population);
        next.push({ genes: mutateGenes(crossoverGenes(pa.genes, pb.genes)) });
      }
      gen.population = next;
    }
  }
  return gen;
}

/* ----- Frases del asistente (sin repetición) ----- */
const PHRASE_POOLS = {
  sarcastic: {
    good: [
      "«¡Muy bien! Viste la amenaza antes que tu rival.»",
      "«Milagro en el tablero: hiciste una jugada con sentido.»",
      "«Nada mal... casi parece que sí sabes jugar.»",
      "«Esa sí estuvo decente, no te vayas a confiar.»",
      "«Vaya, hoy sí desayunaste estrategia.»",
      "«Hasta un reloj roto da la hora dos veces al día.»"
    ],
    inaccuracy: [
      "«Mmm... pudiste jugar algo bastante mejor.»",
      "«Jugada tibia: ni ganas ventaja ni asustas a nadie.»",
      "«¿Seguro que esa era la casilla ideal? Yo digo que no.»",
      "«Parece que lanzaste una moneda antes de mover.»",
      "«No es un desastre, pero tampoco es para aplaudir.»"
    ],
    mistake: [
      "«¿Y esa pieza qué te hizo? La acabas de regalar.»",
      "«Estúpido, ¿qué habéis hecho? Le diste ventaja gratis.»",
      "«¿Estás jugando ajedrez o repartiendo regalos?»",
      "«Gran estrategia... si tu objetivo es perder rápido.»",
      "«Tus piezas acaban de pedir asilo político.»"
    ],
    blunder: [
      "«Estúpido, ¿qué habéis hecho? ¡Regalaste media partida!»",
      "«¿Y esa pieza qué te hizo? Ni el rival esperaba ese regalo.»",
      "«¡Tragedia en 8x8! Acabas de tirar la partida.»",
      "«Si querías rendirte había un botón arriba, no hacía falta eso.»",
      "«Eso dolió más que pisar un Lego descalzo.»"
    ]
  },
  friendly: {
    good: [
      "«¡Excelente jugada! Mantienes el control del tablero.»",
      "«¡Muy bien! Gran visión táctica.»",
      "«¡Buen movimiento! Desarrollas con propósito.»"
    ],
    inaccuracy: [
      "«Buen intento, había una casilla un poco más activa.»",
      "«Jugada aceptable, revisa si puedes ganar más espacio.»"
    ],
    mistake: [
      "«¡Cuidado! Esa jugada cede ventaja al oponente.»",
      "«Revisa bien las amenazas antes de soltar la pieza.»"
    ],
    blunder: [
      "«¡Atención! Dejaste una pieza importante expuesta.»",
      "«¡Ups! Ese movimiento compromete tu posición.»"
    ]
  },
  neutral: {
    good: [
      "«Movimiento óptimo: mejora tu evaluación.»",
      "«Buena continuación acorde al plan de la partida.»"
    ],
    inaccuracy: [
      "«Imprecisión leve en la posición.»",
      "«Existen alternativas con mayor dinamismo.»"
    ],
    mistake: [
      "«Error táctico: pérdida de ventaja.»",
      "«Movimiento subóptimo que debilita tu estructura.»"
    ],
    blunder: [
      "«Equivocación grave: pérdida crítica de material.»",
      "«Error decisivo que compromete la partida.»"
    ]
  }
};

const usedPhrasesTracker = {};

function pickNonRepeatingPhrase(tone, category) {
  if (tone === 'off') return '';
  const bank = PHRASE_POOLS[tone]?.[category] || PHRASE_POOLS.neutral[category];
  const key = `${tone}_${category}`;
  if (!usedPhrasesTracker[key]) usedPhrasesTracker[key] = [];
  let available = bank.filter(p => !usedPhrasesTracker[key].includes(p));
  if (available.length === 0) {
    usedPhrasesTracker[key] = [];
    available = [...bank];
  }
  const chosen = available[Math.floor(Math.random() * available.length)];
  usedPhrasesTracker[key].push(chosen);
  return chosen;
}
