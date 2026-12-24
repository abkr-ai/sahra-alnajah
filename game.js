    (function(lifeStorage) {
      const TILE_SIZE = 64;
      const CHUNK_SIZE = 8;
      const PLAYER_SPEED = 240;
      const PLAYER_RADIUS = 13;
      const SEED = 12345;
      const VILLAGE_CENTER = { x: 0, y: 0 };
      const RESCUE_POST = { x: 12, y: -18 };
      const MARGIN = 1;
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
// Stage 2: fixed village facilities. Footprints are separate from walkable entrances.
const VILLAGE_FACILITIES=(()=>{
  const SPECS = [
    { id: 'home-salem', name: 'بيت سالم', kind: 'home', footprint: [[2,-3]], door: [1,-3], solid: true, roles: ['salem'], stock: {food:6,water:6} },
    { id: 'home-layla', name: 'بيت ليلى', kind: 'home', footprint: [[-3,2]], door: [-3,1], solid: true, roles: ['layla'], stock: {food:6,water:6} },
    { id: 'home-rana', name: 'بيت رنا', kind: 'home', footprint: [[-2,-3]], door: [-1,-3], solid: true, roles: ['rana'], stock: {food:6,water:6} },
    { id: 'home-adel', name: 'بيت عادل', kind: 'home', footprint: [[2,3]], door: [1,3], solid: true, roles: ['adel'], stock: {food:6,water:6} },
    { id: 'market', name: 'السوق', kind: 'market', footprint: [[3,-2]], door: [3,-1], solid: true, roles: ['rana','adel'], stock: {food:12,water:12} },
    { id: 'well', name: 'البئر', kind: 'well', footprint: [[-3,-2]], door: [-3,-1], solid: true, roles: ['salem'], stock: {water:20} },
    { id: 'farm', name: 'المزرعة', kind: 'farm', footprint: [[-3,3],[-4,3]], door: [-4,2], solid: false, roles: ['layla'], stock: {food:8} },
    { id: 'store', name: 'المخزن', kind: 'store', footprint: [[-2,-4]], door: [-1,-4], solid: true, roles: ['rana'], stock: {food:16,water:16,tools:8} },
    { id: 'workshop', name: 'الورشة', kind: 'workshop', footprint: [[4,-2]], door: [4,-1], solid: true, roles: ['salem'], stock: {tools:6} },
    { id: 'gathering', name: 'الساحة', kind: 'gathering', footprint: [[3,3]], door: [3,2], solid: false, roles: ['adel'], stock: {} },
    { id: 'oasis-bank', name: 'ضفة الواحة', kind: 'oasis', footprint: [], door: [-5,-1], solid: false, roles: [], stock: {}, sourceOnly: true }
  ];


  const idMap=Object.create(null),ground=new Map(),entries=new Map();
  const jobs=Object.freeze({'a:salem':'workshop','a:layla':'farm','a:rana':'store','a:adel':'market'});
  const points=SPECS.flatMap(f=>[...f.footprint,f.door]);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),stride=y1-y0+1;
  const limited=(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
  const key=(x,y)=>(x-x0)*stride+y-y0;
  const descriptions={home:'منزل',market:'مكان البيع والشراء',well:'مصدر ماء القرية',farm:'أرض مخصّصة للزراعة',store:'مكان حفظ المؤن',workshop:'مكان العمل والإصلاح',gathering:'مكان الاجتماع والراحة',oasis:'مصدر ماء طبيعي'};
  for(const {stock: limits,...spec} of SPECS){
    const capacity=Object.freeze({...limits});
    const f=Object.freeze({...spec,capacity,door:Object.freeze(spec.door),footprint:Object.freeze(spec.footprint.map(p=>Object.freeze(p))),roles:Object.freeze(spec.roles),purpose:descriptions[spec.kind]});
    idMap[f.id]=f;

    for(const [x,y] of f.footprint)ground.set(key(x,y),f);
    entries.set(key(...f.door),f);
  }
  Object.freeze(idMap);
  function at(x,y){return limited(x,y)?ground.get(key(x,y)):undefined;}
  function entrance(x,y){return limited(x,y)?entries.get(key(x,y)):undefined;}
  function reserved(x,y){return !!(at(x,y)||entrance(x,y));}
  function list(){return Object.values(idMap);}
  function access(id){return idMap[id]?.door||null;}
  function job(key){return jobs[key]||null;}
  return {at,entrance,reserved,list,access,job};
})();
  function drawIcon(kind, cx, cy) {
    ctx.save();
    switch (kind) {
      case 'home':
        ctx.fillStyle = '#6d4c41';
        ctx.fillRect(cx - 18, cy - 12, 36, 24);
        ctx.fillStyle = '#3e2723';
        ctx.beginPath();
        ctx.moveTo(cx - 22, cy - 12);
        ctx.lineTo(cx, cy - 26);
        ctx.lineTo(cx + 22, cy - 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe082';
        ctx.fillRect(cx - 6, cy - 4, 12, 14);
        break;
      case 'market':
        ctx.fillStyle = '#ffb74d';
        ctx.fillRect(cx - 20, cy - 10, 40, 20);
        ctx.fillStyle = '#e65100';
        for (let i = 0; i < 4; i++) ctx.fillRect(cx - 20 + i * 10, cy - 12, 6, 4);
        ctx.fillStyle = '#fff8e1';
        ctx.fillRect(cx - 16, cy - 4, 8, 8);
        ctx.fillRect(cx + 6, cy - 4, 8, 8);
        break;
      case 'well':
        ctx.fillStyle = '#8d6e63';
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#29b6f6';
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4e342e';
        ctx.fillRect(cx - 3, cy - 24, 6, 14);
        ctx.fillRect(cx - 12, cy - 24, 24, 4);
        break;
      case 'farm':
        ctx.fillStyle = '#558b2f';
        ctx.fillRect(cx - 24, cy - 14, 48, 28);
        ctx.fillStyle = '#33691e';
        for (let r = 0; r < 3; r++) ctx.fillRect(cx - 22, cy - 10 + r * 9, 44, 3);
        ctx.fillStyle = '#ffca28';
        for (let r = 0; r < 3; r++) ctx.fillRect(cx - 18 + (r % 2) * 6, cy - 8 + r * 9, 4, 4);
        break;
      case 'store':
        ctx.fillStyle = '#795548';
        ctx.fillRect(cx - 18, cy - 14, 36, 28);
        ctx.fillStyle = '#4e342e';
        ctx.fillRect(cx - 18, cy - 14, 36, 5);
        ctx.fillStyle = '#ffcc80';
        ctx.fillRect(cx - 12, cy - 4, 10, 10);
        ctx.fillRect(cx + 2, cy - 4, 10, 10);
        break;
      case 'workshop':
        ctx.fillStyle = '#455a64';
        ctx.fillRect(cx - 20, cy - 12, 40, 24);
        ctx.fillStyle = '#263238';
        ctx.fillRect(cx - 6, cy - 16, 12, 8);
        ctx.fillStyle = '#ff7043';
        ctx.beginPath();
        ctx.arc(cx - 10, cy + 2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cfd8dc';
        ctx.fillRect(cx + 6, cy - 2, 10, 4);
        break;
      case 'gathering':
        ctx.fillStyle = '#bcaaa4';
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8d6e63';
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcc80';
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'oasis':
        ctx.strokeStyle = '#29b6f6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 14, cy + 6);
        ctx.quadraticCurveTo(cx, cy - 8, cx + 14, cy + 6);
        ctx.stroke();
        ctx.fillStyle = '#33691e';
        ctx.fillRect(cx - 2, cy - 18, 4, 18);
        ctx.beginPath();
        ctx.arc(cx - 8, cy - 18, 8, 0, Math.PI * 2);
        ctx.arc(cx + 8, cy - 18, 8, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
    ctx.restore();
  }


  function drawBuilt(f,x,y){
    const px=(xx,yy,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x+xx,y+yy,w,h);};
    px(4,46,56,13,'#ad8959');
    if(f.kind==='market'){
      px(7,46,50,7,'#805431');px(8,27,5,22,'#855a39');px(51,27,5,22,'#855a39');
      px(6,34,52,11,'#a9683f');px(10,38,44,4,'#6c432b');
      px(10,12,44,16,'#ac5436');px(6,17,52,14,'#c57148');
      for(let i=0;i<5;i++)px(7+i*10,18,5,14,'#f2cc89');
      px(16,34,7,4,'#dbad57');px(25,33,6,5,'#9b7f44');px(41,34,7,4,'#dd9952');
    }else{
      const workshop=f.kind==='workshop';
      px(8,23,48,31,'#b98454');px(11,26,42,24,'#ddad72');
      px(5,15,54,13,workshop?'#3f635d':'#7d5039');px(9,14,46,5,workshop?'#739184':'#a46b4a');
      px(22,31,18,23,'#624431');px(26,33,10,21,'#80563a');
      if(workshop){px(44,12,6,10,'#434949');px(41,10,12,4,'#5e635f');px(43,37,11,4,'#404b4b');px(45,41,5,4,'#404b4b');}
      else{px(11,41,12,12,'#9e6341');px(12,43,10,2,'#f0c78a');px(43,40,10,13,'#936040');px(44,43,8,2,'#ebbd7c');}
    }
  }
  function drawFacility(tx,ty,sx,sy){
    const f=VILLAGE_FACILITIES.at(tx,ty),ent=VILLAGE_FACILITIES.entrance(tx,ty);
    if(!f&&!ent)return false;
    if(f){
      if(!drawAtlasCell(f.kind==='farm'?3:27,sx,sy,TILE_SIZE,TILE_SIZE))drawSandBase(sx,sy);
      if(f.kind==='home'){
        const art=f.id==='home-salem'||f.id==='home-adel'?15:14;
        if(drawAtlasCell(art,sx+2,sy+2,TILE_SIZE-4,TILE_SIZE-4))return true;
      }
      if(f.kind==='market'||f.kind==='store'||f.kind==='workshop')drawBuilt(f,Math.round(sx),Math.round(sy));
      else drawIcon(f.kind,sx+TILE_SIZE/2,sy+TILE_SIZE/2);
    }else{
      const base=getBaseTileType(tx,ty);
      if(!drawArtTile(base,tx,ty,sx,sy)){
        if(base===2){ctx.fillStyle='#8b7355';ctx.fillRect(sx,sy,TILE_SIZE,TILE_SIZE);}
        else drawSandBase(sx,sy);
      }
      if(ent.sourceOnly){
        // Keep oasis ground and collision intact under the bank marker.
        ctx.fillStyle='#ccf5fa';ctx.fillRect(sx+43,sy+44,8,3);
        ctx.fillStyle='#2084a7';ctx.fillRect(sx+44,sy+40,6,5);
      }else{
        const side=ent.footprint.find(p=>Math.abs(p[0]-tx)+Math.abs(p[1]-ty)===1);
        if(side){
          const dx=side[0]-tx,dy=side[1]-ty;
          const x=Math.round(sx+32+dx*25),y=Math.round(sy+32+dy*25);
          ctx.fillStyle='#a07548';ctx.fillRect(x-(dx?4:11),y-(dy?3:10),dx?8:22,dy?6:20);
          ctx.fillStyle='#dfba84';ctx.fillRect(x-(dx?2:9),y-(dy?2:8),dx?4:18,dy?4:16);
        }
      }
    }
    return true;
  }
  function inventory(id){const row=VILLAGE_ECO.snapshot().stock?.[id];return row?{...row}:null;}
  let lastId='',lastLook=-Infinity;
  function inspectFacility(){
    const tx=Math.floor(player.x/TILE_SIZE),ty=Math.floor(player.y/TILE_SIZE);
    const f=VILLAGE_FACILITIES.entrance(tx,ty)||VILLAGE_FACILITIES.at(tx,ty);if(!f||(!VILLAGE_FACILITIES.entrance(tx,ty)&&f.solid))return false;
    if(Math.hypot(player.x/TILE_SIZE-tx-.5,player.y/TILE_SIZE-ty-.5)>.46)return false;
    if(lastId!==f.id||npcNow-lastLook>2.5){
      const job=VILLAGE_JOBS.status(f.id);
      const stock=inventory(f.id),num=(k)=>stock?.[k]??0;
      let note=job?(job.closed?'العمل متوقف':job.active?'تجري وردية هنا':job.open?'وردية بأجر '+job.wage:'لا توجد وردية ممولة'):f.purpose;
      if(f.kind==='market')note='طعام '+num('food')+' بسعر '+VILLAGE_ECO.price('food')+' | ماء '+num('water')+' بسعر '+VILLAGE_ECO.price('water')+' | أدوات '+num('tools')+' بسعر '+VILLAGE_ECO.price('tools');
      else if(f.kind==='home'||f.kind==='store'||f.kind==='farm')note='طعام '+num('food')+' | ماء '+num('water');
      else if(f.kind==='well'||f.kind==='oasis')note='ماء '+num('water');
      showBanner(f.name+': '+note,2.4);
      lastId=f.id;lastLook=npcNow;
    }
    return true;
  }
const VILLAGE_ECO = (() => {
  // Fixed facility inventory, physical inputs, and the market till.
  const VERSION = 4;
  const WAGE_CEILING=999, CASH_CAP=4057;
  const owns=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
  const actor=rec=>rec&&/^(a:salem|a:layla|a:rana|a:adel)$/.test(rec.stable);

  // Immutable specs: caps, prices base, starter stock, production recipes.
  const CAPS = {
    'home-salem':  { food: 6,  water: 6 },
    'home-layla':  { food: 6,  water: 6 },
    'home-rana':   { food: 6,  water: 6 },
    'home-adel':   { food: 6,  water: 6 },
    'market':      {food:20,water:20,tools:6},
    'store':       {food:24,water:24,tools:8},
    'farm':        {seed:8,water:12,food:16,tools:3},
    'well':        { water: 30 },
    'oasis-bank':  { water: 24 },
    'workshop':    { material: 10, tools: 6 }
  };

  const BASE_PRICE = {food:3,water:2,tools:4};

  const STARTER = {
    'home-salem':  { food: 4, water: 4 },
    'home-layla':  { food: 4, water: 4 },
    'home-rana':   { food: 4, water: 4 },
    'home-adel':   { food: 4, water: 4 },
    'market':      { food: 6, water: 6 },
    'store':       { food: 8, water: 8 },
    'farm':        { seed: 6, water: 8, food: 0 },
    'well':        { water: 20 },
    'oasis-bank':  { water: 16 },
    'workshop':    { material: 6, tools: 0 }
  };

  // Fixed recipes. Each entry consumes inputs and emits outputs only when
  // inputs exist and output rooms exist.
  const RECIPES = {
    farm: { inputs: { seed: 1, water: 2 }, outputs: { food: 1 } },
    workshop: { inputs: { material: 1 }, outputs: { tools: 1 } }
  };

  // Useful allowed routes for move(source,dest,kind).
  const ROUTES = [
    ['store', 'market', 'food'],
    ['store', 'market', 'water'],['store','market','tools'],
    ['farm', 'store', 'food'],
    ['well', 'store', 'water'],
    ['well', 'farm', 'water'],
    ['workshop', 'store', 'tools']
  ];

  const state = {
    v: VERSION,
    initialized: false,
    locked: false,
    stock: Object.create(null),
    till: 0,
    demand: Object.create(null),cargo:Object.create(null),irrigated:0
  };

  function int(v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; }
  function clampInt(v, lo, hi) { return Math.max(lo, Math.min(hi, v | 0)); }

  function initOnce() {
    if (state.initialized) return;
    state.initialized = true;
    for (const id in CAPS) {
      state.stock[id] = Object.create(null);
      for (const kind in CAPS[id]) {
        state.stock[id][kind] = 0;
      }
    }
    for (const id in STARTER) {
      for (const kind in STARTER[id]) {
        if (state.stock[id] && CAPS[id] && CAPS[id][kind] !== undefined) {
          state.stock[id][kind] = clampInt(STARTER[id][kind], 0, CAPS[id][kind]);
        }
      }
    }
    state.till = 0;
    for (const kind in BASE_PRICE) state.demand[kind] = 0;
  }
  initOnce();

  function stock(id, kind) {
    initOnce();
    if (state.locked) return 0;
    if (!state.stock[id] || state.stock[id][kind] === undefined) return 0;
    return state.stock[id][kind];
  }

  function price(kind) {
    initOnce();
    if (state.locked) return 0;
    if(!owns(BASE_PRICE,kind))return 0;
    const demand = state.demand[kind] || 0;
    const base = BASE_PRICE[kind];
    const amount=stock('market',kind);
    const p=base+(amount<=2?1:amount>=10?-1:0)+Math.min(2,Math.floor(demand/4));
    return clampInt(p,1,6);
  }

  function till() {
    initOnce();
    return state.locked ? 0 : state.till;
  }

  function bumpDemand(kind, n) {
    if (state.demand[kind] === undefined) return;
    state.demand[kind] = clampInt(state.demand[kind] + n, 0, 32);
  }

  function buy(rec, kind) {
    initOnce();
    if (state.locked) return false;
    if(!actor(rec))return false;
    if (!int(rec.coins, 0, WAGE_CEILING)) return false;
    if(!owns(BASE_PRICE,kind))return false;
    const shop = state.stock['market'];
    if (!shop || shop[kind] === undefined || shop[kind] <= 0) return false;
    const p = price(kind);
    if(!p||rec.coins<p||state.till+p>CASH_CAP)return false;
    rec.coins = rec.coins - p;
    state.till+=p;
    shop[kind] = shop[kind] - 1;
    bumpDemand(kind, 1);
    return true;
  }

  function take(source, kind) {
    initOnce();
    if (state.locked) return false;
    const s = state.stock[source];
    if (!s || s[kind] === undefined || s[kind] <= 0) return false;
    s[kind] = s[kind] - 1;
    return true;
  }

  function room(id,kind){
    const reserved=Object.values(state.cargo).filter(c=>c[2]===kind&&(c[0]===id||c[1]===id)).length;
    return CAPS[id][kind]-stock(id,kind)-reserved;
  }
  function input(id,k,n){return id==='farm'&&k==='water'&&stock(id,'tools')>0?1:n;}
  function canProduce(id) {
    initOnce();
    if (state.locked) return false;
    const recipe = RECIPES[id];
    if (!recipe) return false;
    const s = state.stock[id];
    if (!s) return false;
    for (const k in recipe.inputs) {
      if((s[k]||0)<input(id,k,recipe.inputs[k]))return false;
    }
    for (const k in recipe.outputs) {
      const cap = CAPS[id][k];
      if (cap === undefined) return false;
      if(recipe.outputs[k]>room(id,k))return false;
    }
    return true;
  }

  function production(id) {
    initOnce();
    if (state.locked) return false;
    if (!canProduce(id)) return false;
    const recipe = RECIPES[id];
    const s = state.stock[id];
    for(const k in recipe.inputs)s[k]-=input(id,k,recipe.inputs[k]);
    if(id==='farm'&&s.tools>0){s.tools--;state.irrigated++;}
    for (const k in recipe.outputs) s[k] = s[k] + recipe.outputs[k];
    return true;
  }

  function routeAllowed(source, dest, kind) {
    for (let i = 0; i < ROUTES.length; i++) {
      const r = ROUTES[i];
      if (r[0] === source && r[1] === dest && r[2] === kind) return true;
    }
    return false;
  }

  function move(source, dest, kind) {
    initOnce();
    if (state.locked) return false;
    if (!routeAllowed(source, dest, kind)) return false;
    const s = state.stock[source];
    const d = state.stock[dest];
    if (!s || !d || s[kind] === undefined || d[kind] === undefined) return false;
    if (s[kind] <= 0) return false;
    const cap = CAPS[dest][kind];
    if(cap===undefined||room(dest,kind)<1)return false;
    s[kind] = s[kind] - 1;
    d[kind]++;
    if(dest==='market')bumpDemand(kind,-1);
    return true;
  }

  function canMove(from,to,kind){return routeAllowed(from,to,kind)&&stock(from,kind)>0&&room(to,kind)>0;}
  function task(id){
    if(state.locked)return null;
    if(canProduce(id))return ['make',id];
    if(id==='farm'&&stock('farm','seed')&&stock('farm','water')<4&&canMove('well','farm','water'))return ['move','well','farm','water'];
    if(id==='market'){
      if(stock(id,'food')>=3&&stock(id,'water')>=3&&stock(id,'tools')<2&&canMove('store',id,'tools'))return ['move','store',id,'tools'];
      const first=stock('market','food')<=stock('market','water')?'food':'water';
      for(const kind of [first,first==='food'?'water':'food'])if(canMove('store','market',kind))return ['move','store','market',kind];
    }
    if(id==='store'){
      const candidates=[['farm','store','food'],['well','store','water'],['workshop','store','tools']];
      const choice=candidates.filter(c=>canMove(...c)).sort((a,b)=>stock(a[1],a[2])-stock(b[1],b[2]))[0];
      if(choice)return ['move',...choice];
    }
    return null;
  }
  function cargoFor(key){const c=state.cargo[key];return !state.locked&&c?c.slice():null;}
  function jobFor(id,key){
    if(state.locked)return null;
    const c=state.cargo[key];
    if(c)return !paidTool(c)&&c[1]===id&&stock(id,c[2])<CAPS[id][c[2]]?['deliver',...c]:null;
    return task(id);
  }
  function canWork(id){return task(id)!==null||Object.values(state.cargo).some(c=>!paidTool(c)&&c[1]===id&&stock(id,c[2])<CAPS[id][c[2]]);}
  function pickup(rec,id,from,to,kind){
    if(!actor(rec)||state.locked||state.cargo[rec.stable]||id!==to||!canMove(from,to,kind))return false;
    if(!take(from,kind))return false;
    state.cargo[rec.stable]=[from,to,kind];return true;
  }
  function paidTool(c){return c?.[0]==='market'&&c?.[1]==='farm'&&c?.[2]==='tools';}
  function toolOffer(rec){
    return !state.locked&&actor(rec)&&rec.stable==='a:layla'&&!state.cargo[rec.stable]&&rec.coins>=price('tools')+2&&
      stock('market','tools')>0&&stock('farm','seed')>0&&stock('farm','water')<9&&stock('farm','tools')<2&&room('farm','tools')>0;
  }
  function buyTool(rec){
    if(!toolOffer(rec)||!buy(rec,'tools'))return false;
    state.cargo[rec.stable]=['market','farm','tools'];return true;
  }
  function deliverTool(key){
    const c=cargoFor(key);if(!paidTool(c)||stock('farm','tools')>=CAPS.farm.tools)return false;
    state.stock.farm.tools++;delete state.cargo[key];return true;
  }
  function returnCargo(key){
    const c=cargoFor(key);if(!c||paidTool(c)||stock(c[0],c[2])>=CAPS[c[0]][c[2]])return false;
    state.stock[c[0]][c[2]]++;delete state.cargo[key];return true;
  }
  function finishWork(id,key){
    const t=jobFor(id,key);
    if(!t)return false;
    if(t[0]==='make')return production(id);
    if(t[0]!=='deliver')return false;
    const k=t[3];state.stock[id][k]++;delete state.cargo[key];
    if(id==='market')bumpDemand(k,-1);
    return true;
  }

  function disable(){state.locked=true;return false;}

  function wageFromTill(rec, amount) {
    initOnce();
    if (state.locked) return false;
    if(!actor(rec))return false;
    if (!int(amount, 1, 50)) return false;
    if (!int(rec.coins, 0, WAGE_CEILING)) return false;
    if (rec.coins > WAGE_CEILING - amount) return false;
    if (state.till < amount) return false;
    state.till = state.till - amount;
    rec.coins = rec.coins + amount;
    return true;
  }

  function snapshot() {
    if(state.locked)return {v:VERSION,locked:true};
    initOnce();
    const stockRows = {};
    for (const id in CAPS) {
      const row = {};
      for (const kind in CAPS[id]) row[kind] = state.stock[id][kind];
      stockRows[id] = row;
    }
    const demand = {};
    for (const k in BASE_PRICE) demand[k] = state.demand[k];
    return {
      v: VERSION,
      locked: state.locked,
      till: state.till,
      demand: demand,
      stock: stockRows,cargo:Object.fromEntries(Object.entries(state.cargo).map(([k,c])=>[k,c.slice()])),irrigated:state.irrigated
    };
  }

  function restore(data) {
    initOnce();
    if (!data || typeof data !== 'object') return disable();
    if (data.v !== VERSION) return disable();
    if(data.locked!==false) return disable();
    if (!int(data.till, 0, CASH_CAP)) return disable();
    if (!data.stock || typeof data.stock !== 'object') return disable();
    if (!data.demand || typeof data.demand !== 'object') return disable();

    // Atomic: build a candidate first, commit only after full validation.
    const nextStock = {};
    const old=!owns(data,'irrigated');
    const irrigated=old?0:data.irrigated;
    if(!int(irrigated,0,STARTER.farm.seed))return disable();
    for (const id in CAPS) {
      const src = data.stock[id];
      if (!src || typeof src !== 'object') return disable();
      nextStock[id] = {};
      for (const kind in CAPS[id]) {
        const cap = CAPS[id][kind];
        const v=old&&kind==='tools'&&(id==='market'||id==='farm'||id==='store')&&!owns(src,kind)?0:src[kind];
        if (!int(v, 0, cap)) return disable();
        nextStock[id][kind] = v;
      }
      // Reject unknown resource keys in a v4 snapshot.
      for (const kind in src) {
        if (!owns(CAPS[id],kind)) return disable();
      }
    }
    for (const id in data.stock) {
      if (!owns(CAPS,id)) return disable();
    }
    const nextDemand = {};
    for (const k in BASE_PRICE) {
      const v=old&&k==='tools'&&!owns(data.demand,k)?0:data.demand[k];
      if (!int(v, 0, 32)) return disable();
      nextDemand[k] = v;
    }
    for (const k in data.demand) {
      if (!owns(BASE_PRICE,k)) return disable();
    }

    const total=(tree,k)=>Object.values(tree).reduce((a,s)=>a+(s[k]||0),0);
    const c=data.cargo,nextCargo=Object.create(null);
    if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length>4)return disable();
    for(const [key,trip] of Object.entries(c)){
      if(!actor({stable:key})||!Array.isArray(trip)||trip.length!==3||(!routeAllowed(...trip)&&!(key==='a:layla'&&paidTool(trip))))return disable();
      nextCargo[key]=trip.slice();
    }
    for(const [id,kinds] of Object.entries(CAPS))for(const [kind,cap] of Object.entries(kinds)){
      const reserved=Object.values(nextCargo).filter(c=>c[2]===kind&&(c[0]===id||c[1]===id)).length;
      if(nextStock[id][kind]+reserved>cap)return disable();
    }
    const inTransit=k=>Object.values(nextCargo).filter(c=>c[2]===k).length;
    const fields=['seed','water','food','material','tools'];
    const made=STARTER.farm.seed-nextStock.farm.seed, repaired=STARTER.workshop.material-nextStock.workshop.material;
    if(made<0||repaired<0||irrigated>made||irrigated>repaired)return disable();
    const delta={seed:0,water:-2*made+irrigated,food:made,material:0,tools:repaired-irrigated};
    for(const k of fields)if(total(nextStock,k)+inTransit(k)>total(STARTER,k)+delta[k])return disable();

    state.locked = data.locked;
    state.till = data.till;
    state.demand = nextDemand;
    state.stock=nextStock;state.cargo=nextCargo;state.irrigated=irrigated;
    return true;
  }

  return {stock,price,till,buy,take,production,canWork,canMove,move,task,cargoFor,jobFor,pickup,returnCargo,finishWork,paidTool,toolOffer,buyTool,deliverTool,wageFromTill,snapshot,restore,disable};
})();
const VILLAGE_JOBS = (() => {
  const VERSION = 1;
  const MAX_ACTIVE = 4;
  const MIN_SHIFT_SECONDS = 4;
  const WAGE_CAP = 999;

  // Immutable site specs. Wages, budgets and orders are finite.
  const SITES = {
    workshop: { id: 'workshop', kind: 'work', wage: 3, budget: 18, orders: 6 },
    farm:     { id: 'farm',     kind: 'work', wage: 2, budget: 12, orders: 6 },
    store:    { id: 'store',    kind: 'work', wage: 2, budget: 16, orders: 8 },
    market:   { id: 'market',   kind: 'work', wage: 3, budget: 15, orders: 5 }
  };

  const OPTIONS = {
    'a:salem': ['workshop', 'store'],
    'a:layla': ['farm', 'store'],
    'a:rana':  ['store', 'market'],
    'a:adel':  ['market', 'store'],
    'a:musa':  []
  };

  const state = {
    v: VERSION,
    locked:false,
    closed: {},
    sites: {},
    active: Object.create(null),
    initialized: false
  };

  function int(v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; }
  const keys=Object.freeze(Object.keys(SITES));
  const has=(map,key)=>Object.prototype.hasOwnProperty.call(map,key);

  function initOnce() {
    if (state.initialized) return;
    state.initialized = true;
    for (const k in SITES) {
      state.sites[k] = { budget: SITES[k].budget, orders: SITES[k].orders, paid: 0 };
      state.closed[k] = false;
    }
  }
  initOnce();

  function eligible(key) {
    if (typeof key !== 'string') return false;
    if(has(OPTIONS,key)&&OPTIONS[key].length>0)return true;
    return false;
  }

  function options(key){return eligible(key)?OPTIONS[key].slice():[];}
  function indexOf(id){return keys.indexOf(id);}
  function cancelAll(){state.active=Object.create(null);}
  function disable(){state.locked=true;cancelAll();return false;}

  function isSiteOpen(id) {
    if(state.locked||!has(SITES,id))return false;
    if (state.closed[id]) return false;
    const site=state.sites[id],wage=SITES[id].wage;
    return VILLAGE_ECO.canWork(id)&&((site.orders>0&&site.budget>=wage)||VILLAGE_ECO.till()>=wage);
  }

  function canStart(key, id, coins) {
    initOnce();
    if (!eligible(key)) return false;
    if (OPTIONS[key].indexOf(id) < 0) return false;
    if(!isSiteOpen(id)||!VILLAGE_ECO.jobFor(id,key))return false;
    if (!int(coins, 0, WAGE_CAP)) return false;
    if (coins > WAGE_CAP - SITES[id].wage) return false;
    if (Object.keys(state.active).length >= MAX_ACTIVE) return false;
    for (const k in state.active) {
      if (state.active[k].key === key) return false;
      if (state.active[k].id === id) return false;
    }
    return true;
  }

  function accessPoint(id) {
    if (typeof VILLAGE_FACILITIES === 'undefined' || !VILLAGE_FACILITIES) return null;
    try {
      const p = VILLAGE_FACILITIES.access(id);
      if (!p || p.length !== 2) return null;
      return { x: p[0], y: p[1] };
    } catch (_) { return null; }
  }

  function begin(key, id, tx, ty, coins, now) {
    initOnce();
    if(!canStart(key,id,coins)||VILLAGE_ECO.jobFor(id,key)?.[0]==='move')return false;
    const entrance = accessPoint(id);
    if (!entrance) return false;
    if (entrance.x !== tx || entrance.y !== ty) return false;
    if(!Number.isFinite(now)||now<0)return false;
    state.active[key] = {
      key: key, id: id, tx: tx, ty: ty,
      startedAt: now,
      wage: SITES[id].wage
    };
    return true;
  }

  function cancel(key) {
    initOnce();
    if (!state.active[key]) return false;
    delete state.active[key];
    return true;
  }

  function settle(key, tx, ty, rec, now) {
    initOnce();
    const a = state.active[key];
    if (!a) return 'none';
    if(a.tx!==tx||a.ty!==ty||!Number.isFinite(now)||now<a.startedAt||!isSiteOpen(a.id)){
      cancel(key);return 'failed';
    }
    const elapsed=now-a.startedAt;
    if(elapsed<MIN_SHIFT_SECONDS)return 'running';
    const entrance = accessPoint(a.id);
    if (!entrance) { delete state.active[key]; return 'failed'; }
    if (entrance.x !== tx || entrance.y !== ty) { delete state.active[key]; return 'failed'; }
    if (!isSiteOpen(a.id)) { delete state.active[key]; return 'failed'; }
    if(!rec||rec.stable!==key||!int(rec.coins,0,WAGE_CAP)) { delete state.active[key]; return 'failed'; }
    const wage = SITES[a.id].wage;
    if (rec.coins > WAGE_CAP - wage) { delete state.active[key]; return 'failed'; }
    const site = state.sites[a.id];
    const local=site.orders>0&&site.budget>=wage;
    if(!local&&VILLAGE_ECO.till()<wage){cancel(key);return 'failed';}
    delete state.active[key];
    if(!VILLAGE_ECO.finishWork(a.id,key))return 'failed';
    if(local){site.budget-=wage;site.orders--;site.paid+=wage;rec.coins+=wage;}
    else VILLAGE_ECO.wageFromTill(rec,wage);
    return 'done';
  }

  function snapshot() {
    if(state.locked)return {v:VERSION,locked:true};
    initOnce();
    const sites = {};
    for (const k in state.sites) {
      sites[k] = { budget: state.sites[k].budget, orders: state.sites[k].orders, paid: state.sites[k].paid };
    }
    const closed = {};
    for (const k in state.closed) closed[k] = !!state.closed[k];
    return {
      v: VERSION,
      locked:state.locked,
      closed: closed,
      sites: sites
    };
  }

  function restore(data){
    if(!data||data.v!==VERSION||data.locked!==false||!data.sites||!data.closed)return disable();
    if(Object.keys(data.sites).length!==keys.length||Object.keys(data.closed).length!==keys.length)return disable();
    const sites=Object.create(null),closed=Object.create(null);
    for(const k of keys){
      const s=data.sites[k],spec=SITES[k];
      if(!s||!int(s.orders,0,spec.orders)||typeof data.closed[k]!=='boolean')return disable();
      if(s.budget!==s.orders*spec.wage||s.paid!==(spec.orders-s.orders)*spec.wage)return disable();
      sites[k]={budget:s.budget,orders:s.orders,paid:s.paid};closed[k]=data.closed[k];
    }
    state.sites=sites;state.closed=closed;state.locked=data.locked;cancelAll();return !state.locked;
  }

  function status(id) {
    initOnce();
    if(!has(SITES,id))return null;
    const s=SITES[id];
    const site = state.sites[id];
    return {
      id: id,
      open: isSiteOpen(id),
      wage: s.wage,
      cash:state.locked?0:site.budget,
      orders:state.locked?0:site.orders,
      paid:state.locked?0:site.paid,
      active:Object.values(state.active).some(j=>j.id===id),
      closed:state.locked||state.closed[id]
    };
  }

  return {options,canStart,begin,settle,cancel,cancelAll,snapshot,restore,status,disable,indexOf};
})();

// Stage 1: one shared autonomy engine for all roles (villagers, rescuer, generated travelers).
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
const NPC_LIFE = (() => {
  const ACTIVE_CAP=12, FAR_CAP=48;
  const MAX_ROWS=5+FAR_CAP+ACTIVE_CAP;
  const RETRY_MAX=2.4;
  const ICON=Object.freeze({water:"water",food:"food",sleep:"sleep",help:"help"});
  const NEED_STEP = 1;
  const RETRY_MIN = 0.25;
  const H = 0, T = 1, E = 2, V = 3, S = 4, C = 5;

  // Fixed named residents. Routes are local to each profile center (home tile).
  // Coordinates are anchored to the existing village and rescue stations.
  const NAMED = [
    { stable: 'a:salem', name: 'سالم', role: 'جامع مؤن', age: 58,
      home: [2, -1], work: [3, -2], center: [0, 0], radius: 6,
      personality: { courage: .48, laziness: .48, generosity: .78, greed: .25, curiosity: .36, sociability: .69 },
      skills: { farming: .70, hunting: .75, trade: .36, building: .42 },
      needs: [.48, .24, .74, .98, .86, .25], kind: 'villager' },
    { stable: 'a:layla', name: 'ليلى', role: 'مزارعة', age: 31,
      home: [-2, 1], work: [-3, 2], center: [0, 0], radius: 6,
      personality: { courage: .50, laziness: .26, generosity: .62, greed: .30, curiosity: .45, sociability: .82 },
      skills: { farming: .92, hunting: .29, trade: .55, building: .47 },
      needs: [.24, .34, .66, .99, .90, .47], kind: 'villager' },
    { stable: 'a:rana', name: 'رنا', role: 'أمينة المؤن', age: 24,
      home: [-1, -2], work: [-2, -1], center: [0, 0], radius: 6,
      personality: { courage: .66, laziness: .22, generosity: .49, greed: .71, curiosity: .59, sociability: .60 },
      skills: { farming: .48, hunting: .41, trade: .88, building: .69 },
      needs: [.27, .62, .77, .99, .88, .51], kind: 'villager' },
    { stable: 'a:adel', name: 'عادل', role: 'كشّاف', age: 41,
      home: [1, 2], work: [3, 0], center: [0, 0], radius: 6,
      personality: { courage: .89, laziness: .32, generosity: .43, greed: .33, curiosity: .91, sociability: .37 },
      skills: { farming: .38, hunting: .90, trade: .38, building: .68 },
      needs: [.28, .28, .34, .95, .84, .62], kind: 'villager' },
    { stable: 'a:musa', name: 'موسى', role: 'منقذ', age: 34,
      home: [12, -17], work: [12, -18], center: [12, -18], radius: 6,
      personality: { courage: .85, laziness: .30, generosity: .70, greed: .20, curiosity: .40, sociability: .55 },
      skills: { farming: .25, hunting: .55, trade: .40, building: .75 },
      needs: [.30, .30, .75, 1.00, .90, .45], kind: 'rescuer',
      rescueLine: 'أهلاً بك، نقطة الإنقاذ مؤمّنة. يمكنك التجول بحرية.' }
  ];

  const STATIONS=[{kind:'water',ids:['well','oasis-bank']},{kind:'food',ids:['store','market']}];



  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], DIR = [3, 0, 1, 2];

  // BFS scratch: 13x13 region (169 cells).
  const BR = 6, BW = BR * 2 + 1, BP = BW * BW;
  const queue=new Int16Array(BP),first=new Int16Array(BP),visited=new Uint8Array(BP),blocked=new Uint8Array(BP);

  const records = new Map();       // stable key -> persisted record
  const slots = new Array(ACTIVE_CAP).fill(null); // active slot refs only
  const activeByKey = new Map();
  let ready = false, dirty = false, lastFlush = -Infinity;
  let lastTalk=-Infinity, cashBase=null;

  const clamp = n => Math.min(1, Math.max(0, n));
  const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const dist = (x, y, tx, ty) => Math.abs(tx - x) + Math.abs(ty - y);

  function defaultRecord(profile) {
    const n = profile.needs || [.45, .45, .7, 1, .9, .5];
    return {
      v: 2,
      name: profile.name, stable: profile.stable, kind: profile.kind,
      needs: n.slice(),
      coins: 0,
      pos: null,               // last known world tile [x,y]
      resources: [0, 0],
      explored: 0,
      met: [0, 0, 0, 0, 0],
      helped: [0, 0, 0, 0],
      events: [],
      contacts: [], rations: profile.kind==='villager'?[0,0]:[2,2], cycles: 0
    };
  }

  function stableForNamed(profile) { return profile.stable; }

  function cellOk(center, radius, x, y) {
    if (!int(x, center[0] - radius, center[0] + radius)) return false;
    if (!int(y, center[1] - radius, center[1] + radius)) return false;
    return npcTileWalkable(x, y);
  }

  function resolveIn(center,radius,pos){
    if(cellOk(center,radius,...pos))return pos;
    for(let r=1;r<=radius;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
      const x=pos[0]+dx,y=pos[1]+dy;if(cellOk(center,radius,x,y))return [x,y];
    }
    return center;
  }
  function profileForSlot(slot){
    const key=slot.key, named=NAMED.find(p=>p.stable===key);
    const x=slot.tileX,y=slot.tileY;
    const pick=salt=>npcSeed01(slot.id,salt);
    const first=['نادر','خالد','ياسر','حازم','سمير','باسم','مازن','راشد'];
    const second=['الرحّال','السائر','الدليل','الرفيق','الخبير','المرشد','الجوال','المتجوّل'];
    const generated={stable:key,name:first[Math.floor(pick(1)*8)]+' '+second[Math.floor(pick(21)*8)],role:'دليل طريق',age:23+Math.floor(pick(11)*46),
      center:[x,y],radius:4,home:[x,y],work:[x+(pick(17)>.5?2:-2),y],kind:'wanderer',
      personality:{courage:.3+.6*pick(2),laziness:.2+.5*pick(3),generosity:.3+.6*pick(4),greed:.2+.6*pick(5),curiosity:.5+.5*pick(6),sociability:.3+.5*pick(7)},
      skills:{farming:pick(8),hunting:pick(9),trade:pick(10),building:pick(12)},needs:[.3,.3,.7,.95,.85,.45]};
    const p={...(named||generated)};
    if(p.kind==='rescuer'){p.center=[x,y];p.radius=2;p.home=[x,y];p.work=[RESCUE_POST.x,RESCUE_POST.y+1];}
    if(p.kind==='villager'){
      p.homeId='home-'+slot.key.slice(2);p.workId=VILLAGE_FACILITIES.job(slot.key);
      p.home=VILLAGE_FACILITIES.access(p.homeId)||p.home;p.work=VILLAGE_FACILITIES.access(p.workId)||p.work;
    }
    const loc=pt=>resolveIn(p.center,p.radius,pt);
    p.home=loc(p.home);p.work=loc(p.work);
    p.explore=(p.kind==='villager'?[[0,-4],[4,0],[0,4],[-4,0],[2,1],[-1,-3]]:[[x+2,y],[x-2,y],[x,y+2],[x,y-2]]).map(loc);
    p.stations=p.kind==='villager'?STATIONS.map(row=>row.ids.map(VILLAGE_FACILITIES.access)):null;
    return p;
  }
  function isKey(x){return typeof x==='string'&&(NAMED.some(z=>z.stable===x)||/^p:-?\d{1,8},-?\d{1,8}$/.test(x));}

  function applyV1Migration(parsed) {
    for (let i = 0; i < NAMED.length - 1; i++) {
      const profile = NAMED[i];
      const row = parsed.rows[i];
      const key = stableForNamed(profile);
      if (records.has(key)) continue;
      const rec = defaultRecord(profile);
      rec.needs = row.need.slice();
      rec.coins = row.coins;
      rec.pos = row.pos;
      rec.resources=[0,0]; // The phase 1 abstract sources moved to physical entrances.
      rec.explored = row.explored;
      rec.met = row.met.slice();
      rec.helped = row.helped.slice();
      rec.events = row.events.slice();
      records.set(key, rec);
      dirty=true;
    }
  }

  function applyV2(parsed){
    for(const {stable,row,rations,contacts,cycles} of parsed.rows){
      if(records.has(stable))continue;
      const profile=NAMED.find(p=>p.stable===stable)||{stable,name:'',kind:'wanderer'};
      const rec=defaultRecord(profile);
      Object.assign(rec,{needs:row.need,coins:row.coins,pos:row.pos,resources:row.resources,explored:row.explored,met:row.met,helped:row.helped,events:row.events,rations,contacts,cycles});
      records.set(stable,rec);
    }
  }
  // Catch-up operates on the same household and workplace records as live play.
  // It builds no chunks at the player's location and does not call the frame loop.
  let wallStamp=0,pausedWall=0,writtenRaw=null,hasRead=false,storageConflict=false,awayNote='';
  const validWall=v=>Number.isSafeInteger(v)&&v>0;
  function savedText(){return readSave(KEY);}
  function wallRead(saved){if(validWall(saved))wallStamp=saved;}
  function walkTime(a,b){
    if(!a||!b)return Infinity;
    const min=-6,max=6,W=13,L=169;
    const inBounds=([x,y])=>Number.isInteger(x)&&Number.isInteger(y)&&x>=min&&x<=max&&y>=min&&y<=max;
    if(!inBounds(a)||!inBounds(b)||!npcTileWalkable(...a)||!npcTileWalkable(...b))return Infinity;
    const encode=(x,y)=>(y-min)*W+x-min, ai=encode(...a), bi=encode(...b);
    if(ai===bi)return 0;
    const q=new Int16Array(L),d=new Int16Array(L);d.fill(-1);d[ai]=0;q[0]=ai;
    let head=0,tail=1;
    while(head<tail){
      const i=q[head++],x=i%W+min,y=Math.floor(i/W)+min;
      for(let j=0;j<4;j++){
        const nx=x+DX[j],ny=y+DY[j];if(nx<min||nx>max||ny<min||ny>max)continue;
        const next=encode(nx,ny);if(d[next]>=0||!npcTileWalkable(nx,ny))continue;
        d[next]=d[i]+1;if(next===bi)return d[next]*.85;q[tail++]=next;
      }
    }
    return Infinity;
  }
  function simulateAbsence(seconds){
    const crew=NAMED.slice(0,4).map(base=>{
      const p=profileForSlot({key:base.stable,id:npcStableId(base.stable),tileX:base.home[0],tileY:base.home[1]});
      const rec=getRecord(p),pos=rec.pos&&cellOk(p.center,p.radius,...rec.pos)?rec.pos.slice():p.home.slice();
      return {p,rec,pos,life:{},waiting:null};
    });
    const result={shifts:0,bought:0,served:0,steps:0};
    function step(v,dt,t){
      const {p,rec}=v,n=rec.needs,key=p.stable;
      n[H]=clamp(n[H]+.006*dt);n[T]=clamp(n[T]+.009*dt);n[E]=clamp(n[E]-.003*dt);
      n[C]=clamp(n[C]-.003*dt);
      if(n[H]>.9||n[T]>.9)n[V]=clamp(n[V]-.023*dt);
      else if(n[H]<.68&&n[T]<.68&&dist(...v.pos,...p.home)===0)n[V]=clamp(n[V]+.006*dt);
      const urgency=n[H]>.90||n[T]>.87;
      const w=v.waiting;
      if(w){
        if(urgency&&['travel-work','shift','pickup'].includes(w.kind)){
          VILLAGE_JOBS.cancel(key);v.waiting=null;
        }else if(t<w.due)return;
        else{
          v.pos=w.xy.slice();rec.pos=v.pos.slice();v.waiting=null;
          if(w.kind==='need'){
            const src=w.data,kind=w.type===0?'water':'food';
            if(src.buy?VILLAGE_ECO.buy(rec,kind):VILLAGE_ECO.take(src.site,kind)){
              n[w.type===0?T:H]=clamp(n[w.type===0?T:H]-.68);if(src.buy)result.bought++;else result.served++;
            }
          }else if(w.kind==='rest'){
            n[E]=clamp(n[E]+.48);n[S]=clamp(n[S]+.28);
          }else if(w.kind==='buy-tool'){
            if(VILLAGE_ECO.buyTool(rec))result.bought++;
          }else if(w.kind==='use-tool'){
            VILLAGE_ECO.deliverTool(key);
          }else if(w.kind==='return'){
            const c=VILLAGE_ECO.cargoFor(key),at=c&&VILLAGE_FACILITIES.access(c[0]);
            if(at&&dist(...v.pos,...at)===0)VILLAGE_ECO.returnCargo(key);
          }else if(w.kind==='pickup'){
            const [,from,to,kind]=w.data;
            if(VILLAGE_JOBS.canStart(key,to,rec.coins))VILLAGE_ECO.pickup(rec,to,from,to,kind);
          }else if(w.kind==='travel-work'){
            if(VILLAGE_JOBS.begin(key,w.data,...v.pos,rec.coins,t)){
              v.waiting={kind:'shift',due:t+4,xy:v.pos.slice(),data:w.data};return;
            }
          }else if(w.kind==='shift'){
            if(VILLAGE_JOBS.settle(key,...v.pos,rec,t)==='done'){
              n[E]=clamp(n[E]-.09);n[H]=clamp(n[H]+.025);result.shifts++;
            }else VILLAGE_JOBS.cancel(key);
          }
        }
      }
      const plan=(kind,xy,data,type)=>{
        const trip=walkTime(v.pos,xy);if(!Number.isFinite(trip))return false;
        v.waiting={kind,xy,due:t+Math.max(kind==='rest'?4:0,trip),data,type};return true;
      };
      const first=n[T]+.04>=n[H]?0:1;
      for(const type of [first,1-first]){
        if(n[type===0?T:H]<(type===0?.52:.55))continue;
        const s=stationFor(rec,p,type,t,v);if(s&&plan('need',s.xy,s,type))return;
      }
      if(n[E]<.50&&plan('rest',p.home,null))return;
      const load=VILLAGE_ECO.cargoFor(key);
      if(VILLAGE_ECO.paidTool(load)&&plan('use-tool',VILLAGE_FACILITIES.access('farm'),null))return;
      if(!urgency&&VILLAGE_ECO.toolOffer(rec)&&plan('buy-tool',VILLAGE_FACILITIES.access('market'),null))return;
      if(load&&!VILLAGE_JOBS.canStart(key,load[1],rec.coins)){
        if(plan('return',VILLAGE_FACILITIES.access(load[0]),load))return;
      }
      if(!urgency&&n[E]>.31){
        for(const id of VILLAGE_JOBS.options(key)){
          if(!VILLAGE_JOBS.canStart(key,id,rec.coins))continue;
          const job=VILLAGE_ECO.jobFor(id,key);
          if(job?.[0]==='move'){
            if(plan('pickup',VILLAGE_FACILITIES.access(job[1]),job))return;
          }else if(job&&plan('travel-work',VILLAGE_FACILITIES.access(id),id))return;
        }
      }
      if(n[E]<.76)plan('rest',p.home,null);
    }
    try{result.steps=VILLAGE_TIME.run(seconds,crew,step);}finally{VILLAGE_JOBS.cancelAll();}
    // Sparse remote records use a single statistics pass with no economic actions.
    advanceStats(seconds,new Set(crew.map(v=>v.p.stable)));
    return result;
  }
  function applyWallGap(){
    const current=Date.now(),elapsed=VILLAGE_TIME.elapsed(wallStamp,current);
    if(!elapsed||storageConflict||VILLAGE_ECO.snapshot().locked||VILLAGE_JOBS.snapshot().locked)return false;
    const eco=VILLAGE_ECO.snapshot(),jobs=VILLAGE_JOBS.snapshot(),total=cashTotal();
    const old=new Map(Array.from(records,([key,r])=>[key,[r,r.needs.slice(),r.coins,r.pos?.slice()??null]]));
    function restoreBefore(){
      records.clear();for(const [k,[r,n,c,p]] of old){r.needs=n;r.coins=c;r.pos=p;records.set(k,r);}
      VILLAGE_ECO.restore(eco);VILLAGE_JOBS.restore(jobs);dirty=true;
    }
    try{
      const outcome=simulateAbsence(elapsed);dirty=true;
      if(cashTotal()!==total||!VILLAGE_ECO.restore(VILLAGE_ECO.snapshot())||!flush(true)){
        restoreBefore();awayNote=storageConflict?'هذا الحفظ أحدث في تبويب آخر.':'لم يُحتسب الغياب لأن الحفظ لم يكتمل.';return false;
      }
      awayNote=outcome.shifts||outcome.bought?'في غيابك: ورديات '+outcome.shifts+' | مشتريات '+outcome.bought:'في غيابك: تغيّرت احتياجات أهل القرية.';
      return true;
    }catch(_){restoreBefore();return false;}
  }
  function pauseWall(){
    if(!ready||pausedWall)return;
    pausedWall=Date.now();VILLAGE_JOBS.cancelAll();dirty=true;flush(true);
  }
  function resumeWall(){
    if(!pausedWall)return;
    pausedWall=0;applyWallGap();
  }
  function takeAwayNote(){const note=awayNote;awayNote='';return note;}

  function setup(){
    if(ready)return;ready=true;
    try{
      const read=readSave;
      const parse=(text)=>parseStored(text,isKey,int,MAX_ROWS);
      const raw=read(KEY),current=parse(raw),payroll=read(PAYROLL);writtenRaw=raw;hasRead=true;
      const parsed=current?.v===4?current:parse(payroll)||parse(read(PREV))||parse(read(LEGACY));
      if(parsed?.v===1)applyV1Migration(parsed);else if(parsed)applyV2(parsed);
      if((raw&&current?.v!==4)||(!raw&&payroll&&parsed?.v!==3)){VILLAGE_JOBS.disable();VILLAGE_ECO.disable();}
      if(parsed?.v>=3&&!VILLAGE_JOBS.restore(parsed.jobs))VILLAGE_ECO.disable();
      if(current?.v===4){
        if(!VILLAGE_ECO.restore(current.eco)||!int(current.cash,0,4057)||cashTotal()!==current.cash){VILLAGE_ECO.disable();VILLAGE_JOBS.disable();}
        else {cashBase=current.cash;wallRead(current.wall);}
        if(current.rel!==undefined&&!VILLAGE_REL.restore(current.rel,0))VILLAGE_REL.restore([],0);
      }
      if(cashBase===null)cashBase=cashTotal();
      if(wallStamp)applyWallGap();
    }catch(_){}
  }
  function cashTotal(){
    const own=NAMED.slice(0,4).reduce((n,p)=>n+(records.get(p.stable)?.coins??defaultRecord(p).coins),0);
    const reserves=Object.values(VILLAGE_JOBS.snapshot().sites||{}).reduce((n,p)=>n+p.budget,0);
    return own+reserves+VILLAGE_ECO.till();
  }
  function touchKey(key,rec){records.delete(key);records.set(key,rec);}
  function trim(){
    let ordinary=0;
    for(const k of records.keys())if(k.startsWith('p:')&&!activeByKey.has(k))ordinary++;
    if(ordinary<=FAR_CAP)return;
    for(const k of records.keys())if(k.startsWith('p:')&&!activeByKey.has(k)){records.delete(k);if(--ordinary<=FAR_CAP)break;}
  }
  function flush(force=false){
    if(!ready||!dirty||storageConflict)return false;
    const t=performance.now();if(!force&&t-lastFlush<8000)return false;lastFlush=t;
    try{
      if(hasRead&&savedText()!==writtenRaw){storageConflict=true;return false;}
      const now=Date.now();const saveWall=validWall(now)?Math.max(wallStamp,now):wallStamp;
      const fixed=[],near=[],ordinary=[];
      for(const [key,rec] of records){
        const row=[key,[rec.needs.map(n=>Math.round(n*100)),rec.coins,rec.pos,rec.resources,rec.explored,rec.met,rec.helped,rec.events,rec.rations,rec.contacts,rec.cycles]];
        (key.startsWith('a:')?fixed:activeByKey.has(key)?near:ordinary).push(row);
      }
      // Keep all fixed and active records first, then as many recent remote records as fit.
      const a=fixed.concat(near,ordinary.reverse());
      const dto={v:4,places:1,a,jobs:VILLAGE_JOBS.snapshot(),eco:VILLAGE_ECO.snapshot(),cash:cashBase,rel:VILLAGE_REL.snapshot(npcNow),wall:saveWall};
      let text=JSON.stringify(dto);
      while(text.length>MAX_SAVE&&a.length>fixed.length+near.length){a.pop();text=JSON.stringify(dto);}
      if(text.length>MAX_SAVE)return false;
      writeSave(KEY,text);
      writtenRaw=text;hasRead=true;wallStamp=saveWall;dirty=false;return true;
    }catch(_){return false;}
  }
  function getRecord(profile){
    const rec=records.get(profile.stable)||defaultRecord(profile);touchKey(profile.stable,rec);return rec;
  }
  function remember(rec,life){
    const key=life.profile.stable, j=NAMED.findIndex(p=>p.stable===key);
    if(j>=0&&j<4)rec.met[j]=Math.min(15,rec.met[j]+1);
    if(!rec.contacts.includes(key)){if(rec.contacts.length===6)rec.contacts.shift();rec.contacts.push(key);}
  }
  function log(rec,k,v=0){if(rec.events.length===8)rec.events.shift();rec.events.push([k,v]);}

  function occupied(slot, x, y) {
    if (Math.floor(player.x / TILE_SIZE) === x && Math.floor(player.y / TILE_SIZE) === y) return true;
    for (let i = 0; i < slots.length; i++) {
      const other = slots[i];
      if (!other || other === slot || !other.active) continue;
      if ((other.tileX === x && other.tileY === y) || (other.moving && other.toX === x && other.toY === y)) return true;
    }
    return false;
  }

  function route(slot, center, radius, goal) {
    const x = slot.tileX, y = slot.tileY;
    if (!cellOk(center, radius, x, y)) return -1;
    visited.fill(0);blocked.fill(0);
    // One lightweight occupancy snapshot per planned route, not per BFS edge.
    const claim=(x,y)=>{
      const a=x-center[0]+BR,b=y-center[1]+BR;
      if(a>=0&&a<BW&&b>=0&&b<BW)blocked[b*BW+a]=1;
    };
    claim(Math.floor(player.x/TILE_SIZE),Math.floor(player.y/TILE_SIZE));
    for(const other of slots)if(other&&other!==slot&&other.active){
      claim(other.tileX,other.tileY);
      if(other.moving)claim(other.toX,other.toY);
    }
    let head = 0, tail = 1;
    const start = (y - center[1] + BR) * BW + (x - center[0] + BR);
    queue[0] = start; first[start] = -1; visited[start] = 1;
    const startDir = (slot.id || 0) & 3;
    while (head < tail) {
      const k = queue[head++];
      const a = (k % BW) - BR + center[0];
      const b = ((k / BW) | 0) - BR + center[1];
      if (dist(a, b, goal.x, goal.y) <= goal.close) return first[k];
      for (let j = 0; j < 4; j++) {
        const d = (j + startDir) & 3;
        const nx = a + DX[d], ny = b + DY[d];
        if (!cellOk(center, radius, nx, ny)) continue;
        const next = (ny - center[1] + BR) * BW + (nx - center[0] + BR);
        if (visited[next]) continue;
        if(blocked[next])continue;
        visited[next] = 1;
        first[next] = (k === start) ? d : first[k];
        queue[tail++] = next;
      }
    }
    return -1;
  }

  function stationFor(rec,profile,type,now,slot){
    const kind=type===0?'water':'food';
    const choices=[[profile.homeId,false,-1],['market',true,type===1?1:-1]];
    if(type===0){choices.push(['well',false,0],['oasis-bank',false,1]);}
    else{choices.push(['farm',false,-1]);}
    for(const [site,buy,target] of choices){
      const xy=VILLAGE_FACILITIES.access(site);
      if(!xy||VILLAGE_ECO.stock(site,kind)<=0||(buy&&rec.coins<VILLAGE_ECO.price(kind)))continue;
      if(slot.life.blockKind===kind&&now<slot.life.blockUntil&&slot.life.blockTarget===site)continue;
      return {site,buy,xy,target,known:target>=0&&!!(rec.resources[type]>>target&1)};
    }
    return null;
  }

  function pickGoal(slot, rec, profile, now) {
    const n = rec.needs, t = profile.personality;
    const [hunger, thirst, energy, health, safety, social] = n;
    let best = null;
    const add=(kind,xy,close,score,target,known,source=null)=>{
      if(slot.life.blockKind===kind&&now<slot.life.blockUntil&&!['food','water','work'].includes(kind))score-=.75;
      if (!best || score > best.score) best = { kind, x: xy[0], y: xy[1], close,score,target,known,source};
    };

    let resourceGap=0;
    if(profile.stations){
      const water=stationFor(rec,profile,0,now,slot),food=stationFor(rec,profile,1,now,slot);
      if(water&&thirst>.32)add('water',water.xy,water.buy?1:0,(thirst-.32)*2.9+(thirst>.82?.65:0),water.site,water.known,water);
      if(food&&hunger>.34)add('food',food.xy,food.buy?1:0,(hunger-.34)*2.65+(hunger>.84?.55:0),food.site,food.known,food);
      resourceGap=Math.max(water?0:thirst,food?0:hunger)*.42;
    }else{
      const at=[slot.tileX,slot.tileY];
      if(rec.rations[0]>0&&thirst>.38)add('water',at,0,(thirst-.34)*2.9+(thirst>.82?.65:0),-1,false);
      if(rec.rations[1]>0&&hunger>.4)add('food',at,0,(hunger-.36)*2.65+(hunger>.84?.55:0),-1,false);
    }
    if(best&&((thirst>.87&&best.kind==='water')||(hunger>.90&&best.kind==='food')||(thirst>.87&&hunger>.90)))return best;
    const home=profile.home;

    add('sleep',home,profile.kind==='villager'?0:1, Math.max(0, .53 - energy) * 3 + (energy < .21 ? .45 : 0) + .13 * t.laziness, -1, false);
    add('rest',home,profile.kind==='villager'?0:1, Math.max(0, .69 - energy) * 1.15 + .18 * t.laziness, -1, false);
    add('shelter',home,profile.kind==='villager'?0:1, Math.max(0, .60 - safety) * (2.6 - t.courage) + Math.max(0, .75 - health) * 1.25, -1, false);

    const cargo=VILLAGE_ECO.cargoFor(slot.key);
    if(VILLAGE_ECO.paidTool(cargo))add('use-tool',VILLAGE_FACILITIES.access('farm'),0,.94,'farm',false);
    else if(profile.kind==='villager'&&hunger<.68&&thirst<.69&&energy>.4&&VILLAGE_ECO.toolOffer(rec))
      add('buy-tool',VILLAGE_FACILITIES.access('market'),1,.83,'market',false);
    else if(cargo&&profile.kind==='villager'){
      const [from,to]=cargo,st=VILLAGE_JOBS.status(to);
      if(st.closed||!st.open||rec.coins>999-st.wage){
        const at=VILLAGE_FACILITIES.access(from);
        if(at)add('return',at,0,.81,to,false,cargo);
      }
    }
    const work=profile.work;
    const justWorked = now - (slot.life.lastWorked ?? -99) < 9;
    const skillKey = profile.role.includes('مزارع') || profile.role.includes('مزارعة') ? 'farming'
      : profile.role.includes('تاجر') || profile.role.includes('أمين') ? 'trade'
      : profile.role.includes('كشّاف') || profile.role.includes('صياد') ? 'hunting'
      : 'building';
    const workScore=.54+.20*t.greed-.14*t.laziness+.14*(profile.skills[skillKey]||0);
    if(profile.kind==='villager'){
      if(!justWorked&&thirst<.78&&hunger<.81&&energy>.28){
        const options=VILLAGE_JOBS.options(slot.key);
        for(let i=0;i<options.length;i++){
          const id=options[i],at=VILLAGE_FACILITIES.access(id);
          if(!at||!VILLAGE_JOBS.canStart(slot.key,id,rec.coins)||
            (slot.life.blockKind==='work'&&slot.life.blockTarget===id&&now<slot.life.blockUntil))continue;
          const job=VILLAGE_ECO.jobFor(id,slot.key);
          if(job?.[0]==='move'){
            const source=VILLAGE_FACILITIES.access(job[1]);
            if(!source||slot.life.blockKind==='supply'&&slot.life.blockTarget===id&&now<slot.life.blockUntil)continue;
            add('supply',source,0,workScore+resourceGap-i*.09,id,false,job);
          }else if(job)add('work',at,0,workScore+resourceGap-i*.09+(job[0]==='deliver'?.17:0),id,false);
          break;
        }
      }
    }else add('patrol',work,profile.kind==='rescuer'?1:0,workScore-(justWorked?.29:0),-1,false);

    // Explore: for wanderers use their local scout targets; villagers use profile explore set.
    const exploreSet=profile.explore;

    let ex = (slot.life.exIndex + slot.cycles) % exploreSet.length;
    for (let k = 0; k < exploreSet.length; k++) {
      const j = (ex + k) % exploreSet.length;
      if (!(rec.explored >> j & 1)) { ex = j; break; }
    }
    add('explore', exploreSet[ex], 0, .21 + .30 * t.curiosity - .17 * t.laziness - ((rec.explored >> ex & 1) ? .10 : 0), ex, false);

    // Visit / help nearby active peers.
    if(hunger<.78&&thirst<.78)for (let i = 0; i < slots.length; i++) {
      const peer = slots[i];
      if (!peer || peer === slot || !peer.active) continue;
      const peerProfile = peer.life && peer.life.profile;
      if (!peerProfile) continue;
      const peerRec = peer.life.record;
      if (!peerRec) continue;
      const far = dist(slot.tileX, slot.tileY, peer.tileX, peer.tileY);
      const near = far <= 2;
      const pkey=peer.life.profile.stable,j=NAMED.findIndex(p=>p.stable===pkey);
      const known=rec.contacts.includes(pkey)||(j>=0&&j<4&&rec.met[j]>0);
      const affection=kind=>VILLAGE_REL.bonus(slot.key,pkey,kind);
      if((near||known)&&far<=7&&now>=(slot.life.nextVisit||0))add('visit',[peer.tileX,peer.tileY],1,(1-social)*(.32+.46*t.sociability)+(known?.10:0)+affection('visit')-far*.028,pkey,known);
      const aid=aidKind(peerRec),canAid=aidAvailable(slot,rec,profile,aid);
      if(canAid&&near&&Math.max(peerRec.needs[H],peerRec.needs[T])>.70&&hunger<.54&&thirst<.54&&now>=(slot.life.nextAid||0))
        add('help',[peer.tileX,peer.tileY],1,.34+.43*t.generosity+affection('help')-far*.03,pkey,known);

    }
    return best;
  }

  function aidKind(rec){return rec.needs[T]>rec.needs[H]?0:1;}
  function aidAvailable(slot,rec,profile,kind){
    if(rec.rations[kind]>0)return true;
    return profile.kind==='villager'&&dist(slot.tileX,slot.tileY,...profile.home)===0&&
      VILLAGE_ECO.stock(profile.homeId,kind===0?'water':'food')>=2;
  }
  function donate(slot,rec,profile,kind){
    if(!aidAvailable(slot,rec,profile,kind))return false;
    if(rec.rations[kind]>0){rec.rations[kind]--;return true;}
    return VILLAGE_ECO.take(profile.homeId,kind===0?'water':'food');
  }
  function completedTrade(slot,now){
    const at=VILLAGE_FACILITIES.access('market');
    if(!at||dist(slot.tileX,slot.tileY,...at)>1)return;
    for(const seller of slots){
      if(!seller||seller===slot||seller.life?.shift!=='market'||dist(seller.tileX,seller.tileY,...at)!==0)continue;
      if(VILLAGE_REL.bond(seller.key,slot.key,'trade',now)){
        remember(slot.life.record,seller.life);remember(seller.life.record,slot.life);
        log(slot.life.record,8);log(seller.life.record,8);
      }
      break;
    }
  }
  function finish(slot, g, now) {
    const life = slot.life, rec = life.record, profile = life.profile, n = rec.needs;
    life.doing = true;
    slot.state = 'راحة';
    let t = 1.25;
    switch (g.kind) {
      case 'water': case 'food': {
        const type = g.kind === 'water' ? 0 : 1;
        if(g.source){
          const {site,buy,target}=g.source;
          if(!(buy?VILLAGE_ECO.buy(rec,g.kind):VILLAGE_ECO.take(site,g.kind))){
            life.blockKind=g.kind;life.blockTarget=site;life.blockUntil=now+RETRY_MAX;
            life.goal=null;life.doing=false;life.nextTry=now+RETRY_MIN;return;
          }
          if(target>=0){if(!(rec.resources[type]>>target&1))log(rec,type,target);rec.resources[type]|=1<<target;}
          slot.coins=rec.coins;if(buy)completedTrade(slot,now);
        }else if(rec.rations[type]>0)rec.rations[type]--;else break;
        n[type === 0 ? T : H] = clamp(n[type === 0 ? T : H] - .68);
        slot.state = 'عمل';
        break;
      }
      case 'sleep': case 'rest': case 'shelter': {
        n[E] = clamp(n[E] + (g.kind === 'sleep' ? .55 : .23));
        if(n[H]<.72&&n[T]<.72)n[V]=clamp(n[V]+.12);
        n[S] = clamp(n[S] + .47);
        slot.state = g.kind === 'sleep' ? 'نوم' : 'راحة';
        t = g.kind === 'sleep' ? 4.1 : 2.3;
        break;
      }
      case 'buy-tool': {
        const at=VILLAGE_FACILITIES.access('market');
        if(at&&dist(slot.tileX,slot.tileY,...at)<=1&&VILLAGE_ECO.buyTool(rec)){slot.coins=rec.coins;completedTrade(slot,now);dirty=true;}
        life.goal=null;life.doing=false;life.nextTry=now+.6;return;
      }
      case 'use-tool': {
        const at=VILLAGE_FACILITIES.access('farm');
        if(at&&dist(slot.tileX,slot.tileY,...at)===0&&VILLAGE_ECO.deliverTool(slot.key))dirty=true;
        life.goal=null;life.doing=false;life.nextTry=now+.6;return;
      }
      case 'return': {
        const cargo=VILLAGE_ECO.cargoFor(slot.key),at=cargo&&VILLAGE_FACILITIES.access(cargo[0]);
        if(at&&at[0]===slot.tileX&&at[1]===slot.tileY&&VILLAGE_ECO.returnCargo(slot.key))dirty=true;
        life.goal=null;life.doing=false;life.nextTry=now+RETRY_MIN;return;
      }
      case 'supply': {
        const [,from,to,kind]=g.source;
        const [x,y]=VILLAGE_FACILITIES.access(from);
        if(x===slot.tileX&&y===slot.tileY&&VILLAGE_JOBS.canStart(slot.key,g.target,rec.coins)&&VILLAGE_ECO.pickup(rec,g.target,from,to,kind)){
          const at=VILLAGE_FACILITIES.access(to);life.goal={kind:'work',x:at[0],y:at[1],target:to,close:0,known:false};dirty=true;
        }else{life.goal=null;life.blockKind='supply';life.blockTarget=g.target;life.blockUntil=now+RETRY_MAX;}
        life.doing=false;life.nextTry=now+RETRY_MIN;return;
      }
      case 'work': {
        if(VILLAGE_JOBS.begin(slot.key,g.target,slot.tileX,slot.tileY,rec.coins,now)){
          life.shift=g.target;life.nextTry=now+.25;slot.state='عمل';
        }else{
          life.blockKind='work';life.blockTarget=g.target;life.blockUntil=now+RETRY_MAX;
          life.doing=false;life.goal=null;life.nextTry=now+RETRY_MIN;
        }
        return;
      }
      case 'patrol': {
        slot.coins=rec.coins;
        n[E] = clamp(n[E] - .08); n[H] = clamp(n[H] + .026);
        life.lastWorked = now;
        t = 3 + 1.4 * profile.personality.laziness;
        slot.state=profile.kind==='rescuer'?'عمل':'راحة';
        break;
      }
      case 'visit': case 'help': {
        const peer=activeByKey.get(g.target);
        if (!peer || !peer.active || !peer.life || dist(slot.tileX, slot.tileY, peer.tileX, peer.tileY) > 1) {
          life.goal = null; life.doing = false; return;
        }
        const peerLife=peer.life,peerRec=peerLife.record;
        if(g.kind==='help'){
          const aid=aidKind(peerRec);
          if(now<(life.nextAid||0)||Math.max(peerRec.needs[H],peerRec.needs[T])<=.70||Math.max(n[H],n[T])>=.54||!donate(slot,rec,profile,aid)){
            life.goal=null;life.doing=false;life.nextTry=now+.7;return;
          }
          life.nextAid=now+10;
          const k=aid===0?T:H;peerRec.needs[k]=clamp(peerRec.needs[k]-.48);
          const idx=NAMED.findIndex(p=>p.stable===profile.stable);
          if(idx>=0&&idx<4)peerRec.helped[idx]=Math.min(15,peerRec.helped[idx]+1);log(peerRec,4);
          VILLAGE_REL.bond(slot.key,peer.key,'help',now);
        }else{
          if(now<(life.nextVisit||0)||!VILLAGE_REL.bond(slot.key,peer.key,'visit',now)){
            life.nextVisit=now+5;life.goal=null;life.doing=false;life.nextTry=now+.7;return;
          }
          life.nextVisit=now+10;peerLife.nextVisit=Math.max(peerLife.nextVisit||0,now+5);log(rec,3);
        }
        remember(rec,peerLife);remember(peerRec,life);
        n[C]=clamp(n[C]+.45);peerRec.needs[C]=clamp(peerRec.needs[C]+.31);
        t = 2.8; slot.state = 'عمل';
        break;
      }
      case 'explore': {
        rec.explored|=1<<(g.target||0);log(rec,5,g.target||0);
        t = 1.3;
        break;
      }
    }
    slot.cycles=rec.cycles=(rec.cycles+1)%10001;
    life.until = now + t;
    life.doing = true;
    dirty = true;
  }

  function bind(slot, now) {
    if(!slot||!isKey(slot.key)||activeByKey.has(slot.key)||activeByKey.size>=ACTIVE_CAP)return false;setup();
    const profile = profileForSlot(slot);
    if (!profile) return false;
    const stable = profile.stable;
    if (activeByKey.has(stable)) {
      // Already bound to another slot; do not duplicate lifetime state.
      return false;
    }
    const rec=getRecord(profile);rec.name=profile.name;
    // Freeze identity fields.
    slot.name = profile.name;
    slot.type = profile.kind;
    slot.role=profile.role;slot.trait=profile.personality.curiosity>.66?'فضولي':profile.personality.sociability>.65?'اجتماعي':'هادئ';
    slot.homeX = profile.home[0]; slot.homeY = profile.home[1];
    slot.anchorX = profile.center[0]; slot.anchorY = profile.center[1];

    const radius = profile.radius;
    const center = profile.center;
    // Restore last position only if still reachable and not occupied.
    const ok=(x,y)=>cellOk(center,radius,x,y)&&!occupied(slot,x,y);
    let pos=rec.pos;
    if(!pos||!ok(...pos)){
      pos=ok(slot.tileX,slot.tileY)?[slot.tileX,slot.tileY]:null;
      for(let dy=-1;!pos&&dy<=1;dy++)for(let dx=-1;!pos&&dx<=1;dx++)
        if(ok(slot.tileX+dx,slot.tileY+dy))pos=[slot.tileX+dx,slot.tileY+dy];
    }
    if(!pos){trim();return false;}
    slot.tileX=slot.toX=slot.fromX=pos[0];slot.tileY=slot.toY=slot.fromY=pos[1];
    slot.px=(pos[0]+.5)*TILE_SIZE;slot.py=(pos[1]+.5)*TILE_SIZE;
    const index = NAMED.findIndex(p => p.name === profile.name);
    slot.life = {
      index,
      profile, record: rec,
      due:now+.18+npcSeed01(slot.id,25)*.8,nextTry:now+.18+npcSeed01(slot.id,25)*.8,
      goal: null, until: 0, doing: false,
      blockKind: '', blockTarget: -1, blockUntil: 0,
      exIndex: (rec.cycles || 0) & 3,
      shift:null,lastWorked:rec.lastWorked??-99
    };
    slot.state='راحة';slot.cycles=rec.cycles;rec.pos=[slot.tileX,slot.tileY];
    slot.coins = rec.coins;
    slot.energy = rec.needs[E];
    slot.speed = 76 + 13 * profile.personality.curiosity + 10 * (1 - profile.personality.laziness);
    let placed = false;
    for (let i = 0; i < slots.length; i++) if (slots[i] === null) { slots[i] = slot; placed = true; break; }
    if (!placed) return false;
    activeByKey.set(stable,slot);trim();dirty=true;
    return true;
  }

  function detach(slot) {
    if (!slot || !slot.life) return;
    const life = slot.life;
    life.record.pos = [slot.tileX, slot.tileY];
    VILLAGE_JOBS.cancel(slot.key);
    life.record.lastWorked=life.lastWorked;
    activeByKey.delete(slot.key || life.profile.stable);
    for (let i = 0; i < slots.length; i++) if (slots[i] === slot) slots[i] = null;
    slot.life = null;trim();dirty = true;
  }

  function observe(slot, now) {
    const life = slot.life;
    if (!life || now < life.due) return;
    const dt=Math.max(.2,Math.min(2.25,now-(life.lastObserved??now-1)));
    life.lastObserved=now;life.due=now+(slot.detail===1?2:NEED_STEP);
    const rec = life.record, profile = life.profile, n = rec.needs;
    const home=profile.home;
    const sheltered = dist(slot.tileX, slot.tileY, home[0], home[1]) <= 1;
    const terrain = getTileTypeAt(slot.tileX, slot.tileY);
    // Village needs still matter on a shift, with enough time to cross the village first.
    const resident=profile.kind==='villager';
    n[H]=clamp(n[H]+dt*((resident?.008:.014)+(slot.moving?(resident?.004:.009):0)));
    n[T]=clamp(n[T]+dt*((resident?.012:.022)+(slot.moving?(resident?.004:.010):0)));
    n[E]=clamp(n[E]-dt*(slot.moving?(resident?.021:.037):(resident?.008:.015)));
    n[C]=clamp(n[C]-dt*(resident?.008:.015));
    n[S]=clamp(n[S]+dt*(sheltered?.08:terrain===2?.018:-.03));
    n[V]=clamp(n[V]+dt*(n[H]>.9||n[T]>.9?-.035:(sheltered&&n[E]>.38&&n[H]<.72&&n[T]<.72?.015:0)));
    slot.energy = n[E];
    dirty = true;
  }

  function tick(now) {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if(s&&s.life&&s.detail!==2)observe(s,now);
    }
    if (dirty) flush(false);
  }

  function think(slot, now) {
    const life = slot.life;
    if (!life) return false;
    if(slot.moving)return true;
    if (now < (life.nextTry || 0)) return true;
    const rec = life.record, profile = life.profile;
    const urgent=(rec.needs[T]>.87&&(profile.stations?stationFor(rec,profile,0,now,slot):rec.rations[0]>0))||
      (rec.needs[H]>.90&&(profile.stations?stationFor(rec,profile,1,now,slot):rec.rations[1]>0));
    if(life.shift){
      if(urgent||rec.needs[E]<.16)VILLAGE_JOBS.cancel(slot.key);
      const result=VILLAGE_JOBS.settle(slot.key,slot.tileX,slot.tileY,rec,now);
      if(result==='running'){life.nextTry=now+.25;return true;}
      if(result==='done'){
        slot.coins=rec.coins;
        rec.needs[E]=clamp(rec.needs[E]-.09);rec.needs[H]=clamp(rec.needs[H]+.025);
        log(rec,7,VILLAGE_JOBS.indexOf(life.shift));
        life.lastWorked=rec.lastWorked=now;
        slot.cycles=rec.cycles=(rec.cycles+1)%10001;dirty=true;
      }else{
        life.blockKind='work';life.blockTarget=life.shift;life.blockUntil=now+RETRY_MAX;
      }
      life.shift=null;life.goal=null;life.doing=false;life.until=0;slot.state='راحة';
    }
    if(life.goal?.kind==='work'&&!VILLAGE_JOBS.canStart(slot.key,life.goal.target,rec.coins)){
      life.blockKind='work';life.blockTarget=life.goal.target;life.blockUntil=now+RETRY_MAX;
      life.goal=null;life.doing=false;
    }
    if(life.goal?.kind==='supply'&&!VILLAGE_JOBS.canStart(slot.key,life.goal.target,rec.coins)){life.goal=null;life.doing=false;}
    const seek=life.goal&&(life.goal.kind==='water'||life.goal.kind==='food');
    if (now < life.until && (!urgent || seek)) return true;
    if(life.doing||(urgent&&!seek)){life.doing=false;life.goal=null;}
    if (!life.goal || (urgent && !seek)) life.goal = pickGoal(slot, rec, profile, now);
    const g = life.goal;
    if (g.kind === 'visit' || g.kind === 'help') {
      const peer=activeByKey.get(g.target);
      if (!peer || !peer.active) { life.goal = null; life.nextTry = now + RETRY_MIN * 2; return true; }
      g.x = peer.tileX; g.y = peer.tileY;
    }
    if (dist(slot.tileX, slot.tileY, g.x, g.y) <= g.close) { finish(slot, g, now); return true; }
    const d = route(slot, profile.center, profile.radius, g);
    if (d < 0) {
      life.blockKind = g.kind;
      life.blockTarget = g.target;
      life.blockUntil = now + RETRY_MAX;
      life.goal = null;
      life.nextTry = now + RETRY_MIN;
      slot.state = 'راحة';
      return true;
    }
    slot.fromX = slot.tileX; slot.fromY = slot.tileY;
    slot.toX = slot.tileX + DX[d]; slot.toY = slot.tileY + DY[d];
    slot.animDir = DIR[d];
    slot.stepProgress = 0;
    slot.moving = true;
    slot.state = 'مشي';
    life.nextTry = now + RETRY_MIN;
    return true;
  }

  function bounce(slot, now) {
    const life = slot.life;
    if (!life) return;
    life.blockKind = life.goal ? life.goal.kind : '';
    life.blockTarget = life.goal ? life.goal.target : -1;
    life.blockUntil = now + RETRY_MAX;
    life.goal = null;
    life.nextTry = now + RETRY_MIN;
    slot.moving = false;
    slot.stepProgress = 0;
    slot.tileX = slot.fromX; slot.tileY = slot.fromY;
    slot.px = (slot.tileX + .5) * TILE_SIZE;
    slot.py = (slot.tileY + .5) * TILE_SIZE;
    slot.state = 'راحة';
    dirty = true;
  }

  function arrive(slot, now) {
    const life = slot.life;
    if (!life) return false;
    life.record.pos = [slot.tileX, slot.tileY];
    dirty = true;
    slot.state = 'راحة';
    if (life.goal && life.goal.kind !== 'visit' && life.goal.kind !== 'help' &&
        dist(slot.tileX, slot.tileY, life.goal.x, life.goal.y) <= life.goal.close) {
      finish(slot, life.goal, now);
    }
    return true;
  }

  function advanceStats(seconds,exclude){
    const dt=Math.max(0,Math.min(VILLAGE_TIME.CAP,Number(seconds)||0));
    if(!dt)return;
    for(const [key,rec] of records){
      if(exclude?.has(key)||(activeByKey.has(key)&&activeByKey.get(key).detail!==2))continue;
      const n=rec.needs;
      n[H]=clamp(n[H]+.0004*dt);n[T]=clamp(n[T]+.0006*dt);
      n[E]=clamp(n[E]+.0003*dt);n[C]=clamp(n[C]-.0002*dt);
      if(n[H]>.9||n[T]>.9)n[V]=clamp(n[V]-.0015*dt);
      dirty=true;
    }
  }
  function farTick(seconds){if(ready)advanceStats(Math.min(8,seconds));}
  function demote(slot){
    const life=slot.life;if(!life)return;
    VILLAGE_JOBS.cancel(slot.key);life.shift=null;life.goal=null;life.doing=false;life.until=0;life.nextTry=0;
  }

  function reset() {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s) detach(s);
    }
    flush(true);
    // Saved durable village records remain in the records Map; transient life
    // controls are already cleared by detach. Do not clear records here.
  }

  const DIALOGUE_COOLDOWN=12,GLOBAL_COOLDOWN=2.5;
  function dialogue(slot,now){
    const life=slot?.life;if(!life)return '';
    const {profile,record}=life;
    if(now-lastTalk<GLOBAL_COOLDOWN||now-(record.lastLineAt??-Infinity)<DIALOGUE_COOLDOWN)return '';
    lastTalk=record.lastLineAt=now;
    if(profile.rescueLine)return profile.name+': '+profile.rescueLine;
    const t = profile.personality;
    const lines = [];
    const known=VILLAGE_REL.remembered(record.stable).find(key=>VILLAGE_REL.score(record.stable,key)>=3&&NAMED.some(p=>p.stable===key));
    if(known){const person=NAMED.find(p=>p.stable===known);lines.push('التقيت '+person.name+' من قبل.');}
    if(record.events.some(e=>e[0]===8))lines.push('سبق أن تبادلت المؤن في السوق.');
    if (t.generosity > .7) lines.push('إذا احتجت شيئاً، اسأل أهل القرية.');
    if (t.greed > .6) lines.push('المؤن غالية هذه الأيام.');
    if (t.curiosity > .7) lines.push('هل رأيت شيئاً جديداً في الصحراء؟');
    if (t.laziness > .55) lines.push('الجو حار، خذ الأمر بهدوء.');
    if (t.courage > .75) lines.push('أمشي بمحاذاة الطريق إذا اشتدّ الحرّ.');
    if (t.sociability > .7) lines.push('سعيد برؤيتك، تفضل بالجلوس.');
    if (profile.skills.hunting > .75) lines.push('آثار الحيوانات تدل على الماء.');
    if (profile.skills.farming > .75) lines.push('الماء أهم من الطعام في الصحراء.');
    if (profile.skills.trade > .75) lines.push('تبادل المؤن أفضل من تخزينها.');
    if (profile.skills.building > .75) lines.push('البناء القوي يحمي من الرياح.');
    if (lines.length === 0) lines.push('يوم هادئ في الصحراء.');
    const index=record.speechIndex??slot.id%lines.length;
    record.speechIndex=(index+1)%lines.length;
    return profile.name+': '+lines[index];
  }

  function icon(slot) {
    const life = slot && slot.life;
    if (!life || !life.goal) return null;
    return ICON[life.goal.kind] || null;
  }

  function getState(name) {
    if (!ready) return null;
    for (const [key, rec] of records) {
      if(rec.name===name||key===name||key==='a:'+name) {
        return { ...rec, goal: activeByKey.get(key)?.life?.goal || null };
      }
    }
    return null;
  }

  function stats() {
    return {
      records: records.size,
      active: slots.filter(Boolean).length,
      activeByKey: activeByKey.size
    };
  }

  try {
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide',pauseWall);
    }
  } catch (_) {}

  return { bind, detach, think, arrive, bounce, tick, flush, reset, farTick, demote, dialogue, icon, getState, stats, pauseWall, resumeWall, takeAwayNote };
})();


