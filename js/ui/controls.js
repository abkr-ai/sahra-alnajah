      function clearInputs() {
        keys = Object.create(null);
        resetJoystick();
      }

      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        keys[key] = true;
        if (key === 'e') tryInteract();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
      window.addEventListener('blur', clearInputs);
      document.addEventListener('visibilitychange', () => {
        lastTime = performance.now();
        if (document.hidden) clearInputs();
      });

      const joystickArea = document.getElementById('joystick-area');
      const joystickKnob = document.getElementById('joystick-knob');

      function resetJoystick() {
        if (joystick.pointerId !== null && joystickArea.hasPointerCapture && joystickArea.hasPointerCapture(joystick.pointerId)) {
          try { joystickArea.releasePointerCapture(joystick.pointerId); } catch (_) {}
        }
        joystick.active = false;
        joystick.pointerId = null;
        joystick.dx = 0;
        joystick.dy = 0;
        joystickKnob.style.transform = 'translate(-50%, -50%)';
      }

      function updateJoystick(e) {
        const rect = joystickArea.getBoundingClientRect();
        const maxDist = Math.min(rect.width, rect.height) * 0.35;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxDist) {
          dx = (dx / dist) * maxDist;
          dy = (dy / dist) * maxDist;
        }
        joystick.dx = dx / maxDist;
        joystick.dy = dy / maxDist;
        joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }

      joystickArea.addEventListener('pointerdown', (e) => {
        if (joystick.pointerId !== null) return;
        e.preventDefault();
        joystick.pointerId = e.pointerId;
        joystick.active = true;
        if (joystickArea.setPointerCapture) {
          try { joystickArea.setPointerCapture(e.pointerId); } catch (_) {}
        }
        updateJoystick(e);
      });

      joystickArea.addEventListener('pointermove', (e) => {
        if (!joystick.active || e.pointerId !== joystick.pointerId) return;
        e.preventDefault();
        updateJoystick(e);
      });

      function onJoystickRelease(e) {
        if (e.pointerId !== joystick.pointerId) return;
        e.preventDefault();
        resetJoystick();
      }
      joystickArea.addEventListener('pointerup', onJoystickRelease);
      joystickArea.addEventListener('pointercancel', onJoystickRelease);
      joystickArea.addEventListener('lostpointercapture', onJoystickRelease);

      const interactBtn = document.getElementById('interact-btn');
      interactBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        tryInteract();
      });
