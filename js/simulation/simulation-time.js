const VILLAGE_TIME = (() => {
  const QUANTUM = 4;
  const CAP = 120;
  const GRACE_MS = 45000;
  const RATIO = 6;
  const MAX_TICKS = 30;
  const MAX_ACTORS = 4;

  function num(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function tier(x, y, left, top, width, height, tileSize) {
    if (!num(x) || !num(y) || !num(left) || !num(top) || !num(width) || !num(height) || !num(tileSize)) return 2;
    if (width <= 0 || height <= 0 || tileSize <= 0) return 2;
    if (Math.abs(x) > 1e9 || Math.abs(y) > 1e9) return 2;
    const marginFull = 2 * tileSize;
    const marginCoarse = 9 * tileSize;
    const dx = x < left ? left - x : (x > left + width ? x - (left + width) : 0);
    const dy = y < top ? top - y : (y > top + height ? y - (top + height) : 0);
    const d = Math.max(dx, dy);
    if (d <= marginFull) return 0;
    if (d <= marginCoarse) return 1;
    return 2;
  }

  function elapsed(savedMs, nowMs) {
    if (!Number.isSafeInteger(savedMs) || !Number.isSafeInteger(nowMs)) return 0;
    if (savedMs <= 0 || nowMs <= 0) return 0;
    if (nowMs <= savedMs) return 0;
    const wall = nowMs - savedMs;
    if (wall <= GRACE_MS) return 0;
    const excess = wall - GRACE_MS;
    const sim = Math.floor(excess / (RATIO * 1000));
    const quantized = Math.floor(sim / QUANTUM) * QUANTUM;
    return Math.max(0, Math.min(CAP, quantized));
  }

  function run(seconds, actors, step) {
    if (!num(seconds) || seconds <= 0) return 0;
    if (!Array.isArray(actors) || typeof step !== 'function') return 0;
    const sim = Math.min(CAP, Math.floor(seconds / QUANTUM) * QUANTUM);
    const ticks = Math.min(MAX_TICKS, Math.floor(sim / QUANTUM));
    if (ticks <= 0) return 0;
    const pool = actors.length > MAX_ACTORS ? actors.slice(0, MAX_ACTORS) : actors.slice();
    if (pool.length === 0) return 0;
    let ran = 0;
    for (let i = 0; i < ticks; i++) {
      const t = (i + 1) * QUANTUM;
      const start = i % pool.length;
      for (let j = 0; j < pool.length; j++) {
        const actor = pool[(start + j) % pool.length];
        if (actor === undefined || actor === null) continue;
        step(actor, QUANTUM, t);
      }
      ran++;
    }
    return ran;
  }

  return { QUANTUM, CAP, tier, elapsed, run };
})();
