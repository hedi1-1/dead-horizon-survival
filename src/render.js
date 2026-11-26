import { WORLD, isBlocked } from './world.js';

const RESOLUTION = 4;
let wallGrid;
let wallSignature = '';
const zombieWalkFrames = Array.from({ length: 41 }, (_, index) => {
  const image = new Image();
  image.src = new URL(`../assets/Zombie/walk/jared0${133 + index}.png`, import.meta.url).href;
  return image;
});
const zombieAttackFrames = Array.from({ length: 25 }, (_, index) => {
  const image = new Image();
  image.src = new URL(`../assets/Zombie/Attack/jared0${174 + index}.png`, import.meta.url).href;
  return image;
});

function rebuildWallGrid(world, barricades) {
  const signature = JSON.stringify(barricades);
  if (wallGrid && signature === wallSignature) return;
  const width = WORLD.width * RESOLUTION;
  const height = WORLD.height * RESOLUTION;
  wallGrid = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      wallGrid[y * width + x] = isBlocked((x + .5) / RESOLUTION, (y + .5) / RESOLUTION, world, barricades) ? 1 : 0;
    }
  }
  wallSignature = signature;
}

function findSurface(x, y, world) {
  for (const tree of world.trees) {
    if (Math.hypot(x - tree.x, y - tree.y) < tree.radius + .25) return { kind: 'tree', x, y };
  }
  for (const building of world.buildings) {
    if (x >= building.x - .3 && x <= building.x + building.w + .3 && y >= building.y - .3 && y <= building.y + building.h + .3) {
      const vertical = Math.abs(x - building.x) < Math.abs(y - building.y) || Math.abs(x - building.x - building.w) < Math.abs(y - building.y - building.h);
      return { kind: building.kind, building, along: vertical ? y : x };
    }
  }
  return { kind: 'boundary', x, y };
}

function baseColor(surface, hitX, hitY) {
  if (surface.kind === 'tree') return '#4c5944';
  if (surface.kind === 'boundary') return '#565e52';
  const palette = {
    residential: '#756e5b', market: '#626b5b', clinic: '#705c53',
    warehouse: '#665f50', police: '#4f5b5b', gas: '#6f6652'
  };
  const variation = Math.floor(Math.abs(Math.sin(hitX * 13.1 + hitY * 27.7) * 17));
  return variation > 12 ? '#827966' : palette[surface.kind] || '#665f50';
}

function shaded(hex, amount) {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = Math.round(((value >> 16) & 255) * amount);
  const g = Math.round(((value >> 8) & 255) * amount);
  const b = Math.round((value & 255) * amount);
  return `rgb(${r},${g},${b})`;
}

function castRay(x, y, dx, dy) {
  const step = .075;
  for (let distance = step; distance < 25; distance += step) {
    const wx = x + dx * distance;
    const wy = y + dy * distance;
    const gx = Math.floor(wx * RESOLUTION);
    const gy = Math.floor(wy * RESOLUTION);
    if (gx < 0 || gy < 0 || gx >= WORLD.width * RESOLUTION || gy >= WORLD.height * RESOLUTION) {
      return { distance, x: wx, y: wy };
    }
    if (wallGrid[gy * WORLD.width * RESOLUTION + gx]) return { distance, x: wx, y: wy };
  }
  return null;
}

function floorColor(x, y, distance, world, night) {
  const tileX = Math.floor(x), tileY = Math.floor(y);
  const road = world.roads.has(`${tileX},${tileY}`);
  const variation = Math.sin(tileX * 18.3 + tileY * 41.7) * .035;
  const amount = Math.max(.22, 1 - distance / 30 + variation) * (night ? .34 : 1);
  return shaded(road ? '#514f47' : '#59634d', amount);
}

