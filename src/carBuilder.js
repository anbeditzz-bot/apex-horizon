import * as THREE from 'three';

function makeMesh(geo, mat, castShadow = true, receiveShadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

// Helper: Extrude a smooth 2D side profile (x = front->rear along -Z..+Z, y = height) centered on X!
// Beveled edges give every car realistic rounded automotive fenders & body creases!
function buildProfileBody(points, width, bevelSize = 0.09, bevelThickness = 0.09, bevelSegs = 3) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.2, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: bevelSegs,
    curveSegments: 10
  });
  // Center extrusion depth around 0, then map shape +X (front) -> -Z (car forward)
  geo.translate(0, 0, -innerW * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Sleek automotive side profiles normalized to half-length = L/2 (x = -L/2 rear, +L/2 front)
function getBodyProfile(style, L, H, clearance) {
  const hl = L * 0.48;
  const yb = clearance + 0.08;
  const belt = clearance + (style === 'truck' || style === 'suv' ? 0.84 : style === 'rally' || style === 'hatch' ? 0.62 : 0.48);
  const roof = Math.max(belt + 0.34, H - 0.04);

  if (style === 'hyper' || style === 'lmp') {
    return {
      body: [
        [-hl, yb + 0.10], [-hl + 0.12, belt + 0.10], [-hl * 0.32, belt + 0.12],
        [hl * 0.28, belt + 0.04], [hl * 0.72, yb + 0.34], [hl, yb + 0.14],
        [hl - 0.06, yb], [-hl + 0.18, yb]
      ],
      glass: [
        [-hl * 0.56, belt + 0.11], [-hl * 0.28, roof], [hl * 0.05, roof],
        [hl * 0.48, belt + 0.02], [hl * 0.44, belt - 0.04], [-hl * 0.56, belt - 0.02]
      ]
    };
  }
  if (style === 'super' || style === 'ev') {
    return {
      body: [
        [-hl, yb + 0.12], [-hl + 0.10, belt + 0.12], [-hl * 0.30, belt + 0.10],
        [hl * 0.35, belt + 0.03], [hl * 0.82, yb + 0.38], [hl, yb + 0.16],
        [hl - 0.08, yb], [-hl + 0.16, yb]
      ],
      glass: [
        [-hl * 0.52, belt + 0.08], [-hl * 0.20, roof], [hl * 0.10, roof],
        [hl * 0.48, belt + 0.02], [hl * 0.42, belt - 0.04], [-hl * 0.52, belt - 0.02]
      ]
    };
  }
  if (style === 'muscle' || style === 'drift') {
    return {
      body: [
        [-hl, yb + 0.12], [-hl + 0.08, belt + 0.10], [-hl * 0.35, belt + 0.10],
        [hl * 0.36, belt + 0.08], [hl * 0.94, belt - 0.06], [hl, yb + 0.22],
        [hl - 0.08, yb], [-hl + 0.10, yb]
      ],
      glass: [
        [-hl * 0.58, belt + 0.06], [-hl * 0.24, roof], [hl * 0.08, roof],
        [hl * 0.38, belt + 0.04], [hl * 0.34, belt - 0.04], [-hl * 0.56, belt - 0.02]
      ]
    };
  }
  if (style === 'classic') {
    return {
      body: [
        [-hl, yb + 0.14], [-hl + 0.16, belt + 0.04], [-hl * 0.28, belt + 0.10],
        [hl * 0.32, belt + 0.10], [hl * 0.86, belt - 0.02], [hl, yb + 0.22],
        [hl - 0.14, yb], [-hl + 0.18, yb]
      ],
      glass: [
        [-hl * 0.52, belt + 0.06], [-hl * 0.18, roof], [hl * 0.06, roof],
        [hl * 0.34, belt + 0.04], [hl * 0.30, belt - 0.04], [-hl * 0.50, belt - 0.02]
      ]
    };
  }
  if (style === 'hatch' || style === 'rally') {
    return {
      body: [
        [-hl, yb + 0.14], [-hl + 0.12, belt + 0.10], [-hl * 0.52, belt + 0.10],
        [hl * 0.36, belt + 0.08], [hl * 0.90, belt - 0.10], [hl, yb + 0.22],
        [hl - 0.08, yb], [-hl + 0.10, yb]
      ],
      glass: [
        [-hl * 0.82, belt + 0.06], [-hl * 0.68, roof], [hl * 0.04, roof],
        [hl * 0.36, belt + 0.03], [hl * 0.32, belt - 0.05], [-hl * 0.80, belt - 0.02]
      ]
    };
  }
  if (style === 'suv') {
    return {
      body: [
        [-hl, yb + 0.14], [-hl + 0.06, roof], [hl * 0.12, roof],
        [hl * 0.34, belt + 0.08], [hl * 0.96, belt - 0.02], [hl, yb + 0.20],
        [hl - 0.08, yb], [-hl + 0.08, yb]
      ],
      glass: [
        [-hl * 0.92, belt + 0.06], [-hl * 0.86, roof - 0.08], [hl * 0.10, roof - 0.08],
        [hl * 0.30, belt + 0.06]
      ]
    };
  }
  // truck
  return {
    body: [
      [-hl, yb + 0.14], [-hl + 0.08, belt + 0.04], [-hl * 0.24, belt + 0.04],
      [-hl * 0.24, roof], [hl * 0.18, roof], [hl * 0.36, belt + 0.06],
      [hl * 0.96, belt - 0.06], [hl, yb + 0.22], [hl - 0.08, yb], [-hl + 0.08, yb]
    ],
    glass: [
      [-hl * 0.20, belt + 0.06], [-hl * 0.20, roof - 0.07], [hl * 0.15, roof - 0.07],
      [hl * 0.33, belt + 0.05]
    ]
  };
}

export function buildCarModel(carDef, textures, isPlayer = true) {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const { length: L, width: W, height: H, wheelRadius: wr, wheelWidth: ww, wheelbase: wb, clearance } = carDef.dims;
  const style = carDef.bodyStyle;

  // Glossy GTA/Asphalt automotive clearcoat paint!
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: carDef.color,
    metalness: style === 'suv' || style === 'truck' ? 0.35 : 0.72,
    roughness: style === 'suv' ? 0.38 : 0.16,
    clearcoat: style === 'suv' || style === 'truck' ? 0.45 : 1.0,
    clearcoatRoughness: 0.06
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: carDef.accent,
    metalness: 0.55,
    roughness: 0.28,
    map: textures ? textures.carbon : null
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0e1117,
    metalness: 0.35,
    roughness: 0.62
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.10
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091321,
    metalness: 0.85,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x131519,
    metalness: 0.05,
    roughness: 0.92
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: style === 'classic' ? 0xe5e7eb : (style === 'rally' ? 0xfacc15 : 0xd1d8e2),
    metalness: 0.9,
    roughness: 0.18
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: carDef.caliper,
    metalness: 0.45,
    roughness: 0.3
  });
  // High-emissive bloom-ready LED headlights, DRLs & taillight bars!
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdbeeff,
    emissiveIntensity: 3.2,
    roughness: 0.08
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xff2040,
    emissiveIntensity: 2.2,
    roughness: 0.15
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0x333333,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.15
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const underglowMat = new THREE.MeshBasicMaterial({
    color: carDef.underglow,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const bodyY = clearance + 0.22;

  if (style === 'buggy') {
    // Exposed tubular off-road stunt buggy
    const tub = makeMesh(buildProfileBody([
      [-L * 0.38, clearance + 0.08], [-L * 0.38, clearance + 0.56],
      [L * 0.18, clearance + 0.56], [L * 0.44, clearance + 0.30],
      [L * 0.44, clearance + 0.10]
    ], W * 0.64, 0.06, 0.06, 2), paintMat);
    chassis.add(tub);

    const tubeGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8);
    const addBar = (x1, y1, z1, x2, y2, z2) => {
      const a = new THREE.Vector3(x1, y1, z1);
      const b = new THREE.Vector3(x2, y2, z2);
      const bar = makeMesh(tubeGeo, accentMat);
      bar.position.copy(a).lerp(b, 0.5);
      bar.scale.set(1, a.distanceTo(b), 1);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      chassis.add(bar);
    };
    const hw = W * 0.30;
    const yt = clearance + 1.24;
    const yb = clearance + 0.52;
    addBar(-hw, yb, -0.82, -hw, yt, -0.16);
    addBar(hw, yb, -0.82, hw, yt, -0.16);
    addBar(-hw, yt, -0.16, -hw, yt, 0.66);
    addBar(hw, yt, -0.16, hw, yt, 0.66);
    addBar(-hw, yt, 0.66, -hw, yb, 1.44);
    addBar(hw, yt, 0.66, hw, yb, 1.44);
    addBar(-hw, yt, -0.16, hw, yt, -0.16);
    addBar(-hw, yt, 0.66, hw, yt, 0.66);

    const eng = makeMesh(new THREE.BoxGeometry(0.76, 0.44, 0.72), chromeMat);
    eng.position.set(0, clearance + 0.54, L * 0.28);
    chassis.add(eng);

    const wing = makeMesh(new THREE.BoxGeometry(W * 0.94, 0.07, 0.44), accentMat);
    wing.position.set(0, yt + 0.06, L * 0.36);
    wing.rotation.x = 0.22;
    chassis.add(wing);

    for (const sx of [-1, 1]) {
      for (const sz of [-wb * 0.42, wb * 0.42]) {
        const spring = makeMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.58, 8), caliperMat);
        spring.position.set(sx * (W * 0.38), clearance + 0.42, sz);
        spring.rotation.z = sx * 0.34;
        chassis.add(spring);
      }
    }
  } else {
    // Smooth beveled sculpted body shell!
    const profile = getBodyProfile(style, L, H, clearance);
    const bodyGeo = buildProfileBody(profile.body, W * 0.96, 0.09, 0.11, 3);
    chassis.add(makeMesh(bodyGeo, paintMat));

    // Curved tinted glass greenhouse
    const cabW = style === 'lmp' ? W * 0.58 : (style === 'suv' || style === 'truck' ? W * 0.88 : W * 0.82);
    const glassGeo = buildProfileBody(profile.glass, cabW, 0.05, 0.06, 2);
    chassis.add(makeMesh(glassGeo, glassMat, false, true));

    // Carbon roof cap for sportier contrast
    if (style !== 'suv' && style !== 'truck') {
      const roof = makeMesh(new THREE.BoxGeometry(cabW * 0.84, 0.05, L * 0.24), style === 'classic' || style === 'rally' ? paintMat : accentMat);
      roof.position.set(0, H - 0.02, style === 'hatch' ? L * 0.14 : L * 0.04);
      chassis.add(roof);
    }

    // Subtle sculpted side skirts, front splitter & rear diffuser
    const skirt = makeMesh(new THREE.BoxGeometry(W * 1.03, 0.09, L * 0.94), accentMat);
    skirt.position.set(0, clearance + 0.09, 0);
    chassis.add(skirt);

    const splitter = makeMesh(new THREE.BoxGeometry(W * 1.04, 0.06, 0.48), accentMat);
    splitter.position.set(0, clearance + 0.06, -L * 0.46);
    chassis.add(splitter);

    const diffuser = makeMesh(new THREE.BoxGeometry(W * 0.94, 0.18, 0.30), darkMat);
    diffuser.position.set(0, clearance + 0.14, L * 0.46);
    chassis.add(diffuser);
    for (let f = -0.34; f <= 0.34; f += 0.17) {
      const fin = makeMesh(new THREE.BoxGeometry(0.03, 0.16, 0.26), accentMat, false, false);
      fin.position.set(f * W, clearance + 0.14, L * 0.48);
      chassis.add(fin);
    }

    // Front black grille / intake mesh
    const grille = makeMesh(new THREE.BoxGeometry(W * 0.62, 0.18, 0.10), darkMat, false, false);
    grille.position.set(0, clearance + 0.20, -L * 0.49);
    chassis.add(grille);

    // Subtle ground-hugging shadow/body floor under car so underside looks solid mid-air!
    const underpan = makeMesh(new THREE.BoxGeometry(W * 0.92, 0.08, L * 0.90), darkMat, true, false);
    underpan.position.set(0, clearance + 0.06, 0);
    chassis.add(underpan);

    // Widebody wheel arch flares!
    const archGeo = new THREE.CylinderGeometry(wr + 0.09, wr + 0.09, 0.18, 16, 1, false, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    for (const sx of [-1, 1]) {
      for (const sz of [-wb * 0.5, wb * 0.5]) {
        const arch = makeMesh(archGeo, darkMat, false, false);
        arch.position.set(sx * (W * 0.46), wr + 0.02, sz);
        chassis.add(arch);
      }
    }

    // Style-specific signature aero & details
    if (style === 'hyper' || style === 'lmp' || style === 'super' || style === 'drift') {
      const wingY = clearance + (style === 'drift' ? 0.96 : 0.84);
      const wing = makeMesh(new THREE.BoxGeometry(W * 1.04, 0.05, 0.38), accentMat);
      wing.position.set(0, wingY, L * 0.45);
      wing.rotation.x = 0.18;
      chassis.add(wing);
      for (const sx of [-1, 1]) {
        const strut = makeMesh(new THREE.BoxGeometry(0.05, 0.38, 0.22), accentMat);
        strut.position.set(sx * (W * 0.28), wingY - 0.18, L * 0.42);
        chassis.add(strut);
        const endplate = makeMesh(new THREE.BoxGeometry(0.04, 0.24, 0.44), paintMat);
        endplate.position.set(sx * (W * 0.52), wingY, L * 0.45);
        chassis.add(endplate);
      }
      if (style === 'lmp' || style === 'hyper') {
        const fin = makeMesh(new THREE.BoxGeometry(0.05, 0.34, L * 0.26), accentMat);
        fin.position.set(0, H - 0.12, L * 0.24);
        chassis.add(fin);
      }
    }

    if (style === 'muscle') {
      for (const sx of [-0.22, 0.22]) {
        const stripe = makeMesh(new THREE.BoxGeometry(0.18, 0.02, L * 0.90), accentMat, false, false);
        stripe.position.set(sx, clearance + 0.56, 0);
        chassis.add(stripe);
      }
      const blower = makeMesh(new THREE.BoxGeometry(0.50, 0.24, 0.56), chromeMat);
      blower.position.set(0, clearance + 0.66, -L * 0.22);
      chassis.add(blower);
    }

    if (style === 'rally') {
      const scoop = makeMesh(new THREE.BoxGeometry(0.32, 0.14, 0.46), accentMat);
      scoop.position.set(0, H + 0.04, -0.10);
      chassis.add(scoop);
      for (let i = -1.5; i <= 1.5; i += 1) {
        const pod = makeMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 10), headlightMat, false, false);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(i * 0.24, clearance + 0.52, -L * 0.46);
        chassis.add(pod);
      }
      const wing = makeMesh(new THREE.BoxGeometry(W * 0.92, 0.08, 0.34), accentMat);
      wing.position.set(0, clearance + 0.92, L * 0.44);
      chassis.add(wing);
    }

    if (style === 'truck') {
      const spare = makeMesh(new THREE.CylinderGeometry(wr * 0.85, wr * 0.85, ww * 0.85, 16), tireMat);
      spare.rotation.x = Math.PI / 2 - 0.55;
      spare.position.set(0, clearance + 0.72, L * 0.30);
      chassis.add(spare);
      const bar = makeMesh(new THREE.BoxGeometry(W * 0.68, 0.10, 0.12), headlightMat, false, false);
      bar.position.set(0, H + 0.04, -L * 0.16);
      chassis.add(bar);
    }

    if (style === 'suv') {
      const bullbar = makeMesh(new THREE.BoxGeometry(W * 0.82, 0.42, 0.18), accentMat);
      bullbar.position.set(0, clearance + 0.36, -L * 0.51);
      chassis.add(bullbar);
      const rack = makeMesh(new THREE.BoxGeometry(W * 0.80, 0.08, L * 0.52), accentMat);
      rack.position.set(0, H + 0.04, L * 0.12);
      chassis.add(rack);
    }

    if (style === 'classic') {
      const fb = makeMesh(new THREE.BoxGeometry(W * 1.02, 0.12, 0.16), chromeMat);
      fb.position.set(0, clearance + 0.22, -L * 0.49);
      chassis.add(fb);
      const rb = makeMesh(new THREE.BoxGeometry(W * 1.02, 0.12, 0.16), chromeMat);
      rb.position.set(0, clearance + 0.22, L * 0.49);
      chassis.add(rb);
    }
  }

  // Aggressive glowing LED Headlights / DRL strips
  const lightY = clearance + (style === 'truck' || style === 'suv' ? 0.52 : 0.36);
  if (style === 'ev' || style === 'hyper') {
    const hl = makeMesh(new THREE.BoxGeometry(W * 0.84, 0.07, 0.09), headlightMat, false, false);
    hl.position.set(0, lightY, -L * 0.485);
    chassis.add(hl);
  } else {
    for (const sx of [-1, 1]) {
      const hl = makeMesh(new THREE.BoxGeometry(0.42, 0.09, 0.09), headlightMat, false, false);
      hl.position.set(sx * (W * 0.32), lightY, -L * 0.485);
      hl.rotation.y = sx * -0.14;
      chassis.add(hl);
    }
  }

  // Bloom-ready Taillight signature bar
  const tlY = lightY + 0.10;
  if (style === 'ev' || style === 'hyper' || style === 'super' || style === 'lmp') {
    const tl = makeMesh(new THREE.BoxGeometry(W * 0.88, 0.07, 0.08), taillightMat, false, false);
    tl.position.set(0, tlY, L * 0.495);
    chassis.add(tl);
  } else {
    for (const sx of [-1, 1]) {
      const tl = makeMesh(new THREE.BoxGeometry(0.46, 0.10, 0.08), taillightMat, false, false);
      tl.position.set(sx * (W * 0.32), tlY, L * 0.495);
      chassis.add(tl);
    }
  }

  // Reverse lights
  for (const sx of [-1, 1]) {
    const rl = makeMesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), reverseMat, false, false);
    rl.position.set(sx * (W * 0.18), tlY - 0.06, L * 0.495);
    chassis.add(rl);
  }

  // Dark smoked taillight bezel housing + recessed rear license plate ("APEX-01") for realistic rear view!
  const bezel = makeMesh(new THREE.BoxGeometry(W * 0.90, 0.16, 0.05), darkMat, false, false);
  bezel.position.set(0, tlY, L * 0.48);
  chassis.add(bezel);
  if (textures && textures.licensePlate) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.14),
      new THREE.MeshStandardMaterial({ map: textures.licensePlate, roughness: 0.4, metalness: 0.15 })
    );
    plate.position.set(0, clearance + 0.30, L * 0.502);
    chassis.add(plate);
  }

  // Soft Grounded Contact AO Shadow Decal directly beneath car (eliminates floating look!)
  if (textures && textures.contactShadow) {
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.24, L * 1.18),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, 0.04, 0);
    root.add(shadowPlane);
  }

  // Side mirrors
  if (style !== 'buggy' && style !== 'lmp') {
    for (const sx of [-1, 1]) {
      const m = makeMesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), paintMat, false, false);
      m.position.set(sx * (W * 0.50), lightY + 0.24, -L * 0.14);
      chassis.add(m);
    }
  }

  // Quad/twin hollow exhaust tips with dark carbon inner bores + Asphalt plasma nitro flames!
  const flames = [];
  const exhaustOffsets = style === 'hyper' || style === 'lmp' ? [-0.26, -0.10, 0.10, 0.26] : [-W * 0.28, W * 0.28];
  const outerGeo = new THREE.ConeGeometry(0.11, 2.0, 10);
  outerGeo.rotateX(Math.PI / 2);
  outerGeo.translate(0, 0, 1.0);
  const coreGeo = new THREE.ConeGeometry(0.06, 1.25, 8);
  coreGeo.rotateX(Math.PI / 2);
  coreGeo.translate(0, 0, 0.62);

  for (const ox of exhaustOffsets) {
    const pipe = makeMesh(new THREE.CylinderGeometry(0.062, 0.068, 0.26, 12), chromeMat, false, false);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ox, clearance + 0.16, L * 0.492);
    chassis.add(pipe);
    const bore = makeMesh(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 10), darkMat, false, false);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(ox, clearance + 0.16, L * 0.518);
    chassis.add(bore);

    const outer = new THREE.Mesh(outerGeo, flameOuterMat);
    outer.position.set(ox, clearance + 0.16, L * 0.50);
    outer.visible = false;
    chassis.add(outer);

    const core = new THREE.Mesh(coreGeo, flameCoreMat);
    core.position.set(ox, clearance + 0.16, L * 0.50);
    core.visible = false;
    chassis.add(core);
    flames.push({ outer, core });
  }

  // Underglow neon sheet
  const underglow = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.98, L * 0.90), underglowMat);
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.set(0, 0.06, 0);
  chassis.add(underglow);

  // Player-only dynamic headlight SpotLight + ground-projected soft beam
  let headSpot = null;
  const beamMeshes = [];
  if (isPlayer) {
    headSpot = new THREE.SpotLight(0xeef6ff, 0, 120, Math.PI / 4.8, 0.55, 1.05);
    headSpot.position.set(0, lightY + 0.18, -L * 0.46);
    headSpot.target.position.set(0, -1.0, -42);
    chassis.add(headSpot);
    chassis.add(headSpot.target);

    const gCanvas = document.createElement('canvas');
    gCanvas.width = 128; gCanvas.height = 256;
    const gCtx = gCanvas.getContext('2d');
    const grd = gCtx.createRadialGradient(64, 240, 8, 64, 150, 145);
    grd.addColorStop(0, 'rgba(235, 245, 255, 0.7)');
    grd.addColorStop(0.55, 'rgba(180, 220, 255, 0.22)');
    grd.addColorStop(1, 'rgba(180, 220, 255, 0.0)');
    gCtx.fillStyle = grd;
    gCtx.beginPath();
    gCtx.moveTo(42, 256); gCtx.lineTo(0, 10); gCtx.lineTo(128, 10); gCtx.lineTo(86, 256);
    gCtx.closePath();
    gCtx.fill();
    const beamTex = new THREE.CanvasTexture(gCanvas);
    const beamGeo = new THREE.PlaneGeometry(6.2, 20);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0.09, -L * 0.5 - 9.5);
    chassis.add(beam);
    beamMeshes.push(beam);

    // Subtle soft Fresnel-faded volumetric headlight shafts angled low along the road
    const volMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xdbeeff) }, uOpacity: { value: 0.0 } },
      vertexShader: `
        varying vec2 vUv; varying vec3 vNV; varying vec3 vVP;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vVP = -mv.xyz; vNV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity;
        varying vec2 vUv; varying vec3 vNV; varying vec3 vVP;
        void main() {
          float f = pow(abs(dot(normalize(vNV), normalize(vVP))), 2.2);
          float fade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
          float a = f * fade * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const volGeo = new THREE.CylinderGeometry(0.16, 1.9, 13.5, 14, 1, true);
    volGeo.translate(0, -6.75, 0);
    volGeo.rotateX(Math.PI / 2 + 0.05);
    for (const sx of [-1, 1]) {
      const cone = new THREE.Mesh(volGeo, volMat);
      cone.position.set(sx * (W * 0.30), lightY, -L * 0.49);
      chassis.add(cone);
      beamMeshes.push(cone);
    }
    beamMat._volRef = volMat;
  }

  // Detailed Multi-Spoke Alloy Wheels with brake rotors & colored calipers
  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(wr, wr, ww, 26);
  tireGeo.rotateZ(Math.PI / 2);
  const barrelGeo = new THREE.CylinderGeometry(wr * 0.70, wr * 0.70, ww * 1.02, 18);
  barrelGeo.rotateZ(Math.PI / 2);
  const innerDarkGeo = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, ww * 1.03, 18);
  innerDarkGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(ww * 1.06, wr * 1.28, wr * 0.11);
  const hubGeo = new THREE.CylinderGeometry(wr * 0.19, wr * 0.19, ww * 1.10, 12);
  hubGeo.rotateZ(Math.PI / 2);
  // Glowing brake rotor material (heats up orange-red under braking!)
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xb0b8c4,
    metalness: 0.9,
    roughness: 0.25,
    emissive: 0xff4500,
    emissiveIntensity: 0.0
  });
  const rotorGeo = new THREE.CylinderGeometry(wr * 0.50, wr * 0.50, ww * 0.34, 16);
  rotorGeo.rotateZ(Math.PI / 2);

  const trackHalf = W * 0.5 - ww * 0.34 + (style === 'buggy' ? 0.18 : 0.05);
  const wheelCoords = [
    { x: -trackHalf, z: -wb * 0.5, front: true },
    { x: trackHalf, z: -wb * 0.5, front: true },
    { x: -trackHalf, z: wb * 0.5, front: false },
    { x: trackHalf, z: wb * 0.5, front: false }
  ];

  for (const wc of wheelCoords) {
    const suspPivot = new THREE.Group();
    suspPivot.position.set(wc.x, wr, wc.z);
    root.add(suspPivot);

    const steerPivot = new THREE.Group();
    suspPivot.add(steerPivot);

    const caliper = makeMesh(new THREE.BoxGeometry(ww * 0.48, wr * 0.38, wr * 0.26), caliperMat, false, false);
    caliper.position.set(wc.x < 0 ? ww * 0.12 : -ww * 0.12, wr * 0.08, wr * 0.30);
    steerPivot.add(caliper);

    const spinPivot = new THREE.Group();
    steerPivot.add(spinPivot);

    spinPivot.add(makeMesh(tireGeo, tireMat, true, true));
    spinPivot.add(makeMesh(barrelGeo, rimMat, false, false));
    spinPivot.add(makeMesh(innerDarkGeo, darkMat, false, false));
    spinPivot.add(makeMesh(rotorGeo, rotorMat, false, false));
    // 5 crisp dual-star racing spokes
    for (let s = 0; s < 5; s++) {
      const spoke = makeMesh(spokeGeo, rimMat, false, false);
      spoke.rotation.x = (s * Math.PI) / 5;
      spinPivot.add(spoke);
    }
    spinPivot.add(makeMesh(hubGeo, accentMat, false, false));

    wheels.push({ suspPivot, steerPivot, spinPivot, restY: wr, front: wc.front, x: wc.x, z: wc.z });
  }

  return {
    root,
    chassis,
    wheels,
    flames,
    headlightMat,
    taillightMat,
    reverseMat,
    underglowMat,
    headSpot,
    beamMeshes,
    setHeadlights(on, nightStrength) {
      headlightMat.emissiveIntensity = on ? 2.2 + nightStrength * 2.6 : 0.2;
      if (headSpot) headSpot.intensity = on ? 5 + nightStrength * 18 : 0;
      for (const b of beamMeshes) {
        if (b.material.uniforms && b.material.uniforms.uOpacity) {
          b.material.uniforms.uOpacity.value = on ? 0.035 + nightStrength * 0.16 : 0.0;
        } else {
          b.material.opacity = on ? 0.12 + nightStrength * 0.68 : 0.0;
        }
      }
      underglowMat.opacity = on ? 0.18 + nightStrength * 0.52 : 0.0;
    },
    setBrakeLights(braking, reversing) {
      taillightMat.emissiveIntensity = braking ? 5.6 : 2.1;
      rotorMat.emissiveIntensity = braking ? 1.85 : 0.0;
      reverseMat.emissiveIntensity = reversing ? 3.2 : 0.0;
    },
    setNitro(active, flicker) {
      flameOuterMat.opacity = active ? 0.72 + flicker * 0.28 : 0;
      flameCoreMat.opacity = active ? 0.90 : 0;
      for (const f of flames) {
        f.outer.visible = active;
        f.core.visible = active;
        if (active) {
          const s = 0.85 + flicker * 0.75;
          f.outer.scale.set(0.92 + flicker * 0.22, 0.92 + flicker * 0.22, s);
          f.core.scale.set(0.95, 0.95, 0.8 + flicker * 0.5);
        }
      }
    }
  };
}
