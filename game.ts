import type { GameToPlatform, PlatformToGame, Seat } from '../../protocol/protocol.js';
import { ALENDO_GAME } from './metadata.js';
import type {
  AlendoAction,
  AlendoBoardCell,
  AlendoCell,
  AlendoColor,
  AlendoResult,
  AlendoView,
  Point,
} from './types.js';

const SIDE = 4;
const H = Math.sqrt(3) / 2;
const EPSILON = 1e-7;

interface LatticePoint {
  i: number;
  j: number;
}

interface BuiltCell extends AlendoBoardCell {
  vertices: LatticePoint[];
  up: boolean;
}

interface Match {
  id: string;
  seats: Seat[];
  board: AlendoCell[];
  colors: Record<AlendoColor, string>;
  turn: AlendoColor;
  status: 'waiting' | 'playing' | 'finished';
  seq: number;
  ready: Set<string>;
  result: AlendoResult | null;
  started: boolean;
}

interface LineRef {
  line: number[];
  position: number;
}

function opposite(color: AlendoColor): AlendoColor {
  return color === 'black' ? 'white' : 'black';
}

function insideHex(point: LatticePoint): boolean {
  return Math.max(Math.abs(point.i), Math.abs(point.j), Math.abs(point.i + point.j)) <= SIDE;
}

function toSvg(point: LatticePoint): Point {
  return [point.i + point.j / 2, -point.j * H];
}

function buildCells(): BuiltCell[] {
  const cells: BuiltCell[] = [];
  for (let i = -SIDE - 1; i <= SIDE + 1; i += 1) {
    for (let j = -SIDE - 1; j <= SIDE + 1; j += 1) {
      const candidates: { up: boolean; vertices: LatticePoint[] }[] = [
        {
          up: true,
          vertices: [
            { i, j },
            { i: i + 1, j },
            { i, j: j + 1 },
          ],
        },
        {
          up: false,
          vertices: [
            { i: i + 1, j },
            { i, j: j + 1 },
            { i: i + 1, j: j + 1 },
          ],
        },
      ];
      for (const candidate of candidates) {
        if (!candidate.vertices.every(insideHex)) continue;
        const points = candidate.vertices.map(toSvg);
        const index = cells.length;
        cells.push({
          index,
          up: candidate.up,
          vertices: candidate.vertices,
          points,
          cx: points.reduce((sum, point) => sum + point[0], 0) / 3,
          cy: points.reduce((sum, point) => sum + point[1], 0) / 3,
        });
      }
    }
  }
  return cells;
}

const CELLS = buildCells();

/**
 * A legal line is a strip of triangles of height sqrt(3)/2. There are three
 * strip families (one per edge orientation), and each cell belongs to exactly
 * one strip in each family. Inside a strip, cells share slanted edges.
 */
function buildLines(cells: BuiltCell[]): number[][] {
  const lines: number[][] = [];
  for (const degrees of [90, 30, 150]) {
    const angle = (degrees * Math.PI) / 180;
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    const tx = -ny;
    const ty = nx;
    const projections = cells.map((cell) => cell.cx * nx + cell.cy * ny);
    const min = Math.min(...projections);
    const groups = new Map<number, { tangent: number; index: number }[]>();
    for (const cell of cells) {
      const normalProjection = cell.cx * nx + cell.cy * ny;
      const tangent = cell.cx * tx + cell.cy * ty;
      const key = Math.floor((normalProjection - min) / H + EPSILON);
      const group = groups.get(key) ?? [];
      group.push({ tangent, index: cell.index });
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      group.sort((a, b) => a.tangent - b.tangent);
      lines.push(group.map((entry) => entry.index));
    }
  }
  return lines;
}

const LINES = buildLines(CELLS);
const CELL_LINES: LineRef[][] = CELLS.map(() => []);
LINES.forEach((line, lineIndex) => {
  line.forEach((cellIndex, position) => {
    CELL_LINES[cellIndex]!.push({ line, position });
  });
});

function initialBoard(): AlendoCell[] {
  const board: AlendoCell[] = Array<AlendoCell>(CELLS.length).fill(null);
  for (const cell of CELLS) {
    if (cell.vertices.some((point) => point.i === 0 && point.j === 0)) {
      board[cell.index] = cell.up ? 'white' : 'black';
    }
  }
  return board;
}

function countDiscs(board: AlendoCell[]): { black: number; white: number } {
  let black = 0;
  let white = 0;
  for (const cell of board) {
    if (cell === 'black') black += 1;
    else if (cell === 'white') white += 1;
  }
  return { black, white };
}

