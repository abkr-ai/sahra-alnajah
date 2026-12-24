      function mulberry32(a) {
        return function() {
          a |= 0; a = (a + 0x6D2B79F5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      function hashTile(tx, ty) {
        return (SEED ^ Math.imul(tx, 374761393) ^ Math.imul(ty, 668265263)) >>> 0;
      }

      // 0: sand, 1: water, 2: road, 3: wall, 4: car, 5: rock, 6: rescue, 7: village center
