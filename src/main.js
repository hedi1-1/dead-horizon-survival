import { createWorld, isBlocked, nearestBuilding } from './world.js';
import { createLoot, createSurvivor, addItem, removeItem, updateSurvival, inventoryWeight } from './systems.js';
import { createZombies, emitNoise, updateZombies } from './entities.js';
import { render } from './render.js';
import { createUI, showMessage, updateHUD, toggleInventory, openCrafting } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const ui = createUI();
const SAVE_KEY = 'dead-horizon-save-v1';
const world = createWorld();
const keys = new Set();
let game = null;
let lastFrame = 0;

function newGame() {
  const player = createSurvivor();
  game = {
    player, zombies: createZombies(world), loot: createLoot(world.buildings), elapsed: 0,
    running: true, paused: false, barricades: {}, noises: [], lastSave: 0, world
  };
  ui.pause.classList.add('hidden');
  ui.panel.classList.add('hidden');
  ui.title.classList.add('hidden'); ui.gameOver.classList.add('hidden'); ui.hud.classList.remove('hidden');
  ui.resume.disabled = true;
  showMessage(ui, 'You woke up alone. Find supplies before nightfall.');
  saveGame();
}

function saveGame() {
  if (!game) return;
  const save = {
    player: game.player, zombies: game.zombies, loot: game.loot, elapsed: game.elapsed,
    barricades: game.barricades, version: 1
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
  catch (error) { showMessage(ui, `Save failed: ${error.message}`); }
}

function resumeGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved || saved.version !== 1 || !saved.player || !Array.isArray(saved.zombies)) throw new Error('Save data is missing or incompatible.');
    if (!Number.isFinite(saved.player.angle)) saved.player.angle = -Math.PI / 2;
    if (!saved.player.facing || !Number.isFinite(saved.player.facing.x) || !Number.isFinite(saved.player.facing.y)) {
      saved.player.facing = { x: Math.cos(saved.player.angle), y: Math.sin(saved.player.angle) };
    }
    if (!Number.isFinite(saved.player.attackAnim)) saved.player.attackAnim = 0;
    if (!Number.isFinite(saved.player.stepTimer)) saved.player.stepTimer = 0;
    if (!Number.isFinite(saved.player.staminaRecoveryDelay)) saved.player.staminaRecoveryDelay = 0;
    if (!Number.isFinite(saved.player.bobTime)) saved.player.bobTime = 0;
    if (!Number.isFinite(saved.player.ammoLoaded)) saved.player.ammoLoaded = 0;
    if (!Number.isFinite(saved.player.fireCooldown)) saved.player.fireCooldown = 0;
    if (!Number.isFinite(saved.player.muzzleFlash)) saved.player.muzzleFlash = 0;
    if (!Number.isFinite(saved.player.recoil)) saved.player.recoil = 0;
    if (!['melee', 'firearm'].includes(saved.player.weaponMode)) saved.player.weaponMode = 'melee';
    game = {
      ...saved, world, running: true, paused: false, noises: [], lastSave: 0
    };
    ui.pause.classList.add('hidden');
    ui.panel.classList.add('hidden');
    ui.title.classList.add('hidden'); ui.gameOver.classList.add('hidden'); ui.hud.classList.remove('hidden');
    showMessage(ui, 'Back in the zone. Keep your head down.');
  } catch (error) {
    showMessage(ui, `Could not resume: ${error.message}`);
    ui.resume.disabled = true;
  }
}

function endGame() {
  game.running = false;
  localStorage.removeItem(SAVE_KEY);
  ui.resume.disabled = true;
  ui.hud.classList.add('hidden');
  ui.gameOver.classList.remove('hidden');
  const survived = Math.floor(game.elapsed / 60);
  ui.deathSummary.textContent = `You survived ${survived} hours and killed ${game.player.kills} infected. The quarantine zone remains.`;
}

function hasLineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const steps = Math.ceil(Math.hypot(dx, dy) / .3);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isBlocked(x1 + dx * t, y1 + dy * t, world, game.barricades)) return false;
  }
  return true;
}

