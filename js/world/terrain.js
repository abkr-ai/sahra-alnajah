// @section oasis
const OASIS_MIN_X = -7, OASIS_MAX_X = -5;
const OASIS_MIN_Y = -4, OASIS_MAX_Y = -2;

function getOasisCell(tx, ty) {
  if (tx < OASIS_MIN_X || tx > OASIS_MAX_X || ty < OASIS_MIN_Y || ty > OASIS_MAX_Y) return -1;
  return (ty - OASIS_MIN_Y) * 3 + (tx - OASIS_MIN_X);
}

const oasisPalms = [[-8,-3],[-6,-5],[-5,-1],[-7,-1],[-4,-3]];
// @section oasis-bank
function isOasisBank(tx, ty) {
  return tx >= OASIS_MIN_X - 1 && tx <= OASIS_MAX_X + 1 &&
    ty >= OASIS_MIN_Y - 1 && ty <= OASIS_MAX_Y + 1;
}
// @section tiles
      function getTileType(tx,ty){
        const facility=VILLAGE_FACILITIES.at(tx,ty);
        return facility?.solid?3:getBaseTileType(tx,ty);
      }
      function getBaseTileType(tx, ty) {
        const distVillage = Math.hypot(tx - VILLAGE_CENTER.x, ty - VILLAGE_CENTER.y);
        const distRescue = Math.hypot(tx - RESCUE_POST.x, ty - RESCUE_POST.y);

        if (distVillage < 5) {
          if (Math.abs(tx) <= 1 && Math.abs(ty) <= 5) return 2;
          if (Math.abs(ty) <= 1 && Math.abs(tx) <= 5) return 2;
          if (distVillage > 4) {
            const sector = Math.floor((Math.atan2(ty, tx) + Math.PI) / (Math.PI / 4));
            if (sector % 2 === 0) return 3;
          }
          if (distVillage < 1.5) return 7;
          if (Math.abs(tx) === 2 && Math.abs(ty) === 2) return 4;
          return 0;
        }

        if (distRescue < 3) {
          if (distRescue < 1) return 6;
          if (Math.abs(tx - RESCUE_POST.x) <= 1 && Math.abs(ty - RESCUE_POST.y) <= 1) return 2;
          if (distRescue > 2.2) return 3;
          return 0;
        }

        if (ty === VILLAGE_CENTER.y && tx >= VILLAGE_CENTER.x && tx <= RESCUE_POST.x) return 2;
        if (tx === RESCUE_POST.x && ty <= VILLAGE_CENTER.y && ty >= RESCUE_POST.y) return 2;

        if (getOasisCell(tx, ty) >= 0) return 1;

        const r = mulberry32(hashTile(tx, ty));
        const v = r();
        if (v < 0.035) return 1;
        if (v < 0.07) return 5;
        if (v < 0.078) return 4;
        if (v < 0.086) return 3;
        return 0;
      }

// @section base-collision
      function isSolid(tx, ty) {
        const t = getTileType(tx, ty);
        return t === 1 || t === 3 || t === 4 || t === 5 || t === 6;
      }
