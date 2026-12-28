import { WORLD } from './config.js';

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

export class VehiclePhysics {
  constructor(carDef, spawn) {
    this.carDef = carDef;
    this.reset(spawn);
  }

  setCar(carDef) {
    this.carDef = carDef;
    this.gear = 1;
    this.rpmNorm = 0.2;
  }

  reset(spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.yaw = spawn.yaw || 0;

    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yawRate = 0;

    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.fwdSpeed = 0;
    this.latSpeed = 0;
    this.slipAngle = 0;
    this.slipIntensity = 0;

    // Suspension & body dynamics
    this.pitch = 0;
    this.roll = 0;
    this.targetPitch = 0;
    this.targetRoll = 0;
    this.heave = 0;
    this.heaveVel = 0;
    this.airPitch = 0;
    this.airRoll = 0;

    // Ground & Jump state
    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpCooldown = 0;
    this.airTime = 0;
    this.jumpStartX = this.x;
    this.jumpStartZ = this.z;
    this.wasOnRamp = false;
    this.isUnderground = spawn.y < -6;
    this.biome = this.isUnderground ? 'underground' : 'city';
    this.surfaceName = 'ASPHALT';
    this.surfaceDust = null;

    // Drivetrain
    this.gear = 1;
    this.rpmNorm = 0.12;
    this.nitro = 100;
    this.nitroActive = false;

    // Score & telemetry
    this.driftScore = 0;
    this.driftActiveScore = 0;
    this.driftCombo = 1;
    this.driftTimer = 0;
    this.totalDriftBank = 0;
    this.gForceLat = 0;
    this.gForceLong = 0;
  }

  step(dt, input, world, callbacks = {}) {
    const p = this.carDef.physics;
    const dims = this.carDef.dims;
    const maxSpeedMs = p.topSpeed / 3.6;

    // Forward & right unit vectors (car front faces -Z at yaw = 0)
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rgtX = cosY;
    const rgtZ = -sinY;

    // Query terrain directly beneath car + 4 corners for slope pitch/roll
    const ground = world.sampleGround(this.x, this.z, this.y);
    this.biome = ground.biome;
    this.isUnderground = ground.isUnderground;
    this.surfaceName = ground.surface.name;
    this.surfaceDust = ground.surface.dust;

    const halfL = dims.wheelbase * 0.5;
    const halfW = dims.width * 0.44;
    const gF = world.sampleGround(this.x + fwdX * halfL, this.z + fwdZ * halfL, this.y);
    const gB = world.sampleGround(this.x - fwdX * halfL, this.z - fwdZ * halfL, this.y);
    const gL = world.sampleGround(this.x - rgtX * halfW, this.z - rgtZ * halfW, this.y);
    const gR = world.sampleGround(this.x + rgtX * halfW, this.z + rgtZ * halfW, this.y);

    const slopePitch = clamp(Math.atan2(gF.y - gB.y, dims.wheelbase), -0.55, 0.55);
    const slopeRoll = clamp(Math.atan2(gL.y - gR.y, halfW * 2), -0.45, 0.45);

    // Off-road modifier per vehicle class (rally/truck/SUV shine in desert sand & ruins!)
    const isOffroad = ground.surface.grip < 0.85;
    const effectiveGrip = p.grip * lerp(ground.surface.grip, Math.min(1.06, ground.surface.grip * p.offroadFactor), isOffroad ? 0.72 : 0.0);
    const effectiveDrag = ground.surface.drag * (isOffroad ? clamp(1.35 - p.offroadFactor * 0.45, 0.55, 1.25) : 1.0);

    // Decompose velocity into car frame
    const prevFwd = this.fwdSpeed;
    const prevLat = this.latSpeed;
    this.fwdSpeed = this.vx * fwdX + this.vz * fwdZ;
    this.latSpeed = this.vx * rgtX + this.vz * rgtZ;

    // Smooth steering input (speed-sensitive steering curve so high speed feels stable!)
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = lerp(0.56, 0.24, clamp(Math.abs(this.fwdSpeed) / 72, 0, 1));
    this.steerAngle = lerp(this.steerAngle, steerInput * maxSteer, Math.min(1, dt * 11));

    // Cooldowns
    if (this.jumpCooldown > 0) this.jumpCooldown -= dt;

    // Spacebar Jump check (works on ground + coyote window right after cresting a ramp!)
    if (this.grounded) {
      this.coyoteTimer = 0.13;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jumpPressed && this.coyoteTimer > 0 && this.jumpCooldown <= 0) {
      const rampBonus = ground.onRamp ? Math.max(0, this.fwdSpeed * Math.sin(ground.rampPitch) * 0.5) : 0;
      this.vy = Math.max(this.vy, 0) + p.jumpForce + rampBonus;
      this.y += 0.12; // lift cleanly off ground immediately so landing check doesn't swallow launch
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpCooldown = WORLD.JUMP_COOLDOWN;
      this.airTime = 0.001;
      this.jumpStartX = this.x;
      this.jumpStartZ = this.z;
      this.heave = 0.04;
      this.heaveVel = 1.2;
      this.airPitch = clamp(this.airPitch + 0.14, -0.35, 0.42);
      if (callbacks.onJump) callbacks.onJump(this);
    }

    // Throttle / Brake / Reverse
    const throttle = input.forward ? 1 : 0;
    const brakeIn = input.backward ? 1 : 0;
    const handbrake = input.handbrake;

    // Nitro Boost
    this.nitroActive = input.nitro && this.nitro > 1.5 && (throttle > 0 || this.fwdSpeed > 8);
    if (this.nitroActive) {
      this.nitro = Math.max(0, this.nitro - dt * 26);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * (this.slipIntensity > 0.25 ? 18 : 8.5));
    }

