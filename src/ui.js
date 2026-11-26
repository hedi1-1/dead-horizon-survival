import { ITEM_DATA, inventoryWeight, useItem } from './systems.js';

export function createUI() {
  const $ = id => document.getElementById(id);
  const ui = {
    title: $('title-screen'), hud: $('hud'), gameOver: $('game-over'), panel: $('panel'), pause: $('pause-overlay'),
    message: $('message'), clock: $('clock'), weather: $('weather'), health: $('health-value'),
    weapon: $('weapon-status'),
    healthMeter: $('health-meter'), wound: $('wound-status'), resume: $('resume-button'),
    start: $('start-button'), restart: $('restart-button'), notes: $('field-notes'),
    how: $('how-button'), deathSummary: $('death-summary'), prompt: $('prompt')
  };
  $('how-button').addEventListener('click', () => ui.notes.classList.toggle('hidden'));
  return ui;
}

export function showMessage(ui, text) {
  ui.message.textContent = text;
  clearTimeout(ui.messageTimer);
  ui.messageTimer = setTimeout(() => { if (ui.message) ui.message.textContent = 'Stay quiet. Stay alive.'; }, 3400);
}

export function updateHUD(ui, player, elapsed) {
  const hour = (8 + elapsed / 60) % 24;
  const h = Math.floor(hour), m = Math.floor((hour % 1) * 60);
  ui.clock.textContent = `DAY ${String(1 + Math.floor((8 + elapsed / 60) / 24)).padStart(2,'0')} · ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  ui.weather.textContent = hour >= 19 || hour < 6 ? 'NIGHTFALL · FOG' : 'OVERCAST · 12°C';
  const pistol = player.inventory.find(item => item.name === 'Pistol');
  ui.weapon.textContent = player.weaponMode === 'firearm' && pistol
    ? `PISTOL · ${player.ammoLoaded}/8 · ${player.inventory.find(item => item.name === '9mm rounds')?.count || 0} RESERVE`
    : 'MELEE';
  ui.health.textContent = `${Math.ceil(player.health)}%`;
  ui.healthMeter.style.width = `${player.health}%`;
  ui.wound.textContent = player.bleed > 0 ? 'BLEEDING · TREAT WITH BANDAGE' : player.infected ? 'INFECTION SUSPECTED' : 'NO VISIBLE WOUNDS';
  ui.wound.classList.toggle('injured', player.bleed > 0 || player.infected);
  const values = { hunger: player.hunger, thirst: player.thirst, fatigue: player.fatigue, stamina: player.stamina };
  for (const [key, value] of Object.entries(values)) {
    const number = document.getElementById(`${key}-value`);
    const meter = document.getElementById(`${key}-meter`);
    number.textContent = `${Math.round(value)}%`;
    meter.style.width = `${value}%`;
    meter.classList.toggle('warning', key !== 'stamina' && value > 65 || key === 'stamina' && value < 25);
  }
}

function showInventory(ui, player) {
  ui.panel.classList.remove('hidden');
  ui.panel.innerHTML = `<h3>FIELD PACK</h3><p>${inventoryWeight(player.inventory).toFixed(1)} / 18 kg · Click an item to use it.</p>` +
    (player.inventory.length ? player.inventory.map(item => {
      const data = ITEM_DATA[item.name] || {};
      const usable = data.food || data.hunger || data.thirst || data.heal || data.bleed;
      return `<div class="inventory-row"><span>${item.name} ×${item.count}</span>${usable ? `<button data-use="${item.name}">USE</button>` : `<small>${(data.weight * item.count).toFixed(1)} kg</small>`}</div>`;
    }).join('') : '<p>Your pack is empty.</p>') +
    '<button data-close>Close</button>';
  ui.panel.querySelectorAll('[data-use]').forEach(button => button.addEventListener('click', () => {
    if (useItem(player, button.dataset.use)) showMessage(ui, `${button.dataset.use} used.`);
    else showMessage(ui, 'That item cannot help you right now.');
    showInventory(ui, player);
  }));
  ui.panel.querySelector('[data-close]').addEventListener('click', () => ui.panel.classList.add('hidden'));
}

export function toggleInventory(ui, player) {
  if (ui.panel.classList.contains('hidden')) showInventory(ui, player);
  else ui.panel.classList.add('hidden');
}

export function openCrafting(ui, player, craft) {
  ui.panel.classList.remove('hidden');
  const wood = player.inventory.find(item => item.name === 'Scrap wood')?.count || 0;
  const fabric = player.inventory.find(item => item.name === 'Fabric scraps')?.count || 0;
  const stake = player.inventory.find(item => item.name === 'Wooden stake')?.count || 0;
  ui.panel.innerHTML = `<h3>FIELD CRAFTING</h3><p>Make do with what you have. Recipes consume materials.</p>
    <div class="inventory-row"><span>Bandage · 2 fabric scraps</span><button data-craft="bandage" ${fabric < 2 ? 'disabled' : ''}>CRAFT</button></div>
    <div class="inventory-row"><span>Wooden stake · 3 scrap wood</span><button data-craft="stake" ${wood < 3 ? 'disabled' : ''}>CRAFT</button></div>
    <p>Fabric: ${fabric} · Scrap wood: ${wood} · Stakes: ${stake}</p><button data-close>Close</button>`;
  ui.panel.querySelectorAll('[data-craft]').forEach(button => button.addEventListener('click', () => {
    craft(button.dataset.craft);
    openCrafting(ui, player, craft);
  }));
  ui.panel.querySelector('[data-close]').addEventListener('click', () => ui.panel.classList.add('hidden'));
}
