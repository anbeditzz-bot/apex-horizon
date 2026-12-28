import * as THREE from 'three';
import { WORLD } from './config.js';

export const CAMERA_MODES = [
  { id: 'chase_far',   name: 'Chase Far' },
  { id: 'chase_close', name: 'Chase Close' },
  { id: 'hood',        name: 'Hood Cam' },
  { id: 'bumper',      name: 'Low Bumper' },
  { id: 'overhead',    name: 'Tactical Top' }
];

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.modeIndex = 0;
    this.pos = new THREE.Vector3(0, 6, 75);
    this.look = new THREE.Vector3(0, 1.5, 58);
    this.shake = 0;
    this.orbitAngle = 0.6;
    this.currentFov = 62;
  }

  getModeName() {
    return CAMERA_MODES[this.modeIndex].name;
  }

  cycleMode() {
    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length;
    return this.getModeName();
  }

  addShake(amount) {
    this.shake = Math.min(1.4, this.shake + amount);
  }

  snapBehind(player) {
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    this.pos.set(player.x + sinY * 10.5, player.y + 4.2, player.z + cosY * 10.5);
    this.look.set(player.x - sinY * 6, player.y + 1.4, player.z - cosY * 6);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  update(dt, player, mode = 'playing', garageZoom = 1, world = null) {
    const sinY = Math.sin(player.yaw);
    const cosY = Math.cos(player.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rgtX = cosY;
    const rgtZ = -sinY;

    let desiredPos = new THREE.Vector3();
    let desiredLook = new THREE.Vector3();
    let targetFov = 62;

    if (mode === 'title' || mode === 'garage') {
      this.orbitAngle += dt * (mode === 'garage' ? 0.52 : 0.26);
      const dist = (mode === 'garage' ? 7.0 : 9.4) * garageZoom;
      const height = mode === 'garage' ? 2.1 : 2.55;
      const sideOffset = mode === 'garage' ? 0.6 : -1.4;
      desiredPos.set(
        player.x + Math.sin(this.orbitAngle) * dist + sideOffset,
        player.y + height,
        player.z + Math.cos(this.orbitAngle) * dist
      );
      desiredLook.set(player.x + (mode === 'title' ? -1.1 : 0), player.y + 0.95, player.z);
      targetFov = mode === 'garage' ? 46 : 50;
    } else {
      const m = CAMERA_MODES[this.modeIndex].id;
      const speedNorm = Math.min(1, player.speedKmh / 340);
      const lag = player.nitroActive ? 1.3 : 0;
      const driftSwing = Math.max(-2.2, Math.min(2.2, player.latSpeed * 0.14));

      if (m === 'chase_far') {
        const back = 9.4 + speedNorm * 2.2 + lag;
        desiredPos.set(
          player.x - fwdX * back + rgtX * driftSwing,
          player.y + 3.65 + (player.isUnderground ? -0.35 : 0),
          player.z - fwdZ * back + rgtZ * driftSwing
        );
        desiredLook.set(player.x + fwdX * 10, player.y + 1.35, player.z + fwdZ * 10);
        targetFov = 62 + speedNorm * 22 + (player.nitroActive ? 8 : 0);
      } else if (m === 'chase_close') {
        const back = 6.2 + speedNorm * 1.1 + lag * 0.6;
        desiredPos.set(
          player.x - fwdX * back + rgtX * (driftSwing * 0.5),
          player.y + 2.35,
          player.z - fwdZ * back + rgtZ * (driftSwing * 0.5)
        );
        desiredLook.set(player.x + fwdX * 12, player.y + 1.1, player.z + fwdZ * 12);
        targetFov = 68 + speedNorm * 20 + (player.nitroActive ? 7 : 0);
      } else if (m === 'hood') {
        desiredPos.set(player.x + fwdX * 0.35, player.y + player.carDef.dims.height + 0.12, player.z + fwdZ * 0.35);
        desiredLook.set(player.x + fwdX * 26, player.y + player.carDef.dims.height - 0.1, player.z + fwdZ * 26);
        targetFov = 74 + speedNorm * 16 + (player.nitroActive ? 6 : 0);
      } else if (m === 'bumper') {
        desiredPos.set(player.x + fwdX * 1.9, player.y + 0.72, player.z + fwdZ * 1.9);
        desiredLook.set(player.x + fwdX * 28, player.y + 0.85, player.z + fwdZ * 28);
        targetFov = 78 + speedNorm * 18 + (player.nitroActive ? 7 : 0);
      } else {
        desiredPos.set(player.x - fwdX * 12, player.y + 28, player.z - fwdZ * 12);
        desiredLook.set(player.x + fwdX * 6, player.y, player.z + fwdZ * 6);
        targetFov = 58 + speedNorm * 10;
      }

      // Clamp camera height below Underground ceiling so view stays crystal clear!
      if (player.isUnderground) {
        desiredPos.y = Math.min(desiredPos.y, WORLD.UNDERGROUND.CEIL_Y - 1.1);
      }
    }

    const posRate = (CAMERA_MODES[this.modeIndex].id === 'hood' || CAMERA_MODES[this.modeIndex].id === 'bumper') && mode === 'playing' ? 28 : 9.5;
    this.pos.lerp(desiredPos, Math.min(1, dt * posRate));
    this.look.lerp(desiredLook, Math.min(1, dt * 16));

    // Apply decaying camera shake (landings, collisions, nitro rumble)
    const sx = (Math.random() - 0.5) * this.shake * 0.65;
    const sy = (Math.random() - 0.5) * this.shake * 0.65;
    this.shake = Math.max(0, this.shake - dt * 3.8);
    if (player.nitroActive && mode === 'playing') this.shake = Math.max(this.shake, 0.08);

    // Never let camera clip under the terrain or dunes on jump landings!
    if (world) {
      const cg = world.sampleGround(this.pos.x, this.pos.z, player.y);
      if (this.pos.y < cg.y + 1.0) this.pos.y = cg.y + 1.0;
    }

    this.camera.position.set(this.pos.x + sx, this.pos.y + sy, this.pos.z);
    this.camera.lookAt(this.look);

    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 7);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