function attack() {
  const p = game.player;
  if (p.attackCooldown > 0 || p.stamina < 12) return;
  p.attackCooldown = .52; p.attackAnim = .52; p.stamina = Math.max(0, p.stamina - 12);
  p.staminaRecoveryDelay = 1.1;
  emitNoise(game.noises, p.x, p.y, 8, 5);
  const weapon = p.weaponMode === 'melee' ? p.inventory.find(item => ['Kitchen knife', 'Wooden stake'].includes(item.name) && item.count) : null;
  const reach = weapon ? 1.55 : 1.25;
  const candidates = game.zombies.map((z, i) => ({ z, i, d: Math.hypot(z.x - p.x, z.y - p.y) }))
    .filter(({ z, d }) => d < reach &&
      ((z.x - p.x) * p.facing.x + (z.y - p.y) * p.facing.y) / d > .45 &&
      hasLineOfSight(p.x, p.y, z.x, z.y))
    .sort((a,b) => a.d - b.d);
  if (!candidates.length) { showMessage(ui, 'Your swing cuts through empty air. The noise carries.'); return; }
  const { z, i } = candidates[0];
  const damage = weapon ? (weapon.name === 'Kitchen knife' ? 26 : 21) : 17;
  z.health -= damage + p.skills.melee * 1.3; z.hitFlash = .18; z.state = 'chase'; z.alert = 10;
  p.skills.melee += .08;
  if (weapon) {
    weapon.durability = (weapon.durability ?? (weapon.name === 'Kitchen knife' ? 35 : 18)) - 1;
    if (weapon.durability <= 0) { removeItem(p, weapon.name); showMessage(ui, `Your ${weapon.name.toLowerCase()} breaks.`); }
    else showMessage(ui, `${weapon.name} strike. ${Math.ceil(z.health)} health left.`);
  } else showMessage(ui, 'You land a desperate blow.');
  if (z.health <= 0) {
    game.zombies.splice(i, 1); p.kills++; p.skills.melee += .5;
    showMessage(ui, `Infected down. ${p.kills} kill${p.kills === 1 ? '' : 's'}.`);
  }
}

function firePistol() {
  const p = game.player;
  if (p.weaponMode !== 'firearm' || !p.inventory.some(item => item.name === 'Pistol')) {
    showMessage(ui, 'No firearm equipped. Press Q to switch weapons.');
    return;
  }
  if (p.fireCooldown > 0) return;
  if (p.ammoLoaded <= 0) {
    showMessage(ui, 'The pistol is empty. Press R to reload.');
    return;
  }
  p.fireCooldown = .32;
  p.muzzleFlash = .09;
  p.angle += (Math.random() - .5) * .045;
  p.facing = { x: Math.cos(p.angle), y: Math.sin(p.angle) };
  p.ammoLoaded--;
  p.stress = Math.min(100, p.stress + 3);
  emitNoise(game.noises, p.x, p.y, 32, 12);
  const candidates = game.zombies.map((z, i) => ({ z, i, d: Math.hypot(z.x - p.x, z.y - p.y) }))
    .filter(({ z, d }) => d < 20 &&
      ((z.x - p.x) * p.facing.x + (z.y - p.y) * p.facing.y) / d > .988 &&
      hasLineOfSight(p.x, p.y, z.x, z.y))
    .sort((a, b) => a.d - b.d);
  if (!candidates.length) {
    showMessage(ui, 'Gunshot echoes through the streets. No target hit.');
    return;
  }
  const { z, i, d } = candidates[0];
  const critical = Math.random() < .08;
  z.health -= (d < 5 ? 48 : 36) * (critical ? 1.8 : 1);
  z.hitFlash = .18; z.state = 'chase'; z.targetX = p.x; z.targetY = p.y; z.alert = 14;
  game.player.skills.aiming = (game.player.skills.aiming || 0) + .08;
  if (z.health <= 0) {
    game.zombies.splice(i, 1); p.kills++;
    showMessage(ui, critical ? 'Clean headshot. Infected down.' : 'Shot lands. Infected down.');
  } else showMessage(ui, critical ? 'Critical hit. The infected staggers.' : 'Hit confirmed. The shot draws more infected.');
}

