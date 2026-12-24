// @section inspect-facility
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
// @section npc
function npcInteract(){
  if(!player.alive)return false;
  let best=null,d0=(2.2*TILE_SIZE)**2;
  for(const s of npcSlots){
    if(!s.active)continue;
    const d=(s.px-player.x)**2+(s.py-player.y)**2;
    if(d<d0){d0=d;best=s;}
  }
  if(road&&road.phase===2&&(road.px-player.x)**2+(road.py-player.y)**2<d0){showBanner('مرسال: وصلت من القرية بخبر الورشة.',3);return true;}
  if(!best)return false;
  const line=NPC_LIFE.dialogue(best,npcNow);
  if(line)showBanner(line,3.5);
  return true;
}
// @section environment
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
