// @section begin
const NPC_LIFE = (() => {
// @section capacity
  const ACTIVE_CAP=12, FAR_CAP=48;
// @section profiles-and-state
  const RETRY_MAX=2.4;
  const ICON=Object.freeze({water:"water",food:"food",sleep:"sleep",help:"help"});
  const NEED_STEP = 1;
  const RETRY_MIN = 0.25;
  const H = 0, T = 1, E = 2, V = 3, S = 4, C = 5;

  // Fixed named residents. Routes are local to each profile center (home tile).
  // Coordinates are anchored to the existing village and rescue stations.
  const NAMED = [
    { stable: 'a:salem', name: 'سالم', role: 'جامع مؤن',
      home: [2, -1], work: [3, -2], center: [0, 0], radius: 6,
      personality: { courage: .48, laziness: .48, generosity: .78, greed: .25, curiosity: .36, sociability: .69 },
      skills: { farming: .70, hunting: .75, trade: .36, building: .42 },
      needs: [.48, .24, .74, .98, .86, .25], kind: 'villager' },
    { stable: 'a:layla', name: 'ليلى', role: 'مزارعة',
      home: [-2, 1], work: [-3, 2], center: [0, 0], radius: 6,
      personality: { courage: .50, laziness: .26, generosity: .62, greed: .30, curiosity: .45, sociability: .82 },
      skills: { farming: .92, hunting: .29, trade: .55, building: .47 },
      needs: [.24, .34, .66, .99, .90, .47], kind: 'villager' },
    { stable: 'a:rana', name: 'رنا', role: 'أمينة المؤن',
      home: [-1, -2], work: [-2, -1], center: [0, 0], radius: 6,
      personality: { courage: .66, laziness: .22, generosity: .49, greed: .71, curiosity: .59, sociability: .60 },
      skills: { farming: .48, hunting: .41, trade: .88, building: .69 },
      needs: [.27, .62, .77, .99, .88, .51], kind: 'villager' },
    { stable: 'a:adel', name: 'عادل', role: 'كشّاف',
      home: [1, 2], work: [3, 0], center: [0, 0], radius: 6,
      personality: { courage: .89, laziness: .32, generosity: .43, greed: .33, curiosity: .91, sociability: .37 },
      skills: { farming: .38, hunting: .90, trade: .38, building: .68 },
      needs: [.28, .28, .34, .95, .84, .62], kind: 'villager' },
    { stable: 'a:musa', name: 'موسى', role: 'منقذ',
      home: [12, -17], work: [12, -18], center: [12, -18], radius: 6,
      personality: { courage: .85, laziness: .30, generosity: .70, greed: .20, curiosity: .40, sociability: .55 },
      skills: { farming: .25, hunting: .55, trade: .40, building: .75 },
      needs: [.30, .30, .75, 1.00, .90, .45], kind: 'rescuer',
      rescueLine: 'أهلاً بك، نقطة الإنقاذ مؤمّنة. يمكنك التجول بحرية.' }
  ];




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
      stable: profile.stable, kind: profile.kind,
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
    const generated={stable:key,name:first[Math.floor(pick(1)*8)]+' '+second[Math.floor(pick(21)*8)],role:'دليل طريق',
      center:[x,y],radius:4,home:[x,y],work:[x+(pick(17)>.5?2:-2),y],kind:'wanderer',
      personality:{courage:.3+.6*pick(2),laziness:.2+.5*pick(3),generosity:.3+.6*pick(4),greed:.2+.6*pick(5),curiosity:.5+.5*pick(6),sociability:.3+.5*pick(7)},
      skills:{farming:pick(8),hunting:pick(9),trade:pick(10),building:pick(12)},needs:[.3,.3,.7,.95,.85,.45]};
    const p={...(named||generated)};
    if(p.kind==='rescuer'){p.center=[x,y];p.radius=2;p.home=[x,y];p.work=[RESCUE_POST.x,RESCUE_POST.y+1];}
    if(p.kind==='villager'){
      p.homeId='home-'+slot.key.slice(2);
      p.home=VILLAGE_FACILITIES.access(p.homeId)||p.home;p.work=VILLAGE_FACILITIES.access(VILLAGE_FACILITIES.job(slot.key))||p.work;
    }
    const loc=pt=>resolveIn(p.center,p.radius,pt);
    p.home=loc(p.home);p.work=loc(p.work);
    p.explore=(p.kind==='villager'?[[0,-4],[4,0],[0,4],[-4,0],[2,1],[-1,-3]]:[[x+2,y],[x-2,y],[x,y+2],[x,y-2]]).map(loc);
    p.stations=p.kind==='villager';
    return p;
  }
// @section absence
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
    const result={shifts:0,bought:0};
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
              n[w.type===0?T:H]=clamp(n[w.type===0?T:H]-.68);if(src.buy)result.bought++;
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
    try{VILLAGE_TIME.run(seconds,crew,step);}finally{VILLAGE_JOBS.cancelAll();}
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

// @section trim
  function touchKey(key,rec){records.delete(key);records.set(key,rec);}
  function trim(){
    let ordinary=0;
    for(const k of records.keys())if(k.startsWith('p:')&&!activeByKey.has(k))ordinary++;
    if(ordinary<=FAR_CAP)return;
    for(const k of records.keys())if(k.startsWith('p:')&&!activeByKey.has(k)){records.delete(k);if(--ordinary<=FAR_CAP)break;}
  }
// @section life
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
    if(slot&&!slot.named&&roadTouches(x,y))return true;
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
    if(!slot.named&&road){claim(road.x,road.y);claim(road.nx,road.ny);}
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
          if(buy)completedTrade(slot,now);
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
        if(at&&dist(slot.tileX,slot.tileY,...at)<=1&&VILLAGE_ECO.buyTool(rec)){completedTrade(slot,now);dirty=true;}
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
    const rec=getRecord(profile);
    // Freeze identity fields.
    slot.name = profile.name;
    slot.type = profile.kind;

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
    slot.life = {
      profile, record: rec,
      due:now+.18+npcSeed01(slot.id,25)*.8,nextTry:now+.18+npcSeed01(slot.id,25)*.8,
      goal: null, until: 0, doing: false,
      blockKind: '', blockTarget: -1, blockUntil: 0,
      exIndex: (rec.cycles || 0) & 3,
      shift:null,lastWorked:rec.lastWorked??-99
    };
    slot.state='راحة';slot.cycles=rec.cycles;rec.pos=[slot.tileX,slot.tileY];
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
      const tools=life.shift==='workshop'?VILLAGE_ECO.stock('workshop','tools'):-1;
      const result=VILLAGE_JOBS.settle(slot.key,slot.tileX,slot.tileY,rec,now);
      if(result==='running'){life.nextTry=now+.25;return true;}
      if(result==='done'){
        if(tools>=0&&VILLAGE_ECO.stock('workshop','tools')>tools)roadMade++;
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

// @section roster-and-tick
  return { bind, detach, think, arrive, bounce, tick, flush, reset, farTick, demote, dialogue, icon, occupied, pauseWall, resumeWall, takeAwayNote };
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
  s.key=n.stableKey;s.id=npcStableId(s.key);s.named=s.key.startsWith('a:');
  s.tileX=s.fromX=s.toX=x;s.tileY=s.fromY=s.toY=y;
  s.px=(x+.5)*TILE_SIZE;s.py=(y+.5)*TILE_SIZE;s.moving=false;s.stepProgress=0;s.animDir=0;s.animFrame=0;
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
    s.moving=false;s.animFrame=0;s.state='راحة';
    NPC_LIFE.bounce(s,now);return;
  }
  s.px=x;s.py=y;s.stepProgress+=step;s.animFrame=1+(Math.floor(s.stepProgress/10)%3);
  if(d-step<.01){
    s.tileX=s.toX;s.tileY=s.toY;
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
  if(roadEnabled&&unique.size===NPC_POOL_CAP){let tail;for(const k of unique.keys())if(k.startsWith('p:'))tail=k;unique.delete(tail);}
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
const roadEnabled=true,[gate,bend,end]=/* @road */[7,12,-14];
let road,roadMade=0;
const roadPos=x=>(x+.5)*TILE_SIZE;
function roadTouches(x,y){return road&&(road.x===x&&road.y===y||road.nx===x&&road.ny===y);}
const apart=(x,y,a,b)=>(x-a)**2+(y-b)**2>=576;
const playerFits=(x,y)=>(!road||apart(x,y,road.px,road.py))&&canOccupy(x,y);
function roadTick(dt,now){
  if(!road){
    const y=[1,-1].find(y=>canOccupy(roadPos(gate),roadPos(y))&&!NPC_LIFE.occupied(null,gate,y));
    if(!y)return;
    road={active:true,type:'wanderer',name:'مرسال',x:gate,y,nx:gate,ny:y,px:roadPos(gate),py:roadPos(y),at:now+60,phase:0};
  }
  const r=road;
  if(r.phase===0){if(now<r.at||roadMade<2)return;r.phase=1;}
  if(r.phase!==1)return;
  if(r.x===r.nx&&r.y===r.ny){
    let x=r.x,y=r.y;
    if(x===gate&&y)y=0;
    else if(x<bend)x++;
    else if(y>end)y--;
    else{x=[bend+1,bend-1].find(x=>canOccupy(roadPos(x),roadPos(y))&&!NPC_LIFE.occupied(null,x,y));if(!x)return;}
    if(!canOccupy(roadPos(x),roadPos(y))||NPC_LIFE.occupied(null,x,y))return;
    r.nx=x;r.ny=y;r.animDir=x>r.x?3:x<r.x?1:y<r.y?2:0;
  }
  if(NPC_LIFE.occupied(null,r.nx,r.ny))return;
  const dx=roadPos(r.nx)-r.px,dy=roadPos(r.ny)-r.py,d=Math.abs(dx+dy),f=d?Math.min(1,85*dt/d):0;
  const x=r.px+dx*f,y=r.py+dy*f;
  if(!apart(x,y,player.x,player.y)||!canOccupy(x,y))return;
  r.px=x;r.py=y;r.animFrame=1+(Math.floor((x+y)/10)%3+3)%3;
  if(f===1||!d){r.x=r.nx;r.y=r.ny;if(r.y===end&&r.x!==bend){r.phase=2;r.animFrame=0;}}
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
    if(s.moving){npcStep(s,step,now);continue;}
    NPC_LIFE.think(s,now);
    s.animFrame=s.state==='عمل'?(Math.floor(now*3)&1):0;
  }
  if(roadEnabled)roadTick(dt,now);
  if(npcFarAcc>=NPC_FAR_INTERVAL){const elapsed=npcFarAcc;npcFarAcc=0;NPC_LIFE.farTick(elapsed);}
}
// @section reset
function npcReset(){NPC_LIFE.reset();npcInitPool();}
npcInitPool();


// @section limits
  const MAX_ROWS=5+FAR_CAP+ACTIVE_CAP;
// @section migrations
  function isKey(x){return typeof x==='string'&&(NAMED.some(z=>z.stable===x)||/^p:-?\d{1,8},-?\d{1,8}$/.test(x));}

  function applyV1Migration(parsed) {
    for (let i = 0; i < NAMED.length - 1; i++) {
      const profile = NAMED[i];
      const row = parsed.rows[i];
      const key = profile.stable;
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
// @section restore-and-cash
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
// @section save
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
