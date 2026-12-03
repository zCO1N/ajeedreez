/* =========================================================================
   app.js — ESTADO DE INTERFAZ Y CONTROLADOR PRINCIPAL
   (depende de: database.js, chessEngine.js, aiGenetic.js, features.js)
   ========================================================================= */

const gameEngine = new ChessEngine();
let playerColor = 'w';
let aiDifficulty = 2;
let assistantTone = 'sarcastic';

let selectedSquare = null;
let legalMovesForSelected = [];
let lastMoveObj = null;
let hintMoveObj = null;
let pendingPromotionMove = null;
let isGameOver = false;
let isAIThinking = false;
let gameStartTime = Date.now();
let timerInterval = null;

let currentGameMovesLog = [];
let currentGameCounts = { good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };

const analysisService = new AnalysisService();
let isBusy = false;               // true mientras se analiza / juega la IA
let analysisEnabled = true;       // false si el motor de análisis falló (se juega sin consejos)
let evolving = false;
let gameFlags = { king: false, center: false };   // patrones "de estado" ya contados en la partida

const DRAW_REASONS = {
  stalemate: 'Tablas por rey ahogado.',
  insufficient: 'Tablas por material insuficiente.',
  fifty: 'Tablas por la regla de los 50 movimientos.',
  repetition: 'Tablas por triple repetición de posición.'
};

/* ----- Barra de estado y capturas ----- */
function refreshStatusBar() {
  const elapsed = document.getElementById('status-text').dataset.elapsed || '00:00';
  const stats = dbClient.getStats(currentUser);
  const styleInfo = detectPlayerStyle(stats);

  if (isGameOver) {
    document.getElementById('status-text').textContent = `Partida finalizada | ${elapsed}`;
  } else if (isAIThinking) {
    document.getElementById('status-text').textContent = `Turno: ${gameEngine.turn === 'w' ? 'Blancas' : 'Negras'} (IA pensando...) | ${elapsed}`;
  } else {
    const who = gameEngine.turn === playerColor ? 'Tú' : 'IA';
    document.getElementById('status-text').textContent = `Turno: ${gameEngine.turn === 'w' ? 'Blancas' : 'Negras'} (${who}) | ${elapsed}`;
  }

  document.getElementById('turn-dot').style.background = gameEngine.turn === 'w' ? '#ffffff' : '#1e293b';
  const weights = computeAdaptedWeights(stats, aiDifficulty);
  const evalCp = evaluatePosition(gameEngine, weights) / 100;
  const signStr = evalCp > 0 ? `+${evalCp.toFixed(1)}` : evalCp.toFixed(1);
  document.getElementById('eval-summary').textContent = `Eval: ${signStr} | ${styleInfo.label}`;
  renderCapturedPiecesBar();
  renderThreatBar();
}

/* Aviso de piezas amenazadas (niveles Principiante y Adaptativo) */
function renderThreatBar() {
  const bar = document.getElementById('threat-bar');
  if (!bar) return;
  let text = '';
  if (!isGameOver && !isAIThinking && !isBusy && aiDifficulty <= 2 && gameEngine.turn === playerColor) {
    const threats = detectThreats(gameEngine, playerColor);
    if (threats.length) {
      const t = threats[0];
      text = `Atención: tu ${pieceNameEs(t.piece)} en ${t.square} está amenazado y sin defensa.`;
    }
  }
  bar.textContent = text;
  bar.style.display = text ? 'block' : 'none';
}

function updateEngineInfo() {
  const el = document.getElementById('engine-info');
  if (!el) return;
  const name = analysisService.mode === 'stockfish' ? 'Stockfish' : 'Motor interno';
  const timing = analysisService.lastMs ? ` · último análisis: ${analysisService.lastMs} ms (meta ≤ ${MAX_ANALYSIS_MS} ms)` : '';
  el.textContent = analysisEnabled ? `Motor: ${name}${timing}` : 'Análisis desactivado temporalmente (se reintentará en la próxima partida).';
}

