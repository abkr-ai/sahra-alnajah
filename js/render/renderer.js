      function drawWaterSupply(sx, sy) {
        ctx.save();
        ctx.fillStyle = '#29b6f6';
        ctx.strokeStyle = '#01579b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 14);
        ctx.quadraticCurveTo(sx + 12, sy + 2, sx, sy + 13);
        ctx.quadraticCurveTo(sx - 12, sy + 2, sx, sy - 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      function drawFoodSupply(sx, sy) {
        ctx.save();
        ctx.fillStyle = '#ffb74d';
        ctx.strokeStyle = '#6d4c41';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 1, 14, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffe0b2';
        ctx.beginPath();
        ctx.moveTo(sx - 7, sy);
        ctx.lineTo(sx + 7, sy);
        ctx.stroke();
        ctx.restore();
      }

      function drawRescueMarker(sx, sy) {
        ctx.save();
        ctx.fillStyle = '#2e7d32';
        ctx.fillRect(sx - TILE_SIZE / 2, sy - TILE_SIZE / 2, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = '#e8f5e9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sx - 14, sy + 16);
        ctx.lineTo(sx, sy - 14);
        ctx.lineTo(sx + 14, sy + 16);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('إنقاذ', sx, sy + 23);
        ctx.restore();
      }

      function render() {
  ctx.clearRect(0, 0, viewWidth, viewHeight);

  const startTx = Math.floor(camera.x / TILE_SIZE) - 1;
  const startTy = Math.floor(camera.y / TILE_SIZE) - 1;
  const endTx = startTx + Math.ceil(viewWidth / TILE_SIZE) + 2;
  const endTy = startTy + Math.ceil(viewHeight / TILE_SIZE) + 2;

  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const sx = tx * TILE_SIZE - camera.x;
      const sy = ty * TILE_SIZE - camera.y;
      const tile = getTileTypeAt(tx, ty);
      if(drawFacility(tx,ty,sx,sy)||drawArtTile(tile,tx,ty,sx,sy))continue;
      if (tile === 0) {
        drawSandBase(sx, sy);
      } else if (tile === 1) {
        ctx.fillStyle = '#4fa3d1';
        ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
      } else if (tile === 2) {
        ctx.fillStyle = '#8b7355';
        ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
      } else if (tile === 3) {
        ctx.fillStyle = '#8b4513';
        ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
      } else if (tile === 4) {
        drawSandBase(sx, sy);
        ctx.fillStyle = '#c0c0c0';
        ctx.fillRect(sx + 4, sy + 8, TILE_SIZE - 8, TILE_SIZE - 16);
      } else if (tile === 5) {
        drawSandBase(sx, sy);
        ctx.fillStyle = '#8b8682';
        ctx.beginPath();
        ctx.arc(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2, TILE_SIZE / 2 - 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile === 6) {
        drawSandBase(sx, sy);
        drawRescueMarker(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2);
      } else {
        ctx.fillStyle = '#e6b800';
        ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  const visMinTx = startTx, visMaxTx = endTx;
  const visMinTy = startTy, visMaxTy = endTy;

  for (const ch of chunks.values()) {
    const chMinTx = ch.cx * CHUNK_SIZE;
    const chMinTy = ch.cy * CHUNK_SIZE;
    const chMaxTx = chMinTx + CHUNK_SIZE - 1;
    const chMaxTy = chMinTy + CHUNK_SIZE - 1;
    if (chMaxTx < visMinTx || chMinTx > visMaxTx || chMaxTy < visMinTy || chMinTy > visMaxTy) continue;

    for (let i = 0; i < ch.supplies.length; i++) {
      const s = ch.supplies[i];
      if (s.collected) continue;
      if (s.x < visMinTx || s.x > visMaxTx || s.y < visMinTy || s.y > visMaxTy) continue;
      const sx = (s.x + 0.5) * TILE_SIZE - camera.x;
      const sy = (s.y + 0.5) * TILE_SIZE - camera.y;
      if (s.type === 'water') drawWaterSupply(sx, sy);
      else drawFoodSupply(sx, sy);
    }

  }

  npcDraw();

  const px = player.x - camera.x;
  const py = player.y - camera.y;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(px, py + 12, 14, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,235,166,.7)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(px, py + 12, 13, 5, 0, 0, Math.PI * 2); ctx.stroke();
  drawArtPlayer(px, py);
}