    let longAccel = 0;
    let brakingNow = false;
    let reversingNow = false;

    if (this.grounded) {
      // Engine torque curve shaped by current gear
      const gearRatioFactor = this.carDef.gears === 1
        ? (1.0 - clamp(this.fwdSpeed / (maxSpeedMs * 1.15), 0, 0.45))
        : (1.0 - clamp(this.rpmNorm - 0.85, 0, 0.35) * 0.9);

      if (throttle > 0) {
        if (this.fwdSpeed < maxSpeedMs || this.nitroActive) {
          longAccel += p.accel * gearRatioFactor * (this.fwdSpeed < 0 ? 1.6 : 1.0);
        }
      }

      if (this.nitroActive) {
        longAccel += p.nitroPower;
      }

      if (brakeIn > 0) {
        if (this.fwdSpeed > 1.5) {
          longAccel -= p.braking;
          brakingNow = true;
        } else {
          reversingNow = true;
          if (this.fwdSpeed > -18) longAccel -= p.accel * 0.68;
        }
      }

      if (handbrake) {
        brakingNow = true;
        longAccel -= Math.sign(this.fwdSpeed) * Math.min(Math.abs(this.fwdSpeed) * 2.2, 16);
      }

      // Rolling resistance & aerodynamic drag
      const speedSq = this.fwdSpeed * this.fwdSpeed;
      const aeroDrag = WORLD.AIR_DRAG_BASE * speedSq * Math.sign(this.fwdSpeed);
      const rollDrag = this.fwdSpeed * (effectiveDrag * 18.0 + (throttle === 0 && brakeIn === 0 ? 0.55 : 0));
      longAccel -= aeroDrag + rollDrag;

      // Subtle slope gravity projection along car heading
      longAccel -= Math.sin(slopePitch) * WORLD.GRAVITY * 0.55;

      this.fwdSpeed += longAccel * dt;
      // Soft top speed cap
      const hardCap = this.nitroActive ? maxSpeedMs * 1.24 : maxSpeedMs * 1.03;
      if (this.fwdSpeed > hardCap) this.fwdSpeed = lerp(this.fwdSpeed, hardCap, dt * 4);
      if (this.fwdSpeed < -20) this.fwdSpeed = -20;

      // Realistic Lateral Grip + Drift Physics
      const absFwd = Math.abs(this.fwdSpeed);
      const speedFactor = clamp(absFwd / 10, 0, 1);
      const dirSign = this.fwdSpeed >= -0.2 ? 1 : -1;

      const driftFactor = handbrake ? 0.34 : (1.0 - p.driftBias * clamp((absFwd - 14) / 55, 0, 0.35));
      const downforceGrip = 1.0 + p.downforce * speedSq * 0.55;
      const latGrip = effectiveGrip * driftFactor * downforceGrip;

      // Target yaw rate based on steering & drivetrain personality
      let turnResp = p.handling * (this.steerAngle / 0.45) * speedFactor * dirSign;
      if (handbrake && absFwd > 6) {
        turnResp *= 1.55;
      } else if (this.carDef.drivetrain === 'FWD' && throttle && absFwd > 32) {
        turnResp *= 0.88; // slight FWD high-speed understeer
      } else if (this.carDef.drivetrain === 'RWD' && throttle && p.driftBias > 0.35) {
        turnResp *= 1.18; // lively RWD oversteer
      }

      this.yawRate = lerp(this.yawRate, turnResp, Math.min(1, dt * (handbrake ? 6.5 : 8.5)));
      this.yaw += this.yawRate * dt;

      // Recompute forward/right & damp lateral slip
      const nSin = Math.sin(this.yaw);
      const nCos = Math.cos(this.yaw);
      const nFwdX = -nSin;
      const nFwdZ = -nCos;
      const nRgtX = nCos;
      const nRgtZ = -nSin;

      // Centrifugal lateral slip transfer when turning hard
      const slipKick = this.yawRate * this.fwdSpeed * 0.14 * (handbrake ? 1.55 : (1.0 + p.driftBias * 0.65));
      this.latSpeed += slipKick * dt * (1.5 - clamp(latGrip * 0.45, 0, 0.9));
      const latDamp = Math.exp(-latGrip * (handbrake ? 1.75 : 5.2) * dt);
      this.latSpeed *= latDamp;

      // Convert back to world velocity
      this.vx = nFwdX * this.fwdSpeed + nRgtX * this.latSpeed;
      this.vz = nFwdZ * this.fwdSpeed + nRgtZ * this.latSpeed;

      // Launch cleanly off stunt ramps when reaching top lip
      if (ground.onRamp && this.fwdSpeed > 8) {
        const rampVy = this.fwdSpeed * Math.tan(ground.rampPitch);
        this.vy = Math.max(this.vy, rampVy);
        this.wasOnRamp = true;
      } else if (this.wasOnRamp && !ground.onRamp) {
        this.wasOnRamp = false;
        this.grounded = false;
        this.airTime = 0.001;
        this.jumpStartX = this.x;
        this.jumpStartZ = this.z;
      }

      // Compute slip angle & screech intensity
      this.slipAngle = Math.atan2(this.latSpeed, Math.max(3, Math.abs(this.fwdSpeed)));
      const rawSlip = (Math.abs(this.latSpeed) - 2.2) / 14;
      const brakeSlip = (handbrake && absFwd > 6) ? 0.78 : (brakingNow && absFwd > 22 ? 0.35 : 0);
      this.slipIntensity = clamp(Math.max(rawSlip, brakeSlip) * ground.surface.screech, 0, 1);

      // Drift Scoring System
      if (Math.abs(this.latSpeed) > 4.2 && absFwd > 10) {
        this.driftTimer = 1.1;
        const add = (Math.abs(this.latSpeed) * 2.1 + absFwd * 0.35) * dt * 10;
        this.driftActiveScore += add;
        this.driftCombo = Math.min(5, 1 + Math.floor(this.driftActiveScore / 650));
      } else if (this.driftTimer > 0) {
        this.driftTimer -= dt;
        if (this.driftTimer <= 0 && this.driftActiveScore > 40) {
          this.totalDriftBank += Math.round(this.driftActiveScore * this.driftCombo);
          if (callbacks.onDriftBank) callbacks.onDriftBank(Math.round(this.driftActiveScore * this.driftCombo), this.driftCombo);
          this.driftActiveScore = 0;
          this.driftCombo = 1;
        }
      }
    } else {
      // Mid-air physics: slight air drag + crisp air control!
      this.airTime += dt;
      this.vx *= Math.pow(0.96, dt);
      this.vz *= Math.pow(0.96, dt);
      this.vy -= WORLD.GRAVITY * dt;
      this.slipIntensity = 0;

      // Air steering yaw & subtle W/S pitch so jumps feel super responsive!
      this.yaw += steerInput * 1.45 * dt;
      const pitchIn = (input.forward ? -1 : 0) + (input.backward ? 1 : 0);
      this.airPitch = clamp(this.airPitch + pitchIn * 0.9 * dt, -0.42, 0.45);
      this.airRoll = lerp(this.airRoll, -steerInput * 0.14, dt * 4);
    }

