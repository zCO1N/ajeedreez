/* =========================================================================
   chessEngine.js — PIEZAS SVG + MOTOR DE REGLAS DE AJEDREZ
   ========================================================================= */

/* ----- Piezas vectoriales (estilo torneo Staunton) ----- */
const PIECE_NAMES = { K: 'Rey', Q: 'Dama', R: 'Torre', B: 'Alfil', N: 'Caballo', P: 'Peón' };

function getPieceSVG(color, type) {
  const fill = color === 'w' ? '#ffffff' : '#1e242b';
  const stroke = color === 'w' ? '#1e242b' : '#0b0e11';
  const detail = color === 'w' ? '#1e242b' : '#cbd5e1';

  const shapes = {
    P: `<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`,
    R: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/>
          <path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/>
          <path d="M11 14h23" fill="none" stroke="${detail}" stroke-width="1.3"/>
        </g>`,
    N: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/>
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/>
          <circle cx="15" cy="14.5" r="1.1" fill="${detail}" stroke="none"/>
        </g>`,
    B: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z"/>
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>
          <circle cx="22.5" cy="8" r="2.2"/>
          <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none" stroke="${detail}" stroke-width="1.5"/>
        </g>`,
    Q: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/><circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/>
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14l2 12z"/>
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="${detail}" stroke-width="1.4"/>
        </g>`,
    K: `<g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22.5 11.63V6M20 8h5" fill="none"/>
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/>
          <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke="${detail}" stroke-width="1.4"/>
        </g>`
  };

  return `<svg class="piece-svg" viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg">${shapes[type]}</svg>`;
}

/* ----- Motor de reglas ----- */
class ChessEngine {
  constructor() { this.reset(); }

  reset() {
    this.board = [
      [{c:'b',t:'R'},{c:'b',t:'N'},{c:'b',t:'B'},{c:'b',t:'Q'},{c:'b',t:'K'},{c:'b',t:'B'},{c:'b',t:'N'},{c:'b',t:'R'}],
      Array(8).fill(null).map(() => ({c:'b',t:'P'})),
      Array(8).fill(null), Array(8).fill(null), Array(8).fill(null), Array(8).fill(null),
      Array(8).fill(null).map(() => ({c:'w',t:'P'})),
      [{c:'w',t:'R'},{c:'w',t:'N'},{c:'w',t:'B'},{c:'w',t:'Q'},{c:'w',t:'K'},{c:'w',t:'B'},{c:'w',t:'N'},{c:'w',t:'R'}]
    ];
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null;
    this.halfmove = 0;          // contador para la regla de 50 movimientos
    this.startTurn = 'w';
    this.fullmoveStart = 1;
    this.history = [];
    this.snapshots = [];
    this.posKeys = [this.positionKey()];   // para la triple repetición
  }

