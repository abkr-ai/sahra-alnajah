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
