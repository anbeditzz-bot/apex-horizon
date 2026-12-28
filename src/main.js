import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BIOMES, WORLD } from './config.js';
import { CARS } from './cars.js';
import { createTextures } from './textures.js';
import { buildCarModel } from './carBuilder.js';
import { EnvironmentSystem } from './environment.js';
import { OpenWorld } from './world.js';
import { VolumetricSystem } from './volumetrics.js';
import { ColorGradingShader } from './postprocess.js';
import { VehiclePhysics } from './physics.js';
import { TrafficSystem } from './traffic.js';
import { EffectsManager } from './effects.js';
import { AudioEngine } from './audio.js';
import { CameraRig } from './camera.js';
import { Minimap } from './minimap.js';

// Renderer setup
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 3200);

// GTA V / Asphalt Legends Cinematic Bloom + Custom Color Grading Pipeline!
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.38, // emissive bloom strength
  0.40, // soft bloom radius
  0.84  // selective threshold (headlights, neon, magma, brake lights, nitro!)
);
composer.addPass(bloomPass);
const gradingPass = new ShaderPass(ColorGradingShader);
composer.addPass(gradingPass);
composer.addPass(new OutputPass());

// Asphalt-style Speed Lines Canvas + Nitro Vignette
const speedCanvas = document.getElementById('speedlines-canvas');
const speedCtx = speedCanvas.getContext('2d');
const nitroVignette = document.getElementById('nitro-vignette');
function resizeSpeedCanvas() {
  speedCanvas.width = window.innerWidth;
  speedCanvas.height = window.innerHeight;
}
resizeSpeedCanvas();
function drawSpeedLines(intensity, isNitro) {
  if (intensity <= 0.02) {
    speedCanvas.style.opacity = '0';
    return;
  }
  speedCanvas.style.opacity = String(Math.min(1, intensity));
  const w = speedCanvas.width;
  const h = speedCanvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy);
  speedCtx.clearRect(0, 0, w, h);
  const count = isNitro ? 42 : 24;
  speedCtx.strokeStyle = isNitro ? 'rgba(56, 189, 248, 0.65)' : 'rgba(255, 255, 255, 0.42)';
  speedCtx.lineWidth = isNitro ? 2.2 : 1.5;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.14;
    const r0 = maxR * (0.42 + Math.random() * 0.25);
    const r1 = maxR * (0.85 + Math.random() * 0.2);
    speedCtx.beginPath();
    speedCtx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    speedCtx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    speedCtx.stroke();
  }
}

// Core Systems
const textures = createTextures();
const env = new EnvironmentSystem(scene);
const world = new OpenWorld(scene, textures, env);
const volumetrics = new VolumetricSystem(scene);
const effects = new EffectsManager(scene, textures);
const audio = new AudioEngine();
const cameraRig = new CameraRig(camera);
const minimap = new Minimap(document.getElementById('minimap-canvas'));
const traffic = new TrafficSystem(scene, world);

// Player state
let carIndex = 0;
let currentCarModel = null;
const startSpawn = BIOMES[0].spawn;
const player = new VehiclePhysics(CARS[0], startSpawn);
let mode = 'title'; // 'title' | 'playing' | 'garage' | 'paused'
let headlightsOn = true;
let lastBiome = 'city';
let bestAir = 0;
let peakSpeedKmh = 0;
let toastTimer = 0;
let lastSkidTime = 0;
let fpsAccum = 0;
let fpsFrames = 0;
let fpsDisplay = 60;
let elapsed = 0;