    // Integrate position
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.y += this.vy * dt;

    // World boundary soft containment
    const bound = WORLD.HALF - 32;
    if (this.x > bound) { this.x = bound; this.vx *= -0.4; }
    if (this.x < -bound) { this.x = -bound; this.vx *= -0.4; }
    if (this.z > bound) { this.z = bound; this.vz *= -0.4; }
    if (this.z < -bound) { this.z = -bound; this.vz *= -0.4; }

    // Solid building / pillar / mesa / wall collision resolution
    const carRad = Math.max(dims.width, dims.length) * 0.42;
    for (let i = 0; i < world.colliders.length; i++) {
      const c = world.colliders[i];
      if (this.y > c.maxY || this.y + dims.height < c.minY) continue;
      const closestX = clamp(this.x, c.minX, c.maxX);
      const closestZ = clamp(this.z, c.minZ, c.maxZ);
      const dx = this.x - closestX;
      const dz = this.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < carRad * carRad) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = carRad - dist;
        this.x += nx * overlap;
        this.z += nz * overlap;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          const impactSpeed = -vn;
          this.vx -= (1.42 * vn) * nx;
          this.vz -= (1.42 * vn) * nz;
          this.vx *= 0.72;
          this.vz *= 0.72;
          if (impactSpeed > 4.5 && callbacks.onCollision) {
            callbacks.onCollision(clamp(impactSpeed / 36, 0.15, 1.0), this.x - nx * carRad, this.y, this.z - nz * carRad);
          }
        }
      }
    }

    // Re-sample ground height at new position for crisp, guaranteed never-sink landing!
    const gNew = world.sampleGround(this.x, this.z, this.y);
    const groundFloor = gNew.y + 0.04;
    if (this.y <= groundFloor + (this.grounded ? 0.42 : 0.06) && this.vy <= 8) {
      if (!this.grounded && this.airTime > 0.22) {
        const impact = clamp(Math.abs(this.vy) / 26, 0.2, 1.0);
        // Never compress lower than wheel clearance so the car NEVER clips into asphalt!
        this.heave = -Math.min(dims.clearance * 0.45, 0.09);
        this.heaveVel = 0.4;
        const distM = Math.hypot(this.x - this.jumpStartX, this.z - this.jumpStartZ);
        // Asphalt-style Nitro reward for airtime stunts!
        if (this.airTime > 0.55) {
          this.nitro = Math.min(100, this.nitro + Math.min(35, this.airTime * 18));
        }
        if (callbacks.onLand) callbacks.onLand(impact, this.airTime, distM, this);
      }
      this.y = groundFloor;
      this.vy = 0;
      this.grounded = true;
      this.airTime = 0;
      this.airPitch = lerp(this.airPitch, 0, Math.min(1, dt * 12));
      this.airRoll = lerp(this.airRoll, 0, Math.min(1, dt * 12));
    } else if (this.y > groundFloor + 0.5) {
      this.grounded = false;
    }

    // Hard safety floor so car can NEVER sink below terrain or become NaN
    if (!Number.isFinite(this.x) || !Number.isFinite(this.y) || !Number.isFinite(this.z)) {
      this.reset({ x: 0, y: 0.8, z: 60, yaw: 0 });
    }
    if (this.y < groundFloor) {
      this.y = groundFloor;
      if (this.vy < 0) this.vy = 0;
      this.grounded = true;
    }

    // Underground ceiling bounce clamp so jumps inside the cavern feel solid!
    if (gNew.ceilY < 900 && this.y + dims.height + 0.4 > gNew.ceilY) {
      this.y = gNew.ceilY - dims.height - 0.4;
      if (this.vy > 0) this.vy *= -0.35;
    }

    // Speed traps detection
    for (let i = 0; i < world.speedTraps.length; i++) {
      const t = world.speedTraps[i];
      if (t.cooldown > 0) continue;
      if (Math.abs(this.y - t.baseY) > 10) continue;
      if (Math.hypot(this.x - t.x, this.z - t.z) < 13 && this.speedKmh > 60) {
        t.cooldown = 5.0;
        const kmh = Math.round(this.speedKmh);
        const isRecord = kmh > t.bestKmh;
        if (isRecord) t.bestKmh = kmh;
        if (callbacks.onSpeedTrap) callbacks.onSpeedTrap(t.name, kmh, isRecord);
      }
    }

    // Derived speed & G-forces
    this.speedMs = Math.hypot(this.vx, this.vz);
    this.speedKmh = this.speedMs * 3.6;
    this.gForceLong = clamp((this.fwdSpeed - prevFwd) / (dt * 9.81), -2.5, 2.5);
    this.gForceLat = clamp((this.latSpeed - prevLat) / (dt * 9.81) + (this.yawRate * this.fwdSpeed) / 9.81, -2.5, 2.5);

    // Suspension visual spring/damper simulation (strictly clamped above ground!)
    const bumpNoise = (this.grounded && this.speedKmh > 12)
      ? Math.sin(this.x * 1.4 + this.z * 1.1) * ground.surface.bump * 0.08
      : 0;
    const springF = -p.suspensionStiff * (this.heave - bumpNoise) - 8.2 * this.heaveVel;
    this.heaveVel += springF * dt;
    const minHeave = -Math.min(dims.clearance * 0.45, 0.09);
    const maxHeave = Math.min(dims.suspensionTravel * 0.5, 0.16);
    this.heave = clamp(this.heave + this.heaveVel * dt, minHeave, maxHeave);
    if (!Number.isFinite(this.heave)) { this.heave = 0; this.heaveVel = 0; }

    // Body pitch (accel squat + brake dive) and roll (cornering lean)
    const weightPitch = clamp(-this.gForceLong * 0.045, -0.075, 0.075);
    const weightRoll = clamp(-this.gForceLat * 0.042 * (1.2 - clamp(p.suspensionStiff / 30, 0, 0.6)), -0.10, 0.10);

    this.targetPitch = this.grounded ? (slopePitch + weightPitch) : (this.airPitch + clamp(this.vy * 0.012, -0.22, 0.25));
    this.targetRoll = this.grounded ? (slopeRoll + weightRoll) : this.airRoll;
    this.pitch = lerp(this.pitch, this.targetPitch, Math.min(1, dt * 11));
    this.roll = lerp(this.roll, this.targetRoll, Math.min(1, dt * 11));

    // Wheel rotation
    this.wheelSpin += (this.fwdSpeed / dims.wheelRadius) * dt;

    // Realistic Automatic Gearbox & RPM curve
    const prevGear = this.gear;
    const numGears = this.carDef.gears;
    if (numGears === 1) {
      this.gear = 1;
      this.rpmNorm = clamp(this.speedKmh / (p.topSpeed * 1.05), 0.08, 1.0);
    } else if (reversingNow && this.fwdSpeed < -0.5) {
      this.gear = -1; // R
      this.rpmNorm = clamp(Math.abs(this.fwdSpeed) / 18, 0.15, 0.92);
    } else {
      const ratio = clamp(this.speedKmh / (p.topSpeed * 1.02), 0, 1);
      this.gear = clamp(Math.floor(ratio * numGears) + 1, 1, numGears);
      const gearSpan = 1 / numGears;
      const inGear = (ratio - (this.gear - 1) * gearSpan) / gearSpan;
      this.rpmNorm = lerp(this.rpmNorm, clamp(0.18 + inGear * 0.78 + (throttle ? 0.06 : -0.05), 0.12, 1.0), Math.min(1, dt * 9));
      if (this.gear > prevGear && prevGear > 0 && callbacks.onGearShift) {
        callbacks.onGearShift(this.gear);
      }
    }

    return { braking: brakingNow, reversing: reversingNow, grounded: this.grounded, surface: ground.surface };
  }
}
