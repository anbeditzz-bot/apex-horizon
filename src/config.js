export const WORLD = {
  HALF: 1720,
  CITY_BOUND: 360,
  UNDERGROUND: {
    FLOOR_Y: -20,
    CEIL_Y: -2.2,
    MIN_X: 350,
    MAX_X: 830,
    MIN_Z: -350,
    MAX_Z: 130,
    WEST_RAMP: { xStart: 185, xEnd: 365, zCenter: 0, halfWidth: 16 },
    SOUTH_RAMP: { zStart: 315, zEnd: 115, xCenter: 590, halfWidth: 16 },
    NORTH_RAMP: { zStart: -555, zEnd: -335, xCenter: 590, halfWidth: 16 }
  },
  GRAVITY: 26.5,
  AIR_DRAG_BASE: 0.00042,
  JUMP_COOLDOWN: 0.95
};

export const SURFACES = {
  asphalt:       { name: 'WET ASPHALT',   grip: 1.04, drag: 0.014, dust: null,      screech: 1.0,  bump: 0.00 },
  highway:       { name: 'HIGHWAY',       grip: 1.08, drag: 0.011, dust: null,      screech: 1.0,  bump: 0.00 },
  underground:   { name: 'POLISHED CONC', grip: 0.96, drag: 0.013, dust: '#6b7280', screech: 1.2,  bump: 0.01 },
  ruins_asphalt: { name: 'CRACKED ROAD',  grip: 0.87, drag: 0.022, dust: '#8a8272', screech: 0.75, bump: 0.08 },
  sand:          { name: 'DESERT SAND',   grip: 0.62, drag: 0.048, dust: '#d4a36a', screech: 0.25, bump: 0.09 },
  dirt:          { name: 'DIRT / GRAVEL', grip: 0.74, drag: 0.036, dust: '#9e8b70', screech: 0.35, bump: 0.07 },
  grass:         { name: 'GRASS',         grip: 0.76, drag: 0.035, dust: '#6f7e4b', screech: 0.20, bump: 0.05 },
  alpine:        { name: 'MOUNTAIN PASS', grip: 0.96, drag: 0.016, dust: '#94a3b8', screech: 0.9,  bump: 0.02 },
  metal:         { name: 'STEEL RAMP',    grip: 0.92, drag: 0.012, dust: '#e2e8f0', screech: 0.85, bump: 0.00 },
  harbor:        { name: 'DOCK CONCRETE', grip: 1.00, drag: 0.013, dust: '#94a3b8', screech: 1.05, bump: 0.01 },
  basalt:        { name: 'VOLCANIC ROCK', grip: 0.86, drag: 0.024, dust: '#3b2b28', screech: 0.60, bump: 0.06 },
  lava_bridge:   { name: 'STEEL BRIDGE',  grip: 1.02, drag: 0.012, dust: '#f97316', screech: 0.95, bump: 0.01 },
  ice:           { name: 'GLACIER ICE',   grip: 0.38, drag: 0.008, dust: '#bae6fd', screech: 0.40, bump: 0.00 },
  snow:          { name: 'PACKED SNOW',   grip: 0.68, drag: 0.030, dust: '#e0f2fe', screech: 0.22, bump: 0.04 }
};

