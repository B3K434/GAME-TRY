/**
 * Skyward Relic 3D: Celestial Runner — Global Tunable Constants
 * Adjust the named gameplay settings below to fine-tune game feel.
 */

// Base forward running speed in 3D world units per second
export const PLAYER_SPEED = 17.5;

// Downward gravitational acceleration (units / sec^2)
export const GRAVITY = 36.0;

// Initial upward velocity on primary jump
export const JUMP_FORCE = 14.5;

// Upward velocity on mid-air double jump
export const DOUBLE_JUMP_FORCE = 13.2;

// Forward burst velocity during Energy Dash
export const DASH_SPEED = 37.0;

// Cooldown in seconds before Energy Dash is ready again
export const DASH_COOLDOWN = 1.65;

// Starting shield hearts per run
export const STARTING_LIVES = 3;

// Active difficulty preset: 'relaxed' | 'balanced' | 'intense'
export const DIFFICULTY = 'balanced';

/**
 * Difficulty scaling multipliers applied at runtime
 */
export const DIFFICULTY_PRESETS = {
  relaxed: {
    speedScale: 0.86,
    hazardSpeedScale: 0.82,
    coyoteTime: 0.16,
    jumpBuffer: 0.15,
    extraHitInvuln: 1.5,
  },
  balanced: {
    speedScale: 1.0,
    hazardSpeedScale: 1.0,
    coyoteTime: 0.12,
    jumpBuffer: 0.12,
    extraHitInvuln: 1.15,
  },
  intense: {
    speedScale: 1.14,
    hazardSpeedScale: 1.22,
    coyoteTime: 0.09,
    jumpBuffer: 0.1,
    extraHitInvuln: 0.85,
  },
};

/**
 * Core Physics, Control & Camera Feel Constants
 */
export const PHYSICS = {
  MAX_DELTA_TIME: 0.05,
  STRAFE_SPEED: 13.5,
  STRAFE_ACCEL: 14.0,
  AIR_STEER_FACTOR: 0.88,
  SPRINT_MULTIPLIER: 1.28,
  BRAKE_MULTIPLIER: 0.65,
  DASH_DURATION: 0.24,
  BOOST_DURATION: 1.35,
  BOOST_SPEED_MULT: 1.52,
  WIND_RING_LIFT: 20.5,
  FALL_VOID_Y: -18.0,
  COLLAPSE_TILE_DELAY: 0.7,
  COMBO_WINDOW: 3.2,
};

export const CAMERA_CONFIG = {
  BASE_FOV: 62,
  BOOST_FOV: 76,
  OFFSET_Y: 4.1,
  OFFSET_Z: 8.6,
  LOOK_AHEAD_Z: -9.5,
  FOLLOW_DAMP: 9.0,
  BANK_MAX_RAD: 0.095,
  BANK_DAMP: 8.5,
  FOV_DAMP: 7.5,
};

/**
 * Optional Custom Assets Configuration
 * Set flags to true once you place custom files in assets/.
 * Procedural 3D meshes, textures, and Web Audio synthesis work out of the box.
 */
export const ASSETS_CONFIG = {
  USE_CUSTOM_MODELS: false,
  USE_CUSTOM_TEXTURES: false,
  USE_CUSTOM_AUDIO: false,
  models: {
    runner: './assets/models/runner.glb',
    relic: './assets/models/relic.glb',
    core: './assets/models/core.glb',
    drone: './assets/models/drone.glb',
    guardian: './assets/models/guardian.glb',
  },
  textures: {
    ruinStone: './assets/textures/ruin_stone.jpg',
    foundryMetal: './assets/textures/foundry_metal.jpg',
    obsidianTile: './assets/textures/obsidian_tile.jpg',
  },
  audio: {
    jump: './assets/audio/jump.mp3',
    doubleJump: './assets/audio/double_jump.mp3',
    dash: './assets/audio/dash.mp3',
    relic: './assets/audio/relic.mp3',
    hit: './assets/audio/hit.mp3',
    portal: './assets/audio/portal.mp3',
  },
};

/**
 * Atmospheric Palettes & Metadata for the 3 Realms
 */
export const REALM_CONFIGS = [
  {
    id: 1,
    name: 'Sunlit Archipelago',
    subtitle: 'Golden ruins adrift above the sunlit cloud sea',
    skyTop: 0x1a4b8c,
    skyHorizon: 0xf7b267,
    skyBottom: 0xffe5b4,
    fogColor: 0xeeb37a,
    fogDensity: 0.0082,
    hemiSky: 0x9bd4ff,
    hemiGround: 0x9c6b3b,
    hemiIntensity: 0.85,
    sunColor: 0xfff0cc,
    sunIntensity: 1.9,
    cloudColor: 0xfff4e0,
    accentColor: 0xffc857,
  },
  {
    id: 2,
    name: 'The Shattered Foundry',
    subtitle: 'Crimson sky-docks, phase bridges & hunter drones',
    skyTop: 0x241023,
    skyHorizon: 0xd94f3d,
    skyBottom: 0xf29f67,
    fogColor: 0xb8493c,
    fogDensity: 0.0095,
    hemiSky: 0xff8b6b,
    hemiGround: 0x3b232a,
    hemiIntensity: 0.78,
    sunColor: 0xffb380,
    sunIntensity: 1.75,
    cloudColor: 0xf08c72,
    accentColor: 0xff6b35,
  },
  {
    id: 3,
    name: 'The Obsidian Citadel',
    subtitle: 'Twilight storm conduits & the Citadel Guardian Core',
    skyTop: 0x070b1a,
    skyHorizon: 0x1a365d,
    skyBottom: 0x0e182e,
    fogColor: 0x132645,
    fogDensity: 0.0102,
    hemiSky: 0x56cfe1,
    hemiGround: 0x17142b,
    hemiIntensity: 0.8,
    sunColor: 0x90e0ef,
    sunIntensity: 1.65,
    cloudColor: 0x2b4570,
    accentColor: 0x22d3ee,
  },
];