function renderCapturedPiecesBar() {
  const capByPlayer = [];
  const capByAI = [];
  let playerScore = 0;
  let aiScore = 0;

  for (const m of currentGameMovesLog) {
    if (!m.captured) continue;
    const val = Math.round((PIECE_VALUES[m.captured] || 100) / 100);
    if (m.color === playerColor) {
      capByPlayer.push({ c: playerColor === 'w' ? 'b' : 'w', t: m.captured });
      playerScore += val;
    } else {
      capByAI.push({ c: playerColor, t: m.captured });
      aiScore += val;
    }
  }

  document.getElementById('cap-by-player').innerHTML = capByPlayer.map(p => getPieceSVG(p.c, p.t)).join('');
  document.getElementById('cap-by-ai').innerHTML = capByAI.map(p => getPieceSVG(p.c, p.t)).join('');

  const diff = playerScore - aiScore;
  const badgeP = document.getElementById('mat-adv-player');
  const badgeA = document.getElementById('mat-adv-ai');
  if (diff > 0) {
    badgeP.textContent = `+${diff}`;
    badgeP.style.display = 'inline-block';
    badgeA.style.display = 'none';
  } else if (diff < 0) {
    badgeA.textContent = `+${Math.abs(diff)}`;
    badgeA.style.display = 'inline-block';
    badgeP.style.display = 'none';
  } else {
    badgeP.style.display = 'none';
    badgeA.style.display = 'none';
  }
}

/* ----- Tablero ----- */
function renderBoard() {
  const boardEl = document.getElementById('chess-board');
  boardEl.innerHTML = '';
  const flip = playerColor === 'b';
  const inCheckColor = gameEngine.isInCheck('w') ? 'w' : (gameEngine.isInCheck('b') ? 'b' : null);
  const checkKingPos = inCheckColor ? gameEngine.findKing(inCheckColor) : null;

  for (let dR = 0; dR < 8; dR++) {
    for (let dC = 0; dC < 8; dC++) {
      const r = flip ? 7 - dR : dR;
      const c = flip ? 7 - dC : dC;
      const isLight = (r + c) % 2 === 0;
      const sq = document.createElement('div');
      sq.className = `square ${isLight ? 'light' : 'dark'}`;

      if (selectedSquare && selectedSquare.r === r && selectedSquare.c === c) sq.classList.add('selected');
      if (lastMoveObj && ((lastMoveObj.from.r === r && lastMoveObj.from.c === c) || (lastMoveObj.to.r === r && lastMoveObj.to.c === c))) {
        sq.classList.add('last-move');
      }
      if (checkKingPos && checkKingPos.r === r && checkKingPos.c === c) sq.classList.add('in-check');
      if (hintMoveObj && hintMoveObj.from.r === r && hintMoveObj.from.c === c) sq.classList.add('hint-from');
      if (hintMoveObj && hintMoveObj.to.r === r && hintMoveObj.to.c === c) sq.classList.add('hint-to');

      if (dC === 0) {
        const rankSpan = document.createElement('span');
        rankSpan.className = 'coord-rank';
        rankSpan.textContent = String(8 - r);
        sq.appendChild(rankSpan);
      }
      if (dR === 7) {
        const fileSpan = document.createElement('span');
        fileSpan.className = 'coord-file';
        fileSpan.textContent = 'abcdefgh'[c];
        sq.appendChild(fileSpan);
      }

      const piece = gameEngine.board[r][c];
      if (piece) sq.insertAdjacentHTML('beforeend', getPieceSVG(piece.c, piece.t));

      const moveMatch = legalMovesForSelected.find(m => m.to.r === r && m.to.c === c);
      if (moveMatch) {
        const marker = document.createElement('div');
        marker.className = (piece || moveMatch.enPassant) ? 'legal-capture' : 'legal-dot';
        sq.appendChild(marker);
      }

      sq.addEventListener('click', () => handleSquareClick(r, c));
      boardEl.appendChild(sq);
    }
  }
}

function handleSquareClick(r, c) {
  if (isGameOver || isAIThinking || isBusy || gameEngine.turn !== playerColor) return;

  const chosen = legalMovesForSelected.find(m => m.to.r === r && m.to.c === c);
  if (chosen) {
    if (chosen.promotion) {
      pendingPromotionMove = chosen;
      openPromotionModal();
      return;
    }
    commitPlayerMove(chosen);
    return;
  }

  const cell = gameEngine.board[r][c];
  if (cell && cell.c === playerColor) {
    selectedSquare = { r, c };
    legalMovesForSelected = gameEngine.getLegalMovesForSquare(r, c);
  } else {
    selectedSquare = null;
    legalMovesForSelected = [];
  }
  renderBoard();
}