export const BIOMES = [
  {
    id: 'city',
    name: 'Downtown City',
    short: 'CITY',
    color: '#38bdf8',
    spawn: { x: 0, y: 0.8, z: 60, yaw: 0 },
    description: 'Glass skyscrapers, wet-sheen boulevards & mirror plaza',
    grade: { contrast: 1.08, saturation: 1.12, tint: [1.0, 1.02, 1.06], shadow: [0.0, 0.01, 0.03], highlight: [0.02, 0.01, 0.0] }
  },
  {
    id: 'underground',
    name: 'Underground Complex',
    short: 'UNDER',
    color: '#e879f9',
    spawn: { x: 590, y: -19.2, z: -110, yaw: Math.PI / 2 },
    description: 'Planar-reflective neon cavern & tunnel ramps',
    grade: { contrast: 1.16, saturation: 1.28, tint: [1.02, 0.95, 1.08], shadow: [0.02, 0.0, 0.05], highlight: [0.03, 0.0, 0.04] }
  },
  {
    id: 'desert',
    name: 'Red-Rock Desert',
    short: 'DESERT',
    color: '#f59e0b',
    spawn: { x: -720, y: 2.0, z: 0, yaw: -Math.PI / 2 },
    description: 'Sand dunes, canyon arch & red-rock mesas',
    grade: { contrast: 1.10, saturation: 1.20, tint: [1.08, 1.0, 0.90], shadow: [0.03, 0.01, 0.0], highlight: [0.05, 0.03, 0.0] }
  },
  {
    id: 'abandoned',
    name: 'Abandoned City',
    short: 'RUINS',
    color: '#a8a29e',
    spawn: { x: 640, y: 0.8, z: 660, yaw: Math.PI },
    description: 'Ruined concrete towers, cracked streets & rubble',
    grade: { contrast: 1.12, saturation: 0.72, tint: [1.02, 1.0, 0.95], shadow: [0.01, 0.01, 0.0], highlight: [0.02, 0.01, -0.01] }
  },
  {
    id: 'alpine',
    name: 'Alpine Ridge',
    short: 'ALPINE',
    color: '#4ade80',
    spawn: { x: -120, y: 12.8, z: -760, yaw: Math.PI / 2 },
    description: 'Instanced pine forests, pass curves & overlook jump',
    grade: { contrast: 1.06, saturation: 1.10, tint: [0.97, 1.03, 1.01], shadow: [0.0, 0.02, 0.02], highlight: [0.01, 0.02, 0.02] }
  },
  {
    id: 'harbor',
    name: 'Neon Harbor',
    short: 'HARBOR',
    color: '#06b6d4',
    spawn: { x: -75, y: 0.8, z: 540, yaw: Math.PI },
    description: 'Container port, planar ocean bay & lighthouse beams',
    grade: { contrast: 1.12, saturation: 1.22, tint: [0.94, 1.04, 1.08], shadow: [0.0, 0.02, 0.04], highlight: [0.0, 0.03, 0.05] }
  },
  {
    id: 'volcanic',
    name: 'Volcanic Caldera',
    short: 'VOLCANO',
    color: '#ef4444',
    spawn: { x: 1440, y: 5.5, z: -160, yaw: Math.PI },
    description: 'Obsidian crater, glowing magma fissures & lava leap',
    grade: { contrast: 1.18, saturation: 1.28, tint: [1.10, 0.94, 0.86], shadow: [0.05, 0.01, 0.0], highlight: [0.07, 0.02, 0.0] }
  },
  {
    id: 'glacier',
    name: 'Arctic Glacier',
    short: 'GLACIER',
    color: '#7dd3fc',
    spawn: { x: -1440, y: 0.8, z: -220, yaw: Math.PI },
    description: 'Planar mirror ice lake, drift glass & aurora shafts',
    grade: { contrast: 1.08, saturation: 1.06, tint: [0.90, 1.02, 1.12], shadow: [0.0, 0.02, 0.06], highlight: [0.0, 0.04, 0.07] }
  }
];

export const TIME_PRESETS = [
  {
    id: 'day',
    name: 'Golden Day',
    sunPos: [320, 420, 260],
    sunColor: 0xfff3db,
    sunIntensity: 2.6,
    hemiSky: 0x8cc8ff,
    hemiGround: 0x4b463d,
    hemiIntensity: 1.05,
    fogColor: 0xc2d8ee,
    fogDensity: 0.00048,
    skyTop: 0x1d5aa8,
    skyMid: 0x6ca9df,
    skyHorizon: 0xf4e3cf,
    exposure: 1.08,
    nightFactor: 0.0
  },
  {
    id: 'sunset',
    name: 'Amber Sunset',
    sunPos: [-650, 145, 220],
    sunColor: 0xff8a47,
    sunIntensity: 2.8,
    hemiSky: 0x9b6b9e,
    hemiGround: 0x3b2820,
    hemiIntensity: 0.88,
    fogColor: 0xd97d54,
    fogDensity: 0.00060,
    skyTop: 0x1d2659,
    skyMid: 0xa64f6c,
    skyHorizon: 0xffad60,
    exposure: 1.05,
    nightFactor: 0.45
  },
  {
    id: 'night',
    name: 'Midnight Neon',
    sunPos: [200, 320, -300],
    sunColor: 0x7ba7ff,
    sunIntensity: 0.72,
    hemiSky: 0x1a2744,
    hemiGround: 0x0b0e18,
    hemiIntensity: 0.55,
    fogColor: 0x0b1020,
    fogDensity: 0.00072,
    skyTop: 0x03060f,
    skyMid: 0x0b1630,
    skyHorizon: 0x1f2545,
    exposure: 1.02,
    nightFactor: 1.0
  },
  {
    id: 'overcast',
    name: 'Storm Overcast',
    sunPos: [180, 380, 120],
    sunColor: 0xd4dde8,
    sunIntensity: 1.45,
    hemiSky: 0x7f8ea3,
    hemiGround: 0x32363c,
    hemiIntensity: 1.05,
    fogColor: 0x7f8a96,
    fogDensity: 0.00080,
    skyTop: 0x2e3947,
    skyMid: 0x5c6875,
    skyHorizon: 0x98a2ac,
    exposure: 1.02,
    nightFactor: 0.25
  }
];
