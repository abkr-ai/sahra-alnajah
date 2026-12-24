// @section restart
      document.getElementById('restart-btn').addEventListener('click', () => {
        clearInputs();
        player = createPlayer();
        camera.x = player.x - viewWidth / 2;
        camera.y = player.y - viewHeight / 2;
        gameOver = false;
        document.getElementById('game-over').style.display = 'none';
        storyEl.style.display = 'none';
        resetAnchoredSupplies();
        road=undefined;roadMade=0;npcReset();
        chunks.clear();
        chunkRange = null;
        syncChunks(camera.x, camera.y);
        updateHUD();
        lastTime = performance.now();
      });

// @section start
      camera.x = player.x - viewWidth / 2;
      camera.y = player.y - viewHeight / 2;
      syncChunks(camera.x, camera.y);
      updateHUD();
      npcGatherRoster();showAway();
      requestAnimationFrame(gameLoop);