function reloadPistol() {
  const p = game.player;
  if (p.weaponMode !== 'firearm' || !p.inventory.some(item => item.name === 'Pistol')) {
    showMessage(ui, 'Switch to the pistol before reloading.');
    return;
  }
  const reserve = p.inventory.find(item => item.name === '9mm rounds');
  if (p.ammoLoaded >= 8) return showMessage(ui, 'Magazine is already full.');
  if (!reserve) return showMessage(ui, 'No 9mm rounds left.');
  const loaded = Math.min(8 - p.ammoLoaded, reserve.count);
  removeItem(p, '9mm rounds', loaded);
  p.ammoLoaded += loaded;
  emitNoise(game.noises, p.x, p.y, 2.5, 2);
  showMessage(ui, `Reloaded ${loaded} round${loaded === 1 ? '' : 's'} · ${p.ammoLoaded}/8.`);
}

function switchWeapon() {
  const p = game.player;
  if (!p.inventory.some(item => item.name === 'Pistol')) {
    p.weaponMode = 'melee';
    return showMessage(ui, 'No firearm in your pack.');
  }
  p.weaponMode = p.weaponMode === 'firearm' ? 'melee' : 'firearm';
  showMessage(ui, p.weaponMode === 'firearm' ? 'Pistol ready. Every shot carries.' : 'Pistol lowered. Melee stance.');
}

function scavenge() {
  const p = game.player;
  let nearest = null, dBest = 2.5;
  for (const entry of game.loot) {
    const d = Math.hypot(entry.x - p.x, entry.y - p.y);
    const facing = ((entry.x - p.x) * Math.cos(p.angle) + (entry.y - p.y) * Math.sin(p.angle)) / Math.max(d, .001);
    if (d < dBest && facing > .25 && !entry.searched && hasLineOfSight(p.x, p.y, entry.x, entry.y)) {
      nearest = entry; dBest = d;
    }
  }
  if (!nearest) {
    const building = nearestBuilding(p.x, p.y, world);
    showMessage(ui, building ? `${building.name}: no accessible supplies nearby.` : 'No cache nearby. Look for a gold marker inside a building.');
    return;
  }
  if (!nearest.contents.length) { nearest.searched = true; showMessage(ui, 'Picked clean. Nothing left here.'); return; }
  const found = [];
  for (const item of nearest.contents) {
    const added = addItem(p, item.name, item.count, item.freshness);
    if (added) found.push(`${item.name} ×${added}`);
    item.count -= added;
  }
  nearest.contents = nearest.contents.filter(item => item.count > 0);
  nearest.searched = nearest.contents.length === 0;
  p.skills.survival += .12;
  emitNoise(game.noises, p.x, p.y, 3, 2);
  showMessage(ui, found.length ? `Scavenged ${found.join(', ')}.` : 'Your pack is full. Drop something first.');
}

function treatWounds() {
  const p = game.player;
  const bandage = p.inventory.find(item => item.name === 'Dirty bandage' && item.count > 0);
  if (bandage && p.bleed > 0) {
    p.bleed = 0; p.health = Math.min(100, p.health + 4); p.skills.medical += .4;
    removeItem(p, 'Dirty bandage'); showMessage(ui, 'Bleeding stopped. The bandage was filthy.');
  } else if (p.health < 90) {
    const meds = p.inventory.find(item => item.name === 'Painkillers' && item.count > 0);
    if (meds) { p.health = Math.min(100, p.health + 8); removeItem(p, 'Painkillers'); showMessage(ui, 'Pain eases. You feel slightly better.'); }
    else showMessage(ui, 'You have no medical supplies.');
  } else showMessage(ui, 'No urgent wounds to treat.');
}

function craft(kind) {
  const material = kind === 'bandage' ? 'Fabric scraps' : 'Scrap wood';
  const cost = kind === 'bandage' ? 2 : 3;
  if (!removeItem(game.player, material, cost)) return showMessage(ui, `Need ${cost} ${material.toLowerCase()}.`);
  if (kind === 'bandage') addItem(game.player, 'Dirty bandage', 1);
  else addItem(game.player, 'Wooden stake', 1);
  if (kind === 'bandage') game.player.skills.medical += .1;
  else game.player.skills.carpentry += .1;
  showMessage(ui, kind === 'bandage' ? 'Ripped cloth into a rough bandage.' : 'Carved a wooden stake from scrap.');
}

function barricade() {
  const building = nearestBuilding(game.player.x, game.player.y, world, 2.8);
  if (!building) return showMessage(ui, 'Get closer to a building entrance to barricade it.');
  if (game.barricades[building.name]) return showMessage(ui, `${building.name} is already barricaded.`);
  if (!removeItem(game.player, 'Scrap wood', 3)) return showMessage(ui, 'Need 3 scrap wood to barricade an entrance.');
  game.barricades[building.name] = true;
  game.player.skills.carpentry += .5;
  showMessage(ui, `${building.name} entrance reinforced. The barricade blocks you too.`);
}

