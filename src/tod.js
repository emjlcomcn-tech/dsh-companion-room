// Shared pure time-of-day and weather slant helpers (no Three.js / DOM dependencies).

export const DUSK_SUN_DIR = [36, -12.5, 14];

export function modeFor(t, { isLoft = false, todQuery = '' } = {}) {
  if (todQuery) {
    if (todQuery === 'day') return 'day';
    if (todQuery === 'dusk' && isLoft) return 'dusk';
    return 'night';
  }
  const h = new Date(t).getHours();
  if (!isLoft) return h >= 7 && h < 18 ? 'day' : 'night';
  if (h >= 7 && h < 17) return 'day';
  if (h < 19) return 'dusk';
  return 'night';
}

export function windSlant(wind) {
  const speed = Math.max(0, Math.min(20, Number(wind?.speed) || 0));
  const dir = Number(wind?.dir) || 0;
  const rad = dir * Math.PI / 180;
  const k = Math.min(0.45, speed * 0.032);
  return { sx: Math.sin(rad) * k, sz: Math.cos(rad) * k, speed, dir };
}

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

export function overcastFor(weather, { isLoft = false } = {}) {
  if (!isLoft || !weather || weather.condition !== 'rain') return 0;
  const intensity = clamp01(weather.intensity ?? 1);
  const cloud = clamp01(weather.cloud);
  return clamp01(Math.max(0.7 + 0.3 * intensity, cloud));
}

export function overcastGrade(oc, mode = 'day') {
  const k = clamp01(oc);
  const night = mode === 'night', dusk = mode === 'dusk';
  const beamBase = night ? 9 : dusk ? 7.5 : 0.8;
  if (k === 0) {
    return {
      sun: 1, env: 1, hemi: 1, bounce: 1, shafts: true,
      exposure: 0, sat: 1, fogNear: 1, fogFar: 1,
      fogColor: null, hemiColor: null, bgIntensity: 1,
      beam: beamBase, kitFill: 0,
    };
  }
  return {
    sun: 1 - 0.78 * k,
    env: 1 - 0.25 * k,
    hemi: 1 - 0.15 * k,
    bounce: 1 - 0.8 * k,
    shafts: k < 0.5,
    exposure: (night ? -0.04 : dusk ? -0.08 : -0.12) * k,
    sat: 1 - 0.2 * k,
    fogNear: 1 - 0.45 * k,
    fogFar: 1 - 0.35 * k,
    fogColor: night ? 0x10151f : dusk ? 0x6a6670 : 0x8d959e,
    hemiColor: night ? null : dusk ? 0x7c7a8e : 0x9aa6b4,
    bgIntensity: night ? 1 - 0.35 * k : 1,
    beam: night ? 9 : dusk ? 7.5 + 0.5 * k : 0.8 + 3.7 * k,
    kitFill: night || dusk ? 0 : 0.55 * k,
  };
}
