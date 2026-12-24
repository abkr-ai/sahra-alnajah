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
