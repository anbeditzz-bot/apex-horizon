import { WORLD } from './config.js';

export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
  }

  toMap(wx, wz) {
    const scale = this.size / (WORLD.HALF * 2);
    return {
      x: this.size * 0.5 + wx * scale,
      y: this.size * 0.5 + wz * scale
    };
  }

  render(player, world, traffic) {
    const ctx = this.ctx;
    const S = this.size;
    const scale = S / (WORLD.HALF * 2);

    ctx.clearRect(0, 0, S, S);

    // Background base
    ctx.fillStyle = player.isUnderground ? '#0f091d' : '#111827';
    ctx.fillRect(0, 0, S, S);

    // Biome regions
    const drawRect = (x1, z1, x2, z2, fill) => {
      const a = this.toMap(x1, z1);
      const b = this.toMap(x2, z2);
      ctx.fillStyle = fill;
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    };

    // Desert (West)
    drawRect(-1180, -450, -350, 980, 'rgba(217, 154, 78, 0.36)');
    // Alpine (North)
    drawRect(-1180, -1180, 1180, -360, 'rgba(52, 148, 86, 0.30)');
    // Abandoned City (SE)
    drawRect(220, 320, 1160, 1160, 'rgba(130, 126, 114, 0.38)');
    // Neon Harbor (South-Central Coast + Ocean Bay)
    drawRect(-360, 420, 220, 1160, 'rgba(6, 182, 212, 0.34)');
    // Volcanic Caldera (Far East)
    drawRect(1160, -550, WORLD.HALF, 680, 'rgba(239, 68, 68, 0.42)');
    // Arctic Glacier (Far West Frozen Mirror Lake)
    drawRect(-WORLD.HALF, -550, -1160, 550, 'rgba(125, 211, 252, 0.46)');
    // Downtown City (Center)
    drawRect(-360, -360, 360, 360, 'rgba(56, 189, 248, 0.22)');
    // Underground Complex footprint (glowing magenta border)
    const UG = WORLD.UNDERGROUND;
    drawRect(UG.MIN_X, UG.MIN_Z, UG.MAX_X, UG.MAX_Z, player.isUnderground ? 'rgba(232, 121, 249, 0.38)' : 'rgba(232, 121, 249, 0.14)');
    const uga = this.toMap(UG.MIN_X, UG.MIN_Z);
    const ugb = this.toMap(UG.MAX_X, UG.MAX_Z);
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = player.isUnderground ? 2 : 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(uga.x, uga.y, ugb.x - uga.x, ugb.y - uga.y);
    ctx.setLineDash([]);

    // Perimeter ring highway
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
    ctx.lineWidth = 2.5;
    const ra = this.toMap(-980, -980);
    const rb = this.toMap(980, 980);
    ctx.strokeRect(ra.x, ra.y, rb.x - ra.x, rb.y - ra.y);

    // City road grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
    ctx.lineWidth = 1.4;
    for (const rl of [-240, -120, 0, 120, 240]) {
      const v1 = this.toMap(rl, -360);
      const v2 = this.toMap(rl, 360);
      ctx.beginPath(); ctx.moveTo(v1.x, v1.y); ctx.lineTo(v2.x, v2.y); ctx.stroke();
      const h1 = this.toMap(-360, rl);
      const h2 = this.toMap(rl === 0 ? 185 : 360, rl);
      ctx.beginPath(); ctx.moveTo(h1.x, h1.y); ctx.lineTo(h2.x, h2.y); ctx.stroke();
    }

    // Desert straight highway
    const d1 = this.toMap(-1100, 0);
    const d2 = this.toMap(-360, 0);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(d1.x, d1.y); ctx.lineTo(d2.x, d2.y); ctx.stroke();

    // Abandoned grid
    ctx.strokeStyle = 'rgba(168, 162, 158, 0.35)';
    ctx.lineWidth = 1.1;
    for (const rl of [380, 590, 800, 1000]) {
      const v1 = this.toMap(rl, 320);
      const v2 = this.toMap(rl, 1080);
      ctx.beginPath(); ctx.moveTo(v1.x, v1.y); ctx.lineTo(v2.x, v2.y); ctx.stroke();
      const h1 = this.toMap(300, rl);
      const h2 = this.toMap(1080, rl);
      ctx.beginPath(); ctx.moveTo(h1.x, h1.y); ctx.lineTo(h2.x, h2.y); ctx.stroke();
    }

    // Underground Tunnel Entrance markers (cyan/magenta chevrons)
    const entrances = [
      this.toMap(UG.WEST_RAMP.xStart, UG.WEST_RAMP.zCenter),
      this.toMap(UG.SOUTH_RAMP.xCenter, UG.SOUTH_RAMP.zStart),
      this.toMap(UG.NORTH_RAMP.xCenter, UG.NORTH_RAMP.zStart)
    ];
    for (const e of entrances) {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Speed traps
    for (const t of world.speedTraps) {
      const pt = this.toMap(t.x, t.z);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }

    // Traffic dots
    if (traffic && !player.isUnderground) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (const c of traffic.cars) {
        const pt = this.toMap(c.x, c.z);
        ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      }
    }

    // Player heading arrow
    const pp = this.toMap(player.x, player.z);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-player.yaw);
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