function drawFloor(ctx, width, height, horizon, focal, player, angle, world, night) {
  const camHeight = 1.05;
  const rowStep = 4;
  const colStep = 6;
  for (let sy = Math.max(horizon + 2, 0); sy < height; sy += rowStep) {
    const distance = Math.min(24, focal * camHeight / (sy - horizon));
    for (let sx = 0; sx < width; sx += colStep) {
      const rayAngle = angle + Math.atan((sx - width / 2) / focal);
      const wx = player.x + Math.cos(rayAngle) * distance;
      const wy = player.y + Math.sin(rayAngle) * distance;
      ctx.fillStyle = floorColor(wx, wy, distance, world, night);
      ctx.fillRect(sx, sy, colStep + 1, rowStep + 1);
    }
  }
}

function drawViewModel(ctx, width, height, player) {
  const swing = player.attackAnim > 0 ? Math.sin(player.attackAnim / .52 * Math.PI) : 0;
  const weapon = player.inventory?.find(item => ['Kitchen knife', 'Wooden stake'].includes(item.name) && item.count);
  const pistolEquipped = player.weaponMode === 'firearm' && player.inventory?.some(item => item.name === 'Pistol');
  ctx.save();
  ctx.scale(Math.max(.68, Math.min(1.2, width / 1000)), Math.max(.68, Math.min(1.2, height / 720)));
  ctx.translate(width * .73, height * .91);
  ctx.rotate(-swing * .65);
  ctx.fillStyle = '#34362f';
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(26, -8); ctx.lineTo(72, 32); ctx.lineTo(52, 48); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a27d65';
  ctx.beginPath(); ctx.moveTo(24, -12); ctx.lineTo(47, -28); ctx.lineTo(68, -5); ctx.lineTo(54, 15); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c3a78a';
  ctx.beginPath(); ctx.ellipse(48, -19, 13, 12, -.45, 0, Math.PI * 2); ctx.fill();
  if (pistolEquipped) {
    ctx.fillStyle = '#282a27';
    ctx.fillRect(46, -35, 44, 13);
    ctx.fillStyle = '#4b4d48';
    ctx.fillRect(72, -39, 27, 8);
    ctx.fillStyle = '#242622';
    ctx.beginPath(); ctx.moveTo(53, -25); ctx.lineTo(68, -25); ctx.lineTo(72, -3); ctx.lineTo(55, -1); ctx.closePath(); ctx.fill();
    if (player.muzzleFlash > 0) {
      ctx.fillStyle = '#ffd58b';
      ctx.beginPath(); ctx.arc(101, -35, 8 + Math.random() * 5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (weapon && player.weaponMode !== 'firearm') {
    ctx.fillStyle = '#75634f';
    ctx.fillRect(54, -32, 9, 28);
    ctx.fillStyle = weapon.name === 'Kitchen knife' ? '#c1bba8' : '#987b54';
    ctx.beginPath();
    ctx.moveTo(58, -31);
    ctx.lineTo(weapon.name === 'Kitchen knife' ? 77 : 70, -83);
    ctx.lineTo(66, -28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#eee8d8';
  ctx.globalAlpha = .72;
  ctx.fillRect(width / 2 - 3, height / 2, 7, 1);
  ctx.fillRect(width / 2, height / 2 - 3, 1, 7);
  ctx.globalAlpha = 1;
}

function drawEntities(ctx, width, height, horizon, focal, player, zombies, loot, angle, depthBuffer, time) {
  const forwardX = Math.cos(angle), forwardY = Math.sin(angle);
  const sideX = -forwardY, sideY = forwardX;
  const visibleZombies = zombies.map(zombie => {
    const dx = zombie.x - player.x, dy = zombie.y - player.y;
    return {
      zombie,
      depth: dx * forwardX + dy * forwardY,
      side: dx * sideX + dy * sideY
    };
  }).filter(item => item.depth > .2 && Math.abs(item.side) < item.depth * .72)
    .sort((a, b) => b.depth - a.depth);

  for (const item of visibleZombies) {
    const sx = width / 2 + item.side * focal / item.depth;
    const sampleX = Math.max(0, Math.min(width - 1, Math.floor(sx)));
    if (depthBuffer[sampleX] < item.depth) continue;
    const zombie = item.zombie;
    const tall = Math.min(height * .92, focal * (zombie.type === 'brute' ? 1.8 : 1.55) / item.depth);
    const wide = tall * (zombie.type === 'brute' ? .48 : .38);
    const footY = horizon + focal * 1.05 / item.depth;
    const topY = footY - tall;
    const body = zombie.hitFlash > 0 ? '#ddd0b6' :
      zombie.type === 'runner' ? '#9a775e' : zombie.type === 'brute' ? '#4f5044' : '#687363';
    ctx.fillStyle = '#111510';
    ctx.beginPath(); ctx.ellipse(sx, footY - tall * .04, wide * .48, Math.max(2, tall * .04), 0, 0, Math.PI * 2); ctx.fill();
    const attacking = zombie.state === 'chase' && item.depth < 1.2;
    const frames = attacking ? zombieAttackFrames : zombieWalkFrames;
    const frameIndex = attacking ? Math.floor(time * 13) % frames.length :
      Math.floor(time * (zombie.type === 'runner' ? 12 : 7)) % frames.length;
    const sprite = frames[frameIndex];
    if (sprite?.complete && sprite.naturalWidth > 0) {
      ctx.save();
      if (zombie.type === 'brute') ctx.filter = 'brightness(.78) saturate(.8)';
      if (zombie.type === 'runner') ctx.filter = 'sepia(.25) saturate(1.25)';
      ctx.translate(sx, 0);
      ctx.scale(item.side < 0 ? -1 : 1, 1);
      ctx.drawImage(sprite, -tall * .3, topY, tall * .6, tall);
      ctx.restore();
    } else {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(sx, topY + tall * .16, wide * .2, tall * .11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(sx - wide * .25, topY + tall * .28, wide * .5, tall * .38);
      ctx.strokeStyle = body; ctx.lineWidth = Math.max(2, wide * .16); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx - wide * .18, topY + tall * .36); ctx.lineTo(sx - wide * .42, topY + tall * .61);
      ctx.moveTo(sx + wide * .18, topY + tall * .36); ctx.lineTo(sx + wide * .4, topY + tall * .59);
      ctx.moveTo(sx - wide * .1, topY + tall * .64); ctx.lineTo(sx - wide * .18, footY - tall * .04);
      ctx.moveTo(sx + wide * .1, topY + tall * .64); ctx.lineTo(sx + wide * .22, footY - tall * .04); ctx.stroke();
    }
    if (zombie.state === 'chase' && item.depth < 9) {
      ctx.fillStyle = '#c95443';
      ctx.fillRect(sx - wide * .1, topY + tall * .14, Math.max(1.5, wide * .06), Math.max(1.5, wide * .06));
      ctx.fillRect(sx + wide * .05, topY + tall * .14, Math.max(1.5, wide * .06), Math.max(1.5, wide * .06));
    }
  }

  for (const cache of loot) {
    if (cache.searched) continue;
    const dx = cache.x - player.x, dy = cache.y - player.y;
    const depth = dx * forwardX + dy * forwardY;
    const side = dx * sideX + dy * sideY;
    if (depth < .3 || Math.abs(side) > depth * .62) continue;
    const sx = Math.round(width / 2 + side * focal / depth);
    if (sx < 0 || sx >= width || depthBuffer[sx] < depth) continue;
    const sy = horizon + focal * 1.05 / depth;
    const size = Math.max(2, Math.min(7, focal * .07 / depth));
    ctx.fillStyle = '#d4b873';
    ctx.fillRect(sx - size / 2, sy - size, size, size);
  }
}

export function render(ctx, canvas, world, player, zombies, loot, state, time) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  rebuildWallGrid(world, state.barricades || {});

  const hour = (8 + time / 60) % 24;
  const night = hour < 6 || hour >= 19;
  const angle = player.angle ?? -Math.PI / 2;
  const horizon = height * .43 + Math.sin(player.bobTime || 0) * (player.isSprinting ? 4 : player.isCrouching ? 1 : 2);
  const focal = width * .88;
  const depthBuffer = new Float32Array(width);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, night ? '#111923' : '#65716b');
  sky.addColorStop(1, night ? '#333b3d' : '#9b9b86');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, horizon);
  ctx.fillStyle = night ? '#303b3c' : '#8b8b75';
  ctx.fillRect(0, horizon - 3, width, 8);
  drawFloor(ctx, width, height, horizon, focal, player, angle, world, night);

  const stride = Math.max(1, Math.floor(width / 640));
  for (let sx = 0; sx < width; sx += stride) {
    const offset = Math.atan((sx - width / 2) / focal);
    const rayAngle = angle + offset;
    const hit = castRay(player.x, player.y, Math.cos(rayAngle), Math.sin(rayAngle));
    if (!hit) continue;
    const distance = Math.max(.25, hit.distance * Math.cos(offset));
    for (let column = sx; column < Math.min(width, sx + stride); column++) depthBuffer[column] = distance;
    const surface = findSurface(hit.x, hit.y, world);
    const wallHeight = focal * 2.0 / distance;
    const top = horizon - focal * .95 / distance;
    const bottom = horizon + focal * 1.05 / distance;
    const sideShade = Math.abs(Math.sin(rayAngle)) > Math.abs(Math.cos(rayAngle)) ? .82 : 1;
    const fog = Math.max(.18, 1 - distance / 31);
    const light = fog * sideShade * (night ? .4 : 1);
    ctx.fillStyle = shaded(baseColor(surface, hit.x, hit.y), light);
    ctx.fillRect(sx, top, stride + 1, bottom - top);

    if (surface.building && distance < 14) {
      const windowPhase = ((surface.along % 3) + 3) % 3;
      if (windowPhase > .85 && windowPhase < 2.15) {
        const windowHeight = focal * .52 / distance;
        const windowY = horizon - focal * .12 / distance;
        ctx.fillStyle = shaded(night ? '#252c2b' : '#464944', light * .85);
        ctx.fillRect(sx, windowY, stride + 1, windowHeight);
        ctx.fillStyle = `rgba(185,174,132,${night ? .04 : .17})`;
        ctx.fillRect(sx, windowY + windowHeight * .48, stride + 1, 1);
      }
    } else if (surface.kind === 'tree' && distance < 10) {
      ctx.fillStyle = shaded('#273329', light * .8);
      ctx.fillRect(sx, top, stride + 1, Math.max(2, wallHeight * .2));
    }
  }

  drawEntities(ctx, width, height, horizon, focal, player, zombies, loot, angle, depthBuffer, time);

  if (night) {
    const flashlight = ctx.createRadialGradient(width / 2, height * .65, 20, width / 2, height * .65, height * .8);
    flashlight.addColorStop(0, 'rgba(217,203,156,.12)');
    flashlight.addColorStop(.4, 'rgba(187,181,149,.035)');
    flashlight.addColorStop(1, 'rgba(1,5,8,.35)');
    ctx.fillStyle = flashlight; ctx.fillRect(0, 0, width, height);
  } else {
    const haze = ctx.createLinearGradient(0, horizon - 20, 0, horizon + 60);
    haze.addColorStop(0, 'rgba(200,190,160,0)');
    haze.addColorStop(1, 'rgba(200,190,160,.12)');
    ctx.fillStyle = haze; ctx.fillRect(0, horizon - 20, width, 80);
  }
  const hurt = Math.max(state.damageFlash || 0, (100 - player.health) / 260);
  if (hurt > .02) {
    const vignette = ctx.createRadialGradient(width / 2, height / 2, height * .12, width / 2, height / 2, height * .78);
    vignette.addColorStop(0, 'rgba(95,18,14,0)');
    vignette.addColorStop(1, `rgba(112,22,17,${Math.min(.5, hurt * .48)})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }
  drawViewModel(ctx, width, height, player);
}