  /* ---------- FEN / claves de posición ---------- */
  positionKey() {
    let s = '';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        s += p ? (p.c === 'w' ? p.t : p.t.toLowerCase()) : '.';
      }
    }
    const ep = this.enPassant ? `${this.enPassant.r}${this.enPassant.c}` : '-';
    const ca = this.castling;
    return `${s}|${this.turn}|${ca.wK ? 1 : 0}${ca.wQ ? 1 : 0}${ca.bK ? 1 : 0}${ca.bQ ? 1 : 0}|${ep}`;
  }

  toFEN() {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let row = '', empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p.c === 'w' ? p.t : p.t.toLowerCase();
      }
      if (empty) row += empty;
      rows.push(row);
    }
    const ca = this.castling;
    const cast = (ca.wK ? 'K' : '') + (ca.wQ ? 'Q' : '') + (ca.bK ? 'k' : '') + (ca.bQ ? 'q' : '') || '-';
    const ep = this.enPassant ? 'abcdefgh'[this.enPassant.c] + (8 - this.enPassant.r) : '-';
    const full = this.fullmoveStart + Math.floor((this.history.length + (this.startTurn === 'b' ? 1 : 0)) / 2);
    return `${rows.join('/')} ${this.turn} ${cast} ${ep} ${this.halfmove} ${full}`;
  }

  fromFEN(fen) {
    const [pos, turn, cast, ep, half, full] = fen.trim().split(/\s+/);
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    pos.split('/').forEach((row, r) => {
      let c = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) c += parseInt(ch, 10);
        else { board[r][c] = { c: ch === ch.toUpperCase() ? 'w' : 'b', t: ch.toUpperCase() }; c++; }
      }
    });
    this.board = board;
    this.turn = turn === 'b' ? 'b' : 'w';
    const cs = cast || '-';
    this.castling = { wK: cs.includes('K'), wQ: cs.includes('Q'), bK: cs.includes('k'), bQ: cs.includes('q') };
    this.enPassant = ep && ep !== '-' ? { r: 8 - parseInt(ep[1], 10), c: 'abcdefgh'.indexOf(ep[0]) } : null;
    this.halfmove = parseInt(half || '0', 10) || 0;
    this.history = [];
    this.snapshots = [];
    this.startTurn = this.turn;
    this.fullmoveStart = parseInt(full || '1', 10) || 1;
    this.posKeys = [this.positionKey()];
    return this;
  }

  moveToUCI(m) {
    const f = 'abcdefgh';
    return f[m.from.c] + (8 - m.from.r) + f[m.to.c] + (8 - m.to.r) + (m.promotion ? m.promotion.toLowerCase() : '');
  }

  findMoveByUCI(uci, color = this.turn) {
    return this.getLegalMoves(color).find(m => this.moveToUCI(m) === uci) || null;
  }

  cloneState() {
    return {
      board: this.board.map(r => r.map(c => c ? { ...c } : null)),
      turn: this.turn,
      castling: { ...this.castling },
      enPassant: this.enPassant ? { ...this.enPassant } : null,
      halfmove: this.halfmove
    };
  }

  restoreState(snap) {
    this.board = snap.board.map(r => r.map(c => c ? { ...c } : null));
    this.turn = snap.turn;
    this.castling = { ...snap.castling };
    this.enPassant = snap.enPassant ? { ...snap.enPassant } : null;
    this.halfmove = snap.halfmove || 0;
  }

  inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }

  findKing(color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (p && p.c === color && p.t === 'K') return { r, c };
      }
    }
    return null;
  }

  isSquareAttacked(r, c, byColor) {
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) {
      const pr = r + pawnDir, pc = c + dc;
      if (this.inBounds(pr, pc) && this.board[pr][pc]?.c === byColor && this.board[pr][pc]?.t === 'P') return true;
    }
    const knightOffsets = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of knightOffsets) {
      const nr = r + dr, nc = c + dc;
      if (this.inBounds(nr, nc) && this.board[nr][nc]?.c === byColor && this.board[nr][nc]?.t === 'N') return true;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (this.inBounds(nr, nc) && this.board[nr][nc]?.c === byColor && this.board[nr][nc]?.t === 'K') return true;
      }
    }
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      let nr = r + dr, nc = c + dc;
      while (this.inBounds(nr, nc)) {
        const p = this.board[nr][nc];
        if (p) { if (p.c === byColor && (p.t === 'R' || p.t === 'Q')) return true; break; }
        nr += dr; nc += dc;
      }
    }
    for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
      let nr = r + dr, nc = c + dc;
      while (this.inBounds(nr, nc)) {
        const p = this.board[nr][nc];
        if (p) { if (p.c === byColor && (p.t === 'B' || p.t === 'Q')) return true; break; }
        nr += dr; nc += dc;
      }
    }
    return false;
  }

  isInCheck(color) {
    const k = this.findKing(color);
    return k ? this.isSquareAttacked(k.r, k.c, color === 'w' ? 'b' : 'w') : false;
  }

  generatePseudoMoves(color) {
    const moves = [];
    const enemy = color === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p || p.c !== color) continue;

        if (p.t === 'P') {
          const dir = color === 'w' ? -1 : 1;
          const startRow = color === 'w' ? 6 : 1;
          const promoRow = color === 'w' ? 0 : 7;
          if (this.inBounds(r + dir, c) && !this.board[r + dir][c]) {
            if (r + dir === promoRow) {
              ['Q','R','B','N'].forEach(prom => moves.push({ from:{r,c}, to:{r:r+dir,c}, promotion:prom }));
            } else {
              moves.push({ from:{r,c}, to:{r:r+dir,c} });
              if (r === startRow && !this.board[r + 2 * dir][c]) {
                moves.push({ from:{r,c}, to:{r:r+2*dir,c}, doublePawn:true });
              }
            }
          }
          for (const dc of [-1, 1]) {
            const nr = r + dir, nc = c + dc;
            if (!this.inBounds(nr, nc)) continue;
            const target = this.board[nr][nc];
            if (target && target.c === enemy) {
              if (nr === promoRow) {
                ['Q','R','B','N'].forEach(prom => moves.push({ from:{r,c}, to:{r:nr,c:nc}, captured:target, promotion:prom }));
              } else {
                moves.push({ from:{r,c}, to:{r:nr,c:nc}, captured:target });
              }
            } else if (this.enPassant && this.enPassant.r === nr && this.enPassant.c === nc) {
              moves.push({ from:{r,c}, to:{r:nr,c:nc}, enPassant:true, captured:{c:enemy,t:'P'} });
            }
          }
        } else if (p.t === 'N') {
          for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
            const nr = r + dr, nc = c + dc;
            if (this.inBounds(nr, nc) && (!this.board[nr][nc] || this.board[nr][nc].c === enemy)) {
              moves.push({ from:{r,c}, to:{r:nr,c:nc}, captured:this.board[nr][nc]||null });
            }
          }
        } else if (['B','R','Q'].includes(p.t)) {
          const dirs = [];
          if (p.t === 'B' || p.t === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
          if (p.t === 'R' || p.t === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
          for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            while (this.inBounds(nr, nc)) {
              const target = this.board[nr][nc];
              if (!target) moves.push({ from:{r,c}, to:{r:nr,c:nc} });
              else { if (target.c === enemy) moves.push({ from:{r,c}, to:{r:nr,c:nc}, captured:target }); break; }
              nr += dr; nc += dc;
            }
          }
        } else if (p.t === 'K') {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = r + dr, nc = c + dc;
              if (this.inBounds(nr, nc) && (!this.board[nr][nc] || this.board[nr][nc].c === enemy)) {
                moves.push({ from:{r,c}, to:{r:nr,c:nc}, captured:this.board[nr][nc]||null });
              }
            }
          }
          const homeRow = color === 'w' ? 7 : 0;
          if (r === homeRow && c === 4 && !this.isInCheck(color)) {
            if (this.castling[color+'K'] && this.board[homeRow][7]?.t === 'R' && this.board[homeRow][7]?.c === color && !this.board[homeRow][5] && !this.board[homeRow][6] &&
                !this.isSquareAttacked(homeRow,5,enemy) && !this.isSquareAttacked(homeRow,6,enemy)) {
              moves.push({ from:{r,c}, to:{r:homeRow,c:6}, castling:'K' });
            }
            if (this.castling[color+'Q'] && this.board[homeRow][0]?.t === 'R' && this.board[homeRow][0]?.c === color && !this.board[homeRow][3] && !this.board[homeRow][2] && !this.board[homeRow][1] &&
                !this.isSquareAttacked(homeRow,3,enemy) && !this.isSquareAttacked(homeRow,2,enemy)) {
              moves.push({ from:{r,c}, to:{r:homeRow,c:2}, castling:'Q' });
            }
          }
        }
      }
    }
    return moves;
  }

  applyRawMove(move) {
    const piece = this.board[move.from.r][move.from.c];
    const color = piece.c;
    if (move.enPassant) this.board[move.from.r][move.to.c] = null;
    if (move.castling === 'K') { this.board[move.from.r][5] = this.board[move.from.r][7]; this.board[move.from.r][7] = null; }
    if (move.castling === 'Q') { this.board[move.from.r][3] = this.board[move.from.r][0]; this.board[move.from.r][0] = null; }

    this.board[move.to.r][move.to.c] = move.promotion ? { c: color, t: move.promotion } : piece;
    this.board[move.from.r][move.from.c] = null;

    if (piece.t === 'K') { this.castling[color+'K'] = false; this.castling[color+'Q'] = false; }
    if (piece.t === 'R') {
      if (move.from.r === 7 && move.from.c === 0) this.castling.wQ = false;
      if (move.from.r === 7 && move.from.c === 7) this.castling.wK = false;
      if (move.from.r === 0 && move.from.c === 0) this.castling.bQ = false;
      if (move.from.r === 0 && move.from.c === 7) this.castling.bK = false;
    }
    // Si se captura una torre en su casilla inicial, se pierde ese derecho de enroque
    if (move.captured && move.captured.t === 'R') {
      if (move.to.r === 7 && move.to.c === 0) this.castling.wQ = false;
      if (move.to.r === 7 && move.to.c === 7) this.castling.wK = false;
      if (move.to.r === 0 && move.to.c === 0) this.castling.bQ = false;
      if (move.to.r === 0 && move.to.c === 7) this.castling.bK = false;
    }
    this.halfmove = (piece.t === 'P' || move.captured) ? 0 : this.halfmove + 1;
    this.enPassant = move.doublePawn ? { r: (move.from.r + move.to.r)/2, c: move.from.c } : null;
    this.turn = color === 'w' ? 'b' : 'w';
  }

  getLegalMoves(color = this.turn) {
    const legal = [];
    for (const m of this.generatePseudoMoves(color)) {
      const snap = this.cloneState();
      this.applyRawMove(m);
      if (!this.isInCheck(color)) legal.push(m);
      this.restoreState(snap);
    }
    return legal;
  }

  getLegalMovesForSquare(r, c) {
    return this.getLegalMoves(this.turn).filter(m => m.from.r === r && m.from.c === c);
  }

  moveToSAN(move, boardBefore) {
    if (move.castling === 'K') return 'O-O';
    if (move.castling === 'Q') return 'O-O-O';
    const files = 'abcdefgh';
    const piece = boardBefore[move.from.r][move.from.c];
    const dest = files[move.to.c] + (8 - move.to.r);
    const prefix = piece.t === 'P' ? '' : ({ N:'C', B:'A', R:'T', Q:'D', K:'R' }[piece.t]);
    const cap = move.captured ? (piece.t === 'P' ? files[move.from.c] + 'x' : 'x') : '';
    const promo = move.promotion ? '=' + ({ N:'C', B:'A', R:'T', Q:'D' }[move.promotion]) : '';
    return `${prefix}${cap}${dest}${promo}`;
  }

  executeMove(move) {
    const snap = this.cloneState();
    this.snapshots.push(snap);
    const sanBase = this.moveToSAN(move, snap.board);
    const movedPiece = snap.board[move.from.r][move.from.c];
    this.applyRawMove(move);
    this.posKeys.push(this.positionKey());

    const nextLegal = this.getLegalMoves(this.turn);
    const givesCheck = this.isInCheck(this.turn);
    const suffix = nextLegal.length === 0 && givesCheck ? '#' : (givesCheck ? '+' : '');
    const record = {
      ply: this.history.length + 1,
      color: movedPiece.c,
      pieceType: movedPiece.t,
      from: { ...move.from },
      to: { ...move.to },
      captured: move.captured ? move.captured.t : null,
      san: sanBase + suffix,
      givesCheck
    };
    this.history.push(record);
    return record;
  }

  undoPly() {
    if (this.snapshots.length === 0) return false;
    this.restoreState(this.snapshots.pop());
    this.history.pop();
    this.posKeys.pop();
    return true;
  }

  /* ---------- Reglas de tablas ---------- */
  insufficientMaterial() {
    const pieces = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (p && p.t !== 'K') pieces.push({ t: p.t, sq: (r + c) % 2 });
      }
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1) return pieces[0].t === 'B' || pieces[0].t === 'N';
    return pieces.every(p => p.t === 'B') && pieces.every(p => p.sq === pieces[0].sq);
  }

  getDrawReason() {
    if (this.insufficientMaterial()) return 'insufficient';
    if (this.halfmove >= 100) return 'fifty';
    const key = this.posKeys[this.posKeys.length - 1];
    if (this.posKeys.filter(k => k === key).length >= 3) return 'repetition';
    return null;
  }

  getGameOverState(includeDraws = true) {
    if (this.getLegalMoves(this.turn).length === 0) {
      return this.isInCheck(this.turn)
        ? { type: 'checkmate', winner: this.turn === 'w' ? 'b' : 'w' }
        : { type: 'stalemate', winner: null };
    }
    if (includeDraws) {
      const reason = this.getDrawReason();
      if (reason) return { type: reason, winner: null };
    }
    return null;
  }
}