function flipsFor(board: AlendoCell[], index: number, color: AlendoColor): number[] {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS.length || board[index]) return [];
  const opponent = opposite(color);
  const flipped = new Set<number>();
  for (const { line, position } of CELL_LINES[index]!) {
    for (const direction of [-1, 1]) {
      let cursor = position + direction;
      const seen: number[] = [];
      while (cursor >= 0 && cursor < line.length && board[line[cursor]!] === opponent) {
        seen.push(line[cursor]!);
        cursor += direction;
      }
      if (seen.length > 0 && cursor >= 0 && cursor < line.length && board[line[cursor]!] === color) {
        for (const cellIndex of seen) flipped.add(cellIndex);
      }
    }
  }
  return [...flipped];
}

export function legalMoves(board: AlendoCell[], color: AlendoColor): number[] {
  const result: number[] = [];
  for (let index = 0; index < board.length; index += 1) {
    if (!board[index] && flipsFor(board, index, color).length > 0) result.push(index);
  }
  return result;
}

export function alendoBoardInfo(): { cells: BuiltCell[]; lines: number[][]; initial: AlendoCell[] } {
  return { cells: CELLS.map((cell) => ({ ...cell, points: cell.points.map((point) => [...point]) })), lines: LINES.map((line) => [...line]), initial: initialBoard() };
}

export class AlendoMatch {
  private readonly matches = new Map<string, Match>();

  constructor(private readonly send: (message: GameToPlatform) => void) {}

  getMetadata(): typeof ALENDO_GAME {
    return ALENDO_GAME;
  }

  handle(message: PlatformToGame): void {
    switch (message.t) {
      case 'match.create':
        this.create(message.matchId, message.seats, message.settings);
        return;
      case 'player.ready':
        this.ready(message.matchId, message.playerId);
        return;
      case 'action':
        this.action(message.matchId, message.playerId, message.action);
        return;
      case 'player.connection':
        if (message.connected) this.sendViewToPlayer(message.matchId, message.playerId);
        return;
      case 'match.abort':
        this.matches.delete(message.matchId);
        return;
      default:
        return;
    }
  }

  private create(matchId: string, seats: Seat[], settings: Record<string, unknown>): void {
    if (seats.length !== 2) {
      this.send({
        v: 1,
        t: 'error',
        matchId,
        code: 'E_PLAYERS',
        message: '阿尔林铎棋需要正好 2 名玩家',
      });
      return;
    }
    const hostUserId = typeof settings.hostUserId === 'string' ? settings.hostUserId : seats[0]!.userId;
    const hostColor: AlendoColor = settings.hostColor === 'white' ? 'white' : 'black';
    const host = seats.find((seat) => seat.userId === hostUserId) ?? seats[0]!;
    const other = seats.find((seat) => seat.userId !== host.userId)!;
    const colors = {
      [hostColor]: host.userId,
      [opposite(hostColor)]: other.userId,
    } as Record<AlendoColor, string>;
    const match: Match = {
      id: matchId,
      seats,
      board: initialBoard(),
      colors,
      turn: 'black',
      status: 'waiting',
      seq: 1,
      ready: new Set(),
      result: null,
      started: false,
    };
    this.matches.set(matchId, match);
    this.sendViews(match);
  }

  private ready(matchId: string, playerId: string): void {
    const match = this.matches.get(matchId);
    if (!match || match.started) return;
    if (!match.seats.some((seat) => seat.userId === playerId)) return;
    match.ready.add(playerId);
    if (match.seats.every((seat) => match.ready.has(seat.userId))) {
      match.started = true;
      match.status = 'playing';
      this.send({ v: 1, t: 'match.started', matchId });
      this.sendViews(match);
    }
  }

  private action(matchId: string, playerId: string, action: unknown): void {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'playing' || !match.started) return;
    const color = this.colorOf(match, playerId);
    if (!color) return;
    if (!action || typeof action !== 'object') {
      this.error(matchId, playerId, 'E_ILLEGAL', '动作格式错误');
      return;
    }
    const type = (action as { type?: unknown }).type;

