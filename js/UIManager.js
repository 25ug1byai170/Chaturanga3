// ===== UIManager: menus, HUD, history, notifications, promotion labels, sound controls =====
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const NAME = { pawn: 'Padati', knight: 'Ashwarohi', bishop: 'Gaja', rook: 'Ratha', queen: 'Maharani', king: 'Maharaja' };
  const ARMY = { white: { name: 'Suryavanshi', sub: 'White army', cls: '' }, black: { name: 'Chandravanshi', sub: 'Black army', cls: 'black' } };

  class UIManager {
    constructor(game) {
      this.g = game; this.labels = [];
      const on = (id, fn) => { const e = $(id); if (e) e.addEventListener('click', fn); };
      on('btn-start', () => game.startGame());
      on('btn-how', () => { $('how').classList.remove('hidden'); });
      on('btn-how-back', () => { $('how').classList.add('hidden'); });
      on('menu-mute', () => { game.audio.unlock(); game.audio.toggleMute(); this.syncAudio(); });
      on('btn-mute', () => { game.audio.unlock(); game.audio.toggleMute(); this.syncAudio(); });
      on('btn-undo', () => game.undo());
      on('btn-restart', () => game.restart());
      on('btn-menu', () => game.toMenu());
      on('over-restart', () => { $('over').classList.add('hidden'); game.restart(); });
      on('over-view', () => { $('over').classList.add('hidden'); game.cameraBrowse(); });
      on('over-menu', () => { $('over').classList.add('hidden'); game.toMenu(); });
      on('skip', () => game.skip());
      document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => { game.cam.preset(b.dataset.cam); game.cameraBrowse(); this.setActiveCam(b.dataset.cam); }));
      $('opt-cine').addEventListener('change', e => { game.cam.cinematic = e.target.checked; });
      $('opt-follow').addEventListener('change', e => { game.followTurn = e.target.checked; if (e.target.checked) game.cam.faceSide(game.engine.turn); });
      [['vol-master', 'master'], ['vol-sfx', 'sfx'], ['vol-amb', 'amb']].forEach(([id, k]) => { $(id).addEventListener('input', e => { game.audio.unlock(); game.audio.setVolume(k, e.target.value / 100); }); });
      this.syncAudio();
    }
    syncAudio() {
      const a = this.g.audio;
      $('vol-master').value = Math.round(a.vol.master * 100); $('vol-sfx').value = Math.round(a.vol.sfx * 100); $('vol-amb').value = Math.round(a.vol.amb * 100);
      $('btn-mute').textContent = a.muted ? 'Unmute' : 'Mute'; $('menu-mute').textContent = 'Sound: ' + (a.muted ? 'Off' : 'On');
    }
    setActiveCam(name) { document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('active', b.dataset.cam === name)); }

    showMenu() { $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('over').classList.add('hidden'); $('how').classList.add('hidden'); }
    showHUD() { $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); }

    // d = TerrainManager.describe(): base layer + active layer of one square (text built with textContent)
    setTerrainInfo(d) {
      const box = $('terrain-info'); if (!box || !d) return;
      box.textContent = '';
      const line = (cls, text) => { const e = document.createElement('div'); e.className = cls; e.textContent = text; box.appendChild(e); };
      line('t-head', d.square.toUpperCase() + '  ' + d.terrain);
      line('t-sub', d.region + '. ' + d.desc + '.');
      if (d.active) {
        line('t-act', (d.active.side === 'white' ? 'Suryavanshi ' : 'Chandravanshi ') + d.active.piece + ': ' + d.active.note + '.');
        line('t-sub', 'Footing ' + Math.round(d.active.footing * 100) + '%');
      }
      if (d.damage > 0.05) line('t-dmg', 'Scarred by recent battle');
    }

    setTurn(color, status) {
      const a = ARMY[color], el = $('turn');
      $('turn-army').className = 'army-dot ' + a.cls;
      el.classList.toggle('check', status === 'check');
      let title = a.name + ' to move';
      if (status === 'check') title = a.name + ' in check';
      if (status === 'checkmate') title = a.name + ' is checkmated';
      if (status === 'stalemate') title = 'Stalemate';
      if (status === 'draw') title = 'Draw';
      $('turn-title').textContent = title; $('turn-sub').textContent = a.sub;
    }
    setCamMode(mode) { const m = { strategic: 'Strategic view', tracking: 'Tracking shot', combat: 'Combat view', focus: 'Royal focus' }[mode] || mode; $('cam-mode').textContent = 'Camera: ' + m; }

    renderHistory(infos) {
      const h = $('history'); h.innerHTML = '';
      for (let i = 0; i < infos.length; i += 2) {
        const row = document.createElement('div'); row.className = 'mv';
        const n = document.createElement('span'); n.className = 'n'; n.textContent = (i / 2 + 1) + '.'; row.appendChild(n);
        [infos[i], infos[i + 1]].forEach((m, j) => {
          const s = document.createElement('span');
          if (m) {
            const nm = NAME[m.piece.type]; s.textContent = nm.slice(0, 3) + ' ' + m.san;
            s.title = nm + ' ' + m.san;
            if (m.captured) s.classList.add('cap'); if (m.san.includes('+') || m.san.includes('#')) s.classList.add('chk');
            if (i + j === infos.length - 1) row.classList.add('last');
          }
          row.appendChild(s);
        });
        h.appendChild(row);
      }
      h.scrollTop = h.scrollHeight;
    }
    renderFallen(captured) {
      // captured.white = pieces white has taken (black pieces)
      const f = a => a.length ? a.map(t => NAME[t]).join(', ') : 'none';
      $('fallen-black').textContent = f(captured.white); $('fallen-white').textContent = f(captured.black);
    }
    toast(text, kind) {
      const t = $('toast'); t.className = 'toast hidden'; void t.offsetWidth; t.textContent = text; t.className = 'toast ' + (kind || '');
    }
    setBusy(b) { $('btn-undo').disabled = b; $('btn-restart').disabled = b; $('btn-menu').disabled = b; $('skip').classList.toggle('hidden', !b); }

    showOver(kind, title, sub, text) {
      const o = $('over'); o.classList.remove('hidden'); o.querySelector('.menu-card').classList.toggle('defeat', kind === 'defeat');
      $('over-title').textContent = title; $('over-sub').textContent = sub; $('over-text').textContent = text;
      $('over-crest').textContent = kind === 'draw' ? '☯' : '♛';
      $('over-crest').textContent = kind === 'draw' ? '⚖' : '✹';
    }

    // ----- promotion labels hovering under 3D candidates -----
    showPromotion(items, onPick) {
      const box = $('labels'); box.innerHTML = ''; this.labels = [];
      items.forEach(it => {
        const d = document.createElement('div'); d.className = 'plabel'; d.innerHTML = `${it.name}<small>${it.title} (${it.key.toUpperCase()})</small>`;
        d.addEventListener('click', e => { e.stopPropagation(); onPick(it.type); });
        d.addEventListener('mouseenter', () => it.rig && (it.rig.hot = true)); d.addEventListener('mouseleave', () => it.rig && (it.rig.hot = false));
        box.appendChild(d); this.labels.push({ el: d, it });
      });
      $('promo-hint').classList.remove('hidden');
    }
    positionLabels(project) {
      this.labels.forEach(l => { const p = project(l.it.rig.root.position, -0.15); l.el.style.left = p.x + 'px'; l.el.style.top = p.y + 'px'; l.el.style.display = p.visible ? 'block' : 'none'; });
    }
    hidePromotion() { $('labels').innerHTML = ''; this.labels = []; $('promo-hint').classList.add('hidden'); }
  }

  UIManager.NAME = NAME; UIManager.ARMY = ARMY;
  root.UIManager = UIManager;
})(window);
