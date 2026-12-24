// @section player
      function canOccupy(px, py) {
  const r = PLAYER_RADIUS - 1;
  const pts = [[px - r, py - r], [px + r, py - r], [px - r, py + r], [px + r, py + r]];
  for (let i = 0; i < pts.length; i++) {
    if (isSolidAt(Math.floor(pts[i][0] / TILE_SIZE), Math.floor(pts[i][1] / TILE_SIZE))) return false;
  }
  return true;
}

      // ----- CHUNK STREAMING -----
// @section chunk-tiles
      function isSolidAt(tx, ty) {
        const t = getTileTypeAt(tx, ty);
        return t === 1 || t === 3 || t === 4 || t === 5 || t === 6;
      }