// UI DOM refs
const titleOverlay = document.getElementById('title-overlay');
const garageOverlay = document.getElementById('garage-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const hudEl = document.getElementById('hud');
const toastEl = document.getElementById('toast');
const driftLiveEl = document.getElementById('drift-live');
const driftPtsEl = document.getElementById('drift-pts');
const driftComboEl = document.getElementById('drift-combo');
const hudCarDot = document.getElementById('hud-car-dot');
const hudCarName = document.getElementById('hud-car-name');
const hudCarCat = document.getElementById('hud-car-cat');
const hudCarDrive = document.getElementById('hud-car-drive');
const hudDriftBank = document.getElementById('hud-drift-bank');
const hudBestAir = document.getElementById('hud-best-air');
const hudTopSpeed = document.getElementById('hud-top-speed');
const hudBiomeName = document.getElementById('hud-biome-name');
const hudSurfaceName = document.getElementById('hud-surface-name');
const hudSpeed = document.getElementById('hud-speed');
const hudGear = document.getElementById('hud-gear');
const tachArc = document.getElementById('tach-arc');
const hudNitroFill = document.getElementById('hud-nitro-fill');
const hudNitroPct = document.getElementById('hud-nitro-pct');
const hudJumpFill = document.getElementById('hud-jump-fill');
const hudJumpStatus = document.getElementById('hud-jump-status');
const hudFps = document.getElementById('hud-fps');
const zonePills = Array.from(document.querySelectorAll('.zone-pill'));
const carListEl = document.getElementById('car-list');

// Build player car 3D model
function mountCar(index, announce = false) {
  carIndex = ((index % CARS.length) + CARS.length) % CARS.length;
  const def = CARS[carIndex];
  if (currentCarModel) scene.remove(currentCarModel.root);
  currentCarModel = buildCarModel(def, textures, true);
  scene.add(currentCarModel.root);
  player.setCar(def);
  audio.setCarProfile(def.engineProfile);

  // Sync HUD car badge
  const hex = '#' + def.color.toString(16).padStart(6, '0');
  hudCarDot.style.background = hex;
  hudCarDot.style.boxShadow = `0 0 12px ${hex}`;
  hudCarName.textContent = def.name;
  hudCarCat.textContent = def.category.toUpperCase();
  hudCarDrive.textContent = def.drivetrain;

  updateGarageSelectionUI(carIndex);
  if (announce) showToast(`SWITCHED TO ${def.name.toUpperCase()} (${def.drivetrain})`);
}

function showToast(msg, duration = 2.1) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  toastTimer = duration;
}

function teleportToZone(zoneId) {
  const b = BIOMES.find((z) => z.id === zoneId);
  if (!b) return;
  player.reset(b.spawn);
  effects.clearSkids();
  cameraRig.snapBehind(player);
  lastBiome = b.id;
  updateZonePills(b.id);
  showToast(`LOCATION: ${b.name.toUpperCase()}`);
}

function updateZonePills(biomeId) {
  for (const pill of zonePills) {
    pill.classList.toggle('active', pill.dataset.zone === biomeId);
  }
  const b = BIOMES.find((z) => z.id === biomeId);
  if (b) hudBiomeName.textContent = b.name.toUpperCase();
}

function setMode(next) {
  mode = next;
  titleOverlay.classList.toggle('visible', next === 'title');
  garageOverlay.classList.toggle('visible', next === 'garage');
  pauseOverlay.classList.toggle('visible', next === 'paused');
  hudEl.classList.toggle('hidden', next === 'title' || next === 'garage');
  if (next === 'playing') {
    audio.init();
  }
}

// Populate Garage Roster (all 12 vehicles!)
function initGarageUI() {
  carListEl.innerHTML = '';
  CARS.forEach((c, idx) => {
    const btn = document.createElement('button');
    btn.className = 'car-item';
    btn.dataset.index = String(idx);
    const hex = '#' + c.color.toString(16).padStart(6, '0');
    btn.innerHTML = `
      <span class="car-swatch" style="background:${hex}; box-shadow:0 0 8px ${hex}88;"></span>
      <div>
        <div class="car-item-name">${c.name}</div>
        <div class="car-item-sub">${c.category.toUpperCase()} · ${c.drivetrain} · ${c.physics.topSpeed} KM/H</div>
      </div>
    `;
    btn.addEventListener('click', () => {
      audio.init();
      mountCar(idx, false);
    });
    carListEl.appendChild(btn);
  });
}

function updateGarageSelectionUI(idx) {
  const c = CARS[idx];
  const items = carListEl.querySelectorAll('.car-item');
  items.forEach((el) => el.classList.toggle('selected', Number(el.dataset.index) === idx));

  document.getElementById('spec-cat').textContent = `${c.category.toUpperCase()} · ${c.drivetrain} · ${c.gears === 1 ? 'SINGLE-SPD EV' : `${c.gears}-SPD`}`;
  document.getElementById('spec-name').textContent = c.name;
  document.getElementById('spec-desc').textContent = c.tagline;
  document.getElementById('meta-weight').textContent = `${c.physics.weight} kg`;
  document.getElementById('meta-vmax').textContent = `${c.physics.topSpeed} km/h`;
  document.getElementById('meta-eng').textContent = c.engineProfile.replace('_', ' ').toUpperCase();
  document.getElementById('meta-drive').textContent = c.drivetrain;

  for (const key of ['speed', 'accel', 'braking', 'control', 'jump', 'offroad']) {
    const val = c.stats[key];
    document.getElementById(`bar-${key}`).style.width = `${val}%`;
    document.getElementById(`val-${key}`).textContent = String(val);
  }
}

