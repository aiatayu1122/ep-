window.Aapex = window.Aapex || {};

(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = true;
      this.horrorDroneNodes = null;
      this.bgmEnabled = true;
      this.bgmInterval = null;
      this.bgmStep = 0;
      this.bgmIntensity = 0;
      this.bgmGain = null;
    }

    computeStereoPan(sourcePos, listenerPos, listenerYaw) {
      if (!sourcePos || !listenerPos) return 0;
      const dx = sourcePos.x - listenerPos.x;
      const dz = sourcePos.z - listenerPos.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) return 0;
      const rx = Math.cos(listenerYaw);
      const rz = -Math.sin(listenerYaw);
      const dot = (dx * rx + dz * rz) / len;
      return Math.max(-0.95, Math.min(0.95, dot));
    }

    getOutputNode(pan = 0) {
      if (pan && Math.abs(pan) > 0.02 && this.ctx && typeof this.ctx.createStereoPanner === "function") {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        panner.connect(this.master);
        return panner;
      }
      return this.master;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.34;
      this.master.connect(this.ctx.destination);
    }

    noiseBuffer(duration) {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    playGunshot(weaponId, distFactor = 1.0, pan = 0) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const vol = Math.max(0.04, Math.min(1.0, distFactor));
      const out = this.getOutputNode(pan);

      // Noise burst
      const src = this.ctx.createBufferSource();
      const dur =
        weaponId === "zeus_railgun" || weaponId === "apocalypse_zero" || weaponId === "nova_cannon" ? 0.36 :
        weaponId === "kraber" || weaponId === "sentinel" || weaponId === "longbow" ? 0.42 :
        weaponId === "peacekeeper" || weaponId === "eva8" || weaponId === "mastiff" || weaponId === "inferno_sg" ? 0.25 :
        0.12;
      src.buffer = this.noiseBuffer(dur);

      const filter = this.ctx.createBiquadFilter();
      filter.type = weaponId === "r99" || weaponId === "car" || weaponId === "hyperion_smg" ? "bandpass" : "lowpass";
      filter.frequency.setValueAtTime(
        weaponId === "aapex_infinity" || weaponId === "aapex_infinity_scope" ? 2900 :
        weaponId === "zeus_railgun" || weaponId === "apocalypse_zero" ? 980 :
        weaponId === "nova_cannon" ? 820 :
        weaponId === "valkyrie_minigun" ? 1320 :
        weaponId === "inferno_sg" ? 1280 :
        weaponId === "sovereign_hc" ? 1420 :
        weaponId === "excalibur_ar" || weaponId === "chronos_burst" ? 2750 :
        weaponId === "hyperion_smg" ? 3100 :
        weaponId === "kraber" ? 1100 :
        weaponId === "sentinel" || weaponId === "longbow" ? 1300 :
        weaponId === "spitfire" || weaponId === "devotion" ? 1520 :
        weaponId === "mastiff" ? 1400 :
        weaponId === "g7scout" || weaponId === "repeater3030" ? 2100 :
        weaponId === "wingman" ? 1600 : 2400,
        now
      );
      filter.frequency.exponentialRampToValueAtTime(280, now + dur);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.55 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);

      // Punch oscillator
      const osc = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      osc.type =
        weaponId === "zeus_railgun" || weaponId === "apocalypse_zero" || weaponId === "nova_cannon" ||
        weaponId === "inferno_sg" || weaponId === "valkyrie_minigun" ||
        weaponId === "peacekeeper" || weaponId === "eva8" || weaponId === "mastiff" || weaponId === "kraber" || weaponId === "sentinel"
          ? "sawtooth" : "triangle";
      const startFreq =
        weaponId === "aapex_infinity" || weaponId === "aapex_infinity_scope" ? 640 :
        weaponId === "zeus_railgun" ? 680 :
        weaponId === "apocalypse_zero" ? 560 :
        weaponId === "nova_cannon" ? 110 :
        weaponId === "valkyrie_minigun" ? 135 :
        weaponId === "inferno_sg" ? 140 :
        weaponId === "sovereign_hc" ? 195 :
        weaponId === "excalibur_ar" ? 440 :
        weaponId === "chronos_burst" ? 520 :
        weaponId === "hyperion_smg" ? 590 :
        weaponId === "phantom_reaper" ? 480 :
        weaponId === "kraber" ? 150 :
        weaponId === "sentinel" ? 185 :
        weaponId === "longbow" ? 205 :
        weaponId === "volt" || weaponId === "havoc" || weaponId === "devotion" ? 410 :
        weaponId === "spitfire" ? 145 :
        weaponId === "hemlok" || weaponId === "prowler" ? 215 :
        weaponId === "car" || weaponId === "re45" ? 235 :
        weaponId === "g7scout" || weaponId === "repeater3030" ? 255 :
        weaponId === "wingman" ? 230 :
        weaponId === "flatline" ? 165 : 190;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(
        weaponId === "aapex_infinity" || weaponId === "aapex_infinity_scope" || weaponId === "zeus_railgun" || weaponId === "apocalypse_zero" || weaponId === "excalibur_ar" ||
        weaponId === "chronos_burst" || weaponId === "hyperion_smg" || weaponId === "volt" || weaponId === "havoc" || weaponId === "devotion"
          ? 110 : 42,
        now + dur * 0.85
      );

      oGain.gain.setValueAtTime(0.45 * vol, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
      osc.connect(oGain);
      oGain.connect(out);
      osc.start(now);
      osc.stop(now + dur);
    }

    playHit(isShield, isHeadshot) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isShield ? "sine" : "triangle";
      const baseFreq = isHeadshot ? 1320 : isShield ? 920 : 540;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.065);

      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.075);
    }

    playShieldCrack() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      // Glass-shatter like high chimes + crisp noise
      const freqs = [1580, 2120, 2790];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.022);
        osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + 0.24);
        g.gain.setValueAtTime(0.36, now + idx * 0.022);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + idx * 0.022);
        osc.stop(now + 0.26);
      });

      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer(0.18);
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 2600;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.35, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      nSrc.connect(hp);
      hp.connect(ng);
      ng.connect(this.master);
      nSrc.start(now);
    }

    playKillConfirm() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [660, 990, 1480].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.045);
        g.gain.setValueAtTime(0.35, now + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.22);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.23);
      });
    }

    playEvoLevelUp() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [523, 659, 784, 1046].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + i * 0.06);
        g.gain.setValueAtTime(0.28, now + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.26);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.27);
      });
    }

    playAbility(type) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      if (type === "void") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.45);
        g.gain.setValueAtTime(0.4, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.5);
      } else if (type === "stim" || type === "pad") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.24);
        g.gain.setValueAtTime(0.28, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.28);
      } else if (type === "scan") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(1250, now + 0.55);
        g.gain.setValueAtTime(0.34, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.6);
      }
    }

    playSlide() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.28);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(900, now);
      bp.frequency.exponentialRampToValueAtTime(380, now + 0.28);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(now);
    }

    playHealComplete() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [587, 880].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.08);
        g.gain.setValueAtTime(0.26, now + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.2);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.22);
      });
    }

    playPing(isEnemy) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const freqs = isEnemy ? [980, 1240] : [740];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.07);
        g.gain.setValueAtTime(0.22, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.14);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.15);
      });
    }

    playChampionFanfare() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const notes = [440, 554, 659, 880, 1108];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + i * 0.13);
        g.gain.setValueAtTime(0.32, now + i * 0.13);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.13 + 0.65);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.13);
        osc.stop(now + i * 0.13 + 0.7);
      });
    }

    playHeadshotDink() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [1880, 2620].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.015);
        osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.14);
        g.gain.setValueAtTime(0.32, now + i * 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.015);
        osc.stop(now + 0.16);
      });
    }

    playKnockdown() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const bass = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bass.type = "triangle";
      bass.frequency.setValueAtTime(175, now);
      bass.frequency.exponentialRampToValueAtTime(48, now + 0.28);
      bg.gain.setValueAtTime(0.5, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      bass.connect(bg);
      bg.connect(this.master);
      bass.start(now);
      bass.stop(now + 0.32);

      const chime = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      chime.type = "sine";
      chime.frequency.setValueAtTime(1180, now + 0.04);
      chime.frequency.exponentialRampToValueAtTime(880, now + 0.22);
      cg.gain.setValueAtTime(0.3, now + 0.04);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      chime.connect(cg);
      cg.connect(this.master);
      chime.start(now + 0.04);
      chime.stop(now + 0.25);
    }

    playSquadWipe() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [330, 494, 659, 988].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        const flt = this.ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.value = 1800;
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        g.gain.setValueAtTime(0.24, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.52);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.55);
      });
    }

    playArcStarStick() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [1420, 1860, 2240].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(f, now + i * 0.05);
        g.gain.setValueAtTime(0.18, now + i * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.09);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.1);
      });
    }

    playExplosion(isArc = false) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const dur = 0.55;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(dur);
      const lp = this.ctx.createBiquadFilter();
      lp.type = isArc ? "bandpass" : "lowpass";
      lp.frequency.setValueAtTime(isArc ? 1400 : 650, now);
      lp.frequency.exponentialRampToValueAtTime(110, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.65, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start(now);

      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = isArc ? "sawtooth" : "sine";
      sub.frequency.setValueAtTime(isArc ? 320 : 120, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.48);
      sg.gain.setValueAtTime(0.55, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      sub.connect(sg);
      sg.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.52);
    }

    playMeleePunch(hit = false) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.14);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(hit ? 420 : 1100, now);
      bp.frequency.exponentialRampToValueAtTime(180, now + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(hit ? 0.52 : 0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(now);
    }

    playSuperglide() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.22);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.27);
    }

    playRingAlarm() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [620, 480].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        const flt = this.ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.value = 1200;
        osc.frequency.setValueAtTime(f, now + i * 0.16);
        g.gain.setValueAtTime(0.18, now + i * 0.16);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.14);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.16);
        osc.stop(now + i * 0.16 + 0.15);
      });
    }

    // ===== Horror Procedural Sound Suite =====
    startHorrorDrone() {
      if (!this.ctx || !this.enabled || this.horrorDroneNodes) return;
      const now = this.ctx.currentTime;
      const droneGain = this.ctx.createGain();
      droneGain.gain.setValueAtTime(0.001, now);
      droneGain.gain.linearRampToValueAtTime(0.16, now + 2.2);

      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 180;

      // Dissonant tritone bass oscillators
      const osc1 = this.ctx.createOscillator();
      osc1.type = "sawtooth";
      osc1.frequency.value = 46.25; // F#1
      const osc2 = this.ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.value = 65.41; // C2 (tritone tension!)
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.22;
      lfoGain.gain.value = 55;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(droneGain);
      droneGain.connect(this.master);

      osc1.start(now);
      osc2.start(now);
      lfo.start(now);
      this.horrorDroneNodes = { osc1, osc2, lfo, droneGain };
    }

    stopHorrorDrone() {
      if (!this.horrorDroneNodes) return;
      const { osc1, osc2, lfo, droneGain } = this.horrorDroneNodes;
      this.horrorDroneNodes = null;
      try {
        const now = this.ctx ? this.ctx.currentTime : 0;
        droneGain.gain.cancelScheduledValues(now);
        droneGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
        setTimeout(() => {
          try { osc1.stop(); osc2.stop(); lfo.stop(); } catch (_) {}
        }, 420);
      } catch (_) {}
    }

    playHeartbeat(intensity = 0.7) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const vol = Math.max(0.1, Math.min(0.7, intensity * 0.65));
      [0, 0.21].forEach((offset, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(idx === 0 ? 74 : 58, now + offset);
        osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.16);
        g.gain.setValueAtTime(vol * (idx === 0 ? 1.0 : 0.72), now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.2);
      });
    }

    playThunder() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const dur = 2.6;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(dur);
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(65, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start(now);
    }

    playHorrorWhisper() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const dur = 1.4;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(dur);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 6;
      bp.frequency.setValueAtTime(950, now);
      bp.frequency.linearRampToValueAtTime(2200, now + 0.6);
      bp.frequency.linearRampToValueAtTime(620, now + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(now);
    }

    playShadowScreech() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [620, 880, 1175].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.42, now + 0.55 + idx * 0.08);
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1400;
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(bp);
        bp.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.68);
      });
    }

    playClawSlash() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.24);
      const hp = this.ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.setValueAtTime(2400, now);
      hp.frequency.exponentialRampToValueAtTime(340, now + 0.24);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.62, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.master);
      src.start(now);

      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = "triangle";
      thud.frequency.setValueAtTime(140, now);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.2);
      tg.gain.setValueAtTime(0.55, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      thud.connect(tg);
      tg.connect(this.master);
      thud.start(now);
      thud.stop(now + 0.23);
    }

    // ===== Crossover SFX (Valorant / Fortnite / Rivals / Apex) =====
    playValorantKill(streak = 1) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
      const idx = Math.min(4, Math.max(0, streak - 1));
      const base = notes[idx];

      // Crisp metallic kill chime + sub thump
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.5, now + 0.05);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.58);

      // ACE 5K grand chord + bass drop!
      if (streak >= 5) {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          const co = this.ctx.createOscillator();
          const cg = this.ctx.createGain();
          co.type = "sawtooth";
          co.frequency.setValueAtTime(f, now + i * 0.035);
          const lp = this.ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.value = 2600;
          cg.gain.setValueAtTime(0.22, now + i * 0.035);
          cg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
          co.connect(lp);
          lp.connect(cg);
          cg.connect(this.master);
          co.start(now + i * 0.035);
          co.stop(now + 1.2);
        });
      }
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.35);
      sg.gain.setValueAtTime(0.48, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      sub.connect(sg);
      sg.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.4);
    }

    playBuildPlace() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.1);

      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer(0.08);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 950;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      n.start(now);
    }

    playBuildBreak() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer(0.28);
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1600, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.28);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.48, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      n.connect(lp);
      lp.connect(ng);
      ng.connect(this.master);
      n.start(now);
    }

    playSmokeDeploy() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer(0.55);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(180, now + 0.55);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.38, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      n.start(now);

      const pop = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      pop.type = "sine";
      pop.frequency.setValueAtTime(320, now);
      pop.frequency.exponentialRampToValueAtTime(95, now + 0.22);
      pg.gain.setValueAtTime(0.34, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      pop.connect(pg);
      pg.connect(this.master);
      pop.start(now);
      pop.stop(now + 0.25);
    }

    playGrapple() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.36);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.4);
    }

    playKatanaParry() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [1860, 2790, 3720].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.015);
        osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.28);
        g.gain.setValueAtTime(0.32, now + idx * 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + idx * 0.015);
        osc.stop(now + 0.32);
      });
    }

    playRocketLaunch() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer(0.42);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(980, now + 0.25);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.55, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      n.start(now);

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.35);
      g.gain.setValueAtTime(0.38, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.38);
    }

    playFinisher() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = "sawtooth";
      sub.frequency.setValueAtTime(150, now);
      sub.frequency.exponentialRampToValueAtTime(30, now + 0.42);
      sg.gain.setValueAtTime(0.5, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      sub.connect(sg);
      sg.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.46);

      [440, 660, 880, 1320].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + 0.14 + i * 0.055);
        g.gain.setValueAtTime(0.28, now + 0.14 + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55 + i * 0.055);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + 0.14 + i * 0.055);
        osc.stop(now + 0.58 + i * 0.055);
      });
    }

    // ===== Phase 2 Weapon Foley (Reload Stages & Equip Draw) =====
    playReloadStage(stage) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      if (stage === "out") {
        // Mag release click + slide out scrape
        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer(0.11);
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1950, now);
        bp.frequency.exponentialRampToValueAtTime(680, now + 0.11);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.24, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        n.connect(bp);
        bp.connect(ng);
        ng.connect(this.master);
        n.start(now);

        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.06);
        g.gain.setValueAtTime(0.2, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.07);
      } else if (stage === "in") {
        // Crisp magazine snap-lock
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.055);
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.085);

        const n = this.ctx.createBufferSource();
        n.buffer = this.noiseBuffer(0.06);
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1400;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.26, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        n.connect(hp);
        hp.connect(ng);
        ng.connect(this.master);
        n.start(now);
      } else if (stage === "rack") {
        // Metallic two-step bolt rack (pull + release clack)
        [0, 0.085].forEach((off, idx) => {
          const n = this.ctx.createBufferSource();
          n.buffer = this.noiseBuffer(0.075);
          const bp = this.ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = idx === 0 ? 1800 : 2800;
          bp.Q.value = 2.2;
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.28, now + off);
          ng.gain.exponentialRampToValueAtTime(0.001, now + off + 0.075);
          n.connect(bp);
          bp.connect(ng);
          ng.connect(this.master);
          n.start(now + off);
        });
      }
    }

    playEquip() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer(0.11);
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(850, now);
      bp.frequency.exponentialRampToValueAtTime(2100, now + 0.09);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      n.start(now);

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(320, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
      g.gain.setValueAtTime(0.12, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + 0.04);
      osc.stop(now + 0.11);
    }

    // ===== Phase 6 Adaptive Procedural Combat BGM & Spike/Edit SFX =====
    startCombatBgm() {
      if (!this.ctx || !this.bgmEnabled || this.bgmInterval) return;
      if (!this.bgmGain) {
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.15;
        this.bgmGain.connect(this.master);
      }
      this.bgmStep = 0;
      const bassNotes = [55.0, 55.0, 65.41, 55.0, 49.0, 49.0, 61.74, 55.0];
      const arpNotes = [220, 261.6, 329.6, 392.0, 440.0, 392.0, 329.6, 261.6];

      this.bgmInterval = setInterval(() => {
        if (!this.ctx || !this.enabled || !this.bgmEnabled || this.ctx.state !== "running") return;
        const now = this.ctx.currentTime;
        const step = this.bgmStep++ % 16;
        const lvl = this.bgmIntensity || 0;

        // Pulse bassline
        if (step % 2 === 0 || lvl >= 1) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          const lp = this.ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.value = lvl >= 2 ? 680 : lvl === 1 ? 420 : 260;
          osc.type = lvl >= 1 ? "sawtooth" : "triangle";
          osc.frequency.setValueAtTime(bassNotes[Math.floor(step / 2) % bassNotes.length] * (step % 4 === 2 && lvl >= 1 ? 1.5 : 1), now);
          g.gain.setValueAtTime(lvl >= 2 ? 0.24 : 0.18, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          osc.connect(lp);
          lp.connect(g);
          g.connect(this.bgmGain);
          osc.start(now);
          osc.stop(now + 0.13);
        }

        // Kick punch on beats 0, 4, 8, 12 during combat/climax
        if (lvl >= 1 && step % 4 === 0) {
          const kick = this.ctx.createOscillator();
          const kg = this.ctx.createGain();
          kick.type = "sine";
          kick.frequency.setValueAtTime(128, now);
          kick.frequency.exponentialRampToValueAtTime(34, now + 0.12);
          kg.gain.setValueAtTime(lvl >= 2 ? 0.48 : 0.32, now);
          kg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          kick.connect(kg);
          kg.connect(this.bgmGain);
          kick.start(now);
          kick.stop(now + 0.14);
        }

        // Crisp off-beat hi-hat
        if (lvl >= 1 && step % 2 === 1) {
          const hat = this.ctx.createBufferSource();
          hat.buffer = this.noiseBuffer(0.045);
          const hp = this.ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.value = 5200;
          const hg = this.ctx.createGain();
          hg.gain.setValueAtTime(0.08, now);
          hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          hat.connect(hp);
          hp.connect(hg);
          hg.connect(this.bgmGain);
          hat.start(now);
        }

        // High-tension climax synth arpeggio (Spike countdown / final 2 squads!)
        if (lvl >= 2 && step % 2 === 0) {
          const arp = this.ctx.createOscillator();
          const ag = this.ctx.createGain();
          arp.type = "square";
          arp.frequency.setValueAtTime(arpNotes[(step / 2) % arpNotes.length], now);
          const bp = this.ctx.createBiquadFilter();
          bp.type = "lowpass";
          bp.frequency.value = 1800;
          ag.gain.setValueAtTime(0.075, now);
          ag.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          arp.connect(bp);
          bp.connect(ag);
          ag.connect(this.bgmGain);
          arp.start(now);
          arp.stop(now + 0.12);
        }
      }, 135);
    }

    stopCombatBgm() {
      if (this.bgmInterval) {
        clearInterval(this.bgmInterval);
        this.bgmInterval = null;
      }
    }

    setBgmIntensity(level) {
      this.bgmIntensity = Math.max(0, Math.min(2, level || 0));
    }

    toggleBgm() {
      this.bgmEnabled = !this.bgmEnabled;
      if (this.bgmEnabled) this.startCombatBgm();
      else this.stopCombatBgm();
      return this.bgmEnabled;
    }

    playBuildEdit() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [520, 780].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + i * 0.04);
        g.gain.setValueAtTime(0.22, now + i * 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.08);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.04);
        osc.stop(now + i * 0.04 + 0.09);
      });
    }

    playSpikeBeep(urgency = 0) {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const freq = 880 + Math.min(1, urgency) * 680;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playSpikePlantComplete() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [440, 660, 880].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 1600;
        osc.frequency.setValueAtTime(f, now + i * 0.08);
        g.gain.setValueAtTime(0.24, now + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.28);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.3);
      });
    }

    playSpikeDefuseComplete() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [523, 659, 784, 1046].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.07);
        g.gain.setValueAtTime(0.26, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.35);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.38);
      });
    }

    playPurchase() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      const notes = [587.33, 783.99, 987.77, 1174.66, 1567.98];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i >= 3 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        g.gain.setValueAtTime(0.28, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.36);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.38);
      });
    }

    playError() {
      if (!this.ctx || !this.enabled) return;
      const now = this.ctx.currentTime;
      [210, 165].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 650;
        osc.frequency.setValueAtTime(f, now + i * 0.09);
        g.gain.setValueAtTime(0.22, now + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.14);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.16);
      });
    }
  }

  window.Aapex.Audio = new SoundEngine();
})();
