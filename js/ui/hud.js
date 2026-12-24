// @section compass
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

// @section status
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
