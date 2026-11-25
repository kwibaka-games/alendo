import type { GameMetadata } from '../../protocol/protocol.js';

export const ALENDO_GAME: GameMetadata = {
  id: 'alendo',
  name: '阿尔林铎棋',
  version: '0.1.0',
  protocol: 1,
  minPlayers: 2,
  maxPlayers: 2,
  description: '三角棋盘上的黑白棋；来源：Hypergryph《来自星尘》中的小游戏。',
  author: 'Hypergryph / kwibaka',
  spectatorChat: true,
};
