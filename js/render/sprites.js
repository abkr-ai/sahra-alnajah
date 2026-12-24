// @section actor-cues
function npcDrawCue(cue,x,y){
  if(cue!=='water'&&cue!=='food'&&cue!=='sleep'&&cue!=='help')return;
  ctx.save();ctx.translate(x,y);ctx.fillStyle='#32291e';ctx.strokeStyle='#fff4d1';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.beginPath();
  if(cue==='water'){
    ctx.fillStyle='#8edcff';ctx.moveTo(0,-4);ctx.quadraticCurveTo(5,1,3,3);ctx.quadraticCurveTo(0,6,-3,3);ctx.quadraticCurveTo(-5,1,0,-4);ctx.fill();
  }else if(cue==='food'){
    ctx.fillStyle='#ffc878';ctx.ellipse(0,0,4,2.5,-.25,0,Math.PI*2);ctx.fill();
  }else if(cue==='sleep'){
    ctx.fillStyle='#e5d3ff';ctx.arc(0,0,3.7,Math.PI*.08,Math.PI*1.5);ctx.quadraticCurveTo(-.2,1,3.6,1);ctx.fill();
  }else{
    ctx.strokeStyle='#ffe8a0';ctx.moveTo(-3,0);ctx.lineTo(3,0);ctx.moveTo(0,-3);ctx.lineTo(0,3);ctx.stroke();
  }
  ctx.restore();
}
function npcDraw(){
  if(viewWidth<1||viewHeight<1)return;
  for(let i=-1;i<npcSlots.length;i++){
    const s=i<0?road:npcSlots[i];if(!s?.active)continue;
    const x=s.px-camera.x,y=s.py-camera.y;
    if(x<-30||x>viewWidth+30||y<-34||y>viewHeight+34)continue;
    drawNpc(s,x,y);
    if(x<28||x>viewWidth-28||y<66||y>viewHeight-(viewWidth<=600?145:70))continue;
    if((s.px-player.x)**2+(s.py-player.y)**2>(2*TILE_SIZE)**2)continue;
    npcDrawCue(NPC_LIFE.icon(s),x+18,y-11);
  }
}
// @section atlas
// Art (CC0 1.0): Shade/Merchant Shade, Puny World and Puny Characters;
// GrumpyDiamond, SandDesertTileSet16x16 (cactus and scrub, palette adapted).
// https://opengameart.org/content/16x16-puny-world-tileset
// https://opengameart.org/content/puny-characters
// https://opengameart.org/content/sanddeserttileset16x16
// https://creativecommons.org/publicdomain/zero/1.0/
const ATLAS = new Image();
ATLAS.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAiAAAAEwCAMAAAC5aTooAAAB4FBMVEUAAAACAgJMS0o2NjV8e3XKsmf1qFM3MwkdHR1MxJTRqnUrxKminpZEMxUAT0N3AAC8ua1dRxcAeWa1AACFpkOzhE3Zf0BFUABMF1FHAQotCTErLC4ALidicQVsamZ4J3uESCqGYRQAtZqqWjOLng/MKsf/LS3Uz8QAMyx8VQDo6OgAU1VCIgDEqFG1eiinpZpe0bba2toCjWjGqQAAfYnMjz0bGxs5QCoASzif6t3Jkjb30Jl+387Fx5RRVjdtVjKnaSGbtEZiTTGPj2ja5c7Yv44Apn8AflMwdjBtRBLam0rwQhk0IwkA0JeBe1icNSfjvISyuoJ+nj+BLyfFn20sZh5dZU+QmXNHOjJ4f0+Zo4zIwbMxcRqTYEgpBQVLTyvLOBv/FRVShEBJIiFka0G3okh2sD+XZyyZoWy000J7ZDSsiWGmrngjHBxcYzqKkl1DW2qggj8AY0dmOTGOdzmRl4KtJSsAWTp/iXXqzmCjeUo3QUAyXz+Jcxz/46oAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADt3yKpAAAAoHRSTlMA//////////////////////////////////////////////////////////////////////82////////////////////////////////////////////////////////////////////////////////////////////////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAehUtjQAAJGFJREFUeNrtXQtjFMeR3p4ZVktuZ3fZPa0eqycb25gDhOOARIwFCBsEB45xDDEYB8dg4zMQcrkkl9zrt19V9+xD0lbVasrDKEl9Fsji297uqu+b7p5ZTU3lJwJmZ2efz87enh3gnwUcOzTOnj1/+Tjin0h4+vL5s4PXnz/ONgjs+fNnoUElTW8hNgG30rRSOXVqC/Cf+PPWqVOVIXZ3dytHAPuzs5/fr4//xxCd/98HDx5Uxr4eVF69ejrEq1fD99ncBoze1udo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';
const ATLAS_CELL = 16;
const ATLAS_COLS = 34;

function atlasReady() { return ATLAS.complete && ATLAS.naturalWidth > 0; }

function drawAtlasCell(index, sx, sy, w, h) {
  if (!atlasReady() || index < 0 || index >= ATLAS_COLS) return false;
  ctx.imageSmoothingEnabled = false;
  const ix = Math.round(sx), iy = Math.round(sy);
  const iw = Math.round(w), ih = Math.round(h);
  if (index >= 19 && index <= 23) ctx.drawImage(ATLAS, (index - 19) * 32, 16, 32, 32, ix, iy, iw, ih);
  else ctx.drawImage(ATLAS, index * ATLAS_CELL, 0, ATLAS_CELL, ATLAS_CELL, ix, iy, iw, ih);
  return true;
}