function openPromotionModal() {
  const modal = document.getElementById('promo-modal');
  const choices = document.getElementById('promo-choices');
  choices.innerHTML = '';
  for (const t of ['Q', 'R', 'B', 'N']) {
    const btn = document.createElement('button');
    btn.className = 'promo-btn';
    btn.innerHTML = getPieceSVG(playerColor, t);
    btn.title = PIECE_NAMES[t];
    btn.onclick = () => {
      modal.classList.remove('open');
      if (pendingPromotionMove) {
        const promoMove = { ...pendingPromotionMove, promotion: t };
        pendingPromotionMove = null;
        commitPlayerMove(promoMove);
      }
    };
    choices.appendChild(btn);
  }
  modal.classList.add('open');
}

/* ----- Análisis seguro: si el motor falla, se avisa y se sigue jugando sin consejos ----- */
async function safeAnalyze(move, weights) {
  if (!analysisEnabled) return null;
  try {
    const res = await analysisService.analyzeMove(gameEngine, move, weights);
    updateEngineInfo();
    return res;
  } catch (e) {
    if (analysisService.mode === 'stockfish') {
      analysisService.mode = 'internal';
      const sel = document.getElementById('select-engine');
      if (sel) sel.value = 'internal';
      await showMessageModal('Motor de análisis', 'Stockfish dejó de responder. Se usará el motor interno.');
      return safeAnalyze(move, weights);
    }
    analysisEnabled = false;
    updateEngineInfo();
    await showMessageModal('Motor de análisis no disponible', 'No se pudo analizar la jugada. Puedes continuar la partida sin consejos por ahora.');
    return null;
  }
}

