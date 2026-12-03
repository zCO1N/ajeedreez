/* =========================================================================
   features.js — FUNCIONALIDADES EXTRA
   Dataset táctico, sonidos, aperturas guía, modales, notificaciones,
   historial, replay y exportación CSV
   ========================================================================= */

/* ----- Dataset táctico inicial de entrenamiento y evaluación ----- */
const TACTICAL_DATASET = [
  { id: 'DS-001', apertura: 'Apertura Italiana', secuencia: '1.e4 e5 2.Cf3 Cc6 3.Ac4', categoria: 'Desarrollo Clásico', pesoAptitud: 0.92 },
  { id: 'DS-002', apertura: 'Gambito de Dama', secuencia: '1.d4 d5 2.c4 e6 3.Cc3', categoria: 'Control del Centro', pesoAptitud: 0.95 },
  { id: 'DS-003', apertura: 'Defensa Siciliana', secuencia: '1.e4 c5 2.Cf3 d6 3.d4', categoria: 'Contraataque Asimétrico', pesoAptitud: 0.89 },
  { id: 'DS-004', apertura: 'Ruy López (Española)', secuencia: '1.e4 e5 2.Cf3 Cc6 3.Ab5', categoria: 'Presión Posicional', pesoAptitud: 0.94 },
  { id: 'DS-005', apertura: 'Error de Dama Prematura', secuencia: '1.e4 e5 2.Dh5 Cc6 3.Ac4 g6', categoria: 'Patrón: Dama Prematura', pesoAptitud: 0.35 },
  { id: 'DS-006', apertura: 'Enroque Temprano Seguro', secuencia: '1.e4 e5 2.Cf3 Cc6 3.Ac4 Cf6 4.O-O', categoria: 'Seguridad del Rey', pesoAptitud: 0.96 }
];

/* ----- Sintetizador de sonido Web Audio (madera, captura, jaque, fin) ----- */
class ChessAudio {
  static play(type) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === 'move') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'capture') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.14);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'check') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.setValueAtTime(660, now + 0.09);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (type === 'gameover') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.setValueAtTime(440, now + 0.12);
        osc.frequency.setValueAtTime(554, now + 0.24);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      }
    } catch (e) {}
  }
}

/* ----- Aperturas guía (modo práctica) ----- */
const OPENING_GUIDES = {
  italiana: ['e4', 'e5', 'Cf3', 'Cc6', 'Ac4'],
  gambito: ['d4', 'd5', 'c4', 'e6', 'Cc3'],
  siciliana: ['e4', 'c5', 'Cf3', 'd6', 'd4']
};

/* ----- Etiquetas de patrones ----- */
const PATTERN_LABELS = {
  undefended: 'Piezas sin defender',
  centerNeglect: 'Descuido del centro',
  earlyQueen: 'Salida prematura de Dama',
  kingSafety: 'Falta de seguridad del Rey',
  missedTactics: 'Oportunidades tácticas perdidas'
};

/* ----- Modal de mensajes ----- */
function showMessageModal(title, body, buttons = [{ text: 'Aceptar', primary: true }]) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('msg-modal');
    document.getElementById('msg-modal-title').textContent = title;
    document.getElementById('msg-modal-body').textContent = body;
    const actions = document.getElementById('msg-modal-actions');
    actions.innerHTML = '';
    buttons.forEach((b, idx) => {
      const btn = document.createElement('button');
      btn.textContent = b.text;
      if (b.primary) btn.className = 'btn-primary';
      btn.onclick = () => {
        backdrop.classList.remove('open');
        resolve(idx);
      };
      actions.appendChild(btn);
    });
    backdrop.classList.add('open');
  });
}

/* ----- Notificación del asistente: comentario + explicación + consejo ----- */
let toastTimeout = null;

function showAssistantToast({ category = 'info', badge = 'Asistente', phrase = '', explanation = '', tip = '' }) {
  const comment = (typeof assistantTone !== 'undefined' && assistantTone === 'off') ? '' : phrase;
  if (!comment && !explanation && !tip) return;
  const toast = document.getElementById('ai-toast');
  document.getElementById('toast-badge').textContent = badge;
  const setLine = (id, text) => {
    const el = document.getElementById(id);
    el.textContent = text;
    el.style.display = text ? 'block' : 'none';
  };
  setLine('toast-message', comment);
  setLine('toast-detail', explanation);
  setLine('toast-tip', tip ? `Consejo: ${tip}` : '');
  toast.className = `ai-toast ${category} visible`;
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('visible'), tip || explanation ? 9000 : 5000);
}

