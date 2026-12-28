import * as THREE from 'three';

const TRAFFIC_COLORS = [0xe2e8f0, 0x334155, 0xdc2626, 0x2563eb, 0xf59e0b, 0x059669, 0x64748b, 0xf8fafc];

function makeTrafficMesh(color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.12 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 4.4), paint);
  body.position.y = 0.62;
  body.castShadow = true;
  g.add(body);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 2.2), glass);
  cab.position.set(0, 1.18, 0.15);
  g.add(cab);

  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const sx of [-0.88, 0.88]) {
    for (const sz of [-1.35, 1.35]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(sx, 0.32, sz);
      g.add(w);
    }
  }
  for (const sx of [-0.6, 0.6]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), headMat);
    h.position.set(sx, 0.66, -2.21);
    g.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), tailMat);
    t.position.set(sx, 0.68, 2.21);
    g.add(t);
  }
  return g;
}

export class TrafficSystem {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.cars = [];

    const loops = world.trafficLoops;
    const perLoop = [4, 5, 4, 5];
    let idx = 0;

    for (let li = 0; li < loops.length; li++) {
      const loop = loops[li];
      const count = perLoop[li] || 4;
      for (let i = 0; i < count; i++) {
        const seg = i % loop.length;
        const next = (seg + 1) % loop.length;
        const t = (i / count) % 1;
        const a = loop[seg];
        const b = loop[next];
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const mesh = makeTrafficMesh(TRAFFIC_COLORS[idx % TRAFFIC_COLORS.length]);
        this.scene.add(mesh);

        this.cars.push({
          mesh,
          loop,
          seg,
          x,
          y: world.sampleSurfaceHeight(x, z),
          z,
          yaw: 0,
          speed: 14 + (idx % 5) * 3.5 + (li >= 2 ? 10 : 0),
          vx: 0,
          vz: 0,
          hitTimer: 0
        });
        idx++;
      }
    }
  }

  update(dt, player, onHit) {
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (c.hitTimer > 0) {
        c.hitTimer -= dt;
        c.x += c.vx * dt;
        c.z += c.vz * dt;
        c.vx *= Math.pow(0.25, dt);
        c.vz *= Math.pow(0.25, dt);
      } else {
        const nextIdx = (c.seg + 1) % c.loop.length;
        const target = c.loop[nextIdx];
        const dx = target.x - c.x;
        const dz = target.z - c.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 10) {
          c.seg = nextIdx;
        } else {
          const ux = dx / dist;
          const uz = dz / dist;
          // Offset slightly into right lane
          c.x += ux * c.speed * dt;
          c.z += uz * c.speed * dt;
          const desiredYaw = Math.atan2(-ux, -uz);
          let diff = desiredYaw - c.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          c.yaw += diff * Math.min(1, dt * 4.5);
        }
      }

      c.y = this.world.sampleSurfaceHeight(c.x, c.z);
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.y = c.yaw;

      // Player collision with ambient traffic
      if (!player.isUnderground) {
        const dx = player.x - c.x;
        const dz = player.z - c.z;
        const distSq = dx * dx + dz * dz;
        const minDist = 3.2;
        if (distSq < minDist * minDist && Math.abs(player.y - c.y) < 2.2) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const nz = dz / dist;
          const push = (minDist - dist) * 0.55;
          player.x += nx * push;
          player.z += nz * push;
          c.x -= nx * push;
          c.z -= nz * push;

          const impact = Math.max(4, Math.hypot(player.vx, player.vz));
          c.vx = -nx * impact * 0.65;
          c.vz = -nz * impact * 0.65;
          c.hitTimer = 1.6;
          player.vx *= 0.80;
          player.vz *= 0.80;
          if (onHit) onHit(Math.min(1, impact / 32), c.x + nx * 1.5, player.y, c.z + nz * 1.5);
        }
      }
    }
  }
}
