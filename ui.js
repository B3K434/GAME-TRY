import { REALM_CONFIGS, STARTING_LIVES } from './settings.js';
import { soundEngine } from './audio.js';

export class UIController {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.selectedRealmIndex = 0;

    this.input = {
      left: false,
      right: false,
      sprint: false,
      brake: false,
      jumpQueued: false,
      dashQueued: false,
    };

    this.el = {
      hudRoot: document.getElementById('hud-root'),
      hearts: document.getElementById('hud-hearts'),
      realmName: document.getElementById('hud-realm-name'),
      progressLabel: document.getElementById('hud-progress-label'),
      progressFill: document.getElementById('hud-progress-fill'),
      score: document.getElementById('hud-score'),
      combo: document.getElementById('hud-combo'),
      dashStatus: document.getElementById('hud-dash-status'),
      dashFill: document.getElementById('hud-dash-fill'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),
      screenStart: document.getElementById('screen-start'),
      screenPause: document.getElementById('screen-pause'),
      screenEnd: document.getElementById('screen-end'),
      pauseRealmName: document.getElementById('pause-realm-name'),
      endKicker: document.getElementById('end-kicker'),
      endTitle: document.getElementById('end-title'),
      endSubtitle: document.getElementById('end-subtitle'),
      statScore: document.getElementById('stat-score'),
      statRelics: document.getElementById('stat-relics'),
      statCombo: document.getElementById('stat-combo'),
      btnPlay: document.getElementById('btn-play'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),
      btnNextRealm: document.getElementById('btn-next-realm'),
      btnEndRestart: document.getElementById('btn-end-restart'),
      btnEndMenu: document.getElementById('btn-end-menu'),
      realmBtns: Array.from(document.querySelectorAll('.realm-btn')),
      touchControls: document.getElementById('touch-controls'),
      touchLeft: document.getElementById('touch-left'),
      touchRight: document.getElementById('touch-right'),
      touchJump: document.getElementById('touch-jump'),
      touchDash: document.getElementById('touch-dash'),
      contextLostBanner: document.getElementById('context-lost-banner'),
    };

