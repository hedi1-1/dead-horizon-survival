import { isBlocked } from './world.js';

export function createZombies(world, population = 22) {
  const types = ['walker', 'walker', 'walker', 'runner', 'brute'];
  const zombies = [];
  for (let i = 0; i < population; i++) {
    let x, y, tries = 0;
    do {
      x = 2 + Math.random() * 40;
      y = 2 + Math.random() * 40;
      tries++;
    } while (tries < 100 && (
      Math.hypot(x - 8.5, y - 9.4) < 14 ||
      isBlocked(x, y, world) ||
      world.buildings.some(building => x > building.x && x < building.x + building.w && y > building.y && y < building.y + building.h)
    ));
    const type = types[Math.floor(Math.random() * types.length)];
    zombies.push({
      x, y, type, health: type === 'brute' ? 85 : 46, speed: type === 'runner' ? 2.1 : type === 'brute' ? .62 : .9,
      state: 'wander', targetX: x, targetY: y, alert: 0, attackCooldown: 0, wanderTimer: 0, hitFlash: 0,
      radius: type === 'brute' ? .34 : .24
    });
  }
  return zombies;
}

export function emitNoise(noises, x, y, radius, duration = 8) {
  noises.push({ x, y, radius, ttl: duration, max: duration });
}

function move(z, dx, dy, world, barricades, dt) {
  const length = Math.hypot(dx, dy) || 1;
  const nx = z.x + dx / length * z.speed * dt;
  const ny = z.y + dy / length * z.speed * dt;
  let moved = false;
  if (!isBlocked(nx, z.y, world, barricades)) { z.x = nx; moved = true; }
  if (!isBlocked(z.x, ny, world, barricades)) { z.y = ny; moved = true; }
  return moved;
}

function hasLineOfSight(x1, y1, x2, y2, world, barricades) {
  const dx = x2 - x1, dy = y2 - y1;
  const steps = Math.ceil(Math.hypot(dx, dy) / .35);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isBlocked(x1 + dx * t, y1 + dy * t, world, barricades)) return false;
  }
  return true;
}

export function updateZombies(zombies, player, world, barricades, noises, dt, isNight, onAttack) {
  for (const z of zombies) {
    z.attackCooldown = Math.max(0, z.attackCooldown - dt);
    z.hitFlash = Math.max(0, z.hitFlash - dt);
    const distance = Math.hypot(player.x - z.x, player.y - z.y);
    const sightRange = (isNight ? 4.8 : 8.5) * (player.isCrouching ? .55 : 1);
    if (distance < sightRange && (distance < 1.3 || Math.random() < .08) &&
      hasLineOfSight(player.x, player.y, z.x, z.y, world, barricades)) {
      z.state = 'chase';
      z.targetX = player.x; z.targetY = player.y;
      z.alert = 9;
    }
    let heard = null;
    for (const noise of noises) {
      const d = Math.hypot(noise.x - z.x, noise.y - z.y);
      if (d < noise.radius && (!heard || d < heard.distance)) heard = { ...noise, distance: d };
    }
    if (heard && z.state !== 'chase') {
      z.state = 'investigate'; z.targetX = heard.x; z.targetY = heard.y; z.alert = 5;
    }
    z.alert = Math.max(0, z.alert - dt);
    if (z.state === 'chase' && z.alert <= 0 && distance > sightRange * 1.4) z.state = 'search';
    if ((z.state === 'chase' || z.state === 'search' || z.state === 'investigate') && Math.hypot(z.targetX - z.x, z.targetY - z.y) > .3) {
      const moved = move(z, z.targetX - z.x, z.targetY - z.y, world, barricades, dt);
      if (!moved && z.state === 'chase') z.state = 'search';
      if (z.state !== 'chase' && Math.hypot(z.targetX - z.x, z.targetY - z.y) < .45) { z.state = 'wander'; z.wanderTimer = 1.5; }
    } else {
      z.state = 'wander';
      z.wanderTimer -= dt;
      if (z.wanderTimer <= 0) {
        z.targetX = Math.max(1, Math.min(43, z.x + (Math.random() - .5) * 6));
        z.targetY = Math.max(1, Math.min(43, z.y + (Math.random() - .5) * 6));
        z.wanderTimer = 2 + Math.random() * 4;
      }
      if (Math.hypot(z.targetX - z.x, z.targetY - z.y) > .15) move(z, z.targetX - z.x, z.targetY - z.y, world, barricades, dt * .55);
    }
    if (distance < .78 && z.attackCooldown <= 0 && hasLineOfSight(player.x, player.y, z.x, z.y, world, barricades)) {
      z.attackCooldown = z.type === 'runner' ? 1.05 : 1.55;
      onAttack(z);
    }
  }
}
