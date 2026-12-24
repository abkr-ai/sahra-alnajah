// @section shared-runtime
      function createPlayer() {
        return {
          x: TILE_SIZE * 0.5, y: TILE_SIZE * 0.5,
          water: 100, food: 100, health: 100,
          alive: true, storyComplete: false,
          interactCooldown: 0, statusTimer: 0
        };
      }

      let player = createPlayer();
      let camera = { x: player.x, y: player.y };
      let keys = Object.create(null);
      let joystick = { active: false, pointerId: null, dx: 0, dy: 0 };
      let gameOver = false;
      let viewWidth = 0;
      let viewHeight = 0;

// @section canvas
      const canvas = document.getElementById('game-canvas');
      const ctx = canvas.getContext('2d');
// @section frame-clock
      let lastTime = performance.now();
