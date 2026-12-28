import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Convert any grayscale height canvas into a true tangent-space RGB PBR Normal Map!
function heightCanvasToNormalCanvas(srcCanvas, strength = 2.5) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const dstC = makeCanvas(w, h);
  const dstCtx = dstC.getContext('2d');
  const dstImg = dstCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x, y) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  dstCtx.putImageData(dstImg, 0, 0);
  return dstC;
}

export function createTextures() {
  const rand = seededRand(42);

  // 1. Clean Asphalt PBR (Diffuse + Height->Normal + Wet Puddle Roughness Map!)
  const asphaltC = makeCanvas(512, 512);
  const aCtx = asphaltC.getContext('2d');
  aCtx.fillStyle = '#252930';
  aCtx.fillRect(0, 0, 512, 512);

  const asphaltHeightC = makeCanvas(512, 512);
  const ahCtx = asphaltHeightC.getContext('2d');
  ahCtx.fillStyle = '#808080';
  ahCtx.fillRect(0, 0, 512, 512);

  const asphaltRoughC = makeCanvas(512, 512);
  const arCtx = asphaltRoughC.getContext('2d');
  arCtx.fillStyle = '#9e9e9e'; // semi-matte baseline asphalt
  arCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 24000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 28 + Math.floor(rand() * 34);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aCtx.fillRect(x, y, 1.8, 1.8);
    const hv = 82 + Math.floor(rand() * 94);
    ahCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ahCtx.fillRect(x, y, 2, 2);
  }
  // Rain-slicked puddle streaks (glossy low roughness = realistic wet road gleam!)
  for (let i = 0; i < 14; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 28 + rand() * 68;
    const rg = arCtx.createRadialGradient(px, py, 6, px, py, rad);
    rg.addColorStop(0, 'rgba(18,18,18,0.92)');
    rg.addColorStop(0.6, 'rgba(55,55,55,0.55)');
    rg.addColorStop(1, 'rgba(158,158,158,0)');
    arCtx.fillStyle = rg;
    arCtx.beginPath(); arCtx.arc(px, py, rad, 0, Math.PI * 2); arCtx.fill();
    // Darken wet asphalt slightly
    const dg = aCtx.createRadialGradient(px, py, 6, px, py, rad);
    dg.addColorStop(0, 'rgba(8,10,16,0.34)');
    dg.addColorStop(1, 'rgba(8,10,16,0)');
    aCtx.fillStyle = dg;
    aCtx.beginPath(); aCtx.arc(px, py, rad, 0, Math.PI * 2); aCtx.fill();
  }
  const asphaltNormalC = heightCanvasToNormalCanvas(asphaltHeightC, 3.2);

  // 2. Road with dashed yellow/white lane markings + PBR normals
  const roadC = makeCanvas(512, 512);
  const rCtx = roadC.getContext('2d');
  rCtx.drawImage(asphaltC, 0, 0);
  rCtx.fillStyle = 'rgba(10,12,16,0.32)';
  rCtx.fillRect(90, 0, 80, 512);
  rCtx.fillRect(342, 0, 80, 512);
  rCtx.fillStyle = '#e2e8f0';
  rCtx.fillRect(20, 0, 10, 512);
  rCtx.fillRect(482, 0, 10, 512);
  rCtx.fillStyle = '#facc15';
  for (let y = 16; y < 512; y += 96) {
    rCtx.fillRect(247, y, 8, 52);
    rCtx.fillRect(259, y, 8, 52);
  }

  // 3. Cracked Abandoned Road PBR
  const ruinsRoadC = makeCanvas(512, 512);
  const rrCtx = ruinsRoadC.getContext('2d');
  rrCtx.fillStyle = '#3b3933';
  rrCtx.fillRect(0, 0, 512, 512);
  const ruinsH = makeCanvas(512, 512);
  const rhCtx = ruinsH.getContext('2d');
  rhCtx.fillStyle = '#a0a0a0';
  rhCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const v = 42 + Math.floor(rand() * 44);
    rrCtx.fillStyle = `rgb(${v + 4},${v},${v - 5})`;
    rrCtx.fillRect(rand() * 512, rand() * 512, 2.5, 2.5);
  }
  for (let i = 0; i < 22; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 14 + rand() * 34;
    const grad = rrCtx.createRadialGradient(px, py, 2, px, py, rad);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(84,96,58,0.5)' : 'rgba(110,95,72,0.45)');
    grad.addColorStop(1, 'rgba(84,96,58,0)');
    rrCtx.fillStyle = grad;
    rrCtx.beginPath(); rrCtx.arc(px, py, rad, 0, Math.PI * 2); rrCtx.fill();
  }
  rrCtx.strokeStyle = 'rgba(18,16,14,0.85)';
  rhCtx.strokeStyle = '#181818';
  for (let i = 0; i < 22; i++) {
    const lw = 1.4 + rand() * 2.4;
    rrCtx.lineWidth = lw;
    rhCtx.lineWidth = lw * 1.4;
    rrCtx.beginPath(); rhCtx.beginPath();
    let cx = rand() * 512; let cy = rand() * 512;
    rrCtx.moveTo(cx, cy); rhCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 65; cy += (rand() - 0.5) * 65;
      rrCtx.lineTo(cx, cy); rhCtx.lineTo(cx, cy);
    }
    rrCtx.stroke(); rhCtx.stroke();
  }
  const ruinsNormalC = heightCanvasToNormalCanvas(ruinsH, 4.2);

  // 4. Desert Sand Ripples PBR
  const sandC = makeCanvas(512, 512);
  const sCtx = sandC.getContext('2d');
  const sandH = makeCanvas(512, 512);
  const shCtx = sandH.getContext('2d');
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin((y / 512) * Math.PI * 18);
    const r = Math.min(255, Math.max(0, 200 + wave * 14));
    const g = Math.min(255, Math.max(0, 148 + wave * 11));
    const b = Math.min(255, Math.max(0, 90 + wave * 8));
    sCtx.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
    sCtx.fillRect(0, y, 512, 2);
    const hv = Math.round(128 + wave * 70);
    shCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    shCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 14000; i++) {
    sCtx.fillStyle = rand() > 0.5 ? 'rgba(245,210,160,0.20)' : 'rgba(130,84,42,0.18)';
    sCtx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  const sandNormalC = heightCanvasToNormalCanvas(sandH, 3.0);

  // 5. Underground Concrete Grid PBR (diffuse + normal + glossy oil roughness!)
  const underC = makeCanvas(512, 512);
  const uCtx = underC.getContext('2d');
  const underH = makeCanvas(512, 512);
  const uhCtx = underH.getContext('2d');
  const underR = makeCanvas(512, 512);
  const urCtx = underR.getContext('2d');
  uCtx.fillStyle = '#20242c';
  uCtx.fillRect(0, 0, 512, 512);
  uhCtx.fillStyle = '#909090';
  uhCtx.fillRect(0, 0, 512, 512);
  urCtx.fillStyle = '#525252';
  urCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = 26 + Math.floor(rand() * 26);
    uCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    uCtx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  uCtx.strokeStyle = 'rgba(10,12,16,0.8)';
  uCtx.lineWidth = 4;
  uhCtx.strokeStyle = '#202020';
  uhCtx.lineWidth = 5;
  for (let g = 0; g <= 512; g += 128) {
    uCtx.beginPath(); uCtx.moveTo(g, 0); uCtx.lineTo(g, 512); uCtx.stroke();
    uCtx.beginPath(); uCtx.moveTo(0, g); uCtx.lineTo(512, g); uCtx.stroke();
    uhCtx.beginPath(); uhCtx.moveTo(g, 0); uhCtx.lineTo(g, 512); uhCtx.stroke();
    uhCtx.beginPath(); uhCtx.moveTo(0, g); uhCtx.lineTo(512, g); uhCtx.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const px = rand() * 512; const py = rand() * 512; const rad = 32 + rand() * 68;
    const rg = urCtx.createRadialGradient(px, py, 6, px, py, rad);
    rg.addColorStop(0, 'rgba(14,14,14,0.95)');
    rg.addColorStop(1, 'rgba(82,82,82,0)');
    urCtx.fillStyle = rg;
    urCtx.beginPath(); urCtx.arc(px, py, rad, 0, Math.PI * 2); urCtx.fill();
  }
  const underNormalC = heightCanvasToNormalCanvas(underH, 3.8);

  // 6. Architectural Skyscraper Facade (sky-gradient glass, spandrel mullions, office blinds & depth!)
  function makeBuildingTex(tint, litColor, rows, cols, ruined = false) {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 512, 512);

    const emC = makeCanvas(512, 512);
    const eCtx = emC.getContext('2d');
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 512);

    const rghC = makeCanvas(512, 512);
    const rgCtx = rghC.getContext('2d');
    rgCtx.fillStyle = '#c8c8c8'; // matte concrete frame/mullions
    rgCtx.fillRect(0, 0, 512, 512);

    const cw = 512 / cols;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      // Concrete spandrel band separating floors for realistic architectural depth
      if (!ruined) {
        ctx.fillStyle = 'rgba(15, 22, 32, 0.55)';
        ctx.fillRect(0, r * rh, 512, 5);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(0, r * rh + 5, 512, 2);
      }
      for (let col = 0; col < cols; col++) {
        const px = col * cw + 6; const py = r * rh + 8;
        const pw = cw - 12; const ph = rh - 14;
        if (ruined) {
          const br = rand();
          if (br < 0.45) { ctx.fillStyle = '#121211'; ctx.fillRect(px, py, pw, ph); }
          else if (br < 0.72) {
            ctx.fillStyle = '#252a2b'; ctx.fillRect(px, py, pw, ph);
            ctx.fillStyle = '#101010';
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + pw, py + ph * (0.3 + rand() * 0.5)); ctx.lineTo(px + pw, py); ctx.closePath(); ctx.fill();
          } else {
            ctx.fillStyle = '#3c403c'; ctx.fillRect(px, py, pw, ph);
            ctx.fillStyle = '#5c4632'; ctx.fillRect(px, py + ph * 0.3, pw, ph * 0.25);
          }
          ctx.fillStyle = 'rgba(18, 16, 12, 0.36)';
          ctx.fillRect(px, py + ph, pw, 8 + rand() * 14);
        } else {
          // Glossy glass pane in roughnessMap!
          rgCtx.fillStyle = '#222222';
          rgCtx.fillRect(px, py, pw, ph);

          const isLit = rand() > 0.64;
          const skyGrad = ctx.createLinearGradient(px, py, px, py + ph);
          if (isLit) {
            const warm = rand() > 0.40;
            skyGrad.addColorStop(0, warm ? '#ffe8b8' : '#b8e8ff');
            skyGrad.addColorStop(0.65, warm ? '#d1a86c' : '#5e96ba');
            skyGrad.addColorStop(1, '#263242');
            ctx.fillStyle = skyGrad;
            ctx.fillRect(px, py, pw, ph);
            // Subtle room ceiling/furniture silhouette
            if (rand() > 0.4) {
              ctx.fillStyle = 'rgba(20, 24, 34, 0.35)';
              ctx.fillRect(px, py + ph * (0.55 + rand() * 0.25), pw, ph * 0.25);
            }
            // Emissive glow mask (toned down slightly for realistic offices, never flat white blocks!)
            const eGrad = eCtx.createLinearGradient(px, py, px, py + ph);
            eGrad.addColorStop(0, warm ? litColor : '#7dd3fc');
            eGrad.addColorStop(1, warm ? '#6e4e26' : '#1b4a68');
            eCtx.fillStyle = eGrad;
            eCtx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
          } else {
            // Sky-reflective unlit architectural glass
            skyGrad.addColorStop(0, '#446585');
            skyGrad.addColorStop(0.5, '#1c2c40');
            skyGrad.addColorStop(1, '#0f1a28');
            ctx.fillStyle = skyGrad;
            ctx.fillRect(px, py, pw, ph);
          }
          // Subtle diagonal glass glare streak + vertical mullion divider
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          ctx.fillRect(px + pw * 0.12, py, pw * 0.22, ph);
          ctx.fillStyle = 'rgba(10,16,24,0.45)';
          ctx.fillRect(px + pw * 0.49, py, 2, ph);
        }
      }
    }
    return {
      map: configureTexture(c, 1, 1, true),
      emissiveMap: configureTexture(emC, 1, 1, true),
      roughnessMap: configureTexture(rghC, 1, 1, false)
    };
  }

  // 7. Hazard Chevron Ramp Texture
  const rampC = makeCanvas(256, 256);
  const rmCtx = rampC.getContext('2d');
  rmCtx.fillStyle = '#1e293b';
  rmCtx.fillRect(0, 0, 256, 256);
  rmCtx.fillStyle = '#f59e0b';
  for (let i = -256; i < 512; i += 48) {
    rmCtx.beginPath();
    rmCtx.moveTo(0, i); rmCtx.lineTo(128, i - 64); rmCtx.lineTo(256, i);
    rmCtx.lineTo(256, i + 22); rmCtx.lineTo(128, i - 42); rmCtx.lineTo(0, i + 22);
    rmCtx.closePath(); rmCtx.fill();
  }
  rmCtx.strokeStyle = '#fef08a';
  rmCtx.lineWidth = 10;
  rmCtx.strokeRect(5, 0, 246, 256);

  // 8. Carbon Fiber
  const carbonC = makeCanvas(64, 64);
  const cCtx = carbonC.getContext('2d');
  cCtx.fillStyle = '#12151c'; cCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      cCtx.fillStyle = alt ? '#232833' : '#0f1218'; cCtx.fillRect(x, y, 6, 4);
      cCtx.fillStyle = alt ? '#191d26' : '#2a303d'; cCtx.fillRect(x + 2, y + 4, 6, 4);
    }
  }

  // 9. Red Sandstone Rock PBR
  const rockC = makeCanvas(256, 256);
  const rkCtx = rockC.getContext('2d');
  const rockH = makeCanvas(256, 256);
  const rkhCtx = rockH.getContext('2d');
  for (let y = 0; y < 256; y += 4) {
    const shade = (Math.sin(y * 0.13) + Math.cos(y * 0.047));
    rkCtx.fillStyle = `rgb(${(160 + shade * 18)|0},${(82 + shade * 12)|0},${(52 + shade * 8)|0})`;
    rkCtx.fillRect(0, y, 256, 4);
    const hv = Math.round(128 + shade * 45);
    rkhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    rkhCtx.fillRect(0, y, 256, 4);
  }
  const rockNormalC = heightCanvasToNormalCanvas(rockH, 4.0);

  // 10. Volcanic Basalt + Glowing Molten Magma Emissive PBR!
  const lavaC = makeCanvas(256, 256);
  const lvCtx = lavaC.getContext('2d');
  const lavaEm = makeCanvas(256, 256);
  const lveCtx = lavaEm.getContext('2d');
  lvCtx.fillStyle = '#181415'; lvCtx.fillRect(0, 0, 256, 256);
  lveCtx.fillStyle = '#000000'; lveCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const v = 18 + Math.floor(rand() * 24);
    lvCtx.fillStyle = `rgb(${v + 4},${v},${v})`;
    lvCtx.fillRect(rand() * 256, rand() * 256, 2.5, 2.5);
  }
  // Glowing lava crack veins!
  for (let i = 0; i < 16; i++) {
    let lx = rand() * 256; let ly = rand() * 256;
    lveCtx.strokeStyle = i % 2 === 0 ? '#ff5a00' : '#ffb800';
    lveCtx.lineWidth = 3 + rand() * 4.5;
    lvCtx.strokeStyle = '#ff6a00';
    lvCtx.lineWidth = 4;
    lveCtx.beginPath(); lvCtx.beginPath();
    lveCtx.moveTo(lx, ly); lvCtx.moveTo(lx, ly);
    for (let s = 0; s < 5; s++) {
      lx += (rand() - 0.5) * 60; ly += (rand() - 0.5) * 60;
      lveCtx.lineTo(lx, ly); lvCtx.lineTo(lx, ly);
    }
    lveCtx.stroke(); lvCtx.stroke();
  }

  // 11. Arctic Glacier Ice PBR (crystalline fracture normal + gloss!)
  const iceC = makeCanvas(256, 256);
  const iCtx = iceC.getContext('2d');
  const iceH = makeCanvas(256, 256);
  const ihCtx = iceH.getContext('2d');
  iCtx.fillStyle = '#a8dbf5'; iCtx.fillRect(0, 0, 256, 256);
  ihCtx.fillStyle = '#9a9a9a'; ihCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 30; i++) {
    const sx = rand() * 256; const sy = rand() * 256;
    const ex = sx + (rand() - 0.5) * 140; const ey = sy + (rand() - 0.5) * 140;
    iCtx.strokeStyle = 'rgba(255,255,255,0.48)'; iCtx.lineWidth = 1.5;
    iCtx.beginPath(); iCtx.moveTo(sx, sy); iCtx.lineTo(ex, ey); iCtx.stroke();
    ihCtx.strokeStyle = '#303030'; ihCtx.lineWidth = 2.0;
    ihCtx.beginPath(); ihCtx.moveTo(sx, sy); ihCtx.lineTo(ex, ey); ihCtx.stroke();
  }
  const iceNormalC = heightCanvasToNormalCanvas(iceH, 2.8);

  // 12. Corrugated Shipping Container Normal Map
  const contH = makeCanvas(128, 64);
  const ctCtx = contH.getContext('2d');
  for (let x = 0; x < 128; x += 2) {
    const v = Math.round(128 + Math.sin(x * 0.55) * 110);
    ctCtx.fillStyle = `rgb(${v},${v},${v})`;
    ctCtx.fillRect(x, 0, 2, 64);
  }
  const containerNormalC = heightCanvasToNormalCanvas(contH, 3.6);

  // 13. Tunnel Wall
  const tWallC = makeCanvas(512, 256);
  const twCtx = tWallC.getContext('2d');
  twCtx.fillStyle = '#1e222a'; twCtx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 64) { twCtx.fillStyle = '#14171d'; twCtx.fillRect(x, 0, 4, 256); }
  twCtx.fillStyle = '#eab308'; twCtx.fillRect(0, 204, 512, 20);
  twCtx.fillStyle = '#111318';
  for (let x = -32; x < 544; x += 48) {
    twCtx.beginPath(); twCtx.moveTo(x, 224); twCtx.lineTo(x + 18, 224); twCtx.lineTo(x + 34, 204); twCtx.lineTo(x + 16, 204); twCtx.closePath(); twCtx.fill();
  }

  // 14. Soft Radial Particle Sprite
  const pC = makeCanvas(128, 128);
  const pCtx = pC.getContext('2d');
  const pGrad = pCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  pGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  pGrad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  pGrad.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = pGrad; pCtx.fillRect(0, 0, 128, 128);
  const particleTex = new THREE.CanvasTexture(pC);

  function makeSignTex(text, bg, fg, border) {
    const c = makeCanvas(512, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = border; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = fg; ctx.font = 'bold 48px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 464);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // 15. Soft Ground Contact Shadow (AO) texture for grounded realistic cars!
  const aoC = makeCanvas(128, 256);
  const aoCtx = aoC.getContext('2d');
  const aoGrd = aoCtx.createRadialGradient(64, 128, 18, 64, 128, 96);
  aoGrd.addColorStop(0, 'rgba(0,0,0,0.82)');
  aoGrd.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  aoGrd.addColorStop(1, 'rgba(0,0,0,0.0)');
  aoCtx.fillStyle = aoGrd;
  aoCtx.fillRect(0, 0, 128, 256);
  const contactShadowTex = new THREE.CanvasTexture(aoC);

  // 16. License plate texture ("APEX-01")
  const lpC = makeCanvas(256, 64);
  const lpCtx = lpC.getContext('2d');
  lpCtx.fillStyle = '#0f172a'; lpCtx.fillRect(0, 0, 256, 64);
  lpCtx.fillStyle = '#f8fafc'; lpCtx.fillRect(6, 6, 244, 52);
  lpCtx.fillStyle = '#e11d48'; lpCtx.fillRect(6, 6, 244, 12);
  lpCtx.fillStyle = '#0f172a'; lpCtx.font = 'bold 34px "Consolas", monospace';
  lpCtx.textAlign = 'center'; lpCtx.textBaseline = 'middle';
  lpCtx.fillText('APEX-01', 128, 40);
  const licensePlateTex = new THREE.CanvasTexture(lpC);
  licensePlateTex.colorSpace = THREE.SRGBColorSpace;

  return {
    asphalt: configureTexture(asphaltC, 12, 12),
    contactShadow: contactShadowTex,
    licensePlate: licensePlateTex,
    asphaltNormal: configureTexture(asphaltNormalC, 12, 12, false),
    asphaltRough: configureTexture(asphaltRoughC, 12, 12, false),
    road: configureTexture(roadC, 1, 8),
    roadNormal: configureTexture(asphaltNormalC, 1, 8, false),
    roadRough: configureTexture(asphaltRoughC, 1, 8, false),
    ruinsRoad: configureTexture(ruinsRoadC, 2, 10),
    ruinsNormal: configureTexture(ruinsNormalC, 2, 10, false),
    sand: configureTexture(sandC, 42, 42),
    sandNormal: configureTexture(sandNormalC, 42, 42, false),
    underground: configureTexture(underC, 20, 20),
    underNormal: configureTexture(underNormalC, 20, 20, false),
    underRough: configureTexture(underR, 20, 20, false),
    tunnelWall: configureTexture(tWallC, 6, 1),
    ramp: configureTexture(rampC, 1, 1),
    carbon: configureTexture(carbonC, 6, 6),
    rock: configureTexture(rockC, 3, 2),
    rockNormal: configureTexture(rockNormalC, 3, 2, false),
    lava: configureTexture(lavaC, 6, 6),
    lavaEmissive: configureTexture(lavaEm, 6, 6),
    ice: configureTexture(iceC, 10, 10),
    iceNormal: configureTexture(iceNormalC, 10, 10, false),
    containerNormal: configureTexture(containerNormalC, 1, 1, false),
    particle: particleTex,
    buildings: [
      makeBuildingTex('#2a3545', '#ffd996', 18, 6, false),
      makeBuildingTex('#3a4250', '#ffe4b5', 14, 5, false),
      makeBuildingTex('#1e2a38', '#a5e0ff', 22, 8, false),
      makeBuildingTex('#474c54', '#ffe9c2', 12, 4, false)
    ],
    ruinBuildings: [
      makeBuildingTex('#4d4b45', '#000000', 10, 5, true),
      makeBuildingTex('#5c564c', '#000000', 8, 4, true),
      makeBuildingTex('#413f3b', '#000000', 12, 6, true)
    ],
    makeSignTex
  };
}
