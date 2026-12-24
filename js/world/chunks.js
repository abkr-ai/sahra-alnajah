// @section cache-and-anchors
      const chunks = new Map();
      let chunkRange = null;

      function chunkKey(cx, cy) { return cx + ',' + cy; }

      const anchoredSupplies = [
  { x: 3, y: 1, type: 'water', collected: false },
  { x: -2, y: 3, type: 'food', collected: false },
  { x: 6, y: 0, type: 'water', collected: false },
  { x: -3, y: -3, type: 'food', collected: false },
  { x: 12, y: -6, type: 'food', collected: false },
  { x: 12, y: -14, type: 'water', collected: false }
];
      const anchoredNpcs = [
  { x: 2, y: -2, type: 'villager', name: 'سالم', stableKey: 'a:salem', msg: 'الطريق شمالاً يقود لنقطة الإنقاذ.' },
  { x: -2, y: 2, type: 'villager', name: 'ليلى', stableKey: 'a:layla', msg: 'الواحة غرب القرية. اجمع الماء والطعام قبل المسير.' },
  { x: -1, y: -1, type: 'villager', name: 'رنا', stableKey: 'a:rana', msg: 'أرتب المؤن لأهل القرية.' },
  { x: 1, y: 1, type: 'villager', name: 'عادل', stableKey: 'a:adel', msg: 'أتفقد الطريق قبل أن يغادر المسافرون.' },
  { x: RESCUE_POST.x + 1, y: RESCUE_POST.y + 1, type: 'rescuer', name: 'موسى', stableKey: 'a:musa', msg: 'أهلاً بك، نقطة الإنقاذ مؤمّنة.' }
];
      function chunkOfTile(tx, ty) {
  return { cx: Math.floor(tx / CHUNK_SIZE), cy: Math.floor(ty / CHUNK_SIZE) };
}
      function isWalkableTile(tx, ty) {
  return !isSolid(tx, ty) && getTileType(tx, ty) !== 6 && getTileType(tx, ty) !== 7;
}
      function nearestWalkable(tx, ty) {
  if (isWalkableTile(tx, ty)) return { x: tx, y: ty };
  for (let r = 1; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (isWalkableTile(tx + dx, ty + dy)) return { x: tx + dx, y: ty + dy };
      }
    }
  }
  return { x: tx, y: ty };
}
// @section generation-and-lookup
      function createChunk(cx, cy) {
  const tiles = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
  const supplies = [];
  const npcs = [];
  const entities = [];

  for (let ly = 0; ly < CHUNK_SIZE; ly++) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const tx = cx * CHUNK_SIZE + lx;
      const ty = cy * CHUNK_SIZE + ly;
      tiles[ly * CHUNK_SIZE + lx] = getTileType(tx, ty);
    }
  }

  const occupy = new Set();

  // Anchored supplies: shared references so collected state persists across eviction
  for (let i = 0; i < anchoredSupplies.length; i++) {
    const s = anchoredSupplies[i];
    const c = chunkOfTile(s.x, s.y);
    if (c.cx === cx && c.cy === cy) {
      if(!isWalkableTile(s.x,s.y))continue;
      supplies.push(s);
      occupy.add(s.x+','+s.y);
    }
  }

  // Anchored NPCs
  for (let i = 0; i < anchoredNpcs.length; i++) {
    const n = anchoredNpcs[i];
    const c = chunkOfTile(n.x, n.y);
    if (c.cx === cx && c.cy === cy) {
      const p = nearestWalkable(n.x, n.y);
      entities.push({ ...n, x: p.x, y: p.y });
      occupy.add(p.x + ',' + p.y);
    }
  }

  // Procedural supplies (reset when chunk unloads; explicit bounded behavior)
  const r = mulberry32(hashTile(cx * 7919 + 13, cy * 104729 + 31));
  const supplyCount = r() < 0.55 ? 1 : 0;
  for (let i = 0; i < supplyCount; i++) {
    const lx = Math.floor(r() * CHUNK_SIZE);
    const ly = Math.floor(r() * CHUNK_SIZE);
    const type = r() < 0.5 ? 'water' : 'food';
    const tx = cx * CHUNK_SIZE + lx;
    const ty = cy * CHUNK_SIZE + ly;
    const p=nearestWalkable(tx,ty);
    const key=p.x+','+p.y;
    if(occupy.has(key)||VILLAGE_FACILITIES.reserved(tx,ty)||VILLAGE_FACILITIES.reserved(p.x,p.y))continue;
    if (chunkOfTile(p.x, p.y).cx !== cx || chunkOfTile(p.x, p.y).cy !== cy) continue;
    occupy.add(key);
    supplies.push({ x: p.x, y: p.y, type: type, collected: false });
  }

  // Procedural NPCs
  const nr = mulberry32(hashTile(cx * 15485863 + 7, cy * 32452843 + 11));
  if (nr() < 0.22 && !(cx === 0 && cy === 0)) {
    const lx = Math.floor(nr() * CHUNK_SIZE);
    const ly = Math.floor(nr() * CHUNK_SIZE);
    const tx = cx * CHUNK_SIZE + lx;
    const ty = cy * CHUNK_SIZE + ly;
    const p = nearestWalkable(tx, ty);
    const key = p.x + ',' + p.y;
    if(!occupy.has(key)&&!VILLAGE_FACILITIES.reserved(tx,ty)&&!VILLAGE_FACILITIES.reserved(p.x,p.y)&&chunkOfTile(p.x,p.y).cx===cx&&chunkOfTile(p.x,p.y).cy===cy){
      occupy.add(key);
      npcs.push({ x: p.x, y: p.y, type: 'wanderer', stableKey: 'p:'+cx+','+cy, name: 'مسافر', msg: 'الطريق شمالاً لنقطة الإنقاذ.' });
    }
  }

  return { cx, cy, tiles, supplies, npcs, entities };
}

      function getChunk(cx, cy) {
        const key = chunkKey(cx, cy);
        let ch = chunks.get(key);
        if (!ch) {
          ch = createChunk(cx, cy);
          chunks.set(key, ch);
        }
        return ch;
      }

      function getTileTypeAt(tx, ty) {
        const cx = Math.floor(tx / CHUNK_SIZE);
        const cy = Math.floor(ty / CHUNK_SIZE);
        const ch = chunks.get(chunkKey(cx, cy));
        if (ch) {
          const lx = tx - cx * CHUNK_SIZE;
          const ly = ty - cy * CHUNK_SIZE;
          return ch.tiles[ly * CHUNK_SIZE + lx];
        }
        return getTileType(tx, ty);
      }

