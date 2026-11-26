export const WORLD = { width: 44, height: 44, tile: 32 };

const rect = (x, y, w, h, kind, name) => ({ x, y, w, h, kind, name });

export function createWorld() {
  const buildings = [
    rect(5, 5, 7, 5, 'residential', 'Maple House'),
    rect(18, 4, 8, 6, 'market', 'Marlow Market'),
    rect(32, 6, 6, 8, 'residential', 'Cedar Apartments'),
    rect(4, 18, 8, 7, 'clinic', 'County Clinic'),
    rect(17, 18, 7, 5, 'residential', 'Last Stop Diner'),
    rect(31, 20, 8, 7, 'warehouse', 'Freight Depot'),
    rect(7, 33, 7, 6, 'police', 'Sheriff Substation'),
    rect(21, 33, 8, 6, 'residential', 'Willow House'),
    rect(34, 34, 6, 5, 'gas', 'Horizon Fuel')
  ];
  const roads = [];
  for (let x = 0; x < WORLD.width; x++) roads.push([x, 15], [x, 29]);
  for (let y = 0; y < WORLD.height; y++) roads.push([15, y], [29, y]);
  const roadSet = new Set(roads.map(([x, y]) => `${x},${y}`));
  const trees = [];
  for (let y = 2; y < WORLD.height - 2; y++) {
    for (let x = 2; x < WORLD.width - 2; x++) {
      if (roadSet.has(`${x},${y}`) || buildings.some(b => x >= b.x - 1 && x < b.x + b.w + 1 && y >= b.y - 1 && y < b.y + b.h + 1)) continue;
      const n = Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;
      if (n > 0.88) trees.push({ x: x + .5, y: y + .5, radius: .26 + n * .12 });
    }
  }
  return { buildings, roads: roadSet, trees };
}

export function isBlocked(x, y, world, barricades = {}) {
  if (x < 0.5 || y < 0.5 || x >= WORLD.width - 0.5 || y >= WORLD.height - 0.5) return true;
  for (const tree of world.trees) {
    if (Math.hypot(x - tree.x, y - tree.y) < tree.radius + .18) return true;
  }
  for (const b of world.buildings) {
    const doorX = b.x + b.w / 2;
    const doorY = b.y + b.h;
    const isDoor = Math.abs(y - doorY) < .56 && Math.abs(x - doorX) < .8 && !barricades[b.name];
    const inside = x > b.x + .3 && x < b.x + b.w - .3 && y > b.y + .3 && y < b.y + b.h - .3;
    if (!inside && !isDoor && x > b.x - .3 && x < b.x + b.w + .3 && y > b.y - .3 && y < b.y + b.h + .3) return true;
  }
  return false;
}

export function nearestBuilding(x, y, world, range = 2.2) {
  let best = null;
  let distance = range;
  for (const building of world.buildings) {
    const cx = building.x + building.w / 2;
    const cy = building.y + building.h;
    const d = Math.hypot(x - cx, y - cy);
    if (d < distance) { distance = d; best = building; }
  }
  return best;
}
