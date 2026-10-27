// Brand geometry only: a particle is a fragment of a cover glyph or closed orbit,
// never a person, observation, simulation tick, or measure of information volume.
export const ENTRANCE_DURATION = 2600;
export const clamp01 = value => Math.max(0, Math.min(1, value));

export function assemblyPoint(target, index, progress, width, height) {
  const phase = (index * 2.3999632297) % (Math.PI * 2);
  const delay = (index % 11) * .009;
  const local = clamp01((progress - delay) / .82);
  const t = 1 - Math.pow(1 - local, 3);
  const startX = width * .66 + (target.x - width / 2) * .26 + Math.cos(phase) * width * .11;
  const startY = height * .46 + (target.y - height / 2) * .5 + Math.sin(phase) * height * .12;
  const controlX = target.x + Math.sin(phase) * width * .11;
  const controlY = target.y - height * .15 - Math.cos(phase) * height * .06;
  const remaining = 1 - t;
  return {
    x: remaining * remaining * startX + 2 * remaining * t * controlX + t * t * target.x,
    y: remaining * remaining * startY + 2 * remaining * t * controlY + t * t * target.y,
    opacity: clamp01(progress / .12) * clamp01((.93 - progress) / .22),
  };
}
