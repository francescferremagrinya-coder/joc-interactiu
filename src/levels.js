// Sistema de nivells d'EXPLORA.
// Llindars d'XP acumulada per assolir cada nivell.
export const LEVELS = [
  { name: 'Explorador', min: 0, icon: '🧭' },
  { name: 'Aventurer', min: 500, icon: '🥾' },
  { name: 'Expert', min: 1500, icon: '🗺️' },
  { name: 'Mestre Explorador', min: 3000, icon: '🏆' },
];

export function levelForXp(xp) {
  let current = LEVELS[0];
  for (const l of LEVELS) {
    if (xp >= l.min) current = l;
  }
  return current;
}

// Retorna informació rica del nivell: actual, següent i progrés cap al següent.
export function levelInfo(xp) {
  const idx = LEVELS.reduce((acc, l, i) => (xp >= l.min ? i : acc), 0);
  const current = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const floor = current.min;
  const ceil = next ? next.min : current.min;
  const span = ceil - floor;
  const progress = next ? Math.min(1, (xp - floor) / span) : 1;
  return {
    level: current.name,
    icon: current.icon,
    index: idx,
    xp,
    next: next ? next.name : null,
    xpToNext: next ? Math.max(0, next.min - xp) : 0,
    progress, // 0..1 cap al següent nivell
  };
}

// Recompenses d'XP estàndard
export const XP = {
  scan: 50,
  mission: 250,
  worldComplete: 500,
};