const NPC_POOL_CAP=12, NPC_ROSTER_INTERVAL=.35, NPC_FAR_INTERVAL=7, NPC_EDGE_OVERSCAN=9, NPC_COARSE_STEP=.36;
let npcSlots=[], npcKeyToSlot=new Map(), npcRosterAcc=0, npcFarAcc=0, npcLastRosterKey='', npcNow=0;
function npcInitPool(){
  npcSlots=Array.from({length:NPC_POOL_CAP},()=>({active:false,key:'',life:null}));
  npcKeyToSlot.clear();npcRosterAcc=0;npcFarAcc=0;npcLastRosterKey='';
}
function npcStableId(key){
  let h=2166136261;
  for(let i=0;i<key.length;i++){h^=key.charCodeAt(i);h=Math.imul(h,16777619);}
  return h>>>0;
}
function npcSeed01(id,salt){
  let h=(id^Math.imul(salt,2654435761))>>>0;
  h^=h>>>16;h=Math.imul(h,2246822507);h^=h>>>13;h=Math.imul(h,3266489909);h^=h>>>16;
  return (h>>>0)/4294967296;
}
function npcTileWalkable(x,y){return !isSolidAt(x,y);}
function npcFillFromScene(s,n){
  const x=n.x,y=n.y;
  s.key=n.stableKey;s.id=npcStableId(s.key);s.name=n.name;s.type=n.type;s.named=s.key.startsWith('a:');s.msg=n.msg;
  s.homeX=s.anchorX=s.tileX=s.fromX=s.toX=s.lastX=x;
  s.homeY=s.anchorY=s.tileY=s.fromY=s.toY=s.lastY=y;
  s.px=(x+.5)*TILE_SIZE;s.py=(y+.5)*TILE_SIZE;s.moving=false;s.stepProgress=0;s.animDir=0;s.animFrame=0;
  s.state=s.activity='راحة';s.role='';s.duty='';s.trait='';s.energy=.7;s.coins=0;s.cycles=0;s.speed=85;
  s.active=true;s.life=null;s.detail=0;s.coarseAcc=0;
  if(NPC_LIFE.bind(s,npcNow))return true;
  s.active=false;s.life=null;return false;
}
function npcStep(s,dt,now){
  const tx=(s.toX+.5)*TILE_SIZE,ty=(s.toY+.5)*TILE_SIZE;
  const dx=tx-s.px,dy=ty-s.py,d=Math.hypot(dx,dy),step=Math.min(d,s.speed*dt);
  const x=d?s.px+dx*step/d:tx,y=d?s.py+dy*step/d:ty;
  if(!canOccupy(x,y)){
    s.px=(s.fromX+.5)*TILE_SIZE;s.py=(s.fromY+.5)*TILE_SIZE;
    s.moving=false;s.animFrame=0;s.activity=s.state='راحة';
    NPC_LIFE.bounce(s,now);return;
  }
  s.px=x;s.py=y;s.stepProgress+=step;s.animFrame=1+(Math.floor(s.stepProgress/10)%3);
  if(d-step<.01){
    s.lastX=s.tileX;s.lastY=s.tileY;s.tileX=s.toX;s.tileY=s.toY;
    s.moving=false;s.animFrame=0;
    NPC_LIFE.arrive(s,now);
  }
}
function npcGatherRoster(){
  const e=NPC_EDGE_OVERSCAN,loX=Math.floor(camera.x/TILE_SIZE)-e,loY=Math.floor(camera.y/TILE_SIZE)-e;
  const hiX=Math.floor((camera.x+viewWidth)/TILE_SIZE)+e,hiY=Math.floor((camera.y+viewHeight)/TILE_SIZE)+e;
  const mark=loX+','+loY+','+hiX+','+hiY;if(mark===npcLastRosterKey)return;
  npcLastRosterKey=mark;const wanted=[];
  for(const ch of chunks.values()){
    const x=ch.cx*CHUNK_SIZE,y=ch.cy*CHUNK_SIZE;
    if(x>hiX||y>hiY||x+CHUNK_SIZE-1<loX||y+CHUNK_SIZE-1<loY)continue;
    for(const list of [ch.entities,ch.npcs])for(const n of list)if(n.x>=loX&&n.x<=hiX&&n.y>=loY&&n.y<=hiY)wanted.push(n);
  }
  const px=player.x/TILE_SIZE,py=player.y/TILE_SIZE;
  const rank=n=>VILLAGE_TIME.tier((n.x+.5)*TILE_SIZE,(n.y+.5)*TILE_SIZE,camera.x,camera.y,viewWidth,viewHeight,TILE_SIZE)*2+(n.stableKey.startsWith('a:')?0:1);
  wanted.sort((a,b)=>rank(a)-rank(b)||(a.x-px)**2+(a.y-py)**2-((b.x-px)**2+(b.y-py)**2));
  const unique=new Map();
  for(const n of wanted){if(!unique.has(n.stableKey))unique.set(n.stableKey,n);if(unique.size>=NPC_POOL_CAP)break;}
  for(const s of npcSlots){
    if(!s.active||unique.has(s.key))continue;
    NPC_LIFE.detach(s);npcKeyToSlot.delete(s.key);s.active=false;
  }
  for(const [key,n] of unique){
    if(npcKeyToSlot.has(key))continue;
    const free=npcSlots.find(s=>!s.active);if(!free)break;
    if(npcFillFromScene(free,n))npcKeyToSlot.set(key,free);else npcLastRosterKey='';
  }
}
function npcTick(dt){
  if(!player.alive)return;
  const now=npcNow+=dt;npcRosterAcc+=dt;npcFarAcc+=dt;
  if(npcRosterAcc>=NPC_ROSTER_INTERVAL){npcRosterAcc=0;npcGatherRoster();}
  if(dt>0)NPC_LIFE.tick(now);
  for(const s of npcSlots){
    if(!s.active)continue;
    const detail=VILLAGE_TIME.tier(s.px,s.py,camera.x,camera.y,viewWidth,viewHeight,TILE_SIZE);
    const previous=s.detail;s.detail=detail;
    if(detail===2){if(previous!==2)NPC_LIFE.demote(s);continue;}
    let step=dt;
    if(detail===1){s.coarseAcc+=dt;if(s.coarseAcc<NPC_COARSE_STEP)continue;step=Math.min(.44,s.coarseAcc);}
    else if(s.coarseAcc>0){step=Math.min(.44,dt+s.coarseAcc);}
    s.coarseAcc=0;
    if(s.moving){s.activity='مشي';npcStep(s,step,now);continue;}
    NPC_LIFE.think(s,now);s.activity=s.state;
    s.animFrame=s.state==='عمل'?(Math.floor(now*3)&1):0;
  }
  if(npcFarAcc>=NPC_FAR_INTERVAL){const elapsed=npcFarAcc;npcFarAcc=0;NPC_LIFE.farTick(elapsed);}
}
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
  for(const s of npcSlots){
    if(!s.active)continue;
    const x=s.px-camera.x,y=s.py-camera.y;
    if(x<-30||x>viewWidth+30||y<-34||y>viewHeight+34)continue;
    drawNpc(s,x,y);
    if(x<28||x>viewWidth-28||y<66||y>viewHeight-(viewWidth<=600?145:70))continue;
    if((s.px-player.x)**2+(s.py-player.y)**2>(2*TILE_SIZE)**2)continue;
    npcDrawCue(NPC_LIFE.icon(s),x+18,y-11);
  }
}
function npcInteract(){
  if(!player.alive)return false;
  let best=null,d0=(2.2*TILE_SIZE)**2;
  for(const s of npcSlots){
    if(!s.active)continue;
    const d=(s.px-player.x)**2+(s.py-player.y)**2;
    if(d<d0){d0=d;best=s;}
  }
  if(!best)return false;
  const line=NPC_LIFE.dialogue(best,npcNow);
  if(line)showBanner(line,3.5);
  return true;
}
function npcReset(){NPC_LIFE.reset();npcInitPool();}
npcInitPool();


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