// @section stream
      function syncChunks(camX, camY) {
        const startTx = Math.floor(camX / TILE_SIZE) - MARGIN * CHUNK_SIZE;
        const startTy = Math.floor(camY / TILE_SIZE) - MARGIN * CHUNK_SIZE;
        const endTx = Math.floor((camX + viewWidth) / TILE_SIZE) + MARGIN * CHUNK_SIZE;
        const endTy = Math.floor((camY + viewHeight) / TILE_SIZE) + MARGIN * CHUNK_SIZE;

        const minCx = Math.floor(startTx / CHUNK_SIZE);
        const minCy = Math.floor(startTy / CHUNK_SIZE);
        const maxCx = Math.floor(endTx / CHUNK_SIZE);
        const maxCy = Math.floor(endTy / CHUNK_SIZE);

        const rangeKey = minCx + ',' + minCy + ',' + maxCx + ',' + maxCy;
        if (chunkRange === rangeKey) return;
        chunkRange = rangeKey;

        const keep = new Set();
        for (let cy = minCy; cy <= maxCy; cy++) {
          for (let cx = minCx; cx <= maxCx; cx++) {
            const key = chunkKey(cx, cy);
            keep.add(key);
            getChunk(cx, cy);
          }
        }

        for (const key of chunks.keys()) {
          if (!keep.has(key)) chunks.delete(key);
        }
      }

// @section reset-supplies
      function resetAnchoredSupplies() {
  for (let i = 0; i < anchoredSupplies.length; i++) {
    anchoredSupplies[i].collected = false;
  }
}
