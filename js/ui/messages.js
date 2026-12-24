// @section banner
      function showBanner(text, durationSec) {
        storyEl.textContent = text;
        storyEl.style.display = 'block';
        player.statusTimer = durationSec;
      }

// @section absence
      function showAway(){const note=NPC_LIFE.takeAwayNote();if(note)showBanner(note,4.2);}