/* ----- Utilidades ----- */
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function squareName(r, c) { return 'abcdefgh'[c] + (8 - r); }

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function copyToClipboardFallback(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

/* ----- Pestaña Historial ----- */
function renderHistoryTab() {
  const games = dbClient.getGamesByUser(currentUser);
  const listEl = document.getElementById('history-list');
  document.getElementById('history-count-label').textContent = `${games.length} partida(s)`;
  listEl.innerHTML = '';

  if (games.length === 0) {
    listEl.innerHTML = '<p style="color:#64748b; font-size:0.71rem;">Aún no hay partidas guardadas para este usuario.</p>';
    return;
  }

  games.forEach((g) => {
    const card = document.createElement('div');
    card.className = 'history-card';
    card.innerHTML = `
      <div class="history-card-top">
        <span>${g.result} (${g.playerColor === 'w' ? 'Blancas' : 'Negras'})</span>
        <span>${g.accuracy}%</span>
      </div>
      <div style="color:#475569; font-size:0.67rem;">${g.dateLabel} · ${formatDuration(g.durationSec)}</div>
      <div class="history-actions">
        <button data-replay-id="${g.id}">Ver jugadas</button>
      </div>
    `;
    card.querySelector('[data-replay-id]').addEventListener('click', () => openGameReplay(g.id));
    listEl.appendChild(card);
  });
}

/* ----- Pestaña Dataset ----- */
function renderDatasetTab() {
  const listEl = document.getElementById('dataset-list');
  const userMovesCount = dbClient.store.moves.filter(m => m.username === currentUser).length;

  let html = `
    <div class="dataset-card" style="background:#eff6ff; border-color:#bfdbfe;">
      <strong>Jugadas etiquetadas de ${escapeHtml(currentUser)}: ${userMovesCount}</strong>
      <span>Incluye notación SAN, clasificación, pérdida en centipeones y patrón táctico.</span>
    </div>
  `;

  TACTICAL_DATASET.forEach(item => {
    html += `
      <div class="dataset-card">
        <strong>${item.id}: ${item.apertura}</strong>
        <div>Secuencia: <code>${item.secuencia}</code></div>
        <div>Categoría: ${item.categoria} · Aptitud: ${item.pesoAptitud}</div>
      </div>
    `;
  });

  listEl.innerHTML = html;
}

function exportDatasetCSV() {
  const userMoves = dbClient.store.moves.filter(m => m.username === currentUser);
  const headers = ['partida_id', 'usuario', 'numero_jugada', 'color', 'notacion_san', 'clasificacion', 'perdida_centipeones', 'patron_detectado', 'tiempo_analisis_ms'];
  const rows = [headers.join(',')];
  for (const m of userMoves) {
    rows.push([
      m.gameId,
      m.username,
      m.ply,
      m.color,
      `"${m.san}"`,
      `"${m.evalLabel}"`,
      m.cpLoss || 0,
      m.pattern || 'ninguno',
      m.analysisMs || 0
    ].join(','));
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dataset_ajedrez_${currentUser}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ----- Replay de partidas guardadas ----- */
let currentReplayMoves = [];
let currentReplayIndex = 0;

function updateReplayStepUI() {
  const label = document.getElementById('replay-step-label');
  const movesBox = document.getElementById('replay-moves-container');
  label.textContent = `Jugada ${currentReplayIndex} / ${currentReplayMoves.length}`;

  movesBox.innerHTML = currentReplayMoves.length
    ? currentReplayMoves.map((m, idx) => {
        const activeStyle = (idx + 1 === currentReplayIndex)
          ? 'background:#dbeafe; font-weight:700; padding:2px 4px; border-radius:3px;'
          : 'padding:2px 4px;';
        return `<div style="${activeStyle}"><strong>${m.ply}.</strong> (${m.color === 'w' ? 'Blancas' : 'Negras'}) <strong>${m.san}</strong> — ${m.evalLabel}</div>`;
      }).join('')
    : 'Sin movimientos registrados.';
}

function openGameReplay(gameId) {
  const game = dbClient.getGamesByUser(currentUser).find(g => g.id === gameId);
  if (!game) return;
  currentReplayMoves = dbClient.getMovesByGame(gameId);
  currentReplayIndex = currentReplayMoves.length;

  document.getElementById('replay-title').textContent = `${game.result} (${game.dateLabel})`;
  document.getElementById('replay-meta').textContent =
    `${game.playerColor === 'w' ? 'Blancas' : 'Negras'} · Precisión: ${game.accuracy}% · ${formatDuration(game.durationSec)}`;

  updateReplayStepUI();
  document.getElementById('replay-modal').classList.add('open');
}


/* =========================================================================
   CAPA DE RECOMENDACIONES: patrones, explicación, consejo y resumen
   ========================================================================= */
const PATTERN_TIPS = {
  undefended: 'Antes de mover, revisa que cada una de tus piezas quede protegida por otra.',
  centerNeglect: 'Ocupa o controla el centro (d4, e4, d5, e5) con peones y caballos.',
  earlyQueen: 'Desarrolla caballos y alfiles antes de sacar la dama.',
  kingSafety: 'Enroca pronto: un rey en el centro es un blanco fácil.',
  missedTactics: 'Antes de mover, busca capturas y jaques, tuyos y del rival.'
};

const GENERAL_TIPS = {
  inaccuracy: [
    'Compara dos o tres jugadas candidatas antes de decidir.',
    'Procura que cada jugada mejore la posición de una pieza.'
  ],
  mistake: [
    'Antes de soltar la pieza, pregúntate qué puede capturar el rival.',
    'Revisa jaques, capturas y amenazas del rival en cada turno.'
  ],
  blunder: [
    'Haz una pausa y verifica que no dejas piezas sin protección.',
    'Antes de mover, revisa qué piezas tuyas quedan atacadas.'
  ]
};

function pieceNameEs(t) { return (PIECE_NAMES[t] || 'pieza').toLowerCase(); }

/* ¿Hay suficientes partidas para dar consejos personalizados? */
function hasEnoughData(stats) {
  return (stats.gamesPlayed || 0) >= 2 && (stats.totalMovesAnalyzed || 0) >= 25;
}

function getTopPatterns(stats, n = 1) {
  return Object.entries(stats.patterns || {})
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));
}

/* Actualiza contadores de la partida (aciertos, imprecisiones, errores, estilo) */
function recordMoveInStats(stats, category, move, record) {
  if (category === 'blunder') stats.blunders++;
  else if (category === 'mistake') stats.mistakes++;
  else if (category === 'inaccuracy') stats.inaccuracies++;
  else stats.goodMoves++;
  stats.totalMovesAnalyzed++;
  if (move.captured) stats.styleMetrics.capturesMade++;
  if (record.givesCheck) stats.styleMetrics.checksGiven++;
  if (!move.captured && !record.givesCheck) stats.styleMetrics.passiveMoves++;
}

/* Detecta patrones de error DESPUÉS de ejecutar la jugada del usuario.
   flags evita contar varias veces en una misma partida los patrones "de estado". */
function detectPatterns({ engine, color, record, analysis, stats, flags }) {
  const found = [];
  const opp = color === 'w' ? 'b' : 'w';
  const homeRow = color === 'w' ? 7 : 0;

  // 1) Pieza sin defender y atacada
  let hanging = null;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = engine.board[r][c];
      if (p && p.c === color && p.t !== 'K' && engine.isSquareAttacked(r, c, opp) && !engine.isSquareAttacked(r, c, color)) {
        if (!hanging || PIECE_VALUES[p.t] > PIECE_VALUES[hanging.t]) hanging = { t: p.t, r, c };
      }
    }
  }
  if (hanging) {
    stats.patterns.undefended++;
    found.push({ key: 'undefended', label: 'pieza_sin_defender', piece: hanging.t, square: squareName(hanging.r, hanging.c) });
  }

  // 2) Dama prematura: mueve la dama en las primeras jugadas con piezas menores sin desarrollar
  if (record.pieceType === 'Q' && record.ply <= 10) {
    let undeveloped = 0;
    for (let c = 0; c < 8; c++) {
      const p = engine.board[homeRow][c];
      if (p && p.c === color && (p.t === 'N' || p.t === 'B')) undeveloped++;
    }
    if (undeveloped >= 2) {
      stats.patterns.earlyQueen++;
      found.push({ key: 'earlyQueen', label: 'dama_prematura' });
    }
  }

  // 3) Seguridad del rey: sigue en e1/e8 después de la jugada 10 (una vez por partida)
  if (!flags.king && record.ply >= 20) {
    const k = engine.findKing(color);
    if (k && k.r === homeRow && k.c === 4) {
      flags.king = true;
      stats.patterns.kingSafety++;
      found.push({ key: 'kingSafety', label: 'rey_sin_enrocar' });
    }
  }

  // 4) Centro descuidado: ninguna pieza propia en d4/e4/d5/e5 tras la jugada 6 (una vez por partida)
  if (!flags.center && record.ply >= 12) {
    const center = [[3, 3], [3, 4], [4, 3], [4, 4]];
    const own = center.filter(([r, c]) => engine.board[r][c] && engine.board[r][c].c === color).length;
    if (own === 0) {
      flags.center = true;
      stats.patterns.centerNeglect++;
      found.push({ key: 'centerNeglect', label: 'centro_descuidado' });
    }
  }

  // 5) Táctica perdida: había una captura importante y se pierde bastante ventaja
  if (analysis && analysis.bestMove && analysis.loss >= LOSS_THRESHOLDS.mistake &&
      analysis.bestMove.captured && PIECE_VALUES[analysis.bestMove.captured.t] >= 300) {
    stats.patterns.missedTactics++;
    found.push({ key: 'missedTactics', label: 'tactica_perdida' });
  }
  return found;
}