const OASIS_MIN_X = -7, OASIS_MAX_X = -5;
const OASIS_MIN_Y = -4, OASIS_MAX_Y = -2;

function getOasisCell(tx, ty) {
  if (tx < OASIS_MIN_X || tx > OASIS_MAX_X || ty < OASIS_MIN_Y || ty > OASIS_MAX_Y) return -1;
  return (ty - OASIS_MIN_Y) * 3 + (tx - OASIS_MIN_X);
}

const oasisPalms = [[-8,-3],[-6,-5],[-5,-1],[-7,-1],[-4,-3]];
function isNearWater(tx, ty) {
  return getTileTypeAt(tx - 1, ty) === 1 || getTileTypeAt(tx + 1, ty) === 1 ||
    getTileTypeAt(tx, ty - 1) === 1 || getTileTypeAt(tx, ty + 1) === 1;
}
function isOasisBank(tx, ty) {
  return tx >= OASIS_MIN_X - 1 && tx <= OASIS_MAX_X + 1 &&
    ty >= OASIS_MIN_Y - 1 && ty <= OASIS_MAX_Y + 1;
}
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

      function isSolid(tx, ty) {
        const t = getTileType(tx, ty);
        return t === 1 || t === 3 || t === 4 || t === 5 || t === 6;
      }
      function canOccupy(px, py) {
  const r = PLAYER_RADIUS - 1;
  const pts = [[px - r, py - r], [px + r, py - r], [px - r, py + r], [px + r, py + r]];
  for (let i = 0; i < pts.length; i++) {
    if (isSolidAt(Math.floor(pts[i][0] / TILE_SIZE), Math.floor(pts[i][1] / TILE_SIZE))) return false;
  }
  return true;
}

      // ----- CHUNK STREAMING -----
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
      function drawSandBase(sx, sy) {
  ctx.fillStyle = '#d2b48c';
  ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
  ctx.fillStyle = 'rgba(180, 150, 100, 0.25)';
  ctx.fillRect(sx + 8, sy + 8, TILE_SIZE - 16, TILE_SIZE - 16);
}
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

      function isSolidAt(tx, ty) {
        const t = getTileTypeAt(tx, ty);
        return t === 1 || t === 3 || t === 4 || t === 5 || t === 6;
      }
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

      function createPlayer() {
        return {
          x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5,
          water: 100, food: 100, health: 100,
          alive: true, storyComplete: false,
          interactCooldown: 0, statusTimer: 0
        };
      }

      let player = createPlayer();
      let camera = { x: player.x, y: player.y };
      let keys = Object.create(null);
      let joystick = { active: false, pointerId: null, dx: 0, dy: 0 };
      let gameOver = false;
      let viewWidth = 0;
      let viewHeight = 0;

      function resetAnchoredSupplies() {
  for (let i = 0; i < anchoredSupplies.length; i++) {
    anchoredSupplies[i].collected = false;
  }
}
      const canvas = document.getElementById('game-canvas');
      const ctx = canvas.getContext('2d');
      const compassCanvas = document.getElementById('compass-arrow');
      const compassCtx = compassCanvas.getContext('2d');
      const storyEl = document.getElementById('story-status');

      function drawCompassArrow(angleRad) {
        const w = compassCanvas.width, h = compassCanvas.height;
        compassCtx.clearRect(0, 0, w, h);
        compassCtx.save();
        compassCtx.translate(w / 2, h / 2);
        compassCtx.rotate(angleRad);
        compassCtx.fillStyle = '#ffe082';
        compassCtx.strokeStyle = '#1a1a1a';
        compassCtx.lineWidth = 1.2;
        compassCtx.beginPath();
        compassCtx.moveTo(0, -7);
        compassCtx.lineTo(5.5, 5.5);
        compassCtx.lineTo(0, 2.5);
        compassCtx.lineTo(-5.5, 5.5);
        compassCtx.closePath();
        compassCtx.fill();
        compassCtx.stroke();
        compassCtx.restore();
      }

      function resizeCanvas() {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        viewWidth = Math.max(1, rect.width);
        viewHeight = Math.max(1, rect.height);
        canvas.width = Math.round(viewWidth * dpr);
        canvas.height = Math.round(viewHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      window.addEventListener('resize', resizeCanvas);
      window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
      resizeCanvas();

      function showBanner(text, durationSec) {
        storyEl.textContent = text;
        storyEl.style.display = 'block';
        player.statusTimer = durationSec;
      }

      function updateHUD() {
        document.getElementById('water-fill').style.width = Math.max(0, player.water) + '%';
        document.getElementById('food-fill').style.width = Math.max(0, player.food) + '%';
        document.getElementById('health-fill').style.width = Math.max(0, player.health) + '%';

        const targetX = (RESCUE_POST.x + 0.5) * TILE_SIZE;
        const targetY = (RESCUE_POST.y + 0.5) * TILE_SIZE;
        const dx = targetX - player.x;
        const dy = targetY - player.y;
        const distTiles = Math.hypot(dx, dy) / TILE_SIZE;
        const screenAngle = Math.atan2(dx, -dy);
        drawCompassArrow(screenAngle);
        document.getElementById('distance').textContent = Math.round(distTiles * 10) + 'م';

        if (player.storyComplete && player.statusTimer <= 0) {
          storyEl.textContent = 'تم إنقاذك! يمكنك التجول بحرية';
          storyEl.style.display = 'block';
        } else if (player.statusTimer <= 0) {
          storyEl.style.display = 'none';
        }
      }
      function movePlayer(dx, dy, dt) {
        if (!player.alive) return;
        const stepX = dx * PLAYER_SPEED * dt;
        const stepY = dy * PLAYER_SPEED * dt;
        const wasX = player.x, wasY = player.y;
        const nextX = player.x + stepX;
        const nextY = player.y + stepY;

        if (canOccupy(nextX, nextY)) {
          player.x = nextX;
          player.y = nextY;
        } else {
          if (canOccupy(nextX, player.y)) player.x = nextX;
          if (canOccupy(player.x, nextY)) player.y = nextY;
        }
        const dxMoved = player.x - wasX, dyMoved = player.y - wasY;
        if (Math.abs(dxMoved) + Math.abs(dyMoved) > .01) {
          player.animDir = Math.abs(dxMoved) > Math.abs(dyMoved) ? (dxMoved < 0 ? 1 : 3) : (dyMoved < 0 ? 2 : 0);
          player.animDistance = (player.animDistance || 0) + Math.hypot(dxMoved, dyMoved);
          player.animFrame = 1 + ((player.animDistance / 16 | 0) % 3);
        }
      }

      function tryInteract() {
        if (!player.alive || player.interactCooldown > 0) return;
        player.interactCooldown = 0.35;

        // Check supplies in visible chunks
        for (const ch of chunks.values()) {
          for (const s of ch.supplies) {
            if (s.collected) continue;
            const sx = (s.x + 0.5) * TILE_SIZE;
            const sy = (s.y + 0.5) * TILE_SIZE;
            if (Math.hypot(sx - player.x, sy - player.y) < TILE_SIZE * 1.6) {
              s.collected = true;
              if (s.type === 'water') {
                player.water = Math.min(100, player.water + 35);
                showBanner('تم جمع الماء', 2.2);
              } else {
                player.food = Math.min(100, player.food + 35);
                showBanner('تم جمع الطعام', 2.2);
              }
              updateHUD();
              return;
            }
          }
        }

        // Rescue post
        const rx = (RESCUE_POST.x + 0.5) * TILE_SIZE;
        const ry = (RESCUE_POST.y + 0.5) * TILE_SIZE;
        if (Math.hypot(rx - player.x, ry - player.y) < TILE_SIZE * 2.8) {
          player.water = Math.min(100, player.water + 25);
          player.food = Math.min(100, player.food + 25);
          player.health = Math.min(100, player.health + 25);
          player.storyComplete = true;
          showBanner('تم إنقاذك! يمكنك التجول بحرية', 4.0);
          updateHUD();
          return;
        }

        if(inspectFacility())return;
        if(npcInteract())updateHUD();
      }
      function update(dt) {
        if (!player.alive) return;

        if (player.interactCooldown > 0) player.interactCooldown = Math.max(0, player.interactCooldown - dt);
        if (player.statusTimer > 0) player.statusTimer = Math.max(0, player.statusTimer - dt);

        let dx = 0, dy = 0;
        if (keys['w'] || keys['arrowup']) dy -= 1;
        if (keys['s'] || keys['arrowdown']) dy += 1;
        if (keys['a'] || keys['arrowleft']) dx -= 1;
        if (keys['d'] || keys['arrowright']) dx += 1;

        if (joystick.active) {
          dx += joystick.dx;
          dy += joystick.dy;
        }

        player.animFrame = 0;
        const len = Math.hypot(dx, dy);
        if (len > 0.01) movePlayer(dx / len, dy / len, dt);

        player.water -= 0.45 * dt;
        player.food -= 0.35 * dt;
        if (player.water <= 0) { player.water = 0; player.health -= 1.2 * dt; }
        if (player.food <= 0) { player.food = 0; player.health -= 0.9 * dt; }
        if (player.health <= 0) {
          player.health = 0;
          player.alive = false;
          VILLAGE_JOBS.cancelAll();
          gameOver = true;
          document.getElementById('game-over').style.display = 'flex';
        }

        camera.x = player.x - viewWidth / 2;
        camera.y = player.y - viewHeight / 2;
        syncChunks(camera.x, camera.y);
        npcTick(dt);
        updateHUD();
      }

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
      let lastTime = performance.now();
      function gameLoop(now) {
        if(document.visibilityState==='hidden'){lastTime=now;requestAnimationFrame(gameLoop);return;}
        const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
        lastTime = now;
        if (!gameOver) update(dt);
        render();
        requestAnimationFrame(gameLoop);
      }
      function clearInputs() {
        keys = Object.create(null);
        resetJoystick();
      }

      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        keys[key] = true;
        if (key === 'e') tryInteract();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
      window.addEventListener('blur', clearInputs);
      document.addEventListener('visibilitychange', () => {
        lastTime = performance.now();
        if (document.hidden) clearInputs();
      });

      const joystickArea = document.getElementById('joystick-area');
      const joystickKnob = document.getElementById('joystick-knob');

      function resetJoystick() {
        if (joystick.pointerId !== null && joystickArea.hasPointerCapture && joystickArea.hasPointerCapture(joystick.pointerId)) {
          try { joystickArea.releasePointerCapture(joystick.pointerId); } catch (_) {}
        }
        joystick.active = false;
        joystick.pointerId = null;
        joystick.dx = 0;
        joystick.dy = 0;
        joystickKnob.style.transform = 'translate(-50%, -50%)';
      }

      function updateJoystick(e) {
        const rect = joystickArea.getBoundingClientRect();
        const maxDist = Math.min(rect.width, rect.height) * 0.35;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxDist) {
          dx = (dx / dist) * maxDist;
          dy = (dy / dist) * maxDist;
        }
        joystick.dx = dx / maxDist;
        joystick.dy = dy / maxDist;
        joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }

      joystickArea.addEventListener('pointerdown', (e) => {
        if (joystick.pointerId !== null) return;
        e.preventDefault();
        joystick.pointerId = e.pointerId;
        joystick.active = true;
        if (joystickArea.setPointerCapture) {
          try { joystickArea.setPointerCapture(e.pointerId); } catch (_) {}
        }
        updateJoystick(e);
      });

      joystickArea.addEventListener('pointermove', (e) => {
        if (!joystick.active || e.pointerId !== joystick.pointerId) return;
        e.preventDefault();
        updateJoystick(e);
      });

      function onJoystickRelease(e) {
        if (e.pointerId !== joystick.pointerId) return;
        e.preventDefault();
        resetJoystick();
      }
      joystickArea.addEventListener('pointerup', onJoystickRelease);
      joystickArea.addEventListener('pointercancel', onJoystickRelease);
      joystickArea.addEventListener('lostpointercapture', onJoystickRelease);

      const interactBtn = document.getElementById('interact-btn');
      interactBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        tryInteract();
      });
      document.getElementById('restart-btn').addEventListener('click', () => {
        clearInputs();
        player = createPlayer();
        camera.x = player.x - viewWidth / 2;
        camera.y = player.y - viewHeight / 2;
        gameOver = false;
        document.getElementById('game-over').style.display = 'none';
        storyEl.style.display = 'none';
        resetAnchoredSupplies();
        npcReset();
        chunks.clear();
        chunkRange = null;
        syncChunks(camera.x, camera.y);
        updateHUD();
        lastTime = performance.now();
      });

      document.addEventListener('contextmenu', (e) => e.preventDefault());
      function showAway(){const note=NPC_LIFE.takeAwayNote();if(note)showBanner(note,4.2);}
      document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='hidden'){
          clearInputs();npcReset();NPC_LIFE.pauseWall();
        }else{
          NPC_LIFE.resumeWall();lastTime=performance.now();npcGatherRoster();showAway();
        }
      });
      camera.x = player.x - viewWidth / 2;
      camera.y = player.y - viewHeight / 2;
      syncChunks(camera.x, camera.y);
      updateHUD();
      npcGatherRoster();showAway();
      requestAnimationFrame(gameLoop);
    })(null);