function consume() {
  const p = game.player;
  const item = p.inventory.find(entry => (entry.name === 'Bottled water' && p.thirst > 8) || (entry.name === 'Canned beans' && p.hunger > 8));
  if (!item) return showMessage(ui, 'No food or water needed right now.');
  if (item.name === 'Bottled water') { p.thirst = Math.max(0, p.thirst - 34); removeItem(p, item.name); showMessage(ui, 'You drink the water. Keep moving.'); }
  else { p.hunger = Math.max(0, p.hunger - 22); removeItem(p, item.name); showMessage(ui, 'You eat the canned beans.'); }
}

function handleKey(key) {
  if (!game) return;
  const p = game.player;
  if (key === 'Escape') {
    if (!ui.pause.classList.contains('hidden')) { ui.pause.classList.add('hidden'); game.paused = false; }
    else { ui.pause.classList.remove('hidden'); game.paused = true; saveGame(); }
    return;
  }
  if (!game.running || game.paused) return;
  if (key === ' ') attack();
  else if (key.toLowerCase() === 'e') scavenge();
  else if (key.toLowerCase() === 'f') consume();
  else if (key.toLowerCase() === 'h') treatWounds();
  else if (key.toLowerCase() === 'b') barricade();
  else if (key.toLowerCase() === 'g') firePistol();
  else if (key.toLowerCase() === 'r') reloadPistol();
  else if (key.toLowerCase() === 'q') switchWeapon();
  else if (key.toLowerCase() === 'i') toggleInventory(ui, p);
  else if (key.toLowerCase() === 'c') openCrafting(ui, p, craft);
}

window.addEventListener('keydown', event => {
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
  if (!event.repeat) handleKey(event.key);
  keys.add(event.key.toLowerCase());
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', () => {
  if (game && game.running && !game.paused && canvas.requestPointerLock) canvas.requestPointerLock();
});
canvas.addEventListener('mousedown', event => {
  if (event.button === 0 && game && game.running && !game.paused && document.pointerLockElement === canvas) {
    if (game.player.weaponMode === 'firearm') firePistol();
    else attack();
  }
});
canvas.addEventListener('contextmenu', event => event.preventDefault());
window.addEventListener('mousemove', event => {
  if (game && game.running && !game.paused && document.pointerLockElement === canvas) {
    game.player.angle += event.movementX * .0025 + (game.player.recoil || 0);
    game.player.recoil = Math.max(0, (game.player.recoil || 0) - .002);
    game.player.facing = { x: Math.cos(game.player.angle), y: Math.sin(game.player.angle) };
  }
});