// Input Handling (WASD + Arrow fallback + Spacebar Jump!)
const keys = new Set();
let jumpQueued = false;

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
    e.preventDefault();
  }
  const firstPress = !keys.has(e.code);
  keys.add(e.code);

  if (!firstPress) return;

  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
    setMode('playing');
    cameraRig.snapBehind(player);
    return;
  }

  if (e.code === 'Escape') {
    if (mode === 'garage') setMode('playing');
    else if (mode === 'playing') setMode('paused');
    else if (mode === 'paused') setMode('playing');
    return;
  }

  if (e.code === 'Tab' || e.code === 'KeyG') {
    if (mode === 'playing' || mode === 'paused') setMode('garage');
    else if (mode === 'garage') setMode('playing');
    return;
  }

  if (mode === 'garage') {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') mountCar(carIndex + 1, false);
    if (e.code === 'ArrowUp' || e.code === 'KeyW') mountCar(carIndex - 1, false);
    if (e.code === 'Enter') setMode('playing');
    return;
  }

  if (mode !== 'playing') return;

  if (e.code === 'Space') jumpQueued = true;
  if (e.code === 'BracketRight') mountCar(carIndex + 1, true);
  if (e.code === 'BracketLeft') mountCar(carIndex - 1, true);
  if (e.code === 'KeyR') {
    const g = world.sampleGround(player.x, player.z, player.y);
    player.reset({ x: player.x, y: g.y + 0.8, z: player.z, yaw: player.yaw });
    showToast('VEHICLE RESET');
  }
  if (e.code === 'KeyC') showToast(`CAMERA: ${cameraRig.cycleMode().toUpperCase()}`);
  if (e.code === 'KeyT') {
    const p = env.cycleTimeOfDay();
    document.getElementById('btn-time').innerHTML = `${p.id.toUpperCase()} <kbd>T</kbd>`;
    showToast(`LIGHTING: ${p.name.toUpperCase()}`);
  }
  if (e.code === 'KeyH') {
    headlightsOn = !headlightsOn;
    showToast(`HEADLIGHTS: ${headlightsOn ? 'ON' : 'OFF'}`);
  }
  if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted);
    document.getElementById('btn-mute').innerHTML = `${audio.muted ? 'OFF' : 'SFX'} <kbd>M</kbd>`;
    showToast(`AUDIO: ${audio.muted ? 'MUTED' : 'ON'}`);
  }
  if (e.code === 'Digit1') teleportToZone('city');
  if (e.code === 'Digit2') teleportToZone('underground');
  if (e.code === 'Digit3') teleportToZone('desert');
  if (e.code === 'Digit4') teleportToZone('abandoned');
  if (e.code === 'Digit5') teleportToZone('alpine');
  if (e.code === 'Digit6') teleportToZone('harbor');
  if (e.code === 'Digit7') teleportToZone('volcanic');
  if (e.code === 'Digit8') teleportToZone('glacier');
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  resizeSpeedCanvas();
});

