// @section pagehide
  try {
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide',pauseWall);
    }
  } catch (_) {}

// @section resize
      window.addEventListener('resize', resizeCanvas);
      window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
      resizeCanvas();

// @section context-menu
      document.addEventListener('contextmenu', (e) => e.preventDefault());
// @section visibility
      document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='hidden'){
          clearInputs();npcReset();NPC_LIFE.pauseWall();
        }else{
          NPC_LIFE.resumeWall();lastTime=performance.now();npcGatherRoster();showAway();
        }
      });