function update(dt) {
  if (!game || !game.running || game.paused) return;
  const p = game.player;
  game.elapsed += dt;
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.fireCooldown = Math.max(0, (p.fireCooldown || 0) - dt);
  p.muzzleFlash = Math.max(0, (p.muzzleFlash || 0) - dt);
  if (keys.has('arrowleft')) p.angle -= 1.8 * dt;
  if (keys.has('arrowright')) p.angle += 1.8 * dt;
  const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  let strafe = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  let dx = Math.cos(p.angle) * forward + Math.cos(p.angle + Math.PI / 2) * strafe;
  let dy = Math.sin(p.angle) * forward + Math.sin(p.angle + Math.PI / 2) * strafe;
  p.facing = { x: Math.cos(p.angle), y: Math.sin(p.angle) };
  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    dx /= length; dy /= length;
    const weight = inventoryWeight(p.inventory);
    const encumbrance = Math.max(.58, 1 - Math.max(0, weight - 8) * .035);
    const crouching = keys.has('control');
    const sprinting = !crouching && (keys.has('shift') || keys.has('shiftleft') || keys.has('shiftright')) && forward > 0 && p.stamina > 5 && p.fatigue < 95;
    p.isSprinting = sprinting;
    p.isCrouching = crouching;
    const baseSpeed = p.stamina < 10 || p.fatigue > 90 ? 1.35 : sprinting ? 4.25 : crouching ? 1.35 : 2.65;
    const speed = baseSpeed * encumbrance;
    const nx = p.x + dx * speed * dt, ny = p.y + dy * speed * dt;
    if (!isBlocked(nx, p.y, world, game.barricades)) p.x = nx;
    if (!isBlocked(p.x, ny, world, game.barricades)) p.y = ny;
    if (sprinting) {
      p.stamina = Math.max(0, p.stamina - 17 * dt);
      p.staminaRecoveryDelay = .9;
    } else {
      p.stamina = Math.max(0, p.stamina - (crouching ? 2 : 5) * dt);
    }
    p.bobTime += dt * (sprinting ? 13 : crouching ? 5 : 8);
    p.stepTimer -= dt;
    if (p.stepTimer <= 0) {
      emitNoise(game.noises, p.x, p.y, sprinting ? 8 : crouching ? .9 : 3.2, 1.5);
      p.stepTimer = sprinting ? .34 : crouching ? .9 : .58;
    }
  } else {
    p.isSprinting = false;
    p.isCrouching = keys.has('control');
  }
  p.attackAnim = Math.max(0, p.attackAnim - dt);
  const hour = (8 + game.elapsed / 60) % 24;
  updateSurvival(p, dt, hour);
  for (const noise of game.noises) noise.ttl -= dt;
  game.noises = game.noises.filter(noise => noise.ttl > 0);
  updateZombies(game.zombies, p, world, game.barricades, game.noises, dt, hour >= 19 || hour < 6, zombie => {
    const damage = zombie.type === 'brute' ? 13 : zombie.type === 'runner' ? 11 : 8;
    p.health = Math.max(0, p.health - damage);
    p.bleed = Math.max(p.bleed, .08);
    p.stress = Math.min(100, p.stress + 20);
    game.damageFlash = 1;
    emitNoise(game.noises, p.x, p.y, 6, 3);
    showMessage(ui, `${zombie.type === 'runner' ? 'A fast infected' : 'An infected'} bites you!`);
  });
  game.damageFlash = Math.max(0, (game.damageFlash || 0) - dt * 1.8);
  const cacheNearby = game.loot.some(entry => {
    const distance = Math.hypot(entry.x - p.x, entry.y - p.y);
    const facing = ((entry.x - p.x) * Math.cos(p.angle) + (entry.y - p.y) * Math.sin(p.angle)) / Math.max(distance, .001);
    return !entry.searched && distance < 2.5 && facing > .25 && hasLineOfSight(p.x, p.y, entry.x, entry.y);
  });
  ui.prompt.textContent = cacheNearby ? 'E  SEARCH NEARBY CACHE' :
    p.isSprinting ? 'SPRINTING · LOUD FOOTSTEPS' : p.isCrouching ? 'CROUCHING · QUIET MOVEMENT' : '';
  ui.prompt.classList.toggle('visible', Boolean(ui.prompt.textContent));
  if (game.elapsed - game.lastSave > 20) { saveGame(); game.lastSave = game.elapsed; }
  updateHUD(ui, p, game.elapsed);
  if (p.health <= 0) endGame();
}

function frame(timestamp) {
  const dt = Math.min((timestamp - (lastFrame || timestamp)) / 1000, .05);
  lastFrame = timestamp;
  update(dt);
  if (game) render(ctx, canvas, world, game.player, game.zombies, game.loot, game, game.elapsed);
  else render(ctx, canvas, world, { x: 8.5, y: 9.4, angle: -Math.PI / 2, facing: {x:0,y:-1}, bleed:0 }, [], [], { barricades: {}, noises: [] }, 0);
  requestAnimationFrame(frame);
}

ui.start.addEventListener('click', newGame);
ui.resume.addEventListener('click', resumeGame);
ui.restart.addEventListener('click', newGame);
document.getElementById('continue-button').addEventListener('click', () => { game.paused = false; ui.pause.classList.add('hidden'); canvas.requestPointerLock?.(); });
document.getElementById('save-menu-button').addEventListener('click', () => {
  saveGame(); game.paused = true; game = null;
  ui.pause.classList.add('hidden'); ui.panel.classList.add('hidden');
  ui.hud.classList.add('hidden'); ui.title.classList.remove('hidden'); ui.resume.disabled = false;
});
ui.resume.disabled = !localStorage.getItem(SAVE_KEY);
requestAnimationFrame(frame);
