window.Aapex = window.Aapex || {};

(function () {
  const { Config, Audio, GameMap, Player, BotManager, GameUI, VfxEngine, CombatSystem } = window.Aapex;

  // Graphic quality presets ("lite_uhd" | "ultra_hd" | "high" | "balanced" | "ultra_lite" | "super_turbo")
  const QUALITY_PRESETS = {
    lite_uhd:    { renderScale: 1.00, maxDpr: 1.00, maxParticles: 55,  farDay: 460, farHorror: 150, flashDist: 52, noToneMap: false, noShells: true,  exposure: 1.22, menuDt: 0.040 },
    ultra_hd:    { renderScale: 1.50, maxDpr: 2.00, maxParticles: 210, farDay: 620, farHorror: 220, flashDist: 68, noToneMap: false, noShells: false, exposure: 1.22, menuDt: 0.025 },
    high:        { renderScale: 1.25, maxDpr: 1.50, maxParticles: 160, farDay: 560, farHorror: 200, flashDist: 62, noToneMap: false, noShells: false, exposure: 1.20, menuDt: 0.033 },
    balanced:    { renderScale: 1.00, maxDpr: 1.15, maxParticles: 100, farDay: 420, farHorror: 160, flashDist: 52, noToneMap: false, noShells: false, exposure: 1.15, menuDt: 0.050 },
    ultra_lite:  { renderScale: 0.65, maxDpr: 1.00, maxParticles: 40,  farDay: 250, farHorror: 120, flashDist: 40, noToneMap: true,  noShells: true,  exposure: 1.00, menuDt: 0.083 },
    super_turbo: { renderScale: 0.55, maxDpr: 1.00, maxParticles: 24,  farDay: 200, farHorror: 110, flashDist: 36, noToneMap: true,  noShells: true,  exposure: 1.00, menuDt: 0.083 }
  };

  class AapexGame {
    constructor() {
      this.container = document.getElementById("canvas-container");
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0xd29c78);
      this.scene.fog = new THREE.FogExp2(0xb89c88, 0.0020);

      this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.08, 440);
      this.scene.add(this.camera);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = false;
      if (THREE.ACESFilmicToneMapping) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.18;
      }
      this.container.appendChild(this.renderer.domElement);

      this.daySky = window.Aapex.Textures ? window.Aapex.Textures.createSkyDome(this.scene) : null;
      this.nightSky = window.Aapex.Textures ? window.Aapex.Textures.createNightSkyDome(this.scene) : null;

      this.setupLights();

      // Core modular subsystems
      this.map = new GameMap(this.scene);
      this.vfx = new VfxEngine(this.scene, this.camera);
      this.player = new Player(this.camera, this.scene, this.map);
      this.player.onVfx = (type, pos, extra) => this.handlePlayerVfx(type, pos, extra);
      this.bots = new BotManager(this.scene, this.map);
      this.ui = new GameUI();
      this.combat = new CombatSystem(this);

      // Performance telemetry & restore saved settings (Smart Ultra-Lite x Ultra-HD default)
      const savedSettings = window.Aapex.Career ? window.Aapex.Career.getSettings() : { quality: "lite_uhd", sensitivity: 1.0, bgmEnabled: true };
      this.qualityMode = savedSettings.quality || "lite_uhd";
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      this.currentFps = 60;
      this.setQualityMode(this.qualityMode);
      this.player.sensitivity = savedSettings.sensitivity || 1.0;
      Audio.bgmEnabled = typeof savedSettings.bgmEnabled === "boolean" ? savedSettings.bgmEnabled : true;

      // Apex Grappling Hook 3D wire
      const grapGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      this.grappleLine = new THREE.Line(
        grapGeo,
        new THREE.LineBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.95 })
      );
      this.grappleLine.visible = false;
      this.scene.add(this.grappleLine);

      // Dropship 3D visual
      this.dropshipMesh = this.buildDropshipMesh();
      this.scene.add(this.dropshipMesh);

      // Scratch vectors for zero-GC update loops
      this._tmpV = new THREE.Vector3();
      this._handOffset = new THREE.Vector3(0.22, -0.18, 0);

      // Match state
      this.state = "menu"; // menu | playing | paused | loot | weaponSelect | ended
      this.mode = "br";
      this.matchTime = 0;
      this.ringTickAccum = 0;
      this.nearestInteract = null;
      this.squadIntroTimer = 0;
      this.healKeyDownTime = 0;
      this.healKeyHeld = false;
      this.reviveProgress = 0;
      this.reviveTarget = null;
      this.eKeyHeld = false;
      this.lastKillLeaderName = "";
      this.wraithWarnCooldown = 0;
      this.horrorActive = false;
      this.flashlightOn = true;
      this.nextThunderTimer = 14;
      this.nextWhisperTimer = 18;
      this.heartbeatTimer = 0;
      this.horrorVoiceCooldown = 0;
      this.droneHealAccum = 0;
      this.hitStopTimer = 0;
      this.spikeState = {
        active: false, round: 1, atkWins: 0, defWins: 0,
        planted: false, plantPos: null, plantSite: null,
        plantProgress: 0, fuseTimer: 25, beepTimer: 0,
        defuseProgress: 0, roundResetTimer: 0, roundBanner: ""
      };
      this.zombieState = { wave: 1, maxWaves: 500, waveDelayTimer: 0, kills: 0 };
      this.startZombieWave = 1;
      this.chatReplyTimers = [];
      this.menuRenderAccum = 0;

      this.ui.onAfterQuickSwap = () => {
        this.state = "playing";
        this.requestLock();
      };
      this.ui.onQualityChange = (mode) => this.setQualityMode(mode);

      this.keys = {
        w: false, a: false, s: false, d: false,
        shift: false, crouch: false, crouchPressed: false,
        jump: false, jumpPressed: false
      };

      this.bindEvents();
      this.ui.initMenu(
        (mode, legendId, loadout, horrorOpt, startWave) => this.startMatch(mode, legendId, loadout, startWave),
        (sens) => { this.player.sensitivity = sens; }
      );

      // Build background preview map so lobby looks alive
      this.map.build("br");

      this.lastTime = performance.now();
      this.animate = this.animate.bind(this);
      requestAnimationFrame(this.animate);
    }

    setQualityMode(mode) {
      const preset = QUALITY_PRESETS[mode] || QUALITY_PRESETS.lite_uhd;
      this.qualityMode = QUALITY_PRESETS[mode] ? mode : "lite_uhd";
      const dpr = window.devicePixelRatio || 1;
      const pr = preset.renderScale === 1.0 && preset.maxDpr === 1.0
        ? 1.0
        : preset.renderScale >= 1.0
        ? Math.min(preset.maxDpr || 1.5, Math.max(dpr, preset.renderScale))
        : Math.min(dpr, 1.0) * preset.renderScale;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      if (THREE.ACESFilmicToneMapping) {
        this.renderer.toneMapping = preset.noToneMap ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = preset.noToneMap ? 1.0 : (preset.exposure || 1.20);
      }
      if (this.vfx) this.vfx.setMaxParticles(preset.maxParticles);
      if (this.flashlight) this.flashlight.distance = preset.flashDist;
      this.camera.far = preset.farDay;
      this.camera.updateProjectionMatrix();
    }

    setupLights() {
      this.hemiLight = new THREE.HemisphereLight(0xdff0ff, 0x705842, 0.78);
      this.scene.add(this.hemiLight);

      this.dirLight = new THREE.DirectionalLight(0xfff1dc, 0.92);
      this.dirLight.position.set(85, 140, 65);
      this.dirLight.castShadow = false;
      this.scene.add(this.dirLight);

      // Cool sky rim DirectionalLight for crisp 3D depth on weapons, characters & buildings
      this.rimLight = new THREE.DirectionalLight(0x88ccff, 0.36);
      this.rimLight.position.set(-85, 65, -75);
      this.rimLight.castShadow = false;
      this.scene.add(this.rimLight);

      // Camera-mounted flashlight for Horror Night
      this.flashlight = new THREE.SpotLight(0xfff2dc, 0, 44, Math.PI / 5.0, 0.45, 1.15);
      this.flashlight.position.set(0.18, -0.1, 0);
      this.flashlightTarget = new THREE.Object3D();
      this.flashlightTarget.position.set(0, 0, -12);
      this.camera.add(this.flashlight);
      this.camera.add(this.flashlightTarget);
      this.flashlight.target = this.flashlightTarget;
    }

    applyAtmosphere(isHorror) {
      this.horrorActive = !!isHorror;
      // Bright, crisp daylight visibility always (horror is visual & audio effects only!)
      if (this.daySky) this.daySky.visible = true;
      if (this.nightSky) this.nightSky.visible = false;
      const preset = QUALITY_PRESETS[this.qualityMode] || QUALITY_PRESETS.ultra_lite;
      this.camera.far = preset.farDay;
      this.camera.updateProjectionMatrix();

      this.scene.background = new THREE.Color(0xd29c78);
      this.scene.fog = new THREE.FogExp2(0xb89c88, 0.0016);
      this.hemiLight.color.setHex(0xdff0ff);
      this.hemiLight.groundColor.setHex(0x705842);
      this.hemiLight.intensity = 0.84;
      this.dirLight.color.setHex(0xfff1dc);
      this.dirLight.intensity = 1.02;
      if (this.rimLight) this.rimLight.intensity = 0.42;
      this.flashlightOn = false;
      this.flashlight.intensity = 0;

      const vig = document.getElementById("fx-horror-vignette");
      if (isHorror) {
        this.nextThunderTimer = 8 + Math.random() * 10;
        this.nextWhisperTimer = 10 + Math.random() * 10;
        if (vig) vig.classList.add("active");
        Audio.startHorrorDrone();
      } else {
        if (vig) { vig.classList.remove("active"); vig.classList.remove("danger"); }
        document.getElementById("horror-warning")?.classList.add("hidden");
        Audio.stopHorrorDrone();
      }
    }

    buildDropshipMesh() {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(7, 3.2, 16),
        new THREE.MeshPhongMaterial({ color: 0x3b4452, shininess: 22 })
      );
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(18, 0.6, 5),
        new THREE.MeshPhongMaterial({ color: 0xe5322c, shininess: 20 })
      );
      const thruster = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.4, 2, 10),
        new THREE.MeshBasicMaterial({ color: 0x38e8ff })
      );
      thruster.rotation.x = Math.PI / 2;
      thruster.position.z = -8.5;
      g.add(hull, wing, thruster);
      g.visible = false;
      return g;
    }

    clearProjectiles() {
      this.combat.clear();
      this.vfx.clear();
    }

    startMatch(mode, legendId, loadout = null, startWave = 1) {
      Audio.init();
      this.mode = mode;
      this.state = "playing";
      this.matchTime = 0;
      this.clearProjectiles();

      const zWave = mode === "zombie_wave" ? Math.max(1, Math.min(500, Math.floor(Number(startWave) || 1))) : 1;
      this.startZombieWave = zWave;

      const useHorror = true; // Horror atmosphere always enabled by default!
      const rules = window.Aapex.Career ? window.Aapex.Career.getRules() : { botDifficulty: "normal", ringSpeed: 1.0, shadowCount: 6, startShield: 1, gravityScale: 1.0 };
      this.map.build(mode, useHorror, rules);
      this.player.reset(legendId, mode === "horror" ? "br" : mode, loadout || this.ui.selectedLoadout, rules);
      this.bots.spawnForMatch(mode, legendId, useHorror, rules, zWave);
      this.activeRules = rules;
      this.ui.pings = [];
      this.applyAtmosphere(useHorror);

      this.ui.menuScreen.classList.add("hidden");
      this.ui.resultScreen.classList.add("hidden");
      this.ui.pauseModal.classList.add("hidden");
      this.ui.closeLootModal();
      if (this.ui.weaponModal) this.ui.weaponModal.classList.add("hidden");
      this.ui.hud.classList.remove("hidden");
      this.clearChatTimers();
      if (this.ui.resetChat) {
        this.ui.resetChat();
        this.ui.addChatMessage("SYSTEM", "チャット有効：[Enter] または [Y] で入力・送信できます", "system");
      }
      this.lastKillLeaderName = "";
      this.reviveProgress = 0;
      this.reviveTarget = null;
      if (this.grappleLine) this.grappleLine.visible = false;
      Audio.setBgmIntensity(mode === "spike" ? 1 : 0);
      Audio.startCombatBgm();

      if (mode === "zombie_wave") {
        this.spikeState.active = false;
        this.zombieState = { wave: zWave, maxWaves: 500, waveDelayTimer: 0, kills: 0 };
        if (window.Aapex.Career) {
          window.Aapex.Career.recordZombieWave(zWave);
          this.ui.renderCoinsDisplay();
        }
        if (zWave >= 100) {
          this.player.shield = this.player.maxShield;
          this.player.ammo.light += 600;
          this.player.ammo.heavy += 600;
          this.player.ammo.energy += 600;
          this.player.ammo.shotgun += 120;
          this.player.ammo.sniper += 120;
        }
        this.squadIntroTimer = 0;
        this.ui.hideSquadIntro();
        this.requestLock();
        const waveTotal = this.bots.getZombieWaveTotal(zWave);
        const bossNote = (zWave % 10 === 0) ? " ☠ ボス出現！" : "";
        this.ui.showBanner(`☣ ZOMBIE SURVIVAL — WAVE ${zWave} / 500 開始！全${waveTotal.toLocaleString("ja-JP")}体（ソロ・×1.5倍増）${bossNote}`);
      } else if (mode === "zombie_boss") {
        this.spikeState.active = false;
        this.zombieState = { wave: 1, maxWaves: 1, waveDelayTimer: 0, kills: 0 };
        this.squadIntroTimer = 0;
        this.ui.hideSquadIntro();
        this.requestLock();
        this.ui.showBanner("☠ BOSS RAID（ソロ）— 巨大ネクロン・オーバーロードを討伐せよ！");
      } else if (mode === "spike") {
        this.spikeState = {
          active: true, round: 1, atkWins: 0, defWins: 0,
          planted: false, plantPos: null, plantSite: null,
          plantProgress: 0, fuseTimer: 25, beepTimer: 0,
          defuseProgress: 0, roundResetTimer: 0, roundBanner: ""
        };
        this.squadIntroTimer = 0;
        this.ui.hideSquadIntro();
        this.requestLock();
        this.ui.showBanner("⚡ SPIKE RUSH — SITE A / B で [E]長押し設置（3本先取）！");
      } else if (mode === "range") {
        this.spikeState.active = false;
        this.squadIntroTimer = 0;
        this.ui.hideSquadIntro();
        this.requestLock();
        this.ui.showBanner("⚡ 射撃訓練場 — 全35武器・ホラーエフェクト＆キャラコン練習！");
      } else {
        this.spikeState.active = false;
        const allyLegs = this.bots.bots
          .filter((b) => b.isAlly)
          .map((b) => Config.LEGENDS[b.legendId])
          .filter(Boolean);
        this.ui.showSquadIntro(Config.LEGENDS[legendId], allyLegs);
        this.squadIntroTimer = 2.6;
        Audio.playSquadWipe();
      }
    }

    returnToLobby() {
      this.state = "menu";
      this.spikeState.active = false;
      this.clearChatTimers();
      if (this.ui.setChatOpen) this.ui.setChatOpen(false);
      this.ui.updateSpikeHud(null);
      if (this.ui.updateZombieHud) this.ui.updateZombieHud("menu", null, this.bots);
      Audio.stopCombatBgm();
      this.applyAtmosphere(false);
      if (document.pointerLockElement) document.exitPointerLock();
      this.ui.hud.classList.add("hidden");
      this.ui.pauseModal.classList.add("hidden");
      this.ui.resultScreen.classList.add("hidden");
      this.ui.closeLootModal();
      this.ui.menuScreen.classList.remove("hidden");
      if (this.ui.renderCareerHeader) this.ui.renderCareerHeader();
      if (this.ui.renderCoinsDisplay) this.ui.renderCoinsDisplay();
      if (this.ui.renderLoadoutPreview) this.ui.renderLoadoutPreview();
    }

    triggerHitStop(sec = 0.032) {
      this.hitStopTimer = Math.max(this.hitStopTimer, sec);
    }

    requestLock() {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        try {
          const p = el.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch (_) {}
      }
    }

    handlePlayerVfx(type, pos, extra) {
      const vfx = this.vfx;
      if (type === "muzzle") {
        const sp = extra && extra.spec;
        const dir = (extra && extra.dir) || this._tmpV.set(0, 0, -1);
        const col = sp && sp.isEnergy ? 0x38f8ff : sp && (sp.isCarePackage || sp.sniperScope) ? 0xffe066 : 0xffbe4a;
        const heavy = !!(sp && (sp.pellets > 1 || sp.sniperScope || sp.isCarePackage));
        // Flash via single shared fxLight (replaces per-weapon PointLights!)
        vfx.triggerLight(pos, col, heavy ? 5.5 : 3.6, heavy ? 16 : 12, 0.08);
        const preset = QUALITY_PRESETS[this.qualityMode] || QUALITY_PRESETS.ultra_lite;
        const count = preset.noShells ? 1 : (heavy ? 3 : 2);
        for (let i = 0; i < count; i++) {
          const mat = new THREE.MeshBasicMaterial({
            color: col, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
          });
          const mesh = new THREE.Mesh(vfx.geo.spark, mat);
          mesh.position.copy(pos);
          mesh.scale.setScalar(0.55 + Math.random() * 0.45);
          const v = dir.clone().multiplyScalar(14 + Math.random() * 10);
          v.x += (Math.random() - 0.5) * 4.5;
          v.y += (Math.random() - 0.5) * 4.5;
          v.z += (Math.random() - 0.5) * 4.5;
          mesh.lookAt(this._tmpV.copy(pos).add(v));
          vfx.pushParticle({ mesh, kind: "spark", life: 0.11, maxLife: 0.11, vel: v, gravity: 4 });
        }
        if (heavy && !preset.noShells) {
          this.ui.triggerMuzzleVignette(sp.isEnergy ? "rgba(56, 248, 255, 0.34)" : "rgba(255, 195, 75, 0.38)");
        }
        // Phase 2: soft muzzle smoke + spinning 3D shell casing ejection (skipped in turbo/ultra-lite)
        if (sp && !sp.isSlash && !preset.noShells) {
          vfx.spawnMuzzleSmoke(pos, dir);
          if (!sp.isEnergy && !sp.isRocket) {
            vfx.spawnShellCasing(pos, extra && extra.rightAxis, extra && extra.upAxis, dir, sp.ammoType === "shotgun");
          }
        }
      } else if (type === "scanWave") {
        const c = new THREE.Vector3(pos.x, pos.y + 1.2, pos.z);
        vfx.spawnDomePulse(c, 0xff7a1a, 1.0, 78.0, 0.95, 0.34);
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.3, pos.z), 0xffaa2b, 1.0, 82.0, 0.95);
        vfx.spawnSparkBurst(c, 0xff8c2b, 14, 10, 22, 0.3, 0.65, -2, "spark", 1.2);
        vfx.triggerLight(c, 0xff7a1a, 10.0, 42, 0.55);
        this.ui.triggerScanPulse();
      } else if (type === "voidBurst" || type === "portalWarp") {
        const c = new THREE.Vector3(pos.x, pos.y + 1.0, pos.z);
        vfx.spawnDomePulse(c, 0x9b64ff, 0.5, 5.2, 0.48, 0.58);
        vfx.spawnRingWave(c, 0xd4a6ff, 0.4, 6.4, 0.52);
        vfx.spawnSparkBurst(c, 0xb86bff, 14, 5, 13, 0.35, 0.72, -3, "shard", 0.9);
        vfx.triggerLight(c, 0x9b64ff, 8.5, 24, 0.42);
      } else if (type === "stimBurst") {
        const c = new THREE.Vector3(pos.x, pos.y + 1.0, pos.z);
        vfx.spawnRingWave(c, 0x3ef068, 0.4, 5.2, 0.38);
        vfx.spawnSparkBurst(c, 0x69ff97, 12, 6, 14, 0.25, 0.52, -2, "spark", 1.1);
        vfx.triggerLight(c, 0x3ef068, 7.5, 20, 0.32);
      } else if (type === "beastBurst") {
        const c = new THREE.Vector3(pos.x, pos.y + 1.2, pos.z);
        vfx.spawnDomePulse(c, 0xff2028, 0.6, 8.5, 0.55, 0.55);
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.25, pos.z), 0xff3b2f, 0.6, 9.5, 0.58);
        vfx.spawnSparkBurst(c, 0xff3b2f, 16, 6, 16, 0.38, 0.78, -3, "ember", 1.0);
        vfx.triggerLight(c, 0xff2028, 10.0, 32, 0.5);
      } else if (type === "jumpPadLaunch" || type === "superglide" || type === "wallBounce") {
        const col = type === "superglide" ? 0xffe44d : type === "wallBounce" ? 0x38e8ff : 0x3ef068;
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.2, pos.z), col, 0.4, type === "jumpPadLaunch" ? 5.6 : 4.2, 0.38);
        vfx.spawnSparkBurst(this._tmpV.set(pos.x, pos.y + 0.4, pos.z), col, 10, 5, 13, 0.2, 0.44, 6, "spark", 1.0);
        vfx.triggerLight(pos, col, 6.0, 18, 0.25);
      } else if (type === "evoLevelUp") {
        const hex = extra && extra.color ? new THREE.Color(extra.color).getHex() : 0xffd54a;
        const c = new THREE.Vector3(pos.x, pos.y + 1.0, pos.z);
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.25, pos.z), hex, 0.5, 7.2, 0.62);
        vfx.spawnDomePulse(c, hex, 0.5, 4.8, 0.45, 0.5);
        vfx.spawnSparkBurst(c, hex, 16, 4, 12, 0.45, 0.9, -4, "ember", 0.95);
        vfx.triggerLight(c, hex, 9.5, 28, 0.52);
        this.ui.triggerEvoFlash((extra && extra.color) || "#ffd54a");
      } else if (type === "healComplete") {
        const it = extra || {};
        const hex = it.shield > 0 && it.hp > 0 ? 0xd977ff : it.shield > 0 ? 0x38e8ff : 0x3ef068;
        const cssCol = it.shield > 0 && it.hp > 0 ? "#d977ff" : it.shield > 0 ? "#38e8ff" : "#3ef068";
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.25, pos.z), hex, 0.4, 4.8, 0.45);
        vfx.spawnSparkBurst(this._tmpV.set(pos.x, pos.y + 1.0, pos.z), hex, 10, 3, 9, 0.35, 0.72, -5, "ember", 0.75);
        vfx.triggerLight(this._tmpV.set(pos.x, pos.y + 1.2, pos.z), hex, 6.5, 18, 0.32);
        this.ui.triggerHealBurst(cssCol);
      } else if (type === "meleeSlash") {
        vfx.spawnRingWave(pos, 0xffffff, 0.2, 1.9, 0.22, 0, Math.random() * Math.PI);
        vfx.spawnSparkBurst(pos, 0xffd54a, 6, 4, 10, 0.12, 0.24, 6, "spark", 0.85);
      } else if (type === "grapple") {
        vfx.spawnRingWave(pos, 0x38e8ff, 0.3, 2.6, 0.28, 0, Math.random() * Math.PI);
        vfx.spawnSparkBurst(pos, 0x80f8ff, 10, 4, 11, 0.16, 0.34, 8, "spark", 0.9);
        vfx.triggerLight(pos, 0x38e8ff, 6.0, 16, 0.22);
      } else if (type === "windDash") {
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.8, pos.z), 0x38e8ff, 0.4, 5.2, 0.34);
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 1.2, pos.z), 0xe0ffff, 0.3, 3.8, 0.28, -Math.PI / 3, 0.4);
        vfx.spawnSparkBurst(this._tmpV.set(pos.x, pos.y + 1.0, pos.z), 0x38e8ff, 12, 7, 16, 0.2, 0.45, 3, "spark", 1.15);
        vfx.triggerLight(this._tmpV.set(pos.x, pos.y + 1.0, pos.z), 0x38e8ff, 8.0, 22, 0.3);
      } else if (type === "domeDeploy") {
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.2, pos.z), 0xffd54a, 0.8, 7.6, 0.55);
        vfx.spawnSparkBurst(this._tmpV.set(pos.x, pos.y + 1.2, pos.z), 0xffe46b, 14, 4, 12, 0.3, 0.6, -2, "ember", 1.0);
        vfx.triggerLight(this._tmpV.set(pos.x, pos.y + 2.0, pos.z), 0xffd54a, 10.0, 28, 0.48);
      } else if (type === "droneDeploy") {
        vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.2, pos.z), 0xff4fd8, 0.5, 7.4, 0.5);
        vfx.spawnSparkBurst(this._tmpV.set(pos.x, pos.y + 1.3, pos.z), 0x69ff97, 12, 3, 9, 0.35, 0.72, -5, "ember", 0.9);
        vfx.triggerLight(this._tmpV.set(pos.x, pos.y + 1.5, pos.z), 0xff4fd8, 8.0, 22, 0.38);
      } else if (type === "missileSwarm" || type === "orbitalStrike") {
        this.combat.scheduleSkyStrikes(type, pos);
      } else if (type === "novaUlt") {
        for (const a of this.bots.bots) {
          if (a.isAlly && a.alive) {
            a.hp = a.maxHp;
            a.shield = a.maxShield;
            a.downed = false;
            if (a.parts && a.parts.kdShield) a.parts.kdShield.visible = false;
          }
        }
        this.bots.respawnDeadAllies(pos);
        const dx = pos.x - Math.sin(this.player.yaw) * 3.2;
        const dz = pos.z - Math.cos(this.player.yaw) * 3.2;
        const dy = this.map.getTerrainHeight(dx, dz);
        this.map.spawnLootItem(dx, dy + 0.1, dz, { kind: "shield", level: 5 });
        this.map.spawnLootItem(dx + 1.1, dy + 0.1, dz, { kind: "heal", id: "phoenix", count: 1 });
        this.map.spawnLootItem(dx - 1.1, dy + 0.1, dz, { kind: "heal", id: "battery", count: 2 });
        vfx.spawnKillExplosion(pos, false, this.player, this.ui);
        vfx.spawnDomePulse(this._tmpV.set(pos.x, pos.y + 1.0, pos.z), 0xff4fd8, 0.8, 12.0, 0.68, 0.52);
        vfx.triggerLight(this._tmpV.set(pos.x, pos.y + 2.5, pos.z), 0xff4fd8, 14.0, 42, 0.65);
        this.ui.triggerEvoFlash("#ff4fd8");
      } else if (type === "trail") {
        const kind = extra && extra.kind;
        const col = kind === "skydive" ? (Math.random() < 0.5 ? 0x38e8ff : 0xff7a1a)
          : kind === "jetpack" ? 0x38e8ff
          : kind === "void" ? 0xa864ff
          : kind === "stim" ? 0x3ef068
          : 0xffd896;
        const mat = new THREE.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false
        });
        const mesh = new THREE.Mesh(vfx.geo.orb, mat);
        mesh.position.set(
          pos.x + (Math.random() - 0.5) * 0.55,
          pos.y + (kind === "slide" ? 0.18 : 0.75 + Math.random() * 0.6),
          pos.z + (Math.random() - 0.5) * 0.55
        );
        const startS = kind === "skydive" ? 1.15 : 0.45;
        mesh.scale.setScalar(startS);
        vfx.pushParticle({
          mesh, kind: "expand", life: kind === "skydive" ? 0.48 : 0.26, maxLife: kind === "skydive" ? 0.48 : 0.26,
          startScale: startS, endScale: startS * 0.15, startOpacity: 0.72
        });
      }
    }

    findNearestInteractable() {
      if (this.player.inDropship || this.player.skydiving) return null;
      const pPos = this.player.pos;
      if (this.map.mode === "spike" && !this.spikeState.planted && this.map.spikeSites) {
        for (const st of this.map.spikeSites) {
          if (Math.hypot(pPos.x - st.x, pPos.z - st.z) <= st.radius) {
            return { type: "spikePlant", ref: st, label: `<kbd>E</kbd> 長押しで ${st.label} にスパイク設置` };
          }
        }
      }
      let best = null;
      let bestScore = 3.6;

      for (const b of this.bots.bots) {
        if (b.isAlly || !b.alive || !b.downed) continue;
        if (Math.hypot(pPos.x - b.pos.x, pPos.z - b.pos.z) < 3.6 && Math.abs(pPos.y - b.pos.y) < 2.2) {
          return { type: "finisher", ref: b, label: `<kbd>E</kbd> 💀 フィニッシャー（処刑でシールド全回復！）` };
        }
      }
      for (const a of this.bots.bots) {
        if (!a.isAlly || !a.alive || !a.downed) continue;
        if (Math.hypot(pPos.x - a.pos.x, pPos.z - a.pos.z) < 3.6 && Math.abs(pPos.y - a.pos.y) < 2.2) {
          return { type: "revive", ref: a, label: `<kbd>E</kbd> 長押しで ${a.name} を蘇生` };
        }
      }
      for (const rb of this.map.respawnBeacons) {
        if (rb.used) continue;
        if (Math.hypot(pPos.x - rb.x, pPos.z - rb.z) < 4.2 && Math.abs(pPos.y - rb.y) < 2.6) {
          const deadAlly = this.bots.bots.some((b) => b.isAlly && !b.alive);
          if (deadAlly || this.map.mode === "range") {
            return { type: "beacon", ref: rb, label: `<kbd>E</kbd> リスポーンビーコンを起動` };
          }
        }
      }
      for (const bin of this.map.supplyBins) {
        if (bin.opened) continue;
        const d = Math.hypot(pPos.x - bin.x, pPos.z - bin.z);
        if (d < bestScore && Math.abs(pPos.y - bin.y) < 2.5) {
          bestScore = d;
          best = { type: "bin", ref: bin, label: `<kbd>E</kbd> サプライボックスを開ける` };
        }
      }
      for (const db of this.map.deathBoxes) {
        if (db.items.length === 0) continue;
        const d = Math.hypot(pPos.x - db.x, pPos.z - db.z);
        if (d < bestScore && Math.abs(pPos.y - db.y) < 2.5) {
          bestScore = d;
          best = { type: "deathbox", ref: db, label: `<kbd>E</kbd> ${db.ownerName} のデスボックス（アーマースワップ）` };
        }
      }
      for (let i = 0; i < this.map.lootItems.length; i++) {
        const lt = this.map.lootItems[i];
        const d = Math.hypot(pPos.x - lt.x, pPos.z - lt.z);
        if (d < 2.9 && Math.abs(pPos.y - lt.y) < 2.4 && d < bestScore) {
          bestScore = d;
          best = { type: "loot", ref: lt, index: i, label: `<kbd>E</kbd> ${lt.label} を拾う` };
        }
      }
      if (!best && !this.player.ziplineState) {
        for (const zip of this.map.ziplines) {
          const ab = new THREE.Vector3().subVectors(zip.end, zip.start);
          const ap = new THREE.Vector3().subVectors(pPos, zip.start);
          ap.y += 1.1;
          const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq()));
          const closest = new THREE.Vector3().copy(zip.start).addScaledVector(ab, t);
          if (closest.distanceTo(this._tmpV.set(pPos.x, pPos.y + 1.1, pPos.z)) < 3.1) {
            best = {
              type: "zipline",
              label: zip.isJumpTower ? `<kbd>E</kbd> ジャンプタワーで上空へ再降下！` : `<kbd>E</kbd> ジップラインに乗る`
            };
            break;
          }
        }
      }
      return best;
    }

    handleInteract() {
      if (this.player.inDropship) { this.player.launchFromDropship(); return; }
      if (this.player.ziplineState) { this.player.tryAttachZipline(); return; }
      const target = this.nearestInteract;
      if (!target) return;

      if (target.type === "finisher") {
        const victim = target.ref;
        this.player.shield = this.player.maxShield;
        this.player.addScreenShake(0.55);
        Audio.playFinisher();
        this.ui.triggerEvoFlash("#38e8ff");
        this.ui.showBanner(`💀 FINISHER! ${victim.name} を処刑・シールド全回復！`);
        this.bots.eliminateBot(victim, { name: "YOU (FINISHER)", isPlayer: true }, {
          isPlayerAlive: () => this.player.alive,
          onKillFeed: (msg) => this.ui.addKillFeed(msg),
          onBanner: (msg) => this.ui.showBanner(msg)
        });
        this.combat.onPlayerAchievedKill(victim, !!victim.isDummy);
      } else if (target.type === "bin") {
        this.player.mats = Math.min(999, this.player.mats + 40);
        this.map.openSupplyBin(target.ref);
        Audio.playSlide();
      } else if (target.type === "beacon") {
        const rb = target.ref;
        const revived = this.bots.respawnDeadAllies(new THREE.Vector3(rb.x, rb.y, rb.z));
        if (this.map.mode !== "range") { rb.used = true; rb.orb.visible = false; rb.beam.visible = false; }
        Audio.playSuperglide();
        this.ui.sayVoiceline(this.player.legend, "respawn");
        this.ui.showBanner(revived > 0 ? `味方 ${revived}名 がリスポーン降下！` : "リスポーンビーコン作動テスト完了！");
      } else if (target.type === "revive") {
        this.reviveTarget = target.ref;
      } else if (target.type === "zipline") {
        this.player.tryAttachZipline();
      } else if (target.type === "loot") {
        this.applyLootData(target.ref.data);
        this.map.group.remove(target.ref.mesh);
        this.map.lootItems.splice(target.index, 1);
        Audio.playHealComplete();
      } else if (target.type === "deathbox") {
        this.state = "loot";
        if (document.pointerLockElement) document.exitPointerLock();
        this.ui.openLootModal(target.ref, this.player, (box, idx) => {
          const item = box.items[idx];
          if (!item) return;
          this.applyLootData(item);
          box.items.splice(idx, 1);
          Audio.playHealComplete();
        });
      }
    }

    applyLootData(data) {
      if (data.kind === "weapon") {
        const curSlot = this.player.activeSlot < 0 ? 0 : this.player.activeSlot;
        const otherSlot = curSlot === 0 ? 1 : 0;
        if (!this.player.weapons[otherSlot]) {
          this.player.weapons[otherSlot] = this.player.makeWeaponSlot(data.id);
          this.player.switchWeapon(otherSlot);
        } else {
          this.player.weapons[curSlot] = this.player.makeWeaponSlot(data.id);
          this.player.buildWeaponViewModel();
        }
        const spec = Config.WEAPONS[data.id];
        this.player.ammo[spec.ammoType] = (this.player.ammo[spec.ammoType] || 0) + spec.magSize * 2;
      } else if (data.kind === "shield") {
        const newMax = Config.SHIELD_TIERS[data.level].max;
        if (data.level >= this.player.shieldLevel || newMax > this.player.shield) {
          this.player.setShieldLevel(data.level, true);
        }
      } else if (data.kind === "heal") {
        this.player.heals[data.id] = (this.player.heals[data.id] || 0) + (data.count || 1);
      } else if (data.kind === "ordnance") {
        this.player.ordnance[data.id] = (this.player.ordnance[data.id] || 0) + (data.count || 1);
      } else if (data.kind === "ammo") {
        this.player.ammo[data.ammoType] = (this.player.ammo[data.ammoType] || 0) + data.count;
      }
    }

    placePing() {
      const origin = this.camera.position.clone();
      const dir = this.player.getLookDirection();
      for (const b of this.bots.bots) {
        if (!b.alive || b.isAlly || !b.deployed) continue;
        if (this.combat.segmentHitsCylinder(origin, dir, 140, b.pos, 1.35, 2.2)) {
          this.ui.addPing(b.pos, "⚠ 敵部隊を発見！", true);
          this.ui.sayVoiceline(this.player.legend, "pingEnemy");
          return;
        }
      }
      const wall = this.map.raycastSolid(origin, dir, 150);
      this.ui.addPing(wall ? wall.point : origin.clone().addScaledVector(dir, 45), "◆ ここへ移動しよう", false);
    }

    openInGameWeaponSelect() {
      this.state = "weaponSelect";
      this.player.isFiring = false;
      this.player.isAds = false;
      this.ui.pauseModal.classList.add("hidden");
      if (document.pointerLockElement) document.exitPointerLock();
      this.ui.openWeaponModal(
        this.player.activeSlot < 0 ? 0 : this.player.activeSlot,
        this.player.getCurrentWeapon()?.id || this.ui.selectedLoadout[0],
        (id0, id1) => this.player.equipLoadout(id0, id1),
        () => { this.state = "playing"; this.requestLock(); }
      );
    }

    bindEvents() {
      window.addEventListener("resize", () => {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      });

      document.addEventListener("mousemove", (e) => {
        if (this.state !== "playing") return;
        if (this.ui.wheelOpen) { this.ui.updateHealWheelMouse(e.movementX, e.movementY); return; }
        if (document.pointerLockElement !== this.renderer.domElement) return;
        const sens = 0.0021 * this.player.sensitivity * (this.player.isAds ? 0.55 : 1.0);
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = Math.max(-1.48, Math.min(1.48, this.player.pitch - e.movementY * sens));
        this.player.addLookSway(e.movementX, e.movementY);
      });

      this.renderer.domElement.addEventListener("mousedown", (e) => {
        if (this.squadIntroTimer > 0) {
          this.squadIntroTimer = 0;
          this.ui.hideSquadIntro();
          this.requestLock();
          this.ui.showBanner("ドロップシップ進行中 — [Space] で好きな地点へダイブ！");
          return;
        }
        if (this.state !== "playing") return;
        if (document.pointerLockElement !== this.renderer.domElement) { this.requestLock(); return; }
        if (e.button === 0) {
          if (this.player.activeSlot === -1) this.combat.triggerMelee();
          else this.player.isFiring = true;
        } else if (e.button === 2) {
          this.player.isAds = true;
        } else if (e.button === 1) {
          e.preventDefault();
          this.placePing();
        }
      });

      window.addEventListener("mouseup", (e) => {
        if (e.button === 0) this.player.isFiring = false;
        if (e.button === 2) this.player.isAds = false;
      });
      window.addEventListener("contextmenu", (e) => e.preventDefault());
      window.addEventListener("wheel", (e) => {
        if (this.state !== "playing" || e.deltaY === 0) return;
        this.player.switchWeapon(this.player.activeSlot === 0 ? 1 : 0);
      });

      window.addEventListener("keydown", (e) => {
        const code = e.code;
        const crModal = document.getElementById("career-rules-modal");
        if (crModal && !crModal.classList.contains("hidden") && code === "Escape") {
          e.preventDefault();
          crModal.classList.add("hidden");
          this.ui.renderCareerHeader();
          return;
        }
        const qModal = document.getElementById("quest-modal");
        if (qModal && !qModal.classList.contains("hidden") && code === "Escape") {
          e.preventDefault();
          qModal.classList.add("hidden");
          this.ui.renderQuestBadge();
          return;
        }
        if (this.ui.weaponModal && !this.ui.weaponModal.classList.contains("hidden") && (code === "Escape" || code === "KeyL")) {
          e.preventDefault();
          this.ui.closeWeaponModal();
          return;
        }
        if (this.state === "chat") {
          if (e.isComposing || e.keyCode === 229) return;
          if (code === "Enter") {
            e.preventDefault();
            this.submitChatMessage(this.ui.chatInput ? this.ui.chatInput.value : "");
          } else if (code === "Escape") {
            e.preventDefault();
            this.closeChat(true);
          }
          return;
        }
        if (this.state === "weaponSelect") return;
        if (this.state === "playing" && (code === "Enter" || code === "KeyY") && this.squadIntroTimer <= 0) {
          e.preventDefault();
          this.openChat();
          return;
        }
        if (code === "KeyL" && (this.state === "playing" || this.state === "paused")) {
          e.preventDefault();
          this.openInGameWeaponSelect();
          return;
        }
        if (this.state === "loot") {
          if (code === "Escape" || code === "KeyE" || code === "Tab") {
            e.preventDefault();
            this.ui.closeLootModal();
            this.state = "playing";
            this.requestLock();
          }
          return;
        }
        if (code === "Tab" && this.state === "playing") {
          e.preventDefault();
          this.state = "loot";
          if (document.pointerLockElement) document.exitPointerLock();
          this.ui.openLootModal(null, this.player, () => {});
          return;
        }
        if (code === "Escape" && this.state === "playing") {
          this.state = "paused";
          document.getElementById("pause-zombie-warp")?.classList.toggle("hidden", this.mode !== "zombie_wave");
          this.ui.pauseModal.classList.remove("hidden");
          return;
        }
        if (this.state !== "playing") return;

        if (code === "KeyW") this.keys.w = true;
        if (code === "KeyS") this.keys.s = true;
        if (code === "KeyA") this.keys.a = true;
        if (code === "KeyD") this.keys.d = true;
        if (code === "ShiftLeft" || code === "ShiftRight") this.keys.shift = true;
        if (code === "KeyC" || code === "ControlLeft") {
          if (!this.keys.crouch) this.keys.crouchPressed = true;
          this.keys.crouch = true;
        }
        if (code === "Space") {
          e.preventDefault();
          if (this.squadIntroTimer > 0) {
            this.squadIntroTimer = 0;
            this.ui.hideSquadIntro();
            this.requestLock();
            this.ui.showBanner("ドロップシップ進行中 — [Space] で好きな地点へダイブ！");
            return;
          }
          if (this.player.inDropship) this.player.launchFromDropship();
          else {
            if (!this.keys.jump) this.keys.jumpPressed = true;
            this.keys.jump = true;
          }
        }
        if (code === "KeyR") this.player.startReload();
        if (code === "Digit1") this.player.switchWeapon(0);
        if (code === "Digit2") this.player.switchWeapon(1);
        if (code === "Digit3") this.player.switchWeapon(-1);
        if (code === "Digit4" && !e.repeat) { this.healKeyHeld = true; this.healKeyDownTime = performance.now(); }
        if (code === "Digit5") this.player.cycleHealItem();
        if (code === "KeyG" && !e.repeat) {
          const ord = Config.ORDNANCE[this.player.selectedOrdIdx];
          if (ord && (this.player.ordnance[ord.id] || 0) > 0) this.player.aimingGrenade = true;
        }
        if (code === "KeyB") this.player.cycleOrdnance();
        if (code === "KeyV") this.combat.triggerMelee();
        if (code === "KeyQ") {
          const prevCd = this.player.tacCooldown;
          this.player.useTactical((msg) => this.ui.showBanner(msg));
          if (prevCd <= 0 && this.player.tacCooldown > 0) this.ui.sayVoiceline(this.player.legend, "tac");
        }
        if (code === "KeyZ") {
          const hadReady = this.player.ultCharge >= 100;
          this.player.useUltimate((msg) => this.ui.showBanner(msg));
          if (hadReady && this.player.ultCharge < 100) this.ui.sayVoiceline(this.player.legend, "ult");
        }
        if (code === "KeyE") { if (!this.eKeyHeld) this.handleInteract(); this.eKeyHeld = true; }
        if (code === "KeyT" && this.horrorActive) {
          this.flashlightOn = !this.flashlightOn;
          this.flashlight.intensity = this.flashlightOn ? 2.6 : 0;
          this.ui.showBanner(this.flashlightOn ? "🔦 懐中電灯 ON" : "懐中電灯 OFF");
        }
        if (code === "KeyF") this.placePing();

        // Crossover Hotkeys (Fortnite Wall / Ramp / Floor / Roof / Edit + Smoke + Grapple + BGM)
        if (code === "Digit6" || code === "Digit7" || code === "Digit8" || code === "Digit9") {
          if (this.player.mats >= 10) {
            this.player.mats -= 10;
            const kind = code === "Digit6" ? "wall" : code === "Digit7" ? "ramp" : code === "Digit8" ? "floor" : "roof";
            const bd = this.map.placeFortniteBuild(kind, this.player.pos, this.player.yaw);
            Audio.playBuildPlace();
            this.vfx.spawnSparkBurst(this._tmpV.set(bd.cx, bd.baseY + 1.5, bd.cz), 0x38d9ff, 10, 3, 9, 0.16, 0.34, 4, "spark", 0.9);
          } else {
            this.ui.showBanner("🪵 資材が足りません（サプライ箱・キルで+40/+50）");
          }
        }
        if (code === "KeyU") {
          const hit = this.map.raycastSolid(this.camera.position, this.player.getLookDirection(), 8.5);
          if (hit && hit.collider && hit.collider.buildRef && hit.collider.buildRef.type === "wall") {
            const label = this.map.editFortniteBuild(hit.collider.buildRef);
            if (label) {
              Audio.playBuildEdit();
              this.ui.showBanner(`🛠 建築編集: ${label}`);
            }
          }
        }
        if (code === "KeyM") {
          const on = Audio.toggleBgm();
          if (window.Aapex.Career) window.Aapex.Career.setSettings({ bgmEnabled: on });
          const btn = document.getElementById("btn-toggle-bgm");
          if (btn) { btn.textContent = on ? "🎵 BGM" : "🔇 OFF"; btn.classList.toggle("off", !on); }
          this.ui.showBanner(on ? "🎵 戦闘BGM ON" : "🔇 戦闘BGM OFF");
        }
        if (code === "KeyX") {
          if (this.player.smokeCharges > 0) {
            this.player.smokeCharges--;
            const eye = this.camera.position.clone();
            const dir = this.player.getLookDirection();
            const hit = this.map.raycastSolid(eye, dir, 28);
            const pt = hit ? hit.point.clone() : eye.clone().addScaledVector(dir, 18);
            pt.y = Math.max(this.map.getTerrainHeight(pt.x, pt.z), pt.y - 0.5);
            this.map.addSmokeOrb(pt);
            this.vfx.spawnRingWave(this._tmpV.set(pt.x, pt.y + 0.4, pt.z), 0xa864ff, 0.6, 7.2, 0.48);
            Audio.playSmokeDeploy();
            this.ui.showBanner("💨 スモーク展開！ 敵の視線・射撃を遮断");
          } else {
            this.ui.showBanner("💨 スモーク充電中...");
          }
        }
        if (code === "KeyH") this.player.tryGrapple((msg) => this.ui.showBanner(msg));
      });

      window.addEventListener("keyup", (e) => {
        const code = e.code;
        if (code === "KeyW") this.keys.w = false;
        if (code === "KeyS") this.keys.s = false;
        if (code === "KeyA") this.keys.a = false;
        if (code === "KeyD") this.keys.d = false;
        if (code === "ShiftLeft" || code === "ShiftRight") this.keys.shift = false;
        if (code === "KeyC" || code === "ControlLeft") this.keys.crouch = false;
        if (code === "Space") this.keys.jump = false;
        if (code === "KeyE") { this.eKeyHeld = false; this.reviveTarget = null; this.reviveProgress = 0; }
        if (code === "Digit4" && this.healKeyHeld) {
          this.healKeyHeld = false;
          if (this.ui.wheelOpen) {
            this.player.selectedHealIdx = this.ui.closeHealWheel();
            this.player.startHealing();
            this.ui.sayVoiceline(this.player.legend, "heal");
          } else {
            this.player.startHealing();
            if (this.player.activeHeal) this.ui.sayVoiceline(this.player.legend, "heal");
          }
        }
        if (code === "KeyG" && this.player.aimingGrenade) {
          this.player.aimingGrenade = false;
          this.combat.throwSelectedGrenade();
        }
      });

      this.wasLocked = false;
      document.addEventListener("pointerlockchange", () => {
        if (document.pointerLockElement === this.renderer.domElement) {
          this.wasLocked = true;
        } else {
          this.player.isFiring = false;
          this.player.isAds = false;
          if (this.wasLocked && this.state === "playing") {
            this.wasLocked = false;
            this.state = "paused";
            document.getElementById("pause-zombie-warp")?.classList.toggle("hidden", this.mode !== "zombie_wave");
            this.ui.pauseModal.classList.remove("hidden");
          }
        }
      });

      document.getElementById("btn-close-loot").addEventListener("click", () => {
        this.ui.closeLootModal();
        this.state = "playing";
        this.requestLock();
      });
      document.getElementById("btn-resume").addEventListener("click", () => {
        this.ui.pauseModal.classList.add("hidden");
        this.state = "playing";
        this.requestLock();
      });
      document.getElementById("btn-pause-loadout")?.addEventListener("click", () => this.openInGameWeaponSelect());
      document.querySelectorAll("[data-pause-wave]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const w = parseInt(btn.dataset.pauseWave, 10) || 1;
          this.jumpToZombieWave(w);
        });
      });
      document.getElementById("btn-return-menu").addEventListener("click", () => this.returnToLobby());
      document.getElementById("btn-play-again").addEventListener("click", () => {
        this.startMatch(this.mode, this.ui.selectedLegendId, this.ui.selectedLoadout, this.mode === "zombie_wave" ? this.startZombieWave : 1);
      });
      document.getElementById("btn-back-lobby").addEventListener("click", () => this.returnToLobby());
      document.getElementById("btn-chat-open")?.addEventListener("click", () => this.openChat());
      document.getElementById("btn-chat-send")?.addEventListener("click", () => {
        this.submitChatMessage(this.ui.chatInput ? this.ui.chatInput.value : "");
      });
      document.querySelectorAll(".chat-quick-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.submitChatMessage(btn.dataset.quick || "");
        });
      });
    }

    clearChatTimers() {
      if (!this.chatReplyTimers) return;
      for (const id of this.chatReplyTimers) clearTimeout(id);
      this.chatReplyTimers = [];
    }

    openChat() {
      if (this.state !== "playing" || this.squadIntroTimer > 0) return;
      // Change state FIRST so pointerlockchange will not open the pause modal
      this.state = "chat";
      this.keys.w = false;
      this.keys.s = false;
      this.keys.a = false;
      this.keys.d = false;
      this.keys.shift = false;
      this.keys.crouch = false;
      this.keys.crouchPressed = false;
      this.keys.jump = false;
      this.keys.jumpPressed = false;
      this.player.isFiring = false;
      this.player.isAds = false;
      if (document.pointerLockElement) document.exitPointerLock();
      if (this.ui.setChatOpen) this.ui.setChatOpen(true);
    }

    closeChat(reLock = true) {
      if (this.ui.setChatOpen) this.ui.setChatOpen(false);
      if (this.state === "chat") {
        this.state = "playing";
        if (reLock) this.requestLock();
      }
    }

    submitChatMessage(rawText) {
      const text = String(rawText || "").trim().slice(0, 100);
      if (!text) {
        this.closeChat(true);
        return;
      }
      const pName = this.player && this.player.legend ? this.player.legend.name : "PLAYER";
      if (this.ui.addChatMessage) {
        this.ui.addChatMessage(`YOU (${pName})`, text, "player");
      }
      this.closeChat(true);
      this.scheduleAiChatReply(text);
    }

    scheduleAiChatReply(text) {
      const aliveAllies = this.bots.bots.filter((b) => b.isAlly && b.alive);
      const speaker = aliveAllies.length > 0
        ? aliveAllies[Math.floor(Math.random() * aliveAllies.length)]
        : null;
      const sender = speaker ? speaker.name : "本部オペレーター";
      const kind = speaker ? "ally" : "system";
      const lower = text.toLowerCase();

      let pool;
      if (/回復|ヒール|hp|シールド|heal/.test(lower)) {
        pool = speaker
          ? ["了解、すぐカバーする！回復して！", "バッテリー巻く間は前を張るぞ！", "遮蔽物の裏に下がってくれ！"]
          : ["補給確認。バッテリーは [4] キーで使用可能です。", "無理せず遮蔽物裏でシールド回復を推奨します。"];
      } else if (/助けて|ピンチ|やばい|カバー|help/.test(lower)) {
        pool = speaker
          ? ["今すぐ駆けつける！耐えてくれ！", "了解、援護射撃に入る！", "こっちのラインまで引いて！"]
          : ["緊急通信受信！ジャンプ・スモークで離脱を推奨します。"];
      } else if (/行く|攻め|突撃|rush|go|いこう/.test(lower)) {
        pool = speaker
          ? ["了解、先陣を切る！", "ついていくぞ、一気に決めよう！", "タイミング合わせて突入だ！"]
          : ["作戦了解！前進ルートを警戒してください。"];
      } else if (/敵|発見|いる|enemy/.test(lower)) {
        pool = speaker
          ? ["位置確認！射線を合わせるぞ！", "了解、すぐ迎撃する！", "ピンしてくれたら集中砲火する！"]
          : ["敵反応を確認。索敵＆高台確保を推奨します。"];
      } else if (/ナイス|うまい|ありがとう|gg|最高|強い/.test(lower)) {
        pool = speaker
          ? ["ナイス連携！この調子で勝つぞ！", "GG！最高のスクワッドだ！", "ありがとう！まだまだいくぞ！"]
          : ["素晴らしい戦果です！引き続き健闘を祈ります！"];
      } else if (/ウェーブ|ゾンビ|ボス|wave/.test(lower)) {
        pool = ["大群接近中！弾薬残量と立ち位置に注意してください！", "ボスは距離を取りつつヘッドショットを狙いましょう！"];
      } else {
        pool = speaker
          ? ["了解した！いつでも動けるぞ！", "OK、状況見てカバーに入る！", "任せろ、背中を守ってやる！"]
          : ["通信確認。ミッションを続行してください。"];
      }

      const reply = pool[Math.floor(Math.random() * pool.length)];
      const delay = 650 + Math.floor(Math.random() * 600);
      const tid = setTimeout(() => {
        if (this.state === "menu" || this.state === "ended") return;
        if (this.ui.addChatMessage) {
          this.ui.addChatMessage(sender, reply, kind);
        }
      }, delay);
      this.chatReplyTimers.push(tid);
    }

    jumpToZombieWave(targetWave) {
      if (this.mode !== "zombie_wave") return;
      const w = Math.max(1, Math.min(500, Math.floor(Number(targetWave) || 1)));
      this.clearProjectiles();
      this.zombieState.wave = w;
      this.zombieState.waveDelayTimer = 0;
      const waveTotal = this.bots.spawnZombieWave(w);
      if (window.Aapex.Career) {
        window.Aapex.Career.recordZombieWave(w);
        this.ui.renderCoinsDisplay();
      }
      this.player.hp = this.player.maxHp;
      this.player.shield = this.player.maxShield;
      this.player.ammo.light += 600;
      this.player.ammo.heavy += 600;
      this.player.ammo.energy += 600;
      this.player.ammo.shotgun += 120;
      this.player.ammo.sniper += 120;
      this.ui.pauseModal.classList.add("hidden");
      this.state = "playing";
      this.requestLock();
      Audio.playShadowScreech();
      const bossNote = (w % 10 === 0) ? " ☠ ボス出現！" : "";
      this.ui.showBanner(`☣ WAVE ${w} / 500 へワープ！全${waveTotal.toLocaleString("ja-JP")}体（ソロ）${bossNote}`);
    }

    animate(now) {
      requestAnimationFrame(this.animate);
      const rawDt = (now - this.lastTime) * 0.001;
      const dt = Math.min(0.05, rawDt);
      this.lastTime = now;
      const timeSec = now * 0.001;

      this.fpsFrames++;
      this.fpsAccum += rawDt;
      if (this.fpsAccum >= 0.4) {
        this.currentFps = Math.max(1, Math.round(this.fpsFrames / this.fpsAccum));
        this.fpsFrames = 0;
        this.fpsAccum = 0;
        const fpsEl = document.getElementById("stat-fps");
        if (fpsEl) {
          fpsEl.textContent = `${this.currentFps}`;
          fpsEl.style.color = this.currentFps >= 45 ? "#3ef068" : this.currentFps >= 25 ? "#ffd54a" : "#ff5a36";
        }
        window.Aapex.PerfStats = {
          fps: this.currentFps,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          particles: this.vfx.particles.length,
          quality: this.qualityMode
        };
      }

      if (this.state === "menu") {
        const menuPreset = QUALITY_PRESETS[this.qualityMode] || QUALITY_PRESETS.high;
        this.menuRenderAccum += rawDt;
        if (this.menuRenderAccum >= (menuPreset.menuDt || 0.033)) {
          this.menuRenderAccum = 0;
          this.player.weaponMeshGroup.visible = false;
          this.camera.position.set(Math.cos(timeSec * 0.12) * 58, 32, Math.sin(timeSec * 0.12) * 58);
          this.camera.lookAt(0, 8, 0);
          this.renderer.render(this.scene, this.camera);
        }
        return;
      }

      if (this.state === "playing" || this.state === "loot" || this.state === "chat") {
        if (this.squadIntroTimer > 0) {
          this.squadIntroTimer -= dt;
          if (this.squadIntroTimer <= 0) {
            this.ui.hideSquadIntro();
            this.requestLock();
            this.ui.showBanner("ドロップシップ進行中 — [Space] で好きな地点へダイブ！");
          }
          this.renderer.render(this.scene, this.camera);
          return;
        }

        // Micro hitstop freeze-frame on shield break / headshot kill (keeps frame rendered!)
        if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
          this.renderer.render(this.scene, this.camera);
          return;
        }

        this.matchTime += dt;

        if (this.healKeyHeld && !this.ui.wheelOpen && performance.now() - this.healKeyDownTime > 190) {
          this.ui.openHealWheel(this.player);
        }

        if (this.eKeyHeld && this.reviveTarget && this.reviveTarget.downed) {
          const reviveNeed = this.player.legendId === "nova" ? 1.5 : 3.0;
          this.reviveProgress += dt;
          this.ui.showBanner(`味方蘇生中... ${Math.min(100, Math.round((this.reviveProgress / reviveNeed) * 100))}%`);
          if (this.reviveProgress >= reviveNeed) {
            const revivedName = this.reviveTarget.name;
            this.bots.reviveAlly(this.reviveTarget);
            this.ui.sayVoiceline(this.player.legend, "revive");
            if (this.ui.addChatMessage) this.ui.addChatMessage("SYSTEM", `💉 ${revivedName} を蘇生しました！`, "system");
            this.reviveTarget = null;
            this.reviveProgress = 0;
          }
        }

        this.map.update(dt, timeSec, this.player.legendId === "seeker", (msg) => {
          this.ui.showBanner(msg);
          if (msg.includes("縮小開始")) Audio.playRingAlarm();
        }, this.player.pos);

        if (this.state === "playing") {
          this.player.update(dt, this.keys, {
            onBanner: (msg) => this.ui.showBanner(msg),
            onSpawnBullet: (b) => this.combat.spawnBullet(b)
          });
        }

        this.combat.updateGrenadePreview();
        this.combat.updateGrenades(dt);

        this.wraithWarnCooldown = Math.max(0, this.wraithWarnCooldown - dt);
        if (this.player.legendId === "phantom" && this.player.aimedAtByEnemy && this.wraithWarnCooldown <= 0) {
          this.wraithWarnCooldown = 14;
          this.ui.sayVoiceline(this.player.legend, "warn");
        }

        if (this.mode === "br") {
          const kl = this.bots.getKillLeader(this.player.kills);
          if (kl && kl.name !== this.lastKillLeaderName) {
            this.lastKillLeaderName = kl.name;
            this.ui.showBanner(`👑 新たなキルリーダー: ${kl.name} (${kl.kills} KILLS)`);
          }
        }

        if (!this.player.inDropship && this.matchTime < 24) {
          const shipT = Math.min(1.2, this.matchTime * 0.045 + 0.08);
          this.dropshipMesh.visible = shipT < 1.15;
          this.dropshipMesh.position.lerpVectors(this.player.dropshipStart, this.player.dropshipEnd, shipT);
          this.dropshipMesh.position.y += 6.0;
          this.dropshipMesh.lookAt(this.player.dropshipEnd.x, this.dropshipMesh.position.y, this.player.dropshipEnd.z);
        } else {
          this.dropshipMesh.visible = false;
        }

        if (!this.player.inDropship && this.map.isOutsideRing(this.player.pos.x, this.player.pos.z)) {
          this.ringTickAccum += dt;
          if (this.ringTickAccum >= 0.5) {
            this.ringTickAccum = 0;
            this.player.takeRingDamage(this.map.ring.dps * 0.5);
          }
        }

        this.bots.update(dt, timeSec, this.player, {
          isPlayerAlive: () => this.player.alive,
          onKillFeed: (msg) => this.ui.addKillFeed(msg),
          onBanner: (msg) => this.ui.showBanner(msg),
          onSpawnBullet: (b) => this.combat.spawnBullet(b),
          onShadowClawHit: () => {
            this.ui.triggerClawMarks();
            this.ui.triggerDamageFlash();
            this.player.addScreenShake(0.55);
            this._tmpV.copy(this.camera.position).addScaledVector(this.player.getLookDirection(), 1.3);
            this.vfx.spawnSparkBurst(this._tmpV, 0xff1e38, 10, 4, 11, 0.18, 0.38, 8, "spark", 1.1);
            this.ui.sayVoiceline(this.player.legend, "horrorSlash");
          },
          onBossStomp: (pos) => {
            Audio.playExplosion(false);
            this.vfx.spawnRingWave(this._tmpV.set(pos.x, pos.y + 0.35, pos.z), 0xff1e56, 1.0, 12.0, 0.55);
            this.vfx.spawnSparkBurst(this._tmpV.set(pos.x, pos.y + 0.8, pos.z), 0x84ff3b, 18, 6, 16, 0.25, 0.55, 10, "ember", 1.1);
            this.player.addScreenShake(0.65);
          }
        });

        // Horror visual & audio effects only (blood-moon night, lightning, thunder, whispers)
        if (this.horrorActive) {
          this.flashlight.intensity = this.flashlightOn ? 2.6 : 0;
          const vig = document.getElementById("fx-horror-vignette");
          vig?.classList.remove("danger");
          document.getElementById("horror-warning")?.classList.add("hidden");
          this.nextThunderTimer -= dt;
          if (this.nextThunderTimer <= 0) {
            this.nextThunderTimer = 14 + Math.random() * 14;
            this.ui.triggerLightningFlash();
            this.vfx.spawnLightningBolt(this.player.pos, this.player);
            this.hemiLight.intensity = 1.6;
            setTimeout(() => { if (this.horrorActive) this.hemiLight.intensity = 0.82; }, 160);
            setTimeout(() => { if (this.horrorActive) Audio.playThunder(); }, 380);
          }
          this.nextWhisperTimer -= dt;
          if (this.nextWhisperTimer <= 0) {
            this.nextWhisperTimer = 18 + Math.random() * 14;
            Audio.playHorrorWhisper();
          }
        }

        // Update bullets, VFX particles, and sky strikes
        this.combat.updateBullets(dt);
        this.combat.updateSkyStrikes(dt);
        this.vfx.update(dt);

        // Nova Heal Drone aura tick
        if (this.map.healDrones && this.map.healDrones.length > 0) {
          this.droneHealAccum += dt;
          const emitSpark = this.droneHealAccum >= 0.24;
          if (emitSpark) this.droneHealAccum = 0;
          for (const dr of this.map.healDrones) {
            if (this.player.alive && this.player.pos.distanceTo(dr.center) <= dr.radius) {
              this.player.hp = Math.min(this.player.maxHp, this.player.hp + 16 * dt);
              this.player.shield = Math.min(this.player.maxShield, this.player.shield + 12 * dt);
            }
            for (const a of this.bots.bots) {
              if (a.isAlly && a.alive && !a.downed && a.pos.distanceTo(dr.center) <= dr.radius) {
                a.hp = Math.min(a.maxHp, a.hp + 16 * dt);
                a.shield = Math.min(a.maxShield, a.shield + 12 * dt);
              }
            }
            if (emitSpark) {
              this._tmpV.set(
                dr.center.x + (Math.random() - 0.5) * 3.5,
                dr.center.y + 0.5,
                dr.center.z + (Math.random() - 0.5) * 3.5
              );
              this.vfx.spawnSparkBurst(this._tmpV, Math.random() < 0.5 ? 0xff6ee0 : 0x69ff97, 2, 1, 3, 0.28, 0.55, -4, "ember", 0.75);
            }
          }
        }

        // Marvel Rivals TEAM-UP buff
        this.player.teamUpActive = this.bots.bots.some(
          (b) => b.isAlly && b.alive && b.deployed && !b.downed && b.pos.distanceTo(this.player.pos) < 18
        );

        // Apex Grappling Hook 3D wire
        if (this.player.grappleState) {
          this.grappleLine.visible = true;
          const posArr = this.grappleLine.geometry.attributes.position.array;
          this._tmpV.copy(this._handOffset).applyEuler(this.camera.rotation).add(this.camera.position);
          posArr[0] = this._tmpV.x; posArr[1] = this._tmpV.y; posArr[2] = this._tmpV.z;
          posArr[3] = this.player.grappleState.target.x;
          posArr[4] = this.player.grappleState.target.y;
          posArr[5] = this.player.grappleState.target.z;
          this.grappleLine.geometry.attributes.position.needsUpdate = true;
        } else {
          this.grappleLine.visible = false;
        }

        this.nearestInteract = this.findNearestInteractable();
        this.ui.update(
          dt, this.player, this.map, this.bots, this.camera,
          this.nearestInteract ? this.nearestInteract.label : null
        );

        // Phase 6 & Zombie Modes: Adaptive Combat BGM, BO5 Spike Loop, Wave & Boss Raid HUDs
        if (this.mode === "spike" && this.spikeState.active) {
          this.updateSpikeMode(dt);
          this.ui.updateSpikeHud(this.spikeState);
          this.ui.updateZombieHud(this.mode, null, this.bots);
          Audio.setBgmIntensity(this.spikeState.planted ? 2 : 1);
        } else if (this.mode === "zombie_wave" || this.mode === "zombie_boss") {
          this.ui.updateZombieHud(this.mode, this.zombieState, this.bots);
          const boss = this.bots.bots.find((b) => b.isBoss && b.alive);
          Audio.setBgmIntensity(
            (this.mode === "zombie_wave" && this.zombieState.wave >= 4) || (boss && boss.bossPhase >= 2) ? 2 : 1
          );
          if (!this.player.alive) {
            this.state = "ended";
            Audio.stopHorrorDrone();
            Audio.stopCombatBgm();
            if (document.pointerLockElement) document.exitPointerLock();
            const reward = window.Aapex.Career ? window.Aapex.Career.recordMatchResult({
              isChampion: false, rank: 2, totalSquads: 2,
              kills: this.player.kills, damage: Math.round(this.player.damageDealt), survivalSec: this.matchTime
            }) : null;
            this.ui.showResult(false, 2, 2, this.player, this.matchTime, reward);
          } else if (this.mode === "zombie_wave") {
            const remZ = this.bots.getRemainingZombieCount();
            if (this.zombieState.waveDelayTimer > 0) {
              this.zombieState.waveDelayTimer -= dt;
              if (this.zombieState.waveDelayTimer <= 0) {
                this.zombieState.wave++;
                const waveTotal = this.bots.spawnZombieWave(this.zombieState.wave);
                if (window.Aapex.Career) window.Aapex.Career.recordZombieWave(this.zombieState.wave);
                this.player.shield = Math.min(this.player.maxShield, this.player.shield + 50);
                this.player.ammo.light += 80;
                this.player.ammo.heavy += 80;
                this.player.ammo.energy += 120;
                this.player.ammo.shotgun += 24;
                Audio.playShadowScreech();
                const bossNote = (this.zombieState.wave % 10 === 0) ? " ☠ ボス出現！" : "";
                this.ui.showBanner(`☣ WAVE ${this.zombieState.wave} / ${this.zombieState.maxWaves} 襲来！全${waveTotal}体 (×1.5倍増)${bossNote}`);
              }
            } else if (remZ === 0) {
              if (this.zombieState.wave >= this.zombieState.maxWaves) {
                this.state = "ended";
                Audio.stopHorrorDrone();
                Audio.stopCombatBgm();
                if (document.pointerLockElement) document.exitPointerLock();
                const reward = window.Aapex.Career ? window.Aapex.Career.recordMatchResult({
                  isChampion: true, rank: 1, totalSquads: 2,
                  kills: this.player.kills, damage: Math.round(this.player.damageDealt), survivalSec: this.matchTime
                }) : null;
                this.ui.showResult(true, 1, 2, this.player, this.matchTime, reward);
              } else {
                this.zombieState.waveDelayTimer = 2.6;
                const bonusAc = 100 + Math.min(400, this.zombieState.wave * 5);
                if (window.Aapex.Career) {
                  window.Aapex.Career.addCoins(bonusAc, `WAVE ${this.zombieState.wave} CLEAR +${bonusAc} AC`);
                  this.ui.renderCoinsDisplay();
                }
                Audio.playSquadWipe();
                if (this.ui.addChatMessage) this.ui.addChatMessage("SYSTEM", `✅ WAVE ${this.zombieState.wave} クリア！(+${bonusAc} AC)`, "system");
                this.ui.showBanner(`✅ WAVE ${this.zombieState.wave} クリア！(+${bonusAc} AC) 弾薬・シールド補給中...`);
              }
            }
          } else if (this.mode === "zombie_boss" && !boss) {
            this.state = "ended";
            Audio.stopHorrorDrone();
            Audio.stopCombatBgm();
            if (document.pointerLockElement) document.exitPointerLock();
            const reward = window.Aapex.Career ? window.Aapex.Career.recordMatchResult({
              isChampion: true, rank: 1, totalSquads: 2,
              kills: this.player.kills, damage: Math.round(this.player.damageDealt), survivalSec: this.matchTime
            }) : null;
            this.ui.showResult(true, 1, 2, this.player, this.matchTime, reward);
          }
        } else {
          this.ui.updateSpikeHud(null);
          this.ui.updateZombieHud(this.mode, null, this.bots);
          if (this.mode === "br") {
            const st = this.bots.getAliveStats(this.player.alive);
            Audio.setBgmIntensity(st.squads <= 2 ? 2 : this.player.aimedAtByEnemy ? 1 : 0);
          } else {
            Audio.setBgmIntensity(0);
          }
        }

        // Win / Loss conditions
        if (this.mode === "br") {
          const stats = this.bots.getAliveStats(this.player.alive);
          if (!this.player.alive) {
            this.state = "ended";
            Audio.stopHorrorDrone();
            Audio.stopCombatBgm();
            if (document.pointerLockElement) document.exitPointerLock();
            const rank = stats.squads + 1;
            const reward = window.Aapex.Career ? window.Aapex.Career.recordMatchResult({
              isChampion: false, rank, totalSquads: 8,
              kills: this.player.kills, damage: Math.round(this.player.damageDealt), survivalSec: this.matchTime
            }) : null;
            this.ui.showResult(false, rank, 8, this.player, this.matchTime, reward);
          } else if (this.player.alive && stats.squads <= 1) {
            this.state = "ended";
            Audio.stopHorrorDrone();
            Audio.stopCombatBgm();
            if (document.pointerLockElement) document.exitPointerLock();
            const reward = window.Aapex.Career ? window.Aapex.Career.recordMatchResult({
              isChampion: true, rank: 1, totalSquads: 8,
              kills: this.player.kills, damage: Math.round(this.player.damageDealt), survivalSec: this.matchTime
            }) : null;
            this.ui.showResult(true, 1, 8, this.player, this.matchTime, reward);
          }
        } else if (this.mode === "range" && !this.player.alive) {
          this.player.hp = 100;
          this.player.shield = this.player.maxShield;
          this.player.alive = true;
        }
      }

      this.renderer.render(this.scene, this.camera);
    }

    updateSpikeMode(dt) {
      const ss = this.spikeState;
      if (ss.roundResetTimer > 0) {
        ss.roundResetTimer -= dt;
        if (ss.roundResetTimer <= 0) {
          if (ss.atkWins >= 3 || ss.defWins >= 3) {
            const won = ss.atkWins >= 3;
            this.state = "ended";
            ss.active = false;
            this.ui.updateSpikeHud(null);
            Audio.stopHorrorDrone();
            Audio.stopCombatBgm();
            if (document.pointerLockElement) document.exitPointerLock();
            const reward = window.Aapex.Career ? window.Aapex.Career.recordMatchResult({
              isChampion: won, rank: won ? 1 : 2, totalSquads: 2,
              kills: this.player.kills, damage: Math.round(this.player.damageDealt), survivalSec: this.matchTime
            }) : null;
            this.ui.showResult(won, won ? 1 : 2, 2, this.player, this.matchTime, reward);
            return;
          }
          // Next round reset!
          ss.round++;
          ss.planted = false;
          ss.plantPos = null;
          ss.plantProgress = 0;
          ss.defuseProgress = 0;
          ss.fuseTimer = 25;
          ss.beepTimer = 0;
          this.map.clearSpikeMesh();
          this.player.reset(this.ui.selectedLegendId, "spike", this.ui.selectedLoadout, this.activeRules);
          this.bots.spawnForMatch("spike", this.ui.selectedLegendId, this.horrorActive, this.activeRules);
          this.ui.showBanner(`ROUND ${ss.round} START — SITE A / B へ突入！`);
        }
        return;
      }

      const endRound = (atkWon, msg) => {
        if (atkWon) ss.atkWins++;
        else ss.defWins++;
        ss.roundBanner = msg;
        ss.roundResetTimer = 2.2;
        this.bots.spikeTargetPos = null;
        this.ui.showBanner(msg);
        if (atkWon) Audio.playSquadWipe();
      };

      const aliveDefs = this.bots.bots.filter((b) => !b.isAlly && b.alive && !b.downed);
      if (aliveDefs.length === 0) {
        endRound(true, "⚡ DEFENDER 全滅 — ATTACKER 勝利！");
        return;
      }

      if (!ss.planted) {
        if (!this.player.alive) {
          endRound(false, "💀 ATTACKER 全滅 — DEFENDER 勝利！");
          return;
        }
        const site = this.map.spikeSites.find((st) => Math.hypot(this.player.pos.x - st.x, this.player.pos.z - st.z) <= st.radius);
        if (site && this.eKeyHeld) {
          ss.plantProgress += dt;
          this.ui.showBanner(`スパイク設置中... ${Math.min(100, Math.round((ss.plantProgress / 2.5) * 100))}%`);
          if (ss.plantProgress >= 2.5) {
            ss.planted = true;
            ss.plantSite = site;
            ss.plantPos = this.player.pos.clone();
            ss.plantPos.y = 0;
            ss.fuseTimer = 25.0;
            ss.beepTimer = 0.5;
            this.map.spawnSpikeMesh(ss.plantPos);
            this.bots.spikeTargetPos = ss.plantPos;
            Audio.playSpikePlantComplete();
            this.vfx.spawnRingWave(this._tmpV.set(ss.plantPos.x, 0.25, ss.plantPos.z), 0xff4655, 0.6, 8.5, 0.55);
            this.ui.showBanner(`💣 ${site.label} にスパイク設置完了！ 25秒間防衛せよ！`);
          }
        } else {
          ss.plantProgress = 0;
        }
      } else {
        ss.fuseTimer -= dt;
        const urgency = Math.max(0, 1 - ss.fuseTimer / 25);
        ss.beepTimer -= dt;
        if (ss.beepTimer <= 0) {
          ss.beepTimer = Math.max(0.18, 0.95 - urgency * 0.77);
          Audio.playSpikeBeep(urgency);
        }
        // Defender defuse check
        const defuser = aliveDefs.find((d) => d.pos.distanceTo(ss.plantPos) <= 3.2);
        if (defuser) {
          ss.defuseProgress += dt;
          if (Math.random() < 0.08) this.ui.showBanner(`⚠ ${defuser.name} がスパイクを解除中！`);
          if (ss.defuseProgress >= 4.0) {
            Audio.playSpikeDefuseComplete();
            this.map.clearSpikeMesh();
            endRound(false, "🛡 スパイク解除 — DEFENDER 勝利！");
            return;
          }
        } else {
          ss.defuseProgress = 0;
        }
        if (ss.fuseTimer <= 0) {
          Audio.playExplosion(false);
          this.vfx.spawnDomePulse(ss.plantPos, 0xffd54a, 1.0, 18.0, 0.65, 0.9);
          this.vfx.spawnRingWave(this._tmpV.set(ss.plantPos.x, 0.3, ss.plantPos.z), 0xff4655, 1.0, 22.0, 0.75);
          this.player.addScreenShake(0.75);
          this.map.clearSpikeMesh();
          endRound(true, "💥 スパイク起爆 — ATTACKER 勝利！");
        }
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.Aapex.App = new AapexGame();
  });
})();
