// @section move
      function movePlayer(dx, dy, dt) {
        if (!player.alive) return;
        const stepX = dx * PLAYER_SPEED * dt;
        const stepY = dy * PLAYER_SPEED * dt;
        const wasX = player.x, wasY = player.y;
        const nextX = player.x + stepX;
        const nextY = player.y + stepY;

        if (playerFits(nextX,nextY)) {
          player.x = nextX;
          player.y = nextY;
        } else {
          if (playerFits(nextX,player.y)) player.x = nextX;
          if (playerFits(player.x,nextY)) player.y = nextY;
        }
        const dxMoved = player.x - wasX, dyMoved = player.y - wasY;
        if (Math.abs(dxMoved) + Math.abs(dyMoved) > .01) {
          player.animDir = Math.abs(dxMoved) > Math.abs(dyMoved) ? (dxMoved < 0 ? 1 : 3) : (dyMoved < 0 ? 2 : 0);
          player.animDistance = (player.animDistance || 0) + Math.hypot(dxMoved, dyMoved);
          player.animFrame = 1 + ((player.animDistance / 16 | 0) % 3);
        }
      }

// @section update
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

// @section frame
      function gameLoop(now) {
        if(document.visibilityState==='hidden'){lastTime=now;requestAnimationFrame(gameLoop);return;}
        const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
        lastTime = now;
        if (!gameOver) update(dt);
        render();
        requestAnimationFrame(gameLoop);
      }