/* ----- Flujo de jugada del jugador ----- */
async function commitPlayerMove(move) {
  isBusy = true;
  try {
    const stats = dbClient.getStats(currentUser);
    const weights = computeAdaptedWeights(stats, aiDifficulty);

    // 1) Analizar ANTES de ejecutar: jugada del usuario vs. mejor alternativa
    const analysis = await safeAnalyze(move, weights);
    const bestSAN = analysis && analysis.bestMove ? gameEngine.moveToSAN(analysis.bestMove, gameEngine.board) : '';

    // 2) Ejecutar la jugada
    const playedRecord = gameEngine.executeMove(move);
    lastMoveObj = move;
    hintMoveObj = null;
    selectedSquare = null;
    legalMovesForSelected = [];

    // 3) Clasificar, actualizar estadísticas y detectar patrones
    let category = 'good';
    let badgeText = 'Sin análisis';
    let playerLoss = 0;
    let detections = [];
    if (analysis) {
      playerLoss = Math.round(analysis.loss);
      ({ category, badge: badgeText } = classifyLoss(playerLoss));
      currentGameCounts[category]++;
      recordMoveInStats(stats, category, move, playedRecord);
      detections = detectPatterns({ engine: gameEngine, color: playerColor, record: playedRecord, analysis, stats, flags: gameFlags });
    }
    const detectedPattern = detections.length ? detections[0].label : 'ninguno';

    stats.styleMetrics.playstyle = detectPlayerStyle(stats).label;
    await dbClient.saveStats(currentUser, stats);

    // 4) Salida del asistente: comentario + explicación + consejo
    const openingMode = document.getElementById('select-opening')?.value || 'free';
    const guideSeq = OPENING_GUIDES[openingMode];
    const plyIdx = playedRecord.ply - 1;
    if (guideSeq && plyIdx < guideSeq.length) {
      const expected = guideSeq[plyIdx];
      if (playedRecord.san.replace(/[+#]/g, '') === expected) {
        showAssistantToast({ category: 'good', badge: 'Teoría OK', phrase: `Jugada teórica correcta: ${expected}`, explanation: '', tip: '' });
      } else {
        showAssistantToast({ category: 'inaccuracy', badge: 'Fuera de línea', phrase: `La teoría sugería ${expected}`, explanation: '', tip: '' });
      }
    } else if (analysis) {
      const phrase = pickNonRepeatingPhrase(assistantTone, category);
      const adv = buildAdvice({ category, bestSAN, detections, stats });
      showAssistantToast({ category, badge: badgeText, phrase, explanation: adv.explanation, tip: adv.tip });
    }

    if (playedRecord.givesCheck) ChessAudio.play('check');
    else if (move.captured) ChessAudio.play('capture');
    else ChessAudio.play('move');

    currentGameMovesLog.push({
      ply: playedRecord.ply,
      color: playerColor,
      san: playedRecord.san,
      captured: move.captured ? move.captured.t : null,
      evalLabel: badgeText,
      cpLoss: Math.max(0, playerLoss),
      pattern: detectedPattern,
      analysisMs: analysis ? analysis.ms : 0
    });

    renderMovesTable();
    renderBoard();
    refreshStatusBar();
    renderStatsTab();

    const over = gameEngine.getGameOverState();
    if (over) { await finalizeGame(over, false); return; }
    await runAITurn();
  } finally {
    isBusy = false;
    renderThreatBar();
  }
}

/* ----- Turno de la IA ----- */
async function runAITurn() {
  if (isGameOver) return;
  isAIThinking = true;
  refreshStatusBar();
  await new Promise(r => setTimeout(r, 160));

  const legal = gameEngine.getLegalMoves(gameEngine.turn);
  if (legal.length === 0) {
    isAIThinking = false;
    const over = gameEngine.getGameOverState();
    if (over) await finalizeGame(over, false);
    return;
  }

  const stats = dbClient.getStats(currentUser);
  const weights = computeAdaptedWeights(stats, aiDifficulty);
  const aiColor = gameEngine.turn;
  let chosen = null;
  if (analysisService.mode === 'stockfish') {
    try { chosen = await analysisService.getAIMove(gameEngine, aiDifficulty); } catch (e) { chosen = null; }
  }
  if (!chosen) {
    const searchRes = minimax(gameEngine, aiDifficulty, -Infinity, Infinity, aiColor === 'w', weights);
    chosen = searchRes.move || legal[0];
  }

  const aiRecord = gameEngine.executeMove(chosen);
  lastMoveObj = chosen;

  if (aiRecord.givesCheck) ChessAudio.play('check');
  else if (chosen.captured) ChessAudio.play('capture');
  else ChessAudio.play('move');

  currentGameMovesLog.push({
    ply: aiRecord.ply,
    color: aiColor,
    san: aiRecord.san,
    captured: chosen.captured ? chosen.captured.t : null,
    evalLabel: 'IA',
    cpLoss: 0,
    pattern: 'motor_ia',
    analysisMs: 0
  });

  isAIThinking = false;
  renderMovesTable();
  renderBoard();
  refreshStatusBar();

  const over = gameEngine.getGameOverState();
  if (over) await finalizeGame(over, false);
}

/* ----- Pestañas Jugadas y Perfil ----- */
function renderMovesTable() {
  const tbody = document.getElementById('moves-tbody');
  tbody.innerHTML = '';
  const dotColors = {
    'Buena jugada': '#16a34a',
    'Imprecisión': '#d97706',
    'Error': '#ea580c',
    'Error grave': '#dc2626',
    'IA': '#475569',
    'Sin análisis': '#94a3b8'
  };

  for (let i = 0; i < currentGameMovesLog.length; i += 2) {
    const w = currentGameMovesLog[i];
    const b = currentGameMovesLog[i + 1];
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${Math.floor(i / 2) + 1}.</strong></td>
      <td>${w ? `<span class="tag-eval" style="background:${dotColors[w.evalLabel] || '#64748b'}"></span>${w.san}` : ''}</td>
      <td>${b ? `<span class="tag-eval" style="background:${dotColors[b.evalLabel] || '#64748b'}"></span>${b.san}` : ''}</td>
    `;
    tbody.appendChild(tr);
  }
  tbody.parentElement.scrollTop = tbody.parentElement.scrollHeight;
}

function renderStatsTab() {
  const stats = dbClient.getStats(currentUser);
  const styleInfo = detectPlayerStyle(stats);
  document.getElementById('playstyle-badge').textContent = styleInfo.label;
  document.getElementById('style-description-text').textContent = `${styleInfo.label} — ${styleInfo.desc}`;

  const weights = computeAdaptedWeights(stats, aiDifficulty);
  const wBox = document.getElementById('genetic-weights-box');
  if (wBox) {
    const weightEntries = [
      { label: 'Material', val: weights.material },
      { label: 'Posición', val: weights.position },
      { label: 'Seguridad Rey', val: weights.kingSafety },
      { label: 'Control Centro', val: weights.centerControl },
      { label: 'Castigo Colgadas', val: weights.undefendedPenalty }
    ];
    wBox.innerHTML = weightEntries.map(w => {
      const pct = Math.min(100, Math.round((w.val / 1.6) * 100));
      return `
        <div class="weight-row">
          <div class="weight-label-row"><span>${w.label}</span><span>x${w.val.toFixed(2)}</span></div>
          <div class="weight-bar-bg"><div class="weight-bar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');
  }

  renderGeneticInfo(stats);
  updateEngineInfo();

  const listEl = document.getElementById('patterns-list');
  listEl.innerHTML = '';
  const entries = Object.entries(stats.patterns || {}).filter(([, count]) => count > 0);
  if (entries.length === 0) {
    listEl.innerHTML = '<p style="color:#64748b; font-size:0.7rem;">Sin patrones negativos acumulados.</p>';
  } else {
    entries.forEach(([key, count]) => {
      const div = document.createElement('div');
      div.className = 'pattern-item';
      div.innerHTML = `<strong>${PATTERN_LABELS[key] || key} (${count})</strong>`;
      listEl.appendChild(div);
    });
  }

  const total = stats.goodMoves + stats.inaccuracies + stats.mistakes + stats.blunders;
  const acc = total > 0
    ? Math.round((stats.goodMoves * 100 + stats.inaccuracies * 65 + stats.mistakes * 25) / total)
    : 100;

  document.getElementById('stat-games').textContent = stats.gamesPlayed;
  document.getElementById('stat-accuracy').textContent = `${acc}%`;
  document.getElementById('stat-good').textContent = stats.goodMoves;
  document.getElementById('stat-blunders').textContent = stats.blunders;
}

function renderGeneticInfo(stats) {
  const box = document.getElementById('genetic-info');
  if (!box) return;
  const g = stats.genetic;
  if (!g || !g.best) {
    box.innerHTML = '<span style="color:#64748b;">Aún sin evolucionar. Termina una partida o pulsa «Evolucionar IA».</span>';
    return;
  }
  const bars = g.history.map(v => `<span style="height:${Math.max(6, Math.round(v * 100))}%" title="${v}"></span>`).join('');
  box.innerHTML = `
    <div>Generación <strong>${g.generation}</strong> · mejor aptitud <strong>${g.best.fitness.toFixed(3)}</strong></div>
    <div class="spark">${bars}</div>
    <div style="color:#64748b;">Nivel 3 (Avanzado) usa el mejor genoma.</div>`;
}

async function runEvolution(generations) {
  if (evolving) return;
  evolving = true;
  const btn = document.getElementById('btn-evolve');
  if (btn) { btn.disabled = true; btn.textContent = 'Evolucionando...'; }
  const user = currentUser;
  const stats = dbClient.getStats(user);
  try {
    await evolveGenetic(stats, { generations, popSize: 10 }, () => renderGeneticInfo(stats));
    await dbClient.saveStats(user, stats);
  } catch (e) {
    console.error('Error en el algoritmo genético', e);
  } finally {
    evolving = false;
    if (btn) { btn.disabled = false; btn.textContent = 'Evolucionar IA'; }
    renderGeneticInfo(stats);
    renderStatsTab();
  }
}

/* ----- Fin de partida ----- */
async function finalizeGame(overState, resignedByPlayer = false) {
  if (isGameOver) return;
  isGameOver = true;
  ChessAudio.play('gameover');
  if (timerInterval) clearInterval(timerInterval);

  const durationSec = Math.max(1, Math.floor((Date.now() - gameStartTime) / 1000));
  const stats = dbClient.getStats(currentUser);
  stats.gamesPlayed++;

  let resultText = 'Empate';
  let endReason = overState.type;
  if (resignedByPlayer) {
    resultText = 'Derrota';
    endReason = 'resign';
    stats.losses++;
  } else if (overState.type === 'checkmate') {
    if (overState.winner === playerColor) { resultText = 'Victoria'; stats.wins++; }
    else { resultText = 'Derrota'; stats.losses++; }
  } else {
    stats.draws++;
  }

  const totalMoves = currentGameCounts.good + currentGameCounts.inaccuracy + currentGameCounts.mistake + currentGameCounts.blunder;
  const accuracy = totalMoves > 0
    ? Math.round((currentGameCounts.good * 100 + currentGameCounts.inaccuracy * 65 + currentGameCounts.mistake * 25) / totalMoves)
    : 100;

  stats.styleMetrics.playstyle = detectPlayerStyle(stats).label;
  await dbClient.saveStats(currentUser, stats);

  const gameId = `game_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const gameRecord = {
    id: gameId,
    username: currentUser,
    timestamp: Date.now(),
    dateLabel: new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
    playerColor,
    difficulty: aiDifficulty,
    result: resultText,
    reason: endReason,
    durationSec,
    accuracy,
    styleDetected: stats.styleMetrics.playstyle
  };

  const moveRecords = currentGameMovesLog.map((m, idx) => ({
    moveId: `${gameId}_m${idx + 1}`,
    gameId,
    username: currentUser,
    ply: m.ply,
    color: m.color,
    san: m.san,
    evalLabel: m.evalLabel,
    cpLoss: m.cpLoss || 0,
    pattern: m.pattern || 'ninguno',
    analysisMs: m.analysisMs || 0
  }));

  await dbClient.saveCompletedGame(gameRecord, moveRecords, stats);
  renderStatsTab();
  renderHistoryTab();
  renderDatasetTab();
  refreshStatusBar();

  document.getElementById('gameover-title').textContent = `Partida Finalizada — ${resultText}`;
  document.getElementById('gameover-msg').textContent =
    (DRAW_REASONS[endReason] ? DRAW_REASONS[endReason] + ' ' : '') + `Guardada en el historial de ${currentUser}.`;
  const summaryLines = buildGameSummary(stats, currentGameCounts);
  document.getElementById('gameover-advice').innerHTML =
    '<strong>Recomendaciones:</strong><ul>' + summaryLines.map(l => `<li>${escapeHtml(l)}</li>`).join('') + '</ul>';
  document.getElementById('gameover-summary').innerHTML = `
    <strong>Resultado:</strong> ${resultText}<br/>
    <strong>Precisión:</strong> ${accuracy}% (${totalMoves} jugadas)<br/>
    <strong>Duración:</strong> ${formatDuration(durationSec)}
  `;
  document.getElementById('gameover-modal').classList.add('open');

  // La IA evoluciona en segundo plano con los datos de la partida
  runEvolution(3);
}

/* ----- Nueva partida y sesión ----- */
function startNewGame() {
  playerColor = document.getElementById('select-color').value;
  aiDifficulty = parseInt(document.getElementById('select-difficulty').value, 10);
  assistantTone = document.getElementById('select-tone').value;
  dbClient.savePreferences(currentUser, { color: playerColor, difficulty: aiDifficulty, tone: assistantTone });

  gameEngine.reset();
  selectedSquare = null;
  legalMovesForSelected = [];
  lastMoveObj = null;
  hintMoveObj = null;
  pendingPromotionMove = null;
  isGameOver = false;
  isAIThinking = false;
  currentGameMovesLog = [];
  currentGameCounts = { good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  gameFlags = { king: false, center: false };
  analysisEnabled = true;
  isBusy = false;

  if (timerInterval) clearInterval(timerInterval);
  gameStartTime = Date.now();
  document.getElementById('status-text').dataset.elapsed = '00:00';
  timerInterval = setInterval(() => {
    if (!isGameOver) {
      const sec = Math.floor((Date.now() - gameStartTime) / 1000);
      document.getElementById('status-text').dataset.elapsed = formatDuration(sec);
      refreshStatusBar();
    }
  }, 1000);

  renderMovesTable();
  renderBoard();
  refreshStatusBar();
  renderStatsTab();
  renderHistoryTab();
  renderDatasetTab();

  if (playerColor === 'b') runAITurn();
}

function applyUserSession(username) {
  currentUser = username;
  localStorage.setItem(SESSION_KEY, currentUser);
  document.getElementById('header-username').textContent = currentUser;

  const prefs = dbClient.getPreferences(currentUser);
  playerColor = prefs.color || 'w';
  aiDifficulty = prefs.difficulty || 2;
  assistantTone = prefs.tone || 'sarcastic';
  const engineSel = document.getElementById('select-engine');
  engineSel.value = prefs.engine || 'internal';
  analysisService.setMode(engineSel.value).then(r => {
    if (!r.ok) { engineSel.value = 'internal'; showMessageModal('Stockfish', r.msg); }
    updateEngineInfo();
  });

  document.getElementById('select-color').value = playerColor;
  document.getElementById('select-difficulty').value = String(aiDifficulty);
  document.getElementById('select-tone').value = assistantTone;

  startNewGame();
}

/* ----- Modal de cuenta (login / registro) ----- */
let authMode = 'login';

function openAuthModal() {
  authMode = 'login';
  document.getElementById('auth-current-info').textContent = `Sesión activa: ${currentUser}`;
  document.getElementById('auth-submit-btn').textContent = 'Iniciar Sesión';
  document.getElementById('auth-mode-login').className = 'btn-primary';
  document.getElementById('auth-mode-register').className = '';
  document.getElementById('auth-username').value = '';
  document.getElementById('auth-password').value = '';

  const chipsEl = document.getElementById('registered-users-list');
  chipsEl.innerHTML = '';
  dbClient.listUsernames().forEach(u => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.textContent = u;
    chip.style.fontSize = '0.67rem';
    chip.style.padding = '2px 6px';
    chip.onclick = () => {
      document.getElementById('auth-username').value = u;
      document.getElementById('auth-password').focus();
    };
    chipsEl.appendChild(chip);
  });

  document.getElementById('auth-modal').classList.add('open');
}

/* =========================================================================
   EVENTOS
   ========================================================================= */
document.getElementById('auth-mode-login').addEventListener('click', () => {
  authMode = 'login';
  document.getElementById('auth-submit-btn').textContent = 'Iniciar Sesión';
  document.getElementById('auth-mode-login').className = 'btn-primary';
  document.getElementById('auth-mode-register').className = '';
});

document.getElementById('auth-mode-register').addEventListener('click', () => {
  authMode = 'register';
  document.getElementById('auth-submit-btn').textContent = 'Crear Cuenta';
  document.getElementById('auth-mode-register').className = 'btn-primary';
  document.getElementById('auth-mode-login').className = '';
});

document.getElementById('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = document.getElementById('auth-username').value;
  const p = document.getElementById('auth-password').value;
  const res = authMode === 'login'
    ? await dbClient.loginUser(u, p)
    : await dbClient.registerUser(u, p);

  if (!res.ok) {
    await showMessageModal('Aviso', res.msg);
    return;
  }
  document.getElementById('auth-modal').classList.remove('open');
  applyUserSession(res.username);
});

document.getElementById('btn-xampp-modal').addEventListener('click', () => {
  document.getElementById('xampp-api-url').value = dbClient.apiUrl;
  document.getElementById('xampp-code-preview').textContent = XAMPP_SQL_SCRIPT;
  document.getElementById('xampp-modal').classList.add('open');
});

document.getElementById('btn-copy-sql').addEventListener('click', async () => {
  document.getElementById('xampp-code-preview').textContent = XAMPP_SQL_SCRIPT;
  copyToClipboardFallback(XAMPP_SQL_SCRIPT);
  await showMessageModal('Copiado', 'Script SQL (database.sql) copiado al portapapeles.');
});

document.getElementById('btn-copy-php').addEventListener('click', async () => {
  document.getElementById('xampp-code-preview').textContent = XAMPP_PHP_SCRIPT;
  copyToClipboardFallback(XAMPP_PHP_SCRIPT);
  await showMessageModal('Copiado', 'Código PHP (api.php) copiado al portapapeles.');
});

document.getElementById('btn-test-xampp').addEventListener('click', async () => {
  dbClient.apiUrl = document.getElementById('xampp-api-url').value.trim();
  localStorage.setItem(API_URL_KEY, dbClient.apiUrl);
  const ok = await dbClient.pingXampp();
  await showMessageModal(
    'Estado XAMPP',
    ok ? 'Conexión exitosa con MySQL en XAMPP.' : 'No se detectó XAMPP activo. Se mantiene el guardado local automático.'
  );
});

document.getElementById('btn-close-xampp').addEventListener('click', () => document.getElementById('xampp-modal').classList.remove('open'));
document.getElementById('btn-close-xampp-bottom').addEventListener('click', () => document.getElementById('xampp-modal').classList.remove('open'));
document.getElementById('btn-auth-modal').addEventListener('click', openAuthModal);
document.getElementById('btn-close-auth').addEventListener('click', () => document.getElementById('auth-modal').classList.remove('open'));
document.getElementById('btn-close-replay').addEventListener('click', () => document.getElementById('replay-modal').classList.remove('open'));
document.getElementById('btn-close-replay-bottom').addEventListener('click', () => document.getElementById('replay-modal').classList.remove('open'));

document.getElementById('btn-replay-prev').addEventListener('click', () => {
  if (currentReplayIndex > 0) {
    currentReplayIndex--;
    updateReplayStepUI();
  }
});
document.getElementById('btn-replay-next').addEventListener('click', () => {
  if (currentReplayIndex < currentReplayMoves.length) {
    currentReplayIndex++;
    updateReplayStepUI();
  }
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

document.getElementById('toast-close').addEventListener('click', () => document.getElementById('ai-toast').classList.remove('visible'));
document.getElementById('btn-show-last-toast').addEventListener('click', () => document.getElementById('ai-toast').classList.add('visible'));

document.getElementById('btn-hint').addEventListener('click', async () => {
  if (isGameOver || isAIThinking || isBusy || gameEngine.turn !== playerColor) return;
  const stats = dbClient.getStats(currentUser);
  const weights = computeAdaptedWeights(stats, aiDifficulty);
  const res = minimax(gameEngine, Math.min(2, aiDifficulty), -Infinity, Infinity, playerColor === 'w', weights);
  if (res.move) {
    hintMoveObj = res.move;
    renderBoard();
    const f = 'abcdefgh'[res.move.from.c] + (8 - res.move.from.r);
    const t = 'abcdefgh'[res.move.to.c] + (8 - res.move.to.r);
    await showMessageModal('Pista', `Movimiento sugerido: ${f} a ${t}.`);
  }
});

document.getElementById('btn-undo').addEventListener('click', () => {
  if (isGameOver || isAIThinking || isBusy || gameEngine.snapshots.length === 0) return;
  gameEngine.undoPly();
  if (gameEngine.turn !== playerColor && gameEngine.snapshots.length > 0) gameEngine.undoPly();
  if (currentGameMovesLog.length > 0) currentGameMovesLog.pop();
  if (currentGameMovesLog.length > 0 && gameEngine.turn === playerColor) currentGameMovesLog.pop();
  selectedSquare = null;
  legalMovesForSelected = [];
  hintMoveObj = null;
  renderMovesTable();
  renderBoard();
  refreshStatusBar();
});

document.getElementById('btn-resign').addEventListener('click', async () => {
  if (isGameOver) return;
  const choice = await showMessageModal('Rendirse', '¿Seguro que deseas rendirte?', [
    { text: 'Cancelar', primary: false },
    { text: 'Rendirse', primary: true }
  ]);
  if (choice === 1) await finalizeGame({ type: 'resign', winner: playerColor === 'w' ? 'b' : 'w' }, true);
});

document.getElementById('btn-clear-history').addEventListener('click', async () => {
  const choice = await showMessageModal('Borrar historial', `¿Eliminar historial y estadísticas de ${currentUser}?`, [
    { text: 'Cancelar', primary: false },
    { text: 'Borrar', primary: true }
  ]);
  if (choice === 1) {
    await dbClient.clearUserHistory(currentUser);
    renderStatsTab();
    renderHistoryTab();
    renderDatasetTab();
  }
});

document.getElementById('btn-export-dataset').addEventListener('click', exportDatasetCSV);
document.getElementById('btn-evolve').addEventListener('click', () => runEvolution(6));
document.getElementById('btn-logout').addEventListener('click', () => {
  document.getElementById('auth-modal').classList.remove('open');
  applyUserSession('jugador_demo');
});
document.getElementById('select-engine').addEventListener('change', async (e) => {
  const r = await analysisService.setMode(e.target.value);
  if (!r.ok) { e.target.value = 'internal'; await showMessageModal('Stockfish', r.msg); }
  dbClient.savePreferences(currentUser, { engine: e.target.value });
  updateEngineInfo();
});
document.getElementById('btn-new-game').addEventListener('click', startNewGame);
document.getElementById('btn-modal-new').addEventListener('click', () => {
  document.getElementById('gameover-modal').classList.remove('open');
  startNewGame();
});

document.getElementById('select-color').addEventListener('change', startNewGame);
document.getElementById('select-difficulty').addEventListener('change', () => {
  aiDifficulty = parseInt(document.getElementById('select-difficulty').value, 10);
  dbClient.savePreferences(currentUser, { difficulty: aiDifficulty });
  refreshStatusBar();
  renderStatsTab();
});
document.getElementById('select-tone').addEventListener('change', () => {
  assistantTone = document.getElementById('select-tone').value;
  dbClient.savePreferences(currentUser, { tone: assistantTone });
});

/* ----- Arranque ----- */
window.addEventListener('DOMContentLoaded', async () => {
  await dbClient.init();
  applyUserSession(currentUser);
});