// @section neighbor-water
function isNearWater(tx, ty) {
  return getTileTypeAt(tx - 1, ty) === 1 || getTileTypeAt(tx + 1, ty) === 1 ||
    getTileTypeAt(tx, ty - 1) === 1 || getTileTypeAt(tx, ty + 1) === 1;
}
// @section tile-and-character-art
function drawArtTile(tile, tx, ty, sx, sy) {
  if (!atlasReady()) return false;
  const o = getOasisCell(tx, ty);
  let h = hashTile(tx,ty); h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15;
  const sand = h & 1;
  const sandArt = (h & 12) === 0 ? sand : 27;
  if (tile === 1) {
    drawAtlasCell(sandArt, sx, sy, TILE_SIZE, TILE_SIZE);
    return drawAtlasCell(o < 0 ? 25 : 5 + o, sx, sy, TILE_SIZE, TILE_SIZE);
  }
  if (tile === 2 || tile === 7) return drawAtlasCell(2, sx, sy, TILE_SIZE, TILE_SIZE);
  if (tile === 0) {
    const bank = isOasisBank(tx,ty);
    const v = (h >>> 24) / 256;
    const green = bank || (v < .24 && isNearWater(tx,ty)) || (Math.abs(tx) < 4 && Math.abs(ty) < 4 && v < .5);
    drawAtlasCell(green ? 3 + sand : sandArt, sx, sy, TILE_SIZE, TILE_SIZE);
    if ((bank && oasisPalms.some(p => p[0] === tx && p[1] === ty) && isNearWater(tx,ty)) || (!bank && green && v < .038 && isNearWater(tx,ty))) {
      drawAtlasCell(16, sx + 14, sy + 5, 44, 44);
    } else if (!green && v < .055) {
      drawAtlasCell(v < .027 ? 17 : 24, sx + 7, sy + 4, 29, 29);
    }
    return true;
  }
  if (tile === 3 || tile === 4 || tile === 5) {
    drawAtlasCell(sandArt, sx, sy, TILE_SIZE, TILE_SIZE);
    if (tile === 3) {
      const ii = (h >>> 17) & 7;
      drawAtlasCell(ii < 2 ? 14 + ii : 26 + ii, sx + 2, sy + 2, 60, 60);
    }
    else if (tile === 4) drawAtlasCell(26, sx + 3, sy + 2, 58, 58);
    else drawAtlasCell(18, sx + 7, sy + 6, 50, 50);
    return true;
  }
  return false;
}

function drawCharacterFrame(model, direction, frame, sx, sy) {
  if (!atlasReady()) return false;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ATLAS,(direction*4+frame)*32,48+model*32,32,32,Math.round(sx-32),Math.round(sy-37),64,64);
  return true;
}
const characterArt = {'سالم': 20, 'ليلى': 21, 'موسى': 22};
function drawNpc(n, sx, sy) {
  const isRescuer = n.type === 'rescuer';
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 12, 13, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  let atlasIdx = -1;
  if (characterArt[n.name] !== undefined) atlasIdx = characterArt[n.name];
  else if (n.type === 'rescuer') atlasIdx = 22;
  else if (n.type === 'wanderer' || n.type === 'villager') atlasIdx = 23;

  const model = n.name === 'رنا' ? 6 : n.name === 'عادل' ? 7 : n.named ? atlasIdx - 19 : 4 + ((n.id || 0) & 3);
  if (atlasIdx >= 0 && drawCharacterFrame(model, n.animDir || 0, n.animFrame || 0, sx,sy)) {
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2.5;
    ctx.strokeText(n.name, sx, sy - 31);
    ctx.fillText(n.name, sx, sy - 31);
    ctx.restore();
    return;
  }

  ctx.fillStyle = isRescuer ? '#e53935' : '#8d6e63';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (isRescuer) {
    ctx.fillStyle = '#fff59d';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 8);
    ctx.lineTo(sx + 7, sy + 4);
    ctx.lineTo(sx - 7, sy + 4);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffe0b2';
    ctx.beginPath();
    ctx.arc(sx, sy - 1, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2.5;
  ctx.strokeText(n.name, sx, sy - 23);
  ctx.fillText(n.name, sx, sy - 23);
  ctx.restore();
}

function drawArtPlayer(px, py) {
  if (drawCharacterFrame(0, player.animDir || 0, player.animFrame || 0, px,py)) return true;
  ctx.fillStyle = '#1e88e5';
  ctx.beginPath();
  ctx.arc(px, py, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(px - 4, py - 4, 3.5, 0, Math.PI * 2);
  ctx.arc(px + 4, py - 4, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(px - 4, py - 4.5, 1.8, 0, Math.PI * 2);
  ctx.arc(px + 4, py - 4.5, 1.8, 0, Math.PI * 2);
  ctx.fill();
  return true;
}


// @section sand
      function drawSandBase(sx, sy) {
  ctx.fillStyle = '#d2b48c';
  ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
  ctx.fillStyle = 'rgba(180, 150, 100, 0.25)';
  ctx.fillRect(sx + 8, sy + 8, TILE_SIZE - 16, TILE_SIZE - 16);
}
