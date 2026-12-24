const VILLAGE_REL = (() => {
  const ID_RE = /^(?:a:(?:salem|layla|rana|adel|musa)|p:-?\d{1,8},-?\d{1,8})$/;
  const FIXED = { 'a:salem': 1, 'a:layla': 1, 'a:rana': 1, 'a:adel': 1, 'a:musa': 1 };
  const KIND_GAIN = { visit: 1, help: 3, trade: 2 };
  const KIND_CD = { visit: 16, help: 10, trade: 10 };
  const MAX_OTHER = 32;
  const MAX_SCORE = 12;
  const MAX_FIXED_PAIRS = 10;

  // Map<unorderedKey, { a, b, score, last }> where last is insertion/recency
  // sequence number (only bumped on accepted events).
  const bonds = new Map();
  let seq = 0;

  function isId(x) {
    return typeof x === 'string' && ID_RE.test(x) && x.length <= 24;
  }

  function pairKey(a, b) {
    return a < b ? a + '|' + b : b + '|' + a;
  }

  function fixedPair(a, b) {
    return !!(FIXED[a] && FIXED[b]);
  }

  function lruEvict() {
    // Evict the least-recently-used non-fixed pair until under MAX_OTHER.
    let others = 0;
    for (const rec of bonds.values()) {
      if (!fixedPair(rec.a, rec.b)) others++;
    }
    while (others > MAX_OTHER) {
      let oldestKey = null, oldestSeq = Infinity;
      for (const [k, rec] of bonds) {
        if (fixedPair(rec.a, rec.b)) continue;
        if (rec.last < oldestSeq) { oldestSeq = rec.last; oldestKey = k; }
      }
      if (oldestKey === null) break;
      bonds.delete(oldestKey);
      others--;
    }
  }

  function fixedPairCount() {
    let n = 0;
    for (const rec of bonds.values()) if (fixedPair(rec.a, rec.b)) n++;
    return n;
  }

  function score(a, b) {
    if (!isId(a) || !isId(b) || a === b) return 0;
    const rec = bonds.get(pairKey(a, b));
    if (!rec) return 0;
    return rec.score | 0;
  }

  function bond(a, b, kind, t) {
    if (!isId(a) || !isId(b)) return false;
    if (a === b) return false;
    if(!Object.prototype.hasOwnProperty.call(KIND_GAIN,kind))return false;
    if (!Number.isFinite(t) || t < 0) return false;
    const key = pairKey(a, b);
    let rec=bonds.get(key);
    const last=rec?.lastEvent[kind];
    const cd = KIND_CD[kind];
    if (last !== undefined && t - last < cd) return false;
    if (last !== undefined && t < last) return false;

    const isFixed = fixedPair(a, b);
    if (!rec) {
      if (isFixed && fixedPairCount() >= MAX_FIXED_PAIRS) return false;
      rec = { a: a < b ? a : b, b: a < b ? b : a, score:0,last:0,lastEvent:Object.create(null) };
      bonds.set(key, rec);
    }
    const next = rec.score + KIND_GAIN[kind];
    rec.score = next > MAX_SCORE ? MAX_SCORE : next;
    rec.last = ++seq;
    rec.lastEvent[kind]=t;
    if (!isFixed) lruEvict();
    return true;
  }

  function bonus(a, b, kind) {
    if (!isId(a) || !isId(b) || a === b) return 0;
    if (kind !== 'visit' && kind !== 'help') return 0;
    const s = score(a, b);
    if (s <= 0) return 0;
    // 0..0.22 linear from 0..12
    return Math.min(0.22, s * (0.22 / 12));
  }

  function remembered(a) {
    if (!isId(a)) return [];
    const out = [];
    for (const rec of bonds.values()) {
      if (rec.a === a) out.push({ id: rec.b, score: rec.score });
      else if (rec.b === a) out.push({ id: rec.a, score: rec.score });
    }
    out.sort((x, y) => y.score - x.score);
    return out.slice(0, 8).map(e => e.id);
  }

  const kinds=['visit','help','trade'];
  function snapshot(t=0){
    return Array.from(bonds.values()).sort((a,b)=>a.last-b.last).map(r=>[r.a,r.b,r.score,...kinds.map(k=>{
      const last=r.lastEvent[k];return last===undefined?0:Math.ceil(Math.max(0,Math.min(KIND_CD[k],KIND_CD[k]-(t-last))));
    })]);
  }

  function restore(rows,t=0) {
    if(!Array.isArray(rows)||rows.length>MAX_OTHER+MAX_FIXED_PAIRS||!Number.isFinite(t)||t<0)return false;
    const seen = new Set();
    const next = new Map();
    let fixedCount = 0, otherCount = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!Array.isArray(r) || r.length !== 6) return false;
      const a = r[0], b = r[1], s = r[2];
      if (!isId(a) || !isId(b) || a === b) return false;
      if (!Number.isInteger(s) || s < 0 || s > MAX_SCORE) return false;
      const key = pairKey(a, b);
      if (seen.has(key)) return false;
      seen.add(key);
      if (fixedPair(a, b)) { fixedCount++; if (fixedCount > MAX_FIXED_PAIRS) return false; }
      else { otherCount++; if (otherCount > MAX_OTHER) return false; }
      const lastEvent=Object.create(null);
      for(let j=0;j<kinds.length;j++){
        const k=kinds[j],remaining=r[3+j];
        if(!Number.isInteger(remaining)||remaining<0||remaining>KIND_CD[k])return false;
        if(remaining)lastEvent[k]=t+remaining-KIND_CD[k];
      }
      next.set(key,{a:a<b?a:b,b:a<b?b:a,score:s,last:i+1,lastEvent});
    }
    // Commit atomically after full validation.
    bonds.clear();
    seq=next.size;
    for (const [k, v] of next) bonds.set(k, v);
    return true;
  }

  return {score,bond,bonus,remembered,snapshot,restore};
})();