// UI Button Bindings
document.getElementById('btn-play').addEventListener('click', () => {
  setMode('playing');
  cameraRig.snapBehind(player);
});
document.getElementById('btn-title-garage').addEventListener('click', () => {
  audio.init();
  setMode('garage');
});
document.getElementById('btn-garage').addEventListener('click', () => setMode('garage'));
document.getElementById('btn-garage-close').addEventListener('click', () => setMode('playing'));
document.getElementById('btn-select-car').addEventListener('click', () => {
  setMode('playing');
  showToast(`NOW DRIVING: ${CARS[carIndex].name.toUpperCase()}`);
});
document.getElementById('btn-time').addEventListener('click', () => {
  const p = env.cycleTimeOfDay();
  document.getElementById('btn-time').innerHTML = `${p.id.toUpperCase()} <kbd>T</kbd>`;
  showToast(`LIGHTING: ${p.name.toUpperCase()}`);
});
document.getElementById('btn-cam').addEventListener('click', () => {
  showToast(`CAMERA: ${cameraRig.cycleMode().toUpperCase()}`);
});
document.getElementById('btn-lights').addEventListener('click', () => {
  headlightsOn = !headlightsOn;
  showToast(`HEADLIGHTS: ${headlightsOn ? 'ON' : 'OFF'}`);
});
document.getElementById('btn-mute').addEventListener('click', () => {
  audio.init();
  audio.setMuted(!audio.muted);
  document.getElementById('btn-mute').innerHTML = `${audio.muted ? 'OFF' : 'SFX'} <kbd>M</kbd>`;
});
document.getElementById('btn-reset').addEventListener('click', () => {
  const g = world.sampleGround(player.x, player.z, player.y);
  player.reset({ x: player.x, y: g.y + 0.8, z: player.z, yaw: player.yaw });
  showToast('VEHICLE RESET');
});
document.getElementById('btn-pause').addEventListener('click', () => setMode('paused'));
document.getElementById('btn-resume').addEventListener('click', () => setMode('playing'));
document.getElementById('btn-pause-garage').addEventListener('click', () => setMode('garage'));
document.getElementById('btn-fullscreen').addEventListener('click', () => {
  if (window.apexDesktop) window.apexDesktop.toggleFullscreen();
  else if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
});
document.getElementById('btn-quit').addEventListener('click', () => {
  if (window.apexDesktop) window.apexDesktop.quit();
  else setMode('title');
});
zonePills.forEach((pill) => {
  pill.addEventListener('click', () => teleportToZone(pill.dataset.zone));
});

// Initialize car & UI
initGarageUI();
mountCar(0, false);
cameraRig.snapBehind(player);

// Visual sync from Physics -> 3D Car Model
function syncCarVisuals(braking, reversing) {
  if (!currentCarModel) return;
  const m = currentCarModel;
  m.root.position.set(player.x, player.y, player.z);
  m.root.rotation.order = 'YXZ';
  m.root.rotation.set(0, player.yaw, 0);

  // Chassis suspension heave + pitch + roll
  m.chassis.position.y = player.heave;
  m.chassis.rotation.order = 'YXZ';
  m.chassis.rotation.set(player.pitch, 0, player.roll);

  // 4 independent wheels
  for (const w of m.wheels) {
    w.suspPivot.position.y = w.restY + Math.min(0.14, Math.max(-0.18, -player.heave * 0.45));
    if (w.front) w.steerPivot.rotation.y = player.steerAngle;
    w.spinPivot.rotation.x = -player.wheelSpin;
  }

  const nightStrength = Math.max(env.nightFactor, player.isUnderground ? 0.92 : 0.0);
  m.setHeadlights(headlightsOn, nightStrength);
  m.setBrakeLights(braking, reversing);
  m.setNitro(player.nitroActive, Math.random());
}

