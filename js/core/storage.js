  const KEY='sahra_npc_life_v4', PAYROLL='sahra_npc_life_v3', PREV='sahra_npc_life_v2', LEGACY='sahra_npc_life_v1';
  const MAX_SAVE=12000;

  function readSave(key){return lifeStorage?lifeStorage.read(key):localStorage.getItem(key);}
  function writeSave(key,text){if(lifeStorage)lifeStorage.write(text);else localStorage.setItem(key,text);}

  function validateV1Row(row, int) {
    // v1 stored rows: [needs(6), coins, pos, resources(2), explored, met(5), helped(4), events(<=8)]
    if (!Array.isArray(row)) return null;
    const need = Array.isArray(row[0]) && row[0].length === 6 && row[0].every(v => int(v, 0, 100))
      ? row[0].map(v => v / 100) : null;
    if (!need) return null;
    const coins = int(row[1], 0, 999) ? row[1] : 0;
    const pos = Array.isArray(row[2]) && row[2].length === 2 && Number.isInteger(row[2][0]) && Number.isInteger(row[2][1]) ? row[2] : null;
    const resources = Array.isArray(row[3]) && row[3].length === 2 && row[3].every(v => int(v, 0, 3)) ? row[3] : [0, 0];
    const explored = int(row[4], 0, 63) ? row[4] : 0;
    const met = Array.isArray(row[5]) && row[5].length === 5 && row[5].every(v => int(v, 0, 15)) ? row[5] : [0, 0, 0, 0, 0];
    const helped = Array.isArray(row[6]) && row[6].length === 4 && row[6].every(v => int(v, 0, 15)) ? row[6] : [0, 0, 0, 0];
    const events = Array.isArray(row[7]) ? row[7].slice(-8).filter(e => Array.isArray(e) && e.length === 2 && int(e[0], 0, 12) && int(e[1], 0, 6)) : [];
    return { need, coins, pos, resources, explored, met, helped, events };
  }

  function parseStored(raw, isKey, int, MAX_ROWS) {
    if (typeof raw !== 'string' || raw.length > MAX_SAVE) return null;
    let parsed;
    try { parsed = JSON.parse(raw); } catch (_) { return null; }
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.v === 1 && Array.isArray(parsed.a) && parsed.a.length === 4) {
      const out = [];
      for (let i = 0; i < 4; i++) {
        const row = validateV1Row(parsed.a[i], int);
        if (!row) return null;
        out.push(row);
      }
      return { v: 1, rows: out };
    }
    if([2,3,4].includes(parsed.v)&&Array.isArray(parsed.a)&&parsed.a.length<=MAX_ROWS){
      const rows=[];
      for(const item of parsed.a){
        if(!Array.isArray(item)||!isKey(item[0]))continue;
        const [stable,d]=item;
        const row=validateV1Row(d, int);if(!row)continue;
        if(stable==='a:musa'||stable.startsWith('p:'))row.coins=0;
        if(parsed.places!==1)row.resources=[0,0];
        const rations=Array.isArray(d[8])&&d[8].length===2?d[8].slice(0,2).map(v=>int(v,0,2)?v:0):[0,0];
        const contacts=Array.isArray(d[9])?d[9].slice(-6).filter(isKey):[];
        const cycles=int(d[10],0,10000)?d[10]:0;
        rows.push({stable,row,rations,contacts,cycles});
      }
      return rows.length||parsed.a.length===0?{v:parsed.v,rows,jobs:parsed.jobs,eco:parsed.eco,cash:parsed.cash,rel:parsed.rel,wall:parsed.wall}:null;
    }

    return null;
  }
