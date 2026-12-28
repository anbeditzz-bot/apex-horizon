import * as THREE from 'three';

export class EffectsManager {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;

    // Pooled soft particle sprites (tire smoke, desert dust, landing burst, sparks)
    this.maxParticles = 420;
    this.particles = [];
    this.pIndex = 0;

    const pGroup = new THREE.Group();
    this.scene.add(pGroup);

    const pPositions = new Float32Array(this.maxParticles * 3);
    const pColors = new Float32Array(this.maxParticles * 3);
    const pSizes = new Float32Array(this.maxParticles);
    const pAlphas = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0, y: -999, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        size: 1, grow: 2,
        r: 1, g: 1, b: 1,
        alpha: 0
      });
      pPositions[i * 3 + 1] = -999;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    pGeo.setAttribute('size', new THREE.BufferAttribute(pSizes, 1));
    pGeo.setAttribute('alpha', new THREE.BufferAttribute(pAlphas, 1));

    const pMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: textures.particle }
      },
      vertexShader: `
        attribute float size;
        attribute float alpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = color;
          vAlpha = alpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(size * (380.0 / max(1.0, -mvPosition.z)), 2.0, 120.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a * vAlpha < 0.01) discard;
          gl_FragColor = vec4(vColor, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      vertexColors: true
    });

    this.pGeo = pGeo;
    this.pPoints = new THREE.Points(pGeo, pMat);
    this.pPoints.frustumCulled = false;
    pGroup.add(this.pPoints);

    // Pooled tire skid mark decals (InstancedMesh quads laid flat on ground/ramp)
    this.maxSkids = 700;
    this.skidIndex = 0;
    const skidGeo = new THREE.PlaneGeometry(0.36, 1.25);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c10,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dummy = new THREE.Object3D();
    this.dummy.position.set(0, -999, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.scene.add(this.skidMesh);
  }

  emitParticle(x, y, z, vx, vy, vz, colorHex, size, grow, maxLife, alpha = 0.55) {
    const p = this.particles[this.pIndex];
    this.pIndex = (this.pIndex + 1) % this.maxParticles;
    const col = new THREE.Color(colorHex);
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.r = col.r; p.g = col.g; p.b = col.b;
    p.size = size;
    p.grow = grow;
    p.life = 0;
    p.maxLife = maxLife;
    p.alpha = alpha;
  }

  emitSmoke(x, y, z, colorHex = 0xdbe0e8, count = 1, spread = 0.7) {
    for (let i = 0; i < count; i++) {
      this.emitParticle(
        x + (Math.random() - 0.5) * 0.4,
        y + 0.12,
        z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * spread,
        0.9 + Math.random() * 1.4,
        (Math.random() - 0.5) * spread,
        colorHex,
        1.1 + Math.random() * 0.7,
        3.6,
        0.65 + Math.random() * 0.45,
        0.38
      );
    }
  }

  emitDust(x, y, z, colorHex = 0xd4a36a, speedScale = 1) {
    this.emitParticle(
      x + (Math.random() - 0.5) * 0.5,
      y + 0.18,
      z + (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 1.8 * speedScale,
      1.2 + Math.random() * 1.8 * speedScale,
      (Math.random() - 0.5) * 1.8 * speedScale,
      colorHex,
      1.4 + Math.random() * 0.8,
      4.5,
      0.85 + Math.random() * 0.5,
      0.42
    );
  }

  emitJumpBurst(x, y, z, colorHex = 0x94a3b8, count = 20) {
    // Organic billowing shockwave ring starting outside the car footprint
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const rad = 2.0 + Math.random() * 1.4;
      const spd = 3.2 + Math.random() * 5.8;
      this.emitParticle(
        x + Math.cos(a) * rad,
        y + 0.14 + Math.random() * 0.22,
        z + Math.sin(a) * rad,
        Math.cos(a) * spd,
        0.5 + Math.random() * 1.6,
        Math.sin(a) * spd,
        colorHex,
        1.1 + Math.random() * 0.9,
        2.6,
        0.38 + Math.random() * 0.34,
        0.32
      );
    }
  }

  emitSparks(x, y, z, count = 12) {
    for (let i = 0; i < count; i++) {
      this.emitParticle(
        x, y + 0.35, z,
        (Math.random() - 0.5) * 10,
        2.5 + Math.random() * 6,
        (Math.random() - 0.5) * 10,
        Math.random() > 0.4 ? 0xfbbf24 : 0xff6b2b,
        0.45 + Math.random() * 0.3,
        -0.4,
        0.3 + Math.random() * 0.25,
        0.95
      );
    }
  }

  addSkid(x, y, z, yaw, length = 1.1) {
    this.dummy.position.set(x, y + 0.045, z);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(1, 1, Math.max(0.6, length));
    this.dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidIndex, this.dummy.matrix);
    this.skidIndex = (this.skidIndex + 1) % this.maxSkids;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  clearSkids() {
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    const pos = this.pGeo.attributes.position.array;
    const col = this.pGeo.attributes.color.array;
    const siz = this.pGeo.attributes.size.array;
    const alp = this.pGeo.attributes.alpha.array;

    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) {
        alp[i] = 0;
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        alp[i] = 0;
        pos[i * 3 + 1] = -999;
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.94;
      p.vz *= 0.94;
      p.vy *= 0.96;

      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      col[i * 3] = p.r;
      col[i * 3 + 1] = p.g;
      col[i * 3 + 2] = p.b;
      siz[i] = p.size + p.grow * t;
      alp[i] = p.alpha * (1 - t) * (t < 0.12 ? t / 0.12 : 1);
    }

    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;
    this.pGeo.attributes.size.needsUpdate = true;
    this.pGeo.attributes.alpha.needsUpdate = true;
  }
}
