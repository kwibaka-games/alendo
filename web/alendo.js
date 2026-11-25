/**
 * 阿尔林铎棋 browser module.
 * Board is an SVG triangular tiling; the server sends cell polygons + state.
 * Move hints are intentionally forced on for this game.
 */

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function colorName(color) {
  return color === 'black' ? '黑棋' : '白棋';
}

function playerName(view, userId) {
  return view.players.find((player) => player.userId === userId)?.name || userId;
}

function svgPoint(point) {
  return `${point[0]},${point[1]}`;
}

export function render(container, { view, actions, myUserId, onAction }) {
  container.replaceChildren();
  const root = el('div', 'alendo-shell');
  if (!view || view.schema !== 'alendo-v1') {
    root.appendChild(el('p', 'muted', '等待阿尔林铎棋视图…'));
    container.appendChild(root);
    return;
  }

  const spectator = !view.you;
  const myColor = view.you?.color || null;
  const myTurn = view.status === 'playing' && view.turn === myColor;
  const places = new Map(
    (actions || [])
      .filter((action) => action?.type === 'place' && Number.isInteger(action.index))
      .map((action) => [action.index, action]),
  );
  const resign = (actions || []).find((action) => action?.type === 'resign');

  const header = el('div', 'alendo-header');
  const score = el('div', 'alendo-score');
  score.appendChild(el('span', 'alendo-count black', `● 黑 ${view.counts.black}`));
  score.appendChild(el('span', 'alendo-count white', `○ 白 ${view.counts.white}`));
  header.appendChild(score);
  header.appendChild(
    el('span', 'alendo-you', myColor ? `你执${colorName(myColor)}` : '观战中'),
  );
  header.appendChild(
    el(
      'span',
      'alendo-turn',
      view.status === 'playing'
        ? `${colorName(view.turn)}回合${myTurn ? ' · 轮到你' : ''}`
        : view.status === 'finished'
          ? '对局结束'
          : '等待双方准备',
    ),
  );
  root.appendChild(header);

  const tools = el('div', 'alendo-tools');
  if (!spectator && view.status === 'playing') {
    tools.appendChild(el('span', 'alendo-hint-note', '提示：强制开启'));
    if (resign) {
      const resignButton = el('button', 'alendo-button danger', '认输');
      resignButton.type = 'button';
      resignButton.addEventListener('click', () => {
        if (window.confirm('确定认输吗？')) onAction({ type: 'resign' });
      });
      tools.appendChild(resignButton);
    }
  }
  root.appendChild(tools);

  const cells = view.cells || [];
  const xs = cells.flatMap((cell) => cell.points.map((point) => point[0]));
  const ys = cells.flatMap((cell) => cell.points.map((point) => point[1]));
  const minX = Math.min(...xs) - 0.2;
  const maxX = Math.max(...xs) + 0.2;
  const minY = Math.min(...ys) - 0.2;
  const maxY = Math.max(...ys) + 0.2;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'alendo-board');
  svg.setAttribute('viewBox', `${minX} ${minY} ${maxX - minX} ${maxY - minY}`);
  svg.setAttribute('role', 'grid');

  for (const cell of cells) {
    const value = view.board?.[cell.index] ?? null;
    const placeAction = places.get(cell.index);
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', cell.points.map(svgPoint).join(' '));
    polygon.setAttribute('class', `alendo-cell${value ? ` ${value}` : ''}${placeAction && myTurn ? ' playable' : ''}`);
    if (placeAction && myTurn) {
      polygon.setAttribute('tabindex', '0');
      polygon.addEventListener('click', () => onAction(placeAction));
      polygon.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onAction(placeAction);
        }
      });
    }
    svg.appendChild(polygon);
    if (value) {
      const disc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      disc.setAttribute('cx', String(cell.cx));
      disc.setAttribute('cy', String(cell.cy));
      disc.setAttribute('r', '0.23');
      disc.setAttribute('class', `alendo-disc ${value}`);
      svg.appendChild(disc);
    } else if (myTurn && placeAction) {
      // Forced hint: a gold marker, visually distinct from both disc colors.
      const hint = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      hint.setAttribute('cx', String(cell.cx));
      hint.setAttribute('cy', String(cell.cy));
      hint.setAttribute('r', '0.075');
      hint.setAttribute('class', 'alendo-hint');
      svg.appendChild(hint);
    }
  }
  root.appendChild(svg);

  const legend = el('div', 'alendo-legend');
  for (const player of view.players) {
    legend.appendChild(
      el(
        'span',
        `alendo-player ${player.color}`,
        `${player.name} · ${colorName(player.color)} · ${player.count}`,
      ),
    );
  }
  root.appendChild(legend);
  root.appendChild(el('p', 'alendo-source', '规则来源：Hypergryph《来自星尘》中的小游戏「阿尔林铎棋」'));

  if (view.result) {
    const result = el('div', 'alendo-result');
    const reason = {
      resign: '认输',
      board_full: '棋盘已填满',
      one_color_eliminated: '一方棋子被吃光',
      no_moves: '双方均无合法落子',
    }[view.result.reason] || view.result.reason;
    const winnerText = view.result.winners.length
      ? `${view.result.winners.map((id) => playerName(view, id)).join('、')} 获胜`
      : '平局';
    result.appendChild(el('strong', '', winnerText));
    result.appendChild(el('span', 'muted', `${reason} · 黑 ${view.counts.black} / 白 ${view.counts.white}`));
    root.appendChild(result);
  }

  container.appendChild(root);
}
