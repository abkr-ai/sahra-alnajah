// @section layout-and-inventory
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
// @section facility-api
  return {at,entrance,reserved,list,access,job};
})();
