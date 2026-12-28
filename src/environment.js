import * as THREE from 'three';
import { TIME_PRESETS } from './config.js';

export class EnvironmentSystem {
  constructor(scene) {
    this.scene = scene;
    this.presetIndex = 0;
    this.currentPreset = TIME_PRESETS[0];
    this.undergroundBlend = 0;
    this.nightFactor = 0;

    // Sky dome with atmospheric gradient, realistic drifting volumetric clouds & glowing sun
    const skyGeo = new THREE.SphereGeometry(2400, 40, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(this.currentPreset.skyTop) },
        uMid: { value: new THREE.Color(this.currentPreset.skyMid) },
        uHorizon: { value: new THREE.Color(this.currentPreset.skyHorizon) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1cc) },
        uNight: { value: 0.0 },
        uTime: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNight;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.06; a *= 0.5; }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uTop, smoothstep(0.22, 0.85, h));

          // Sun disk + atmospheric corona haze
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += uSunColor * (pow(sunAmt, 420.0) * 2.0 + pow(sunAmt, 16.0) * 0.30 * (1.0 - uNight * 0.72));

          // Realistic drifting layered clouds lit by the sun!
          if (dir.y > 0.04) {
            vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
            float n = fbm(cloudUv);
            float cloudMask = smoothstep(0.46, 0.78, n) * smoothstep(0.04, 0.26, dir.y) * smoothstep(0.95, 0.5, dir.y * 0.65);
            vec3 cloudDark = mix(vec3(0.42, 0.48, 0.58), vec3(0.06, 0.08, 0.14), uNight);
            vec3 cloudLit = mix(vec3(1.0, 0.96, 0.92), uSunColor, 0.35) * (1.0 - uNight * 0.78);
            float litSide = smoothstep(0.4, 0.85, fbm(cloudUv + uSunDir.xz * 0.15) * 0.45 + sunAmt * 0.7);
            vec3 cloudCol = mix(cloudDark, cloudLit, litSide);
            col = mix(col, cloudCol, cloudMask * (0.78 - uNight * 0.38));
          }

          if (dir.y < 0.0) col = mix(uHorizon, uTop * 0.3, clamp(-dir.y * 5.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    scene.add(this.skyDome);

    // Subtle starfield visible at night / sunset
    const starCount = 700;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random() * 0.92 + 0.08);
      const r = 1950;
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.cos(ph);
      starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xe6f0ff, size: 3.5, sizeAttenuation: false, transparent: true, opacity: 0.0 });
    this.stars = new THREE.Points(starGeo, this.starMat);
    scene.add(this.stars);

    // Hemisphere ambient fill
    this.hemi = new THREE.HemisphereLight(0x8cc8ff, 0x4b463d, 1.05);
    scene.add(this.hemi);

    // Primary sun directional light with soft shadows following the player
    this.sun = new THREE.DirectionalLight(0xfff3db, 2.6);
    this.sun.position.set(320, 420, 260);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.width = 2048;
    this.sun.shadow.mapSize.height = 2048;
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 900;
    const s = 110;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.bias = -0.0005;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // Fog
    this.fog = new THREE.FogExp2(this.currentPreset.fogColor, this.currentPreset.fogDensity);
    scene.fog = this.fog;
    scene.background = new THREE.Color(this.currentPreset.fogColor);

    this.buildingWindowMats = [];
    this.streetLightMats = [];
    this._createEnvMap();
    this.applyPreset(0);
  }

  // Procedural sky/horizon/ground reflection map for glossy cars, glass & chrome
  _createEnvMap() {
    this.envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 16, 12);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uTop: { value: new THREE.Color(0x6bb8ff) },
        uHorizon: { value: new THREE.Color(0xfff1dc) },
        uGround: { value: new THREE.Color(0x3a404c) }
      },
      vertexShader: `
        varying vec3 vPos;
        void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uGround;
        varying vec3 vPos;
        void main() {
          float y = normalize(vPos).y;
          vec3 col = y >= 0.0 ? mix(uHorizon, uTop, pow(y, 0.6)) : mix(uHorizon * 0.75, uGround, min(1.0, -y * 2.5));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.envScene.add(new THREE.Mesh(envGeo, envMat));
    // Soft bright overhead studio panel highlights for realistic car clearcoat sheen
    const panel1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    panel1.position.set(0, 14, 0);
    panel1.rotation.x = Math.PI / 2;
    this.envScene.add(panel1);
    const panel2 = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), new THREE.MeshBasicMaterial({ color: 0xdbeeff }));
    panel2.position.set(12, 8, 8);
    panel2.lookAt(0, 0, 0);
    this.envScene.add(panel2);
    this._envMat = envMat;
    this._envReady = false;
  }

  ensureEnvMap(renderer) {
    if (this._envReady || !renderer) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromScene(this.envScene, 0.04);
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();
    this._envReady = true;
  }

  registerBuildingMaterial(mat) {
    this.buildingWindowMats.push(mat);
  }

  registerStreetLightMaterial(mat) {
    this.streetLightMats.push(mat);
  }

  applyPreset(index) {
    this.presetIndex = ((index % TIME_PRESETS.length) + TIME_PRESETS.length) % TIME_PRESETS.length;
    const p = TIME_PRESETS[this.presetIndex];
    this.currentPreset = p;
    this.nightFactor = p.nightFactor;

    this.sun.color.setHex(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;

    this.skyMat.uniforms.uTop.value.setHex(p.skyTop);
    this.skyMat.uniforms.uMid.value.setHex(p.skyMid);
    this.skyMat.uniforms.uHorizon.value.setHex(p.skyHorizon);
    this.skyMat.uniforms.uSunDir.value.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]).normalize();
    this.skyMat.uniforms.uSunColor.value.setHex(p.sunColor);
    this.skyMat.uniforms.uNight.value = p.nightFactor;
    this.starMat.opacity = p.nightFactor * 0.85;

    for (const m of this.buildingWindowMats) {
      m.emissiveIntensity = 0.14 + p.nightFactor * 1.45;
    }
    if (this.scene) {
      this.scene.environmentIntensity = 0.95 - p.nightFactor * 0.55;
    }
    for (const m of this.streetLightMats) {
      m.emissiveIntensity = 0.4 + p.nightFactor * 2.2;
    }
    return p;
  }

  cycleTimeOfDay() {
    return this.applyPreset(this.presetIndex + 1);
  }

  update(playerPos, isUnderground, biomeId, dt, renderer) {
    this.ensureEnvMap(renderer);
    const p = this.currentPreset;
    // Keep sky dome centered on player so horizon never clips
    this.skyDome.position.set(playerPos.x, 0, playerPos.z);
    this.stars.position.set(playerPos.x, 0, playerPos.z);
    if (this.skyMat.uniforms.uTime) this.skyMat.uniforms.uTime.value += dt;

    // Move sun shadow frustum smoothly with player
    this.sun.target.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.sun.position.set(
      playerPos.x + p.sunPos[0] * 0.5,
      playerPos.y + p.sunPos[1] * 0.5,
      playerPos.z + p.sunPos[2] * 0.5
    );

    // Smoothly blend lighting/fog when diving into the Underground Complex or biomes
    const targetUG = isUnderground ? 1 : 0;
    this.undergroundBlend += (targetUG - this.undergroundBlend) * Math.min(1, dt * 4.5);

    const baseFog = new THREE.Color(p.fogColor);
    if (biomeId === 'desert') {
      baseFog.lerp(new THREE.Color(p.nightFactor > 0.6 ? 0x1a1520 : 0xdcb482), 0.42);
    } else if (biomeId === 'abandoned') {
      baseFog.lerp(new THREE.Color(p.nightFactor > 0.6 ? 0x14171a : 0x878379), 0.45);
    } else if (biomeId === 'alpine') {
      baseFog.lerp(new THREE.Color(p.nightFactor > 0.6 ? 0x0e1828 : 0x9ec0d8), 0.28);
    } else if (biomeId === 'harbor') {
      baseFog.lerp(new THREE.Color(p.nightFactor > 0.6 ? 0x081c2c : 0x6ea8c2), 0.36);
    } else if (biomeId === 'volcanic') {
      baseFog.lerp(new THREE.Color(0x4a1d14), 0.62);
    } else if (biomeId === 'glacier') {
      baseFog.lerp(new THREE.Color(p.nightFactor > 0.6 ? 0x0b1f38 : 0xbce6ff), 0.48);
    }

    const ugFog = new THREE.Color(0x0b0d16);
    this.fog.color.copy(baseFog).lerp(ugFog, this.undergroundBlend);
    this.fog.density = p.fogDensity * (1 - this.undergroundBlend) + 0.0042 * this.undergroundBlend;
    this.scene.background.copy(this.fog.color);

    this.sun.intensity = p.sunIntensity * (1 - this.undergroundBlend * 0.92);
    this.hemi.intensity = p.hemiIntensity * (1 - this.undergroundBlend * 0.45) + 0.35 * this.undergroundBlend;

    if (renderer) {
      renderer.toneMappingExposure = p.exposure + this.undergroundBlend * 0.12;
    }
  }
}
