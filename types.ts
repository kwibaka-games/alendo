export type AlendoColor = 'black' | 'white';
export type AlendoCell = AlendoColor | null;
export type Point = [number, number];

export interface AlendoBoardCell {
  index: number;
  up: boolean;
  points: Point[];
  cx: number;
  cy: number;
}

export interface AlendoPlayerView {
  userId: string;
  name: string;
  seat: number;
  color: AlendoColor;
  count: number;
}

export interface AlendoResult {
  winners: string[];
  reason: 'resign' | 'board_full' | 'one_color_eliminated' | 'no_moves';
  counts: { black: number; white: number };
  colors: { black: string; white: string };
  board: AlendoCell[];
}

export interface AlendoView {
  schema: 'alendo-v1';
  status: 'waiting' | 'playing' | 'finished';
  board: AlendoCell[];
  cells: AlendoBoardCell[];
  players: AlendoPlayerView[];
  you: { userId: string; color: AlendoColor } | null;
  turn: AlendoColor | null;
  counts: { black: number; white: number };
  result?: AlendoResult;
}

export type AlendoAction =
  | { type: 'place'; index: number; label?: string }
  | { type: 'resign'; label?: string };