    this._detectTouchSupport();
    this._bindButtons();
    this._bindKeyboard();
    this._bindTouchPads();
    this.syncMuteButton();
  }

  _detectTouchSupport() {
    const isTouch =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;
    if (isTouch) {
      document.body.classList.add('touch-enabled');
    }
  }

  _bindButtons() {
    this.el.btnMute.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.toggleMute();
      this.syncMuteButton();
    });

    this.el.realmBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.unlock();
        const idx = Number(btn.dataset.realm || 0);
        this.selectRealm(idx);
        this.callbacks.onPreviewRealm?.(idx);
      });
    });

    this.el.btnPlay.addEventListener('click', () => {
      soundEngine.unlock();
      this.callbacks.onStartRealm?.(this.selectedRealmIndex);
    });

    this.el.btnPause.addEventListener('click', () => {
      this.callbacks.onTogglePause?.();
    });

    this.el.btnResume.addEventListener('click', () => {
      this.callbacks.onTogglePause?.();
    });

    this.el.btnPauseRestart.addEventListener('click', () => {
      this.callbacks.onRestartRealm?.();
    });

    this.el.btnPauseMenu.addEventListener('click', () => {
      this.callbacks.onReturnToMenu?.();
    });

    this.el.btnNextRealm.addEventListener('click', () => {
      this.callbacks.onNextRealm?.();
    });

    this.el.btnEndRestart.addEventListener('click', () => {
      this.callbacks.onRestartRealm?.();
    });

    this.el.btnEndMenu.addEventListener('click', () => {
      this.callbacks.onReturnToMenu?.();
    });
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      soundEngine.unlock();
      const code = e.code;

      if (code === 'KeyP' || code === 'Escape') {
        this.callbacks.onTogglePause?.();
        return;
      }

      if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') this.input.right = true;
      if (code === 'KeyW' || code === 'ArrowUp') this.input.sprint = true;
      if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = true;

      if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.input.jumpQueued = true;
      }

      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        if (!e.repeat) this.input.dashQueued = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') this.input.right = false;
      if (code === 'KeyW' || code === 'ArrowUp') this.input.sprint = false;
      if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = false;
    });

    window.addEventListener('blur', () => {
      this.clearMovementInputs();
    });
  }

  _bindTouchPads() {
    const bindHold = (el, onDown, onUp) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        soundEngine.unlock();
        el.classList.add('pressed');
        onDown();
      });
      const release = (e) => {
        e.preventDefault();
        el.classList.remove('pressed');
        onUp();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('pointerleave', release);
    };

    bindHold(
      this.el.touchLeft,
      () => {
        this.input.left = true;
      },
      () => {
        this.input.left = false;
      }
    );

    bindHold(
      this.el.touchRight,
      () => {
        this.input.right = true;
      },
      () => {
        this.input.right = false;
      }
    );

    bindHold(
      this.el.touchJump,
      () => {
        this.input.jumpQueued = true;
      },
      () => {}
    );

    bindHold(
      this.el.touchDash,
      () => {
        this.input.dashQueued = true;
      },
      () => {}
    );
  }

  clearMovementInputs() {
    this.input.left = false;
    this.input.right = false;
    this.input.sprint = false;
    this.input.brake = false;
    this.input.jumpQueued = false;
    this.input.dashQueued = false;
  }

  consumeJump() {
    const val = this.input.jumpQueued;
    this.input.jumpQueued = false;
    return val;
  }

  consumeDash() {
    const val = this.input.dashQueued;
    this.input.dashQueued = false;
    return val;
  }

  selectRealm(index) {
    this.selectedRealmIndex = Math.max(0, Math.min(REALM_CONFIGS.length - 1, index));
    this.el.realmBtns.forEach((btn, idx) => {
      btn.classList.toggle('active', idx === this.selectedRealmIndex);
    });
  }

  syncMuteButton() {
    const muted = soundEngine.isMuted();
    this.el.btnMute.textContent = muted ? 'Muted' : 'Sound On';
  }

  showScreen(mode, payload = {}) {
    this.el.screenStart.classList.toggle('hidden', mode !== 'start');
    this.el.screenPause.classList.toggle('hidden', mode !== 'paused');
    const isEnd = mode === 'levelComplete' || mode === 'victory' || mode === 'gameOver';
    this.el.screenEnd.classList.toggle('hidden', !isEnd);

    const showHud = mode === 'playing' || mode === 'paused';
    this.el.hudRoot.classList.toggle('hidden', !showHud);
    this.el.touchControls.classList.toggle('active', mode === 'playing');

    if (mode === 'paused') {
      const realm = REALM_CONFIGS[payload.realmIndex ?? this.selectedRealmIndex];
      this.el.pauseRealmName.textContent = realm.name;
    }

    if (isEnd) {
      const { score = 0, relics = 0, maxCombo = 1, realmIndex = 0 } = payload;
      this.el.statScore.textContent = String(score);
      this.el.statRelics.textContent = String(relics);
      this.el.statCombo.textContent = `x${maxCombo}`;

      if (mode === 'levelComplete') {
        this.el.endKicker.textContent = `${REALM_CONFIGS[realmIndex].name} Cleared`;
        this.el.endTitle.textContent = 'Portal Ignited';
        this.el.endSubtitle.textContent =
          'Momentum carried you across the ruins. Ready for the next celestial realm?';
        this.el.btnNextRealm.classList.remove('hidden');
      } else if (mode === 'victory') {
        this.el.endKicker.textContent = 'Citadel Conquered';
        this.el.endTitle.textContent = 'Celestial Ascendant';
        this.el.endSubtitle.textContent =
          'You shattered the Guardian Core and conquered every realm above the clouds.';
        this.el.btnNextRealm.classList.add('hidden');
      } else {
        this.el.endKicker.textContent = REALM_CONFIGS[realmIndex].name;
        this.el.endTitle.textContent = 'Run Ended';
        this.el.endSubtitle.textContent =
          'The abyss claimed your momentum. Rise again and time your leaps.';
        this.el.btnNextRealm.classList.add('hidden');
      }
    }
  }

  updateHUD({ lives, maxLives = STARTING_LIVES, realmName, progress, bossText, score, combo, dashCharge }) {
    const heartEls = this.el.hearts.children;
    for (let i = 0; i < maxLives; i++) {
      if (heartEls[i]) {
        heartEls[i].classList.toggle('lost', i >= lives);
      }
    }

    this.el.realmName.textContent = realmName;
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
    this.el.progressLabel.textContent = bossText || `Ascension Portal · ${pct}%`;
    this.el.progressFill.style.width = `${pct}%`;

    this.el.score.textContent = String(score);
    this.el.combo.textContent = `x${combo}`;

    const dashPct = Math.max(0, Math.min(100, Math.round(dashCharge * 100)));
    this.el.dashFill.style.width = `${dashPct}%`;
    this.el.dashFill.classList.toggle('charging', dashCharge < 1);
    this.el.dashStatus.textContent = dashCharge >= 1 ? 'Ready' : `${dashPct}%`;
  }

  setContextLost(lost) {
    this.el.contextLostBanner.classList.toggle('hidden', !lost);
  }
}