    if (type === 'resign') {
      match.seq += 1;
      this.finish(match, 'resign', opposite(color));
      return;
    }
    if (type !== 'place') {
      this.error(matchId, playerId, 'E_ILLEGAL', '只支持 place 或 resign');
      return;
    }
    if (match.turn !== color) {
      this.error(matchId, playerId, 'E_TURN', '还没轮到你');
      return;
    }
    const index = Number((action as { index?: unknown }).index);
    if (!Number.isInteger(index) || index < 0 || index >= CELLS.length) {
      this.error(matchId, playerId, 'E_ILLEGAL', '落子位置不合法');
      return;
    }
    const flipped = flipsFor(match.board, index, color);
    if (flipped.length === 0) {
      this.error(matchId, playerId, 'E_ILLEGAL', '这一步不能夹住对方棋子');
      return;
    }

    match.board[index] = color;
    for (const flippedIndex of flipped) match.board[flippedIndex] = color;
    match.seq += 1;
    const counts = countDiscs(match.board);

    if (counts[opposite(color)] === 0) {
      this.finish(match, 'one_color_eliminated', color);
      return;
    }
    if (match.board.every((cell) => cell !== null)) {
      this.finish(match, 'board_full');
      return;
    }

    const opponent = opposite(color);
    if (legalMoves(match.board, opponent).length > 0) {
      match.turn = opponent;
    } else if (legalMoves(match.board, color).length > 0) {
      match.turn = color;
    } else {
      this.finish(match, 'no_moves');
      return;
    }
    this.sendViews(match);
  }

  private finish(match: Match, reason: AlendoResult['reason'], forcedWinner?: AlendoColor): void {
    const counts = countDiscs(match.board);
    let winners: string[] = [];
    if (forcedWinner) {
      winners = [match.colors[forcedWinner]];
    } else if (counts.black > counts.white) {
      winners = [match.colors.black];
    } else if (counts.white > counts.black) {
      winners = [match.colors.white];
    }
    const result: AlendoResult = {
      winners,
      reason,
      counts,
      colors: { ...match.colors },
      board: [...match.board],
    };
    match.status = 'finished';
    match.result = result;
    this.sendViews(match);
    this.send({ v: 1, t: 'result', matchId: match.id, result });
  }

  private colorOf(match: Match, userId: string): AlendoColor | null {
    if (match.colors.black === userId) return 'black';
    if (match.colors.white === userId) return 'white';
    return null;
  }

  private viewFor(match: Match, userId: string | null): AlendoView {
    const counts = countDiscs(match.board);
    return {
      schema: 'alendo-v1',
      status: match.status,
      board: [...match.board],
      cells: CELLS.map((cell) => ({
        index: cell.index,
        up: cell.up,
        points: cell.points.map((point) => [...point] as Point),
        cx: cell.cx,
        cy: cell.cy,
      })),
      players: match.seats.map((seat) => {
        const color = this.colorOf(match, seat.userId)!;
        return {
          userId: seat.userId,
          name: seat.name,
          seat: seat.seat,
          color,
          count: counts[color],
        };
      }),
      you: userId ? { userId, color: this.colorOf(match, userId)! } : null,
      turn: match.status === 'playing' ? match.turn : null,
      counts,
      ...(match.result ? { result: match.result } : {}),
    };
  }

  private actionsFor(match: Match, userId: string): AlendoAction[] {
    if (match.status !== 'playing') return [];
    const color = this.colorOf(match, userId);
    if (!color) return [];
    const actions: AlendoAction[] = [];
    if (match.turn === color) {
      for (const index of legalMoves(match.board, color)) {
        actions.push({ type: 'place', index, label: `落子 #${index}` });
      }
    }
    actions.push({ type: 'resign', label: '认输' });
    return actions;
  }

  private sendViews(match: Match): void {
    for (const seat of match.seats) {
      this.send({
        v: 1,
        t: 'view',
        matchId: match.id,
        to: `player:${seat.userId}`,
        seq: match.seq,
        view: this.viewFor(match, seat.userId),
        actions: this.actionsFor(match, seat.userId),
      });
    }
    this.send({
      v: 1,
      t: 'view',
      matchId: match.id,
      to: 'spectator',
      seq: match.seq,
      view: this.viewFor(match, null),
      actions: [],
    });
  }

  private sendViewToPlayer(matchId: string, playerId: string): void {
    const match = this.matches.get(matchId);
    if (!match) return;
    if (!this.colorOf(match, playerId)) return;
    this.send({
      v: 1,
      t: 'view',
      matchId,
      to: `player:${playerId}`,
      seq: match.seq,
      view: this.viewFor(match, playerId),
      actions: this.actionsFor(match, playerId),
    });
  }

  private error(matchId: string, playerId: string, code: string, message: string): void {
    this.send({ v: 1, t: 'error', matchId, playerId, code, message });
  }
}
