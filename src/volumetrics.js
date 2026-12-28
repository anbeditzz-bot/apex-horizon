import * as THREE from 'three';

// Soft Fresnel-faded additive Volumetric Light Shaft Shader (no hard cone edges!)
function createVolumetricMaterial(colorHex, opacity = 0.22, power = 2.4) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uPower: { value: power },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uPower;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        // Soft edge fade using view-angle Fresnel
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), uPower);
        // Longitudinal fade: brightest near emitter (vUv.y = 1), fades to 0 at end (vUv.y = 0)
        float along = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        float shimmer = 0.90 + 0.10 * sin(uTime * 1.4 + vUv.y * 8.0);
        float alpha = fresnel * along * uOpacity * shimmer;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}

export class VolumetricSystem {
  constructor(scene) {
    this.scene = scene;
    this.materials = [];
    this.rotatingBeams = [];
    this.sunShafts = [];

    this._buildUndergroundCones();
    this._buildCityGodRays();
    this._buildHarborLighthouse();
    this._buildGlacierAuroraShafts();
    this._buildVolcanicPlumes();
  }

  _addCone(x, y, z, rTop, rBot, h, color, opacity, rx = 0, ry = 0, rz = 0, group = this.scene) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 20, 1, true);
    const mat = createVolumetricMaterial(color, opacity, 2.1);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    group.add(mesh);
    this.materials.push(mat);
    return mesh;
  }

  _buildUndergroundCones() {
    // Overhead volumetric neon spotlight shafts pouring down into the drift cavern!
    const spots = [
      { x: 590, z: -110, col: 0xffb86c, r: 22, op: 0.14 },
      { x: 500, z: -180, col: 0x22d3ee, r: 15, op: 0.13 },
      { x: 680, z: -180, col: 0xe879f9, r: 15, op: 0.13 },
      { x: 500, z: -40,  col: 0xe879f9, r: 15, op: 0.13 },
      { x: 680, z: -40,  col: 0x22d3ee, r: 15, op: 0.13 }
    ];
    for (const s of spots) {
      this._addCone(s.x, -11.2, s.z, 2.2, s.r, 18, s.col, s.op);
    }
  }

  _buildCityGodRays() {
    // Slanting golden volumetric sun shafts through Downtown skyscrapers
    const rays = [
      { x: -30, z: -20 },
      { x: 70,  z: -110 },
      { x: -110, z: 80 },
      { x: 10,  z: 140 }
    ];
    for (const r of rays) {
      const m = this._addCone(r.x, 58, r.z, 10, 40, 128, 0xfff0c8, 0.055, 0.16, 0, -0.32);
      this.sunShafts.push(m);
    }
  }

  _buildHarborLighthouse() {
    // Rotating twin volumetric searchlight beams sweeping over Neon Harbor!
    const pivot = new THREE.Group();
    pivot.position.set(-220, 34, 860);
    this.scene.add(pivot);

    const beamGeo = new THREE.CylinderGeometry(1.5, 22, 165, 18, 1, true);
    beamGeo.translate(0, -82.5, 0);
    beamGeo.rotateX(Math.PI / 2 - 0.16);

    const m1 = createVolumetricMaterial(0x7dd3fc, 0.18, 2.2);
    const b1 = new THREE.Mesh(beamGeo, m1);
    pivot.add(b1);

    const m2 = createVolumetricMaterial(0xfef08a, 0.15, 2.2);
    const b2 = new THREE.Mesh(beamGeo, m2);
    b2.rotation.y = Math.PI;
    pivot.add(b2);

    this.materials.push(m1, m2);
    this.rotatingBeams.push(pivot);
  }

  _buildGlacierAuroraShafts() {
    // Ethereal icy cyan/violet aurora light shafts hovering over the mirror glacier lake!
    const cols = [0x38bdf8, 0x5eead4, 0xa855f7, 0x7dd3fc];
    for (let i = 0; i < 6; i++) {
      const x = -1580 + i * 65;
      const z = -120 + Math.sin(i * 1.4) * 210;
      this._addCone(x, 65, z, 28, 42, 150, cols[i % cols.length], 0.09, 0.05, 0, 0.12);
    }
  }

  _buildVolcanicPlumes() {
    // Glowing amber molten heat/light plumes rising above Volcanic Caldera fissures
    const pts = [
      { x: 1440, z: 180, col: 0xff5a1f },
      { x: 1320, z: -20, col: 0xff8c00 },
      { x: 1560, z: 320, col: 0xef4444 }
    ];
    for (const p of pts) {
      this._addCone(p.x, 42, p.z, 26, 8, 92, p.col, 0.11);
    }
  }

  update(dt, time, nightFactor) {
    for (let i = 0; i < this.materials.length; i++) {
      this.materials[i].uniforms.uTime.value = time;
    }
    // Sweep harbor lighthouse beams smoothly
    for (let i = 0; i < this.rotatingBeams.length; i++) {
      this.rotatingBeams[i].rotation.y += dt * 0.42;
    }
    // God rays brightest during day & sunset, softened at midnight
    const sunVis = Math.max(0.02, 0.065 * (1 - nightFactor * 0.72));
    for (let i = 0; i < this.sunShafts.length; i++) {
      this.sunShafts[i].material.uniforms.uOpacity.value = sunVis;
    }
  }
}