/* Salida de la IA para una jugada: explicación breve + consejo */
function buildAdvice({ category, bestSAN = '', detections = [], stats }) {
  if (category === 'good') return { explanation: '', tip: '', personalized: false };

  const und = detections.find(d => d.key === 'undefended');
  const missed = detections.find(d => d.key === 'missedTactics');
  let explanation;
  if (und) explanation = `Tu ${pieceNameEs(und.piece)} en ${und.square} quedó sin defensa.`;
  else if (missed && bestSAN) explanation = `Había una captura mejor: ${bestSAN}.`;
  else if (bestSAN) explanation = `La mejor opción era ${bestSAN}.`;
  else explanation = 'Esa jugada empeora tu posición.';

  const top = hasEnoughData(stats) ? getTopPatterns(stats, 1)[0] : null;
  if (top) return { explanation, tip: PATTERN_TIPS[top.key], personalized: true };

  const pool = GENERAL_TIPS[category] || GENERAL_TIPS.mistake;
  return { explanation, tip: pool[Math.floor(Math.random() * pool.length)], personalized: false };
}

/* Piezas del jugador atacadas y sin defensa (aviso para principiantes) */
function detectThreats(engine, color) {
  const opp = color === 'w' ? 'b' : 'w';
  const out = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = engine.board[r][c];
      if (p && p.c === color && p.t !== 'K' && engine.isSquareAttacked(r, c, opp) && !engine.isSquareAttacked(r, c, color)) {
        out.push({ piece: p.t, square: squareName(r, c) });
      }
    }
  }
  return out.sort((a, b) => PIECE_VALUES[b.piece] - PIECE_VALUES[a.piece]);
}

/* Recomendaciones del resumen final de la partida */
function buildGameSummary(stats, counts) {
  const lines = [];
  const errors = counts.mistake + counts.blunder;
  if (errors === 0 && counts.inaccuracy <= 1) lines.push('Partida muy limpia: casi sin errores.');
  else lines.push(`Errores graves y errores: ${errors}. Imprecisiones: ${counts.inaccuracy}.`);

  if (hasEnoughData(stats)) {
    const tops = getTopPatterns(stats, 2);
    if (tops.length) tops.forEach(t => lines.push(`${PATTERN_LABELS[t.key]}: ${PATTERN_TIPS[t.key]}`));
    else lines.push('No se detectan patrones de error repetidos. Sigue así.');
  } else {
    lines.push('Aún hay pocas partidas para un análisis personalizado. Consejo general: revisa que tus piezas estén protegidas antes de cada jugada.');
  }
  return lines;
}
