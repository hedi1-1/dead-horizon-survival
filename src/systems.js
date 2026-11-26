export const ITEM_DATA = {
  'Canned beans': { weight: .4, type: 'food', hunger: 22 },
  'Bottled water': { weight: .5, type: 'drink', thirst: 34 },
  'Painkillers': { weight: .1, type: 'medical', heal: 8 },
  'Dirty bandage': { weight: .2, type: 'medical', heal: 0, bleed: true },
  'Scrap wood': { weight: 1.2, type: 'material' },
  'Fabric scraps': { weight: .15, type: 'material' },
  'Kitchen knife': { weight: .7, type: 'weapon', damage: 23, durability: 35 },
  'Wooden stake': { weight: .8, type: 'weapon', damage: 19, durability: 18 },
  'Pistol': { weight: 1.1, type: 'firearm', damage: 42, capacity: 8 },
  '9mm rounds': { weight: .1, type: 'ammo' }
};

const LOOT_BY_BUILDING = {
  residential: [['Canned beans', 2], ['Bottled water', 2], ['Painkillers', 1], ['Scrap wood', 2], ['Fabric scraps', 3], ['Kitchen knife', 1]],
  market: [['Canned beans', 8], ['Bottled water', 7], ['Dirty bandage', 2], ['Painkillers', 1], ['Fabric scraps', 3]],
  clinic: [['Dirty bandage', 5], ['Painkillers', 4], ['Bottled water', 2], ['Fabric scraps', 6]],
  warehouse: [['Scrap wood', 8], ['Canned beans', 2], ['Bottled water', 2]],
  police: [['Pistol', 1], ['9mm rounds', 12], ['Kitchen knife', 1], ['Dirty bandage', 2]],
  gas: [['Bottled water', 4], ['Canned beans', 3], ['Scrap wood', 1]]
};

export function createLoot(buildings, random = Math.random) {
  return buildings.map((building, index) => {
    const contents = [];
    for (const [name, amount] of LOOT_BY_BUILDING[building.kind] || LOOT_BY_BUILDING.residential) {
      const count = Math.max(0, Math.round(amount * (.55 + random() * .8)));
      if (count) contents.push({ name, count, freshness: 100 });
    }
    return { id: index, building: building.name, x: building.x + building.w / 2, y: building.y + building.h / 2, contents, searched: false };
  });
}

export function createSurvivor() {
  return {
    x: 8.5, y: 9.4, angle: -Math.PI / 2, health: 100, hunger: 7, thirst: 8, fatigue: 5, stamina: 100,
    stress: 0, bleed: 0, infected: false, facing: { x: 0, y: -1 }, attackCooldown: 0, attackAnim: 0,
    staminaRecoveryDelay: 0, stepTimer: 0, bobTime: 0, weaponMode: 'melee',
    ammoLoaded: 0, fireCooldown: 0, muzzleFlash: 0, recoil: 0,
    inventory: [{ name: 'Canned beans', count: 1, freshness: 100 }, { name: 'Bottled water', count: 1, freshness: 100 }],
    skills: { melee: 0, survival: 0, medical: 0, carpentry: 0 }, kills: 0
  };
}

export function inventoryWeight(items) {
  return items.reduce((sum, item) => sum + (ITEM_DATA[item.name]?.weight || 0) * item.count, 0);
}

export function addItem(player, name, count = 1, freshness = 100) {
  const weight = ITEM_DATA[name]?.weight || 0;
  const allowed = Math.min(count, Math.floor((18 - inventoryWeight(player.inventory) + 1e-6) / weight));
  if (allowed <= 0) return 0;
  const existing = player.inventory.find(item => item.name === name && item.freshness === freshness);
  if (existing) existing.count += allowed;
  else player.inventory.push({ name, count: allowed, freshness });
  return allowed;
}

export function removeItem(player, name, count = 1) {
  const item = player.inventory.find(entry => entry.name === name && entry.count >= count);
  if (!item) return false;
  item.count -= count;
  if (!item.count) player.inventory.splice(player.inventory.indexOf(item), 1);
  return true;
}

export function useItem(player, name) {
  const item = player.inventory.find(entry => entry.name === name && entry.count > 0);
  const data = ITEM_DATA[name];
  if (!item || !data) return false;
  if (data.hunger && player.hunger <= 0) return false;
  if (data.thirst && player.thirst <= 0) return false;
  if (data.heal && player.health >= 100) return false;
  if (data.bleed && !player.bleed) return false;
  if (data.hunger) player.hunger = Math.max(0, player.hunger - data.hunger);
  if (data.thirst) player.thirst = Math.max(0, player.thirst - data.thirst);
  if (data.heal) player.health = Math.min(100, player.health + data.heal);
  if (data.bleed) player.bleed = Math.max(0, player.bleed - 1);
  removeItem(player, name);
  return true;
}

export function updateSurvival(player, dt, hour) {
  const scale = dt / 60;
  player.hunger = Math.min(100, player.hunger + .34 * scale);
  player.thirst = Math.min(100, player.thirst + .55 * scale);
  player.fatigue = Math.min(100, player.fatigue + .22 * scale);
  player.staminaRecoveryDelay = Math.max(0, player.staminaRecoveryDelay - dt);
  if (player.staminaRecoveryDelay <= 0) {
    const recovery = player.fatigue > 75 ? 2 : player.fatigue > 45 ? 3.5 : 6;
    player.stamina = Math.min(100, player.stamina + recovery * dt);
  }
  player.stress = Math.max(0, player.stress - .12 * dt);
  if (player.bleed > 0) {
    player.health = Math.max(0, player.health - .55 * dt);
    player.bleed = Math.max(0, player.bleed - .003 * dt);
  }
  if (player.hunger > 85) player.health = Math.max(0, player.health - .018 * dt);
  if (player.thirst > 85) player.health = Math.max(0, player.health - .035 * dt);
  if (player.fatigue > 75) player.stamina = Math.min(player.stamina, 55);
  for (const item of player.inventory) {
    if (item.freshness !== undefined && item.name === 'Canned beans') item.freshness = Math.max(0, item.freshness - .004 * dt);
  }
  player._lastHour = hour;
}
