import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { WORLD, SURFACES } from './config.js';

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }

export class OpenWorld {
  constructor(scene, textures, env) {
    this.scene = scene;
    this.textures = textures;
    this.env = env;

    this.colliders = [];
    this.ramps = [];
    this.speedTraps = [];
    this.ugLights = [];
    this.beaconMeshes = [];
    this.reflectors = [];   // Planar reflection mirrors toggled by proximity for 60 FPS!
    this.trafficLoops = [];

    this.rand = seededRand(1337);
    this._dummy = new THREE.Object3D();

    this._buildSurfaceTerrain();
    this._buildCity();
    this._buildUnderground();
    this._buildDesert();
    this._buildAbandonedCity();
    this._buildAlpineAndRoads();
    this._buildNeonHarbor();
    this._buildVolcanicCaldera();
    this._buildArcticGlacier();
    this._buildRamps();
    this._buildSpeedTraps();
    this._defineTrafficLoops();
  }

  _addReflector(geo, pos, rotX, color, tintOpacity, centerX, centerZ, maxDist, yPos = pos.y) {
    const refl = new Reflector(geo, {
      clipBias: 0.004,
      textureWidth: 512,
      textureHeight: 512,
      color: 0xffffff
    });
    refl.position.set(pos.x, yPos, pos.z);
    refl.rotation.x = rotX;
    this.scene.add(refl);
    this.reflectors.push({ mesh: refl, cx: centerX, cz: centerZ, cy: yPos, maxDist });

    // Translucent PBR sheen/tint overlay right above the planar mirror for realistic surface look
    const overlay = new THREE.Mesh(
      geo.clone(),
      new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity: tintOpacity,
        roughness: 0.14,
        metalness: 0.35
      })
    );
    overlay.position.set(pos.x, yPos + 0.03, pos.z);
    overlay.rotation.x = rotX;
    overlay.receiveShadow = true;
    this.scene.add(overlay);
    return { refl, overlay };
  }

  sampleRampTunnel(x, z) {
    const UG = WORLD.UNDERGROUND;
    const wr = UG.WEST_RAMP;
    if (x >= wr.xStart && x <= wr.xEnd && Math.abs(z - wr.zCenter) <= wr.halfWidth) {
      const t = (x - wr.xStart) / (wr.xEnd - wr.xStart);
      return { y: lerp(0, UG.FLOOR_Y, t), id: 'west', slope: UG.FLOOR_Y / (wr.xEnd - wr.xStart) };
    }
    const sr = UG.SOUTH_RAMP;
    if (z <= sr.zStart && z >= sr.zEnd && Math.abs(x - sr.xCenter) <= sr.halfWidth) {
      const t = (sr.zStart - z) / (sr.zStart - sr.zEnd);
      return { y: lerp(0, UG.FLOOR_Y, t), id: 'south', slope: UG.FLOOR_Y / (sr.zStart - sr.zEnd) };
    }
    const nr = UG.NORTH_RAMP;
    if (z >= nr.zStart && z <= nr.zEnd && Math.abs(x - nr.xCenter) <= nr.halfWidth) {
      const t = (z - nr.zStart) / (nr.zEnd - nr.zStart);
      return { y: lerp(0, UG.FLOOR_Y, t), id: 'north', slope: UG.FLOOR_Y / (nr.zEnd - nr.zStart) };
    }
    return null;
  }

  isInsideUndergroundHall(x, z) {
    const UG = WORLD.UNDERGROUND;
    return x >= UG.MIN_X && x <= UG.MAX_X && z >= UG.MIN_Z && z <= UG.MAX_Z;
  }

  sampleSurfaceHeight(x, z) {
    // 1. Downtown City flat
    const distCity = Math.max(Math.abs(x) - 375, Math.abs(z) - 375);
    const cityMask = 1 - smoothstep(-30, 120, distCity);

    // 2. Abandoned City flat
    const distAb = Math.max(Math.abs(x - 660) - 430, Math.abs(z - 720) - 390);
    const abMask = 1 - smoothstep(-20, 120, distAb);

    // 3. Neon Harbor flat docklands (South-Central)
    const distHarbor = Math.max(Math.abs(x + 70) - 290, Math.abs(z - 780) - 360);
    const harborMask = 1 - smoothstep(-20, 100, distHarbor);

    // 4. Arctic Glacier flat frozen mirror lake (Far West)
    const distGlacier = Math.max(Math.abs(x + 1440) - 240, Math.abs(z) - 420);
    const glacierMask = 1 - smoothstep(-20, 90, distGlacier);

    // 5. Volcanic Caldera crater rim (Far East)
    const volcDist = Math.hypot(x - 1440, z - 80);
    const volcWeight = 1 - smoothstep(260, 440, volcDist);
    const volcHeight = (smoothstep(180, 310, volcDist) * 28 + Math.sin(x * 0.03) * 2.5 + Math.cos(z * 0.03) * 2.5) * volcWeight;
    const volcRoadFlat = (Math.abs(x - 1440) < 28 && z > -240 && z < 360) ? 1 : 0;

    // Underground mouths flat
    const flatRampMask =
      (x > 160 && x < 395 && Math.abs(z) < 42) ||
      (z > 100 && z < 345 && Math.abs(x - 590) < 42) ||
      (z < -315 && z > -585 && Math.abs(x - 590) < 42)
        ? 1 : 0;

    // Desert Highway along z=0
    const desertHwyMask = (x < -340 && x > -1200) ? (1 - smoothstep(18, 52, Math.abs(z))) : 0;

    // Perimeter ring highway flat corridor
    const ringDist = Math.abs(Math.max(Math.abs(x), Math.abs(z)) - 980);
    const ringMask = 1 - smoothstep(20, 50, ringDist);

    const flatMask = clamp(Math.max(cityMask, abMask, harborMask, glacierMask, flatRampMask, desertHwyMask, ringMask), 0, 1);

    // Desert dunes (x: -1150..-340)
    const desertWeight = smoothstep(-340, -520, x) * (1 - smoothstep(-1080, -1240, x)) * (1 - smoothstep(-400, -600, z) * 0.45);
    const duneH =
      (Math.sin(x * 0.011 + z * 0.006) * 5.8 +
       Math.cos(x * 0.007 - z * 0.013) * 4.4 +
       Math.sin(x * 0.025 + z * 0.018) * 1.9 + 5.5) * desertWeight;

    // Alpine ridge (North)
    const roadCenterZ = -760 + Math.sin(x * 0.0045) * 60;
    const alpineRoadFlat = 1 - smoothstep(18, 70, Math.abs(z - roadCenterZ));
    const ridgeBase = smoothstep(-380, -760, z) * 12.5;
    const peaks = smoothstep(-820, -1180, z) * (Math.sin(x * 0.009) * 18 + Math.cos(x * 0.017) * 12 + 34);
    const alpineH = ridgeBase + peaks * (1 - alpineRoadFlat);

    // Outer boundary rim
    const edgeDist = Math.max(Math.abs(x), Math.abs(z));
    const rim = smoothstep(1580, 1730, edgeDist) * 34;

    const rawH = Math.max(0, duneH + alpineH * (1 - flatMask * 0.25) + volcHeight);
    let h = lerp(rawH, 0, Math.max(cityMask, abMask, harborMask, glacierMask, flatRampMask, desertHwyMask));
    if (z < -420 && alpineRoadFlat > 0.5 && Math.abs(x - 590) > 45) h = lerp(h, 12.5, alpineRoadFlat);
    if (volcRoadFlat) h = 4.6;
    if (flatRampMask) h = 0;
    if (ringMask > 0.5 && z < -420) h = lerp(h, 12.0, ringMask * 0.8);
    if (ringMask > 0.5 && z >= -420) h = lerp(h, 0, ringMask * 0.9);
    if (glacierMask > 0.7) h = 0;
    return h + rim;
  }

  sampleGround(x, z, currentY = 0) {
    const UG = WORLD.UNDERGROUND;
    const rampTun = this.sampleRampTunnel(x, z);
    const inHall = this.isInsideUndergroundHall(x, z);
    let groundY = this.sampleSurfaceHeight(x, z);
    let isUnderground = false;
    let ceilY = 9999;

    if (rampTun) {
      if (currentY < -1.5 || rampTun.y > -4.5) {
        groundY = rampTun.y;
        isUnderground = rampTun.y < -4.2;
        ceilY = rampTun.y < -6 ? rampTun.y + 12.5 : 9999;
      }
    } else if (inHall && currentY < -5.5) {
      groundY = UG.FLOOR_Y;
      isUnderground = true;
      ceilY = UG.CEIL_Y;
    }

    let onRamp = false;
    let rampPitch = 0;
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (Math.abs(currentY - r.baseY) > 12) continue;
      const dx = x - r.x;
      const dz = z - r.z;
      const localX = dx * r.cos - dz * r.sin;
      const localZ = dx * r.sin + dz * r.cos;
      if (Math.abs(localX) <= r.width * 0.5 && localZ >= -r.length * 0.5 && localZ <= r.length * 0.5) {
        const t = (localZ + r.length * 0.5) / r.length;
        const ry = r.baseY + t * r.height;
        if (ry >= groundY - 0.5) {
          groundY = ry;
          onRamp = true;
          rampPitch = Math.atan2(r.height, r.length);
        }
      }
    }

    const surface = this.getSurfaceInfo(x, z, isUnderground, onRamp);
    const biome = this.getBiomeId(x, z, isUnderground);
    return { y: groundY, ceilY, isUnderground, onRamp, rampPitch, surface, biome };
  }

  getBiomeId(x, z, isUnderground = false) {
    if (isUnderground) return 'underground';
    if (x > 1160) return 'volcanic';
    if (x < -1160) return 'glacier';
    if (Math.abs(x) <= 375 && Math.abs(z) <= 375) return 'city';
    if (x >= -360 && x <= 220 && z >= 420) return 'harbor';
    if (x < -360 && z > -520) return 'desert';
    if (x > 200 && z > 300) return 'abandoned';
    if (z <= -375) return 'alpine';
    return 'city';
  }

  getSurfaceInfo(x, z, isUnderground = false, onRamp = false) {
    if (onRamp) return SURFACES.metal;
    if (isUnderground) return SURFACES.underground;
    if (this.sampleRampTunnel(x, z)) return SURFACES.underground;

    if (x > 1160) {
      if (Math.abs(x - 1440) < 22 && z > -240 && z < 360) return SURFACES.lava_bridge;
      return SURFACES.basalt;
    }
    if (x < -1160) {
      if (x > -1620 && x < -1260 && Math.abs(z) < 340) return SURFACES.ice;
      return SURFACES.snow;
    }
    if (x >= -360 && x <= 220 && z >= 420) return SURFACES.harbor;
    if (Math.abs(x) <= 375 && Math.abs(z) <= 375) return SURFACES.asphalt;
    if (x < -340 && Math.abs(z) < 15) return SURFACES.highway;
    if (z < -380 && Math.abs(z - (-760 + Math.sin(x * 0.0045) * 60)) < 15) return SURFACES.alpine;
    if (Math.abs(Math.max(Math.abs(x), Math.abs(z)) - 980) < 16) return SURFACES.highway;
    if (x > 200 && z > 300) {
      for (const rl of [380, 590, 800, 1000]) {
        if (Math.abs(x - rl) < 14 || Math.abs(z - rl) < 14) return SURFACES.ruins_asphalt;
      }
      return SURFACES.dirt;
    }
    if (x < -360 && z > -520) return SURFACES.sand;
    if (z <= -375) return SURFACES.grass;
    return SURFACES.dirt;
  }

  _buildSurfaceTerrain() {
    const size = WORLD.HALF * 2;
    const segs = 190;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    const cityCol = new THREE.Color(0x282d35);
    const desertCol = new THREE.Color(0xd29c60);
    const desertDarkCol = new THREE.Color(0xa6643a);
    const abandonedCol = new THREE.Color(0x4b473d);
    const alpineGrass = new THREE.Color(0x3f5e36);
    const alpineRock = new THREE.Color(0x697078);
    const harborCol = new THREE.Color(0x2d3a46);
    const volcCol = new THREE.Color(0x1f1918);
    const snowCol = new THREE.Color(0xdbeafe);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let y = this.sampleSurfaceHeight(x, z);
      const rTun = this.sampleRampTunnel(x, z);
      if (rTun) y = Math.min(y, rTun.y - 0.15);
      pos.setY(i, y);

      const cityW = 1 - smoothstep(340, 420, Math.max(Math.abs(x), Math.abs(z)));
      const desertW = smoothstep(-320, -490, x) * (1 - smoothstep(-1080, -1200, x)) * (1 - smoothstep(-390, -580, z));
      const abW = (1 - smoothstep(320, 430, Math.abs(x - 660))) * (1 - smoothstep(320, 430, Math.abs(z - 720)));
      const harborW = (1 - smoothstep(260, 340, Math.abs(x + 70))) * (1 - smoothstep(320, 420, Math.abs(z - 780)));
      const volcW = smoothstep(1100, 1260, x);
      const glacW = smoothstep(-1100, -1260, x);

      col.copy(alpineGrass);
      if (y > 24) col.lerp(alpineRock, smoothstep(24, 42, y));
      col.lerp(desertCol, desertW);
      if (desertW > 0.2 && y > 9) col.lerp(desertDarkCol, 0.35);
      col.lerp(abandonedCol, abW);
      col.lerp(harborCol, harborW);
      col.lerp(cityCol, cityW);
      col.lerp(volcCol, volcW);
      col.lerp(snowCol, glacW);
      if (z < -380 && Math.abs(z - (-760 + Math.sin(x * 0.0045) * 60)) < 16) col.setHex(0x2d3138);

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.06 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _addBoxCollider(cx, cy, cz, w, h, d, kind = 'solid') {
    this.colliders.push({
      minX: cx - w * 0.5, maxX: cx + w * 0.5,
      minY: cy - h * 0.5, maxY: cy + h * 0.5,
      minZ: cz - d * 0.5, maxZ: cz + d * 0.5,
      kind
    });
  }

  _buildCity() {
    const roadLines = [-240, -120, 0, 120, 240];
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.road,
      normalMap: this.textures.roadNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: this.textures.roadRough,
      roughness: 0.72,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    const asphaltPlainMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt,
      normalMap: this.textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: this.textures.asphaltRough,
      roughness: 0.74,
      metalness: 0.12
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x626973, roughness: 0.86 });

    for (const rl of roadLines) {
      const ns = new THREE.Mesh(new THREE.PlaneGeometry(26, 740), roadMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(rl, 0.05, 0);
      ns.receiveShadow = true;
      this.scene.add(ns);

      if (rl === 0) {
        const ewLeft = new THREE.Mesh(new THREE.PlaneGeometry(26, 545), roadMat);
        ewLeft.rotation.x = -Math.PI / 2;
        ewLeft.rotation.z = Math.PI / 2;
        ewLeft.position.set(-87.5, 0.05, 0);
        ewLeft.receiveShadow = true;
        this.scene.add(ewLeft);
      } else {
        const ew = new THREE.Mesh(new THREE.PlaneGeometry(26, 740), roadMat);
        ew.rotation.x = -Math.PI / 2;
        ew.rotation.z = Math.PI / 2;
        ew.position.set(0, 0.05, rl);
        ew.receiveShadow = true;
        this.scene.add(ew);
      }
    }

    // Center roundabout
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(28, 29, 0.14, 32), asphaltPlainMat);
    plaza.position.set(0, 0.04, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const bMats = this.textures.buildings.map((t) => {
      const m = new THREE.MeshStandardMaterial({
        map: t.map,
        roughnessMap: t.roughnessMap,
        color: 0xd8e0ec,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: t.emissiveMap,
        emissiveIntensity: 0.22,
        roughness: 0.85, // roughnessMap drives glass (0.14) vs concrete mullions (0.78)!
        metalness: 0.42
      });
      this.env.registerBuildingMaterial(m);
      return m;
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.8 });
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });

    // Instanced streetlights pool!
    const lampPositions = [];
    const blockCenters = [-300, -180, -60, 60, 180, 300];
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        if (bx === 60 && bz === 60) {
          // Downtown Planar-Reflective Mirror Fountain Plaza!
          const pad = new THREE.Mesh(new THREE.BoxGeometry(82, 0.3, 82), sidewalkMat);
          pad.position.set(bx, 0.15, bz);
          pad.receiveShadow = true;
          this.scene.add(pad);
          this._addReflector(
            new THREE.CircleGeometry(18, 28),
            { x: bx, y: 0.52, z: bz }, -Math.PI / 2,
            0x0284c7, 0.36, bx, bz, 360, 0.52
          );
          const sculpture = new THREE.Mesh(new THREE.OctahedronGeometry(5.5, 0), spireMat);
          sculpture.position.set(bx, 9, bz);
          this.scene.add(sculpture);
          continue;
        }
        if (bx >= 140 && Math.abs(bz) <= 65) continue;

        const pad = new THREE.Mesh(new THREE.BoxGeometry(86, 0.28, 86), sidewalkMat);
        pad.position.set(bx, 0.14, bz);
        pad.receiveShadow = true;
        this.scene.add(pad);

        const num = Math.abs(bx) < 160 && Math.abs(bz) < 160 ? 2 : 3;
        for (let k = 0; k < num; k++) {
          const distFromCenter = Math.hypot(bx, bz);
          const bw = 24 + this.rand() * 18;
          const bd = 24 + this.rand() * 18;
          const bh = clamp((135 - distFromCenter * 0.22) * (0.55 + this.rand() * 0.68), 26, 145);
          const ox = num === 2 ? (k === 0 ? -18 : 18) : (k === 0 ? -20 : k === 1 ? 20 : 0);
          const oz = num === 2 ? (this.rand() - 0.5) * 26 : (k === 2 ? 20 : -16);
          const px = bx + ox; const pz = bz + oz;

          const bMat = bMats[Math.floor(this.rand() * bMats.length)];
          const building = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), [bMat, bMat, roofMat, roofMat, bMat, bMat]);
          building.position.set(px, bh * 0.5, pz);
          building.castShadow = true; building.receiveShadow = true;
          this.scene.add(building);

          if (this.rand() > 0.45) {
            const top = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.55, 6, bd * 0.55), roofMat);
            top.position.set(px, bh + 3, pz);
            this.scene.add(top);
          }
          if (bh > 85) {
            const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.1, 22, 6), spireMat);
            spire.position.set(px, bh + 12, pz);
            this.scene.add(spire);
            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a55 }));
            beacon.position.set(px, bh + 23.5, pz);
            this.scene.add(beacon);
            this.beaconMeshes.push(beacon);
          }
          this._addBoxCollider(px, bh * 0.5, pz, bw + 0.4, bh, bd + 0.4, 'building');
        }

        for (const [cx, cz] of [[-40, -40], [40, -40], [-40, 40], [40, 40]]) {
          lampPositions.push([bx + cx, bz + cz]);
        }
      }
    }

    // GPU-INSTANCED City Streetlamps (2 draw calls total instead of 280!)
    const poleGeo = new THREE.CylinderGeometry(0.16, 0.22, 8.5, 6);
    const bulbGeo = new THREE.BoxGeometry(1.6, 0.25, 0.6);
    const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x252b34, metalness: 0.65, roughness: 0.4 });
    const lampGlowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe4a0, emissiveIntensity: 1.4 });
    this.env.registerStreetLightMaterial(lampGlowMat);

    const poleInst = new THREE.InstancedMesh(poleGeo, lampPoleMat, lampPositions.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, lampGlowMat, lampPositions.length);
    lampPositions.forEach(([lx, lz], i) => {
      this._dummy.position.set(lx, 4.25, lz);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      poleInst.setMatrixAt(i, this._dummy.matrix);
      this._dummy.position.set(lx, 8.6, lz);
      this._dummy.updateMatrix();
      bulbInst.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(poleInst, bulbInst);

    // GPU-INSTANCED Boulevard Palm Trees (2 draw calls total!)
    const palmCoords = [];
    for (let z = -290; z <= 290; z += 44) {
      if (Math.abs(z % 120) < 22) continue;
      palmCoords.push([-16.5, z], [16.5, z]);
    }
    const pTrunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 11.5, 6);
    const frondGeo = new THREE.PlaneGeometry(1.2, 5.2);
    const palmTrunkInst = new THREE.InstancedMesh(pTrunkGeo, new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.92 }), palmCoords.length);
    const palmFrondInst = new THREE.InstancedMesh(frondGeo, new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.78, side: THREE.DoubleSide }), palmCoords.length * 6);
    palmCoords.forEach(([px, pz], i) => {
      this._dummy.position.set(px, 5.75, pz);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      palmTrunkInst.setMatrixAt(i, this._dummy.matrix);
      for (let f = 0; f < 6; f++) {
        this._dummy.position.set(px, 11.4, pz);
        this._dummy.rotation.order = 'YXZ';
        this._dummy.rotation.set(1.15, (f / 6) * Math.PI * 2, 0);
        this._dummy.translateY(2.2);
        this._dummy.updateMatrix();
        palmFrondInst.setMatrixAt(i * 6 + f, this._dummy.matrix);
      }
    });
    this.scene.add(palmTrunkInst, palmFrondInst);

    // Zebra Crosswalks (Instanced!)
    const cwCoords = [];
    for (const rx of [-120, 0, 120]) {
      for (const rz of [-120, 0, 120]) {
        if (rx === 0 && rz === 0) continue;
        for (let s = -9; s <= 9; s += 3.6) {
          cwCoords.push([rx + s, rz + 14.5], [rx + s, rz - 14.5]);
        }
      }
    }
    const cwGeo = new THREE.PlaneGeometry(1.8, 5.2);
    cwGeo.rotateX(-Math.PI / 2);
    const cwInst = new THREE.InstancedMesh(cwGeo, new THREE.MeshBasicMaterial({ color: 0xe2e8f0, opacity: 0.78, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), cwCoords.length);
    cwCoords.forEach(([cx, cz], i) => {
      this._dummy.position.set(cx, 0.07, cz);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.updateMatrix();
      cwInst.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(cwInst);

    // GPU-INSTANCED Glowing Roadway Lane Reflectors ("Cat's Eyes" for Asphalt/GTA night feel!)
    const studCoords = [];
    for (let z = -340; z <= 340; z += 18) {
      if (Math.abs(z % 120) < 16) continue;
      studCoords.push([-12.5, z], [12.5, z], [0, z]);
    }
    const studInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.28, 0.06, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      studCoords.length
    );
    studCoords.forEach(([sx, sz], i) => {
      this._dummy.position.set(sx, 0.08, sz);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.set(1, 1, 1);
      this._dummy.updateMatrix();
      studInst.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(studInst);

    // Glowing Neon City Billboards (fixed orientations!)
    const neonAds = [
      { x: -16, y: 26, z: -120, ry: Math.PI / 2, txt: 'APEX HORIZON', bg: '#090717', fg: '#f43f5e', bd: '#38bdf8' },
      { x: 16,  y: 30, z: -200, ry: -Math.PI / 2, txt: 'NITRO LEAGUE', bg: '#05141f', fg: '#22d3ee', bd: '#e879f9' },
      { x: -45, y: 22, z: 20,   ry: 0, txt: 'DRIFT CLUB', bg: '#16071c', fg: '#f0abfc', bd: '#facc15' },
      { x: 45,  y: 22, z: -20,  ry: 0, txt: 'SPEED SHOP', bg: '#1a0b04', fg: '#fb923c', bd: '#38bdf8' },
      { x: 170, y: 12.5, z: 0,  ry: -Math.PI / 2, txt: 'UNDERGROUND  →', bg: '#090d16', fg: '#22d3ee', bd: '#e879f9' }
    ];
    for (const ad of neonAds) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(22, 6),
        new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex(ad.txt, ad.bg, ad.fg, ad.bd), side: THREE.DoubleSide })
      );
      m.position.set(ad.x, ad.y, ad.z);
      m.rotation.y = ad.ry;
      this.scene.add(m);
    }
  }

  _buildTunnelRampVisual(x1, z1, x2, z2, width, labelText) {
    const UG = WORLD.UNDERGROUND;
    const dx = x2 - x1; const dz = z2 - z1;
    const horizLen = Math.hypot(dx, dz);
    const slopeLen = Math.hypot(horizLen, UG.FLOOR_Y);
    const yaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(-UG.FLOOR_Y, horizLen);
    const group = new THREE.Group();
    group.position.set((x1 + x2) * 0.5, UG.FLOOR_Y * 0.5, (z1 + z2) * 0.5);
    group.rotation.y = yaw;
    this.scene.add(group);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.8, slopeLen + 4),
      new THREE.MeshStandardMaterial({
        map: this.textures.underground, normalMap: this.textures.underNormal, roughnessMap: this.textures.underRough,
        roughness: 0.72, metalness: 0.16
      })
    );
    deck.rotation.x = pitch; deck.receiveShadow = true;
    group.add(deck);

    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.tunnelWall, roughness: 0.85 });
    const wallGeo = new THREE.BoxGeometry(1.8, 12, slopeLen + 4);
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(wallGeo, wallMat);
      w.position.set(sx * (width * 0.5 + 0.9), 5.6, 0);
      w.rotation.x = pitch;
      group.add(w);
    }

    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const magMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 2, 0.45, 0.7), i % 2 === 0 ? cyanMat : magMat);
      strip.position.set(0, lerp(-UG.FLOOR_Y * 0.5, UG.FLOOR_Y * 0.5, t) + 10.6, lerp(-slopeLen * 0.5, slopeLen * 0.5, t));
      group.add(strip);
    }

    const gate = new THREE.Group();
    gate.position.set(x1, 0, z1); gate.rotation.y = yaw;
    const pilMat = new THREE.MeshStandardMaterial({ color: 0x161b26, metalness: 0.65, roughness: 0.35 });
    for (const sx of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(2.5, 11.5, 3), pilMat);
      pil.position.set(sx * (width * 0.5 + 1.2), 5.75, 0);
      gate.add(pil);
    }
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(width + 5, 3.2, 2.5),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex(labelText, '#0c0a1a', '#f0abfc', '#22d3ee') })
    );
    header.position.set(0, 11.4, 0);
    gate.add(header);
    this.scene.add(gate);
  }

  _buildUnderground() {
    const UG = WORLD.UNDERGROUND;
    const hallW = UG.MAX_X - UG.MIN_X;
    const hallD = UG.MAX_Z - UG.MIN_Z;
    const cx = (UG.MIN_X + UG.MAX_X) * 0.5;
    const cz = (UG.MIN_Z + UG.MAX_Z) * 0.5;
    const hallH = UG.CEIL_Y - UG.FLOOR_Y;

    this._buildTunnelRampVisual(UG.WEST_RAMP.xStart, UG.WEST_RAMP.zCenter, UG.WEST_RAMP.xEnd, UG.WEST_RAMP.zCenter, UG.WEST_RAMP.halfWidth * 2, 'UNDERGROUND  ▼');
    this._buildTunnelRampVisual(UG.SOUTH_RAMP.xCenter, UG.SOUTH_RAMP.zStart, UG.SOUTH_RAMP.xCenter, UG.SOUTH_RAMP.zEnd, UG.SOUTH_RAMP.halfWidth * 2, 'UNDERGROUND  ▼');
    this._buildTunnelRampVisual(UG.NORTH_RAMP.xCenter, UG.NORTH_RAMP.zStart, UG.NORTH_RAMP.xCenter, UG.NORTH_RAMP.zEnd, UG.NORTH_RAMP.halfWidth * 2, 'UNDERGROUND  ▼');

    // REAL-TIME PLANAR REFLECTION FLOOR over the Underground Drift Arena!
    this._addReflector(
      new THREE.PlaneGeometry(hallW, hallD),
      { x: cx, y: UG.FLOOR_Y, z: cz }, -Math.PI / 2,
      0x141821, 0.72, cx, cz, 420, UG.FLOOR_Y
    );
    // Crisp PBR grid overlay lines slightly above mirror
    const gridOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(hallW, hallD),
      new THREE.MeshStandardMaterial({
        map: this.textures.underground, normalMap: this.textures.underNormal, roughnessMap: this.textures.underRough,
        transparent: true, opacity: 0.42, roughness: 0.25, metalness: 0.28, polygonOffset: true, polygonOffsetFactor: -1
      })
    );
    gridOverlay.rotation.x = -Math.PI / 2;
    gridOverlay.position.set(cx, UG.FLOOR_Y + 0.05, cz);
    this.scene.add(gridOverlay);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(hallW, hallD), new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, UG.CEIL_Y, cz);
    this.scene.add(ceil);

    const ring = new THREE.Mesh(new THREE.RingGeometry(48, 52, 48), new THREE.MeshBasicMaterial({ color: 0xe879f9, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(cx, UG.FLOOR_Y + 0.08, cz);
    this.scene.add(ring);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(24, 27, 48), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide }));
    innerRing.rotation.x = -Math.PI / 2; innerRing.position.set(cx, UG.FLOOR_Y + 0.08, cz);
    this.scene.add(innerRing);

    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.tunnelWall, roughness: 0.85 });
    const addWall = (wx, wz, ww, wd) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(ww, hallH, wd), wallMat);
      m.position.set(wx, UG.FLOOR_Y + hallH * 0.5, wz);
      this.scene.add(m);
      this._addBoxCollider(wx, UG.FLOOR_Y + hallH * 0.5, wz, ww, hallH, wd, 'ug_wall');
    };
    addWall(UG.MAX_X, cz, 4, hallD);
    addWall(UG.MIN_X, -184, 4, 332); addWall(UG.MIN_X, 74, 4, 112);
    addWall(461, UG.MAX_Z, 222, 4); addWall(719, UG.MAX_Z, 222, 4);
    addWall(461, UG.MIN_Z, 222, 4); addWall(719, UG.MIN_Z, 222, 4);

    // Pillars & neon strips
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x232833, roughness: 0.78 });
    const collarColors = [0x22d3ee, 0xe879f9, 0xf59e0b];
    const pGeo = new THREE.BoxGeometry(6, hallH, 6);
    const cGeo = new THREE.BoxGeometry(6.35, 0.9, 6.35);
    let pIdx = 0;
    for (const px of [430, 520, 660, 750]) {
      for (const pz of [-270, -170, -50, 50]) {
        if (Math.hypot(px - cx, pz - cz) < 88) continue;
        const p = new THREE.Mesh(pGeo, pillarMat);
        p.position.set(px, UG.FLOOR_Y + hallH * 0.5, pz);
        this.scene.add(p);
        const col = new THREE.Mesh(cGeo, new THREE.MeshBasicMaterial({ color: collarColors[pIdx % 3] }));
        col.position.set(px, UG.FLOOR_Y + 2.4, pz);
        this.scene.add(col);
        this._addBoxCollider(px, UG.FLOOR_Y + hallH * 0.5, pz, 6.2, hallH, 6.2, 'pillar');
        pIdx++;
      }
    }

    const stripGeo = new THREE.BoxGeometry(36, 0.45, 1.2);
    for (let x = UG.MIN_X + 70; x < UG.MAX_X - 40; x += 110) {
      for (let z = UG.MIN_Z + 70; z < UG.MAX_Z - 40; z += 120) {
        const hex = ((x + z) / 10) % 2 === 0 ? 0x22d3ee : 0xe879f9;
        const strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ color: hex }));
        strip.position.set(x, UG.CEIL_Y - 0.3, z);
        this.scene.add(strip);
        const pt = new THREE.PointLight(hex, 26, 185, 1.2);
        pt.position.set(x, UG.CEIL_Y - 2.2, z);
        this.scene.add(pt);
        this.ugLights.push(pt);
      }
    }
    const heroPt = new THREE.PointLight(0xffb86c, 36, 210, 1.1);
    heroPt.position.set(cx, UG.CEIL_Y - 2.0, cz);
    this.scene.add(heroPt);

    const driftSign = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 10),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex('APEX UNDERGROUND', '#0b0618', '#e879f9', '#22d3ee'), side: THREE.DoubleSide })
    );
    driftSign.position.set(UG.MAX_X - 3, UG.FLOOR_Y + 9, cz);
    driftSign.rotation.y = -Math.PI / 2;
    this.scene.add(driftSign);
  }

  _buildDesert() {
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.textures.rock, normalMap: this.textures.rockNormal, normalScale: new THREE.Vector2(1.0, 1.0), roughness: 0.9
    });
    const hwyMat = new THREE.MeshStandardMaterial({
      map: this.textures.road, normalMap: this.textures.roadNormal, roughnessMap: this.textures.roadRough,
      roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1
    });
    const dHwy = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), hwyMat);
    dHwy.rotation.x = -Math.PI / 2; dHwy.rotation.z = Math.PI / 2;
    dHwy.position.set(-740, 0.06, 0); dHwy.receiveShadow = true;
    this.scene.add(dHwy);

    const mesas = [
      { x: -640, z: -260, rx: 52, rz: 44, h: 48 }, { x: -880, z: -230, rx: 68, rz: 58, h: 66 },
      { x: -580, z: 240,  rx: 46, rz: 38, h: 38 }, { x: -840, z: 320,  rx: 74, rz: 52, h: 58 },
      { x: -960, z: 120,  rx: 44, rz: 36, h: 44 }, { x: -720, z: 580,  rx: 64, rz: 48, h: 52 }
    ];
    for (const m of mesas) {
      const y = this.sampleSurfaceHeight(m.x, m.z);
      const geo = new THREE.CylinderGeometry(m.rx * 0.68, m.rx, m.h, 8);
      geo.scale(1, 1, m.rz / m.rx);
      const mesh = new THREE.Mesh(geo, rockMat);
      mesh.position.set(m.x, y + m.h * 0.5 - 4, m.z);
      mesh.rotation.y = this.rand() * Math.PI;
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.scene.add(mesh);
      this._addBoxCollider(m.x, y + m.h * 0.5, m.z, m.rx * 1.4, m.h, m.rz * 1.4, 'mesa');
    }

    // Natural Red-Rock Arch over Desert Highway
    const archGroup = new THREE.Group();
    archGroup.position.set(-540, 0, 0);
    const al = new THREE.Mesh(new THREE.CylinderGeometry(8, 12, 34, 8), rockMat);
    al.position.set(0, 15, -24); al.rotation.x = 0.22; archGroup.add(al);
    const ar = new THREE.Mesh(new THREE.CylinderGeometry(8, 12, 34, 8), rockMat);
    ar.position.set(0, 15, 24); ar.rotation.x = -0.22; archGroup.add(ar);
    const sp = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 44), rockMat);
    sp.position.set(0, 30, 0); archGroup.add(sp);
    this.scene.add(archGroup);
    this._addBoxCollider(-540, 14, -24, 16, 30, 16, 'arch');
    this._addBoxCollider(-540, 14, 24, 16, 30, 16, 'arch');

    // GPU-INSTANCED Cacti & Desert Boulders!
    const cactiCoords = []; const rockCoords = [];
    for (let i = 0; i < 110; i++) {
      const x = -430 - this.rand() * 680;
      const z = -420 + this.rand() * 1200;
      if (Math.abs(z) < 28 || Math.abs(Math.max(Math.abs(x), Math.abs(z)) - 980) < 28) continue;
      if (i % 3 === 0) cactiCoords.push([x, z]); else rockCoords.push([x, z]);
    }
    const cacInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.58, 6.2, 7), new THREE.MeshStandardMaterial({ color: 0x3b6e3f, roughness: 0.85 }), cactiCoords.length);
    cactiCoords.forEach(([x, z], i) => {
      const y = this.sampleSurfaceHeight(x, z);
      this._dummy.position.set(x, y + 3.0, z);
      this._dummy.rotation.set(0, this.rand() * Math.PI, 0);
      this._dummy.scale.set(1, 0.8 + this.rand() * 0.5, 1);
      this._dummy.updateMatrix();
      cacInst.setMatrixAt(i, this._dummy.matrix);
    });
    const bldInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(3.2, 0), rockMat, rockCoords.length);
    rockCoords.forEach(([x, z], i) => {
      const y = this.sampleSurfaceHeight(x, z);
      const s = 0.6 + this.rand() * 1.4;
      this._dummy.position.set(x, y + s * 1.1, z);
      this._dummy.rotation.set(this.rand(), this.rand(), this.rand());
      this._dummy.scale.set(s * 1.2, s * 0.72, s);
      this._dummy.updateMatrix();
      bldInst.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(cacInst, bldInst);

    const dSign = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 6),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex('RED-ROCK DESERT', '#451a03', '#fde68a', '#f59e0b'), side: THREE.DoubleSide })
    );
    dSign.position.set(-410, 12.5, 22); dSign.rotation.y = Math.PI / 2;
    this.scene.add(dSign);
  }

  _buildAbandonedCity() {
    const ruinRoadMat = new THREE.MeshStandardMaterial({
      map: this.textures.ruinsRoad, normalMap: this.textures.ruinsNormal, normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1
    });
    for (const rl of [380, 590, 800, 1000]) {
      const ns = new THREE.Mesh(new THREE.PlaneGeometry(24, 780), ruinRoadMat);
      ns.rotation.x = -Math.PI / 2; ns.position.set(rl, 0.05, 700); ns.receiveShadow = true;
      this.scene.add(ns);
      const ew = new THREE.Mesh(new THREE.PlaneGeometry(24, 780), ruinRoadMat);
      ew.rotation.x = -Math.PI / 2; ew.rotation.z = Math.PI / 2; ew.position.set(660, 0.05, rl); ew.receiveShadow = true;
      this.scene.add(ew);
    }

    const rMats = this.textures.ruinBuildings.map((t) => new THREE.MeshStandardMaterial({ map: t.map, roughness: 0.95 }));
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x4b4942, roughness: 0.96 });
    const bCenters = [[485, 485], [695, 485], [900, 485], [485, 695], [900, 695], [485, 900], [695, 900], [900, 900]];
    for (const [bx, bz] of bCenters) {
      for (let k = 0; k < 2; k++) {
        const w = 26 + this.rand() * 18; const d = 26 + this.rand() * 18; const h = 18 + this.rand() * 52;
        const px = bx + (k === 0 ? -24 : 24) + (this.rand() - 0.5) * 10;
        const pz = bz + (this.rand() - 0.5) * 34;
        const mat = rMats[Math.floor(this.rand() * rMats.length)];
        const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mat, mat, concreteMat, concreteMat, mat, mat]);
        tower.position.set(px, h * 0.5 - 1, pz);
        if (this.rand() > 0.65) tower.rotation.z = (this.rand() - 0.5) * 0.09;
        tower.castShadow = true; tower.receiveShadow = true;
        this.scene.add(tower);
        this._addBoxCollider(px, h * 0.5, pz, w + 0.4, h, d + 0.4, 'ruin');
      }
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 6),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex('ABANDONED SECTOR', '#1c1917', '#fca5a5', '#a8a29e'), side: THREE.DoubleSide })
    );
    sign.position.set(590, 10, 355); sign.rotation.y = Math.PI;
    this.scene.add(sign);
  }

  _buildAlpineAndRoads() {
    // GPU-INSTANCED 220 Alpine Pine Trees (2 draw calls total!)
    const pinePts = [];
    for (let i = 0; i < 220; i++) {
      const x = -1080 + this.rand() * 2160;
      const z = -420 - this.rand() * 720;
      const roadZ = -760 + Math.sin(x * 0.0045) * 60;
      if (Math.abs(z - roadZ) < 30 || (Math.abs(x - 590) < 35 && z > -590)) continue;
      const y = this.sampleSurfaceHeight(x, z);
      if (y > 48) continue;
      pinePts.push([x, y, z, 0.8 + this.rand() * 0.95]);
    }
    const tInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.7, 5, 6), new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.92 }), pinePts.length);
    const lInst = new THREE.InstancedMesh(new THREE.ConeGeometry(3.8, 11.5, 7), new THREE.MeshStandardMaterial({ color: 0x244729, roughness: 0.88 }), pinePts.length);
    lInst.castShadow = true;
    pinePts.forEach(([x, y, z, s], i) => {
      this._dummy.position.set(x, y + 2.2 * s, z); this._dummy.rotation.set(0, 0, 0); this._dummy.scale.setScalar(s);
      this._dummy.updateMatrix(); tInst.setMatrixAt(i, this._dummy.matrix);
      this._dummy.position.set(x, y + 8.5 * s, z); this._dummy.updateMatrix(); lInst.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(tInst, lInst);

    // Outer perimeter speed ring highway
    const ringMat = new THREE.MeshStandardMaterial({
      map: this.textures.road, normalMap: this.textures.roadNormal, roughnessMap: this.textures.roadRough,
      roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1
    });
    for (const s of [
      { x: 0, z: 980, w: 1990, d: 28, rot: Math.PI / 2 },
      { x: 980, z: 0, w: 28, d: 1990, rot: 0 },
      { x: -980, z: 0, w: 28, d: 1990, rot: 0 }
    ]) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(s.rot ? s.d : s.w, s.rot ? s.w : s.d), ringMat);
      road.rotation.x = -Math.PI / 2; road.rotation.z = s.rot;
      road.position.set(s.x, 0.08, s.z); road.receiveShadow = true;
      this.scene.add(road);
    }
  }

  // NEW MAP 6: NEON HARBOR (Planar-reflective ocean bay + instanced containers + lighthouse!)
  _buildNeonHarbor() {
    // Planar-reflective Ocean Bay!
    this._addReflector(
      new THREE.PlaneGeometry(540, 420),
      { x: -80, y: -1.1, z: 920 }, -Math.PI / 2,
      0x0369a1, 0.44, -80, 920, 680, -1.1
    );

    // Concrete port apron & pier roadway extending seamlessly from spawn over the bay!
    const dockMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphalt, normalMap: this.textures.asphaltNormal, roughnessMap: this.textures.asphaltRough, roughness: 0.72, metalness: 0.16
    });
    const pier = new THREE.Mesh(new THREE.BoxGeometry(66, 1.4, 620), dockMat);
    pier.position.set(-75, -0.62, 740); pier.receiveShadow = true;
    this.scene.add(pier);

    // Glowing cyan pier safety rails
    const railMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 620), railMat);
      rail.position.set(-75 + sx * 32.5, 0.35, 740);
      this.scene.add(rail);
    }

    // GPU-INSTANCED Colorful Corrugated Shipping Containers (1 draw call!)
    const cPalette = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xe2e8f0];
    const cCount = 84;
    const cGeo = new THREE.BoxGeometry(12.2, 3.0, 2.8);
    const cMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, normalMap: this.textures.containerNormal, normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.52, metalness: 0.42
    });
    const cInst = new THREE.InstancedMesh(cGeo, cMat, cCount);
    cInst.castShadow = true; cInst.receiveShadow = true;
    let idx = 0;
    const col = new THREE.Color();
    for (let row = 0; row < 7; row++) {
      for (const side of [-1, 1]) {
        for (let stack = 0; stack < 3; stack++) {
          if (idx >= cCount) break;
          const cx = -75 + side * (58 + (row % 2) * 18);
          const cz = 500 + row * 34;
          const cy = 1.5 + stack * 3.05;
          this._dummy.position.set(cx, cy, cz);
          this._dummy.rotation.set(0, Math.PI / 2, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          cInst.setMatrixAt(idx, this._dummy.matrix);
          col.setHex(cPalette[(row + stack * 2 + (side > 0 ? 1 : 0)) % cPalette.length]);
          cInst.setColorAt(idx, col);
          if (stack === 0) this._addBoxCollider(cx, 2, cz, 3.2, 6, 12.6, 'container');
          idx++;
        }
      }
    }
    this.scene.add(cInst);

    // Tall Industrial Gantry Cranes & Lighthouse Tower (matches volumetric beams!)
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.55, roughness: 0.42 });
    for (const cz of [680, 860]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 36, 8), craneMat);
      tower.position.set(-140, 18, cz); tower.castShadow = true; this.scene.add(tower);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(62, 3.2, 4), craneMat);
      boom.position.set(-116, 35, cz); this.scene.add(boom);
    }
    const lh = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 6, 34, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    lh.position.set(-220, 17, 860); this.scene.add(lh);
    const lhLamp = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 12), new THREE.MeshBasicMaterial({ color: 0x7dd3fc }));
    lhLamp.position.set(-220, 34, 860); this.scene.add(lhLamp);

    const hSign = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 6.5),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex('NEON HARBOR', '#051524', '#22d3ee', '#f97316'), side: THREE.DoubleSide })
    );
    hSign.position.set(-75, 13, 620); hSign.rotation.y = Math.PI;
    this.scene.add(hSign);
  }

  // NEW MAP 7: VOLCANIC CALDERA (Glowing Magma PBR + Obsidian Spires + Lava Bridge!)
  _buildVolcanicCaldera() {
    const lavaMat = new THREE.MeshStandardMaterial({
      map: this.textures.lava,
      emissive: new THREE.Color(0xff5a00),
      emissiveMap: this.textures.lavaEmissive,
      emissiveIntensity: 2.2,
      roughness: 0.65, metalness: 0.25
    });
    const lavaFloor = new THREE.Mesh(new THREE.CircleGeometry(210, 36), lavaMat);
    lavaFloor.rotation.x = -Math.PI / 2;
    lavaFloor.position.set(1440, 2.2, 110);
    this.scene.add(lavaFloor);

    // Steel grated bridge straight over molten magma!
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x262930, metalness: 0.72, roughness: 0.36 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(28, 1.4, 520), bridgeMat);
    bridge.position.set(1440, 4.1, 80); bridge.receiveShadow = true;
    this.scene.add(bridge);
    const glowRail = new THREE.MeshBasicMaterial({ color: 0xff6a00 });
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 520), glowRail);
      rail.position.set(1440 + sx * 13.6, 5.1, 80);
      this.scene.add(rail);
    }

    // GPU-INSTANCED Jagged Obsidian Basalt Spires (skip steel bridge corridor cleanly!)
    const spirePts = [];
    for (let i = 0; i < 72; i++) {
      const ang = (i / 72) * Math.PI * 2;
      const dist = 165 + this.rand() * 145;
      const sx = 1440 + Math.cos(ang) * dist;
      const sz = 110 + Math.sin(ang) * dist;
      if (Math.abs(sx - 1440) < 42) continue; // Keep steel bridge sightline 100% open!
      spirePts.push([sx, sz, 0.7 + this.rand() * 1.4, 0.8 + this.rand() * 0.7, 0.8 + this.rand() * 0.7]);
    }
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x1a1516, roughness: 0.88, metalness: 0.2 });
    const spireInst = new THREE.InstancedMesh(new THREE.ConeGeometry(8, 38, 6), spireMat, spirePts.length);
    spireInst.castShadow = true;
    spirePts.forEach(([sx, sz, hScale, rxS, rzS], i) => {
      this._dummy.position.set(sx, 12 * hScale, sz);
      this._dummy.rotation.set((this.rand() - 0.5) * 0.25, this.rand() * Math.PI, (this.rand() - 0.5) * 0.25);
      this._dummy.scale.set(rxS, hScale, rzS);
      this._dummy.updateMatrix();
      spireInst.setMatrixAt(i, this._dummy.matrix);
    });
    this.scene.add(spireInst);

    const vSign = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 6.5),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex('VOLCANIC CALDERA', '#1f0805', '#fb923c', '#ef4444'), side: THREE.DoubleSide })
    );
    vSign.position.set(1440, 15, -90); vSign.rotation.y = Math.PI;
    this.scene.add(vSign);
  }

  // NEW MAP 8: ARCTIC GLACIER (Giant Planar-Reflective Mirror Ice Lake + Ice Spikes!)
  _buildArcticGlacier() {
    // Huge real-time PLANAR-REFLECTIVE Frozen Ice Lake (rich arctic blue tint so mirror pops!)
    this._addReflector(
      new THREE.PlaneGeometry(380, 720),
      { x: -1440, y: 0.02, z: 0 }, -Math.PI / 2,
      0x3882b8, 0.46, -1440, 0, 720, 0.02
    );
    // Subtle crystalline ice normal overlay
    const iceOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(380, 720),
      new THREE.MeshStandardMaterial({
        map: this.textures.ice, normalMap: this.textures.iceNormal,
        transparent: true, opacity: 0.24, roughness: 0.09, metalness: 0.25
      })
    );
    iceOverlay.rotation.x = -Math.PI / 2;
    iceOverlay.position.set(-1440, 0.06, 0);
    this.scene.add(iceOverlay);

    // GPU-INSTANCED Crystalline Ice Spikes ringing the frozen lake!
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe8ff, roughness: 0.12, metalness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.88
    });
    const spikeCount = 80;
    const spikeInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(9, 0), iceMat, spikeCount);
    for (let i = 0; i < spikeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const ix = -1440 + side * (205 + this.rand() * 75);
      const iz = -380 + this.rand() * 760;
      const hs = 1.4 + this.rand() * 2.4;
      this._dummy.position.set(ix, hs * 6, iz);
      this._dummy.rotation.set(this.rand() * 0.4, this.rand() * Math.PI, this.rand() * 0.4);
      this._dummy.scale.set(0.8 + this.rand() * 0.6, hs, 0.8 + this.rand() * 0.6);
      this._dummy.updateMatrix();
      spikeInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.scene.add(spikeInst);

    const gSign = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 6.5),
      new THREE.MeshBasicMaterial({ map: this.textures.makeSignTex('ARCTIC GLACIER', '#061a2e', '#7dd3fc', '#a855f7'), side: THREE.DoubleSide })
    );
    gSign.position.set(-1440, 12, -130); gSign.rotation.y = Math.PI;
    this.scene.add(gSign);
  }

  _buildRamps() {
    const rampDefs = [
      { x: 0, z: -60, width: 14, length: 24, height: 5.5, yaw: Math.PI, baseY: 0 },
      { x: -120, z: 100, width: 14, length: 26, height: 6.2, yaw: 0, baseY: 0 },
      { x: 120, z: -180, width: 14, length: 24, height: 5.8, yaw: Math.PI / 2, baseY: 0 },
      { x: 520, z: -110, width: 14, length: 22, height: 4.5, yaw: -Math.PI / 2, baseY: WORLD.UNDERGROUND.FLOOR_Y },
      { x: 660, z: -110, width: 14, length: 22, height: 4.5, yaw: Math.PI / 2, baseY: WORLD.UNDERGROUND.FLOOR_Y },
      { x: -620, z: 0, width: 18, length: 30, height: 7.2, yaw: Math.PI / 2, baseY: 0 },
      { x: -860, z: 0, width: 18, length: 30, height: 7.8, yaw: -Math.PI / 2, baseY: 0 },
      { x: 590, z: 740, width: 16, length: 26, height: 6.5, yaw: Math.PI, baseY: 0 },
      { x: 800, z: 560, width: 16, length: 26, height: 6.8, yaw: 0, baseY: 0 },
      { x: 0, z: -680, width: 18, length: 32, height: 9.0, yaw: 0, baseY: this.sampleSurfaceHeight(0, -680) },
      // Harbor Pier Mega Jump
      { x: -75, z: 760, width: 18, length: 28, height: 7.0, yaw: 0, baseY: 0 },
      // Volcanic Lava Leap
      { x: 1440, z: 40, width: 16, length: 28, height: 7.8, yaw: 0, baseY: 4.6 },
      // Arctic Ice Lake Stunt Jump
      { x: -1440, z: 40, width: 18, length: 28, height: 7.0, yaw: 0, baseY: 0 }
    ];

    const rampMat = new THREE.MeshStandardMaterial({
      map: this.textures.ramp, roughness: 0.42, metalness: 0.35,
      emissive: new THREE.Color(0x3a2500), emissiveIntensity: 0.38, side: THREE.DoubleSide
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a3342, roughness: 0.55, metalness: 0.55 });

    for (const r of rampDefs) {
      this.ramps.push({ ...r, cos: Math.cos(r.yaw), sin: Math.sin(r.yaw) });
      const g = new THREE.Group();
      g.position.set(r.x, r.baseY, r.z); g.rotation.y = r.yaw;
      const hl = r.length * 0.5;
      const shape = new THREE.Shape();
      shape.moveTo(-hl, 0); shape.lineTo(hl, 0); shape.lineTo(hl, r.height); shape.closePath();
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
      extrudeGeo.center(); extrudeGeo.rotateY(-Math.PI / 2);
      const body = new THREE.Mesh(extrudeGeo, frameMat);
      body.position.y = r.height * 0.5; body.castShadow = true; body.receiveShadow = true;
      g.add(body);
      const slopeLen = Math.hypot(r.length, r.height);
      const pitch = Math.atan2(r.height, r.length);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(r.width, slopeLen), rampMat);
      top.rotation.x = -Math.PI / 2 - pitch; top.position.set(0, r.height * 0.5 + 0.10, 0);
      g.add(top);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(r.width, 0.25, 0.45), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      lip.position.set(0, r.height + 0.08, r.length * 0.5 - 0.15);
      g.add(lip);
      this.scene.add(g);
    }
  }

  _buildSpeedTraps() {
    const traps = [
      { x: 0, z: -180, yaw: 0, name: 'Downtown Straight', baseY: 0 },
      { x: -780, z: 0, yaw: Math.PI / 2, name: 'Desert Highway', baseY: 0 },
      { x: 590, z: -180, yaw: 0, name: 'Underground Sprint', baseY: WORLD.UNDERGROUND.FLOOR_Y },
      { x: 640, z: 860, yaw: 0, name: 'Ruins Avenue', baseY: 0 },
      { x: -240, z: -760, yaw: Math.PI / 2, name: 'Alpine Crest', baseY: this.sampleSurfaceHeight(-240, -760) },
      { x: -75, z: 860, yaw: 0, name: 'Harbor Pier', baseY: 0 },
      { x: 1440, z: 180, yaw: 0, name: 'Lava Bridge', baseY: 4.6 },
      { x: -1440, z: 180, yaw: 0, name: 'Glacier Mirror', baseY: 0 }
    ];
    const archMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.35 });
    for (const t of traps) {
      const g = new THREE.Group();
      g.position.set(t.x, t.baseY, t.z); g.rotation.y = t.yaw;
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.5, 1.1), postMat);
        p.position.set(sx * 11, 4.25, 0); g.add(p);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(23.5, 0.7, 0.7), archMat);
      bar.position.set(0, 8.4, 0); g.add(bar);
      this.scene.add(g);
      this.speedTraps.push({ ...t, cooldown: 0, bestKmh: 0 });
    }
  }

  _defineTrafficLoops() {
    this.trafficLoops = [
      [{ x: -120, z: -120 }, { x: 120, z: -120 }, { x: 120, z: 120 }, { x: -120, z: 120 }],
      [{ x: -240, z: -240 }, { x: 240, z: -240 }, { x: 240, z: 240 }, { x: -240, z: 240 }],
      [{ x: -380, z: -6 }, { x: -1020, z: -6 }, { x: -1020, z: 6 }, { x: -380, z: 6 }],
      [{ x: -980, z: 980 }, { x: 980, z: 980 }, { x: 980, z: -760 }, { x: -980, z: -760 }]
    ];
  }

  update(dt, time, playerPos = null) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.5);
    for (let i = 0; i < this.beaconMeshes.length; i++) this.beaconMeshes[i].visible = pulse > 0.35;
    for (let i = 0; i < this.speedTraps.length; i++) {
      if (this.speedTraps[i].cooldown > 0) this.speedTraps[i].cooldown -= dt;
    }
    // Performance: only render real-time planar Reflectors when nearby!
    if (playerPos) {
      for (let i = 0; i < this.reflectors.length; i++) {
        const r = this.reflectors[i];
        const d = Math.hypot(playerPos.x - r.cx, playerPos.z - r.cz);
        const yDiff = Math.abs(playerPos.y - r.cy);
        r.mesh.visible = d < r.maxDist && yDiff < 38;
      }
    }
  }
}