// Main Simulation Loop
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  elapsed += dt;

  // FPS counter
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.4) {
    fpsDisplay = Math.round(fpsFrames / fpsAccum);
    hudFps.textContent = `${fpsDisplay} FPS`;
    fpsAccum = 0;
    fpsFrames = 0;
  }

  let physResult = { braking: false, reversing: false, grounded: true };

  if (mode === 'playing') {
    const input = {
      forward: keys.has('KeyW') || keys.has('ArrowUp'),
      backward: keys.has('KeyS') || keys.has('ArrowDown'),
      left: keys.has('KeyA') || keys.has('ArrowLeft'),
      right: keys.has('KeyD') || keys.has('ArrowRight'),
      handbrake: keys.has('KeyE'),
      nitro: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jumpPressed: jumpQueued
    };
    jumpQueued = false;

    physResult = player.step(dt, input, world, {
      onJump: (pl) => {
        audio.playJump();
        effects.emitJumpBurst(pl.x, pl.y, pl.z, pl.surfaceDust || 0xcbd5e1, 20);
        cameraRig.addShake(0.24);
      },
      onLand: (impact, airTime, distM, pl) => {
        audio.playLand(impact);
        effects.emitJumpBurst(pl.x, pl.y, pl.z, pl.surfaceDust || 0x94a3b8, 22);
        cameraRig.addShake(impact * 0.62);
        if (airTime > 0.55) {
          if (airTime > bestAir) {
            bestAir = airTime;
            hudBestAir.textContent = `${bestAir.toFixed(1)}s`;
          }
          const nitroBonus = Math.round(Math.min(35, airTime * 18));
          showToast(`MEGA JUMP ${airTime.toFixed(1)}s · ${Math.round(distM)}m  +${nitroBonus}% NITRO!`);
        }
      },
      onCollision: (strength, cx, cy, cz) => {
        audio.playCollision(strength);
        effects.emitSparks(cx, cy, cz, 12);
        cameraRig.addShake(strength * 0.72);
      },
      onGearShift: () => audio.playGearShift(),
      onDriftBank: (pts, combo) => {
        hudDriftBank.textContent = player.totalDriftBank.toLocaleString();
        showToast(`DRIFT +${pts.toLocaleString()} (×${combo})`);
      },
      onSpeedTrap: (name, kmh, isRecord) => {
        audio.playSpeedTrap();
        showToast(`SPEED TRAP ${name.toUpperCase()}: ${kmh} KM/H${isRecord ? ' ★ NEW BEST' : ''}`);
      }
    });

    // Tire smoke, dust plumes, and skid marks
    if (player.grounded && player.speedKmh > 12) {
      const sinY = Math.sin(player.yaw);
      const cosY = Math.cos(player.yaw);
      const rearZ = player.carDef.dims.wheelbase * 0.5;
      const trackX = player.carDef.dims.width * 0.42;

      const emitWheel = (side) => {
        const wx = player.x + sinY * rearZ + cosY * side * trackX;
        const wz = player.z + cosY * rearZ - sinY * side * trackX;
        if (player.slipIntensity > 0.25) {
          effects.emitSmoke(wx, player.y, wz, player.surfaceDust || 0xe2e8f0, 1, 0.9);
          if (now - lastSkidTime > 38) {
            effects.addSkid(wx, player.y, wz, player.yaw, Math.max(0.9, player.speedMs * 0.045));
          }
        } else if (player.surfaceDust && player.speedKmh > 25 && Math.random() < 0.45) {
          effects.emitDust(wx, player.y, wz, player.surfaceDust, Math.min(1.8, player.speedKmh / 100));
        }
      };
      emitWheel(-1);
      emitWheel(1);
      if (now - lastSkidTime > 38) lastSkidTime = now;
    }

    // Track peak speed
    if (player.speedKmh > peakSpeedKmh) {
      peakSpeedKmh = player.speedKmh;
      hudTopSpeed.textContent = `${Math.round(peakSpeedKmh)} km/h`;
    }

    // Biome transition toast
    if (player.biome !== lastBiome) {
      lastBiome = player.biome;
      updateZonePills(player.biome);
      const b = BIOMES.find((z) => z.id === player.biome);
      if (b) showToast(`ENTERING: ${b.name.toUpperCase()}`);
    }

    // Ambient traffic update & player bumps
    traffic.update(dt, player, (strength, hx, hy, hz) => {
      audio.playCollision(strength);
      effects.emitSparks(hx, hy, hz, 14);
      cameraRig.addShake(strength * 0.65);
    });
  } else {
    // Still gently animate traffic behind title/garage screens
    traffic.update(dt, player, null);
  }

  world.update(dt, elapsed, player);
  volumetrics.update(dt, elapsed, env.nightFactor);
  effects.update(dt);
  syncCarVisuals(physResult.braking, physResult.reversing);
  env.update(player, player.isUnderground, player.biome, dt, renderer);
  cameraRig.update(dt, player, mode, 1, world);

  // Ambient biome particles (volcanic embers / arctic snow / golden desert motes)
  if (player.biome === 'volcanic' && Math.random() < 0.65) {
    effects.emitParticle(
      player.x + (Math.random() - 0.5) * 40, player.y + Math.random() * 8, player.z + (Math.random() - 0.5) * 40,
      (Math.random() - 0.5) * 2, 2.5 + Math.random() * 3.5, (Math.random() - 0.5) * 2,
      Math.random() > 0.4 ? 0xff6a00 : 0xfacc15, 0.35 + Math.random() * 0.25, 0.2, 1.8, 0.9
    );
  } else if (player.biome === 'glacier' && Math.random() < 0.55) {
    effects.emitParticle(
      player.x + (Math.random() - 0.5) * 42, player.y + 10 + Math.random() * 6, player.z + (Math.random() - 0.5) * 42,
      -1.5 + Math.random() * 3, -2.5 - Math.random() * 1.5, -1.5 + Math.random() * 3,
      0xe0f2fe, 0.30 + Math.random() * 0.2, 0.0, 2.4, 0.72
    );
  }

  // Smooth per-biome cinematic Color Grading interpolation
  const biomeDef = BIOMES.find((b) => b.id === player.biome) || BIOMES[0];
  const gr = biomeDef.grade;
  const gRate = Math.min(1, dt * 3.0);
  gradingPass.uniforms.uContrast.value += (gr.contrast - gradingPass.uniforms.uContrast.value) * gRate;
  gradingPass.uniforms.uSaturation.value += (gr.saturation - gradingPass.uniforms.uSaturation.value) * gRate;
  gradingPass.uniforms.uTint.value.lerp(new THREE.Vector3(gr.tint[0], gr.tint[1], gr.tint[2]), gRate);
  gradingPass.uniforms.uShadow.value.lerp(new THREE.Vector3(gr.shadow[0], gr.shadow[1], gr.shadow[2]), gRate);
  gradingPass.uniforms.uHighlight.value.lerp(new THREE.Vector3(gr.highlight[0], gr.highlight[1], gr.highlight[2]), gRate);
  gradingPass.uniforms.uChroma.value = player.nitroActive ? 1.15 : Math.max(0, (player.speedKmh - 190) / 220);
  gradingPass.uniforms.uTime.value = elapsed;

  audio.update({
    rpmNorm: player.rpmNorm,
    speedKmh: player.speedKmh,
    throttle: (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0,
    slip: player.slipIntensity,
    nitro: player.nitroActive,
    underground: player.isUnderground,
    paused: mode !== 'playing'
  });

  // Update HUD readouts
  if (mode === 'playing') {
    const kmh = Math.round(player.speedKmh);
    hudSpeed.textContent = String(kmh);
    hudGear.textContent = player.gear === -1 ? 'R' : String(player.gear);
    hudSurfaceName.textContent = player.surfaceName;

    const dashTotal = 282;
    tachArc.style.strokeDashoffset = String(dashTotal * (1 - Math.min(1, player.rpmNorm)));

    const nitroPct = Math.round(player.nitro);
    hudNitroFill.style.width = `${nitroPct}%`;
    hudNitroPct.textContent = `${nitroPct}%`;

    const jumpReadyFrac = 1 - Math.max(0, player.jumpCooldown / WORLD.JUMP_COOLDOWN);
    hudJumpFill.style.width = `${Math.round(jumpReadyFrac * 100)}%`;
    hudJumpStatus.textContent = jumpReadyFrac >= 0.99 ? 'READY' : `${(player.jumpCooldown).toFixed(1)}s`;
    hudJumpStatus.style.color = jumpReadyFrac >= 0.99 ? '#f472b6' : '#94a3b8';

    if (player.driftActiveScore > 30) {
      driftLiveEl.classList.remove('hidden');
      driftPtsEl.textContent = `+${Math.round(player.driftActiveScore).toLocaleString()}`;
      driftComboEl.textContent = `×${player.driftCombo} DRIFT`;
    } else {
      driftLiveEl.classList.add('hidden');
    }

    minimap.render(player, world, traffic);
  }

  // Toast fade timer
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.classList.add('hidden');
  }

  // Asphalt-style speed lines & Nitro vignette glow
  if (mode === 'playing') {
    const speedLineAmt = Math.max(
      player.nitroActive ? 0.85 : 0,
      Math.min(0.75, (player.speedKmh - 145) / 180)
    );
    drawSpeedLines(speedLineAmt, player.nitroActive);
    nitroVignette.style.opacity = player.nitroActive ? '0.92' : '0';
  } else {
    speedCanvas.style.opacity = '0';
    nitroVignette.style.opacity = '0';
  }

  // Adaptive bloom strength (stronger glow underground, volcanic lava & midnight neon; crisp in glacier!)
  bloomPass.strength = player.isUnderground ? 0.56
    : (player.biome === 'volcanic' ? 0.58
    : (player.biome === 'glacier' ? 0.22 + env.nightFactor * 0.22
    : (player.biome === 'harbor' ? 0.42 + env.nightFactor * 0.20
    : 0.30 + env.nightFactor * 0.28)));

  composer.render();
}

requestAnimationFrame(loop);
