window.Aapex = window.Aapex || {};

(function () {
  const { Config, Audio } = window.Aapex;

  class Player {
    constructor(camera, scene, gameMap) {
      this.camera = camera;
      this.scene = scene;
      this.map = gameMap;

      this.legendId = "phantom";
      this.legend = Config.LEGENDS.phantom;

      this.pos = new THREE.Vector3(0, 10, 0);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.yaw = 0;
      this.pitch = 0;
      this.sensitivity = 1.0;

      this.radius = 0.55;
      this.height = 1.85;
      this.eyeHeight = 1.65;
      this.currentEyeH = 1.65;

      // States
      this.alive = true;
      this.inDropship = false;
      this.skydiving = false;
      this.dropshipT = 0;
      this.dropshipStart = new THREE.Vector3(-175, 96, -135);
      this.dropshipEnd = new THREE.Vector3(175, 96, 135);

      this.onGround = false;
      this.isSprinting = false;
      this.isCrouching = false;
      this.isSliding = false;
      this.slideTimer = 0;
      this.slideCooldown = 0;
      this.slideDir = new THREE.Vector3();

      this.touchingWall = false;
      this.wallNormal = new THREE.Vector3();
      this.wallClimbTimer = 0;
      this.mantleTimer = 0;
      this.canDoubleJump = false;
      this.jumpPadCooldown = 0;
      this.portalCooldown = 0;
      this.slowTimer = 0;
      this.redeploying = false;
      this.meleeTimer = 0;
      this.meleeCooldown = 0;
      this.shotIdx = 0;
      this.lastShotTime = 0;
      this.burstRemaining = 0;
      this.burstTimer = 0;
      this.burstWeaponSpec = null;

      this.ziplineState = null; // { zip, t, dirSign }

      // Combat & Health
      this.hp = 100;
      this.maxHp = 100;
      this.shieldLevel = 1;
      this.shield = 50;
      this.maxShield = 50;
      this.evoProgress = 0;
      this.lastDamagedTime = -99;

      // Weapons & Ammo
      this.weapons = [this.makeWeaponSlot("r301"), this.makeWeaponSlot("peacekeeper")];
      this.activeSlot = 0; // 0, 1, or -1 (holstered)
      this.ammo = { light: 180, shotgun: 32, heavy: 120, energy: 120, sniper: 16 };
      this.ordnance = { arcstar: 2, frag: 2, thermite: 1 };
      this.selectedOrdIdx = 0;
      this.aimingGrenade = false;
      this.isAds = false;
      this.isFiring = false;
      this.fireCooldown = 0;
      this.reloadTimer = 0;
      this.reloading = false;
      this.chokeFactor = 0; // Peacekeeper ADS choke

      // Healing
      this.heals = { battery: 2, cell: 4, medkit: 1, syringe: 4, phoenix: 0 };
      this.selectedHealIdx = 0; // index into Config.HEAL_ITEMS
      this.activeHeal = null; // { item, timer, duration }

      // Abilities
      this.tacCooldown = 0;
      this.ultCharge = 35; // percentage 0..100
      this.voidTimer = 0;
      this.stimTimer = 0;
      this.beastTimer = 0;
      this.scanTimer = 0;
      this.portalPlacingStart = null; // Vector3 when placing Phantom rift
      this.aimedAtByEnemy = false;

      // Stats
      this.kills = 0;
      this.damageDealt = 0;

      // Crossover states (Fortnite mats, Valorant smoke, Apex grapple, Rivals Team-Up / Katana Parry)
      this.mats = 200;
      this.smokeCharges = 3;
      this.smokeRechargeTimer = 0;
      this.grappleCd = 0;
      this.grappleState = null;
      this.teamUpActive = false;
      this.katanaDeflecting = false;
      // New Legends (Valkyria jetpack & Aegis gun shield)
      this.jetpackFuel = 1.0;
      this.airTime = 0;
      this.gunShieldHp = 50;
      this.gunShieldMax = 50;
      this.gravityScale = 1.0;

      // Viewmodel (Phase 2 WeaponViewModel with legend cyber arms & animations)
      this.weaponRig = new THREE.Group();
      this.camera.add(this.weaponRig);
      this.viewModel = new window.Aapex.WeaponViewModel(this.weaponRig);
      this.weaponMeshGroup = this.viewModel.root;
      this.recoilKick = 0;
      this.bobPhase = 0;
      this.shakeIntensity = 0;
      this.trailAccum = 0;
      this.onVfx = null;
      this.swayX = 0;
      this.swayY = 0;
      this.equipAnim = 0;
      this.reloadDuration = 1.0;
      this.reloadStage = 0;
      this.landDip = 0;
      this.fovPunch = 0;
      this.slashAnim = 0;
      this.slashDir = 1;
      this.buildWeaponViewModel();
    }

    makeWeaponSlot(weaponId) {
      const spec = Config.WEAPONS[weaponId];
      return {
        id: weaponId,
        spec,
        mag: spec.magSize
      };
    }

    reset(legendId, mode, loadout = null, rules = null) {
      this.legendId = legendId;
      this.legend = Config.LEGENDS[legendId] || Config.LEGENDS.phantom;
      this.gravityScale = (rules && rules.gravityScale) || 1.0;
      this.alive = true;
      this.hp = 100;
      this.maxHp = 100;
      this.kills = 0;
      this.damageDealt = 0;
      this.evoProgress = 0;

      this.vel.set(0, 0, 0);
      this.isSliding = false;
      this.isCrouching = false;
      this.ziplineState = null;
      this.activeHeal = null;
      this.reloading = false;
      this.voidTimer = 0;
      this.stimTimer = 0;
      this.beastTimer = 0;
      this.scanTimer = 0;
      this.portalPlacingStart = null;
      this.tacCooldown = 0;
      this.slowTimer = 0;
      this.mantleTimer = 0;
      this.meleeTimer = 0;
      this.burstRemaining = 0;
      this.burstTimer = 0;
      this.aimingGrenade = false;
      this.redeploying = false;
      this.shakeIntensity = 0;
      this.trailAccum = 0;
      this.mats = mode === "range" ? 999 : 200;
      this.smokeCharges = 3;
      this.smokeRechargeTimer = 0;
      this.grappleCd = 0;
      this.grappleState = null;
      this.teamUpActive = false;
      this.katanaDeflecting = false;
      this.jetpackFuel = 1.0;
      this.airTime = 0;
      this.gunShieldHp = 50;
      this.ordnance = { arcstar: 2, frag: 2, thermite: 1 };
      this.selectedOrdIdx = 0;

      const Career = window.Aapex.Career;
      const canUseW = (wid) => wid && Config.WEAPONS[wid] && (!Career || Career.isWeaponUnlocked(wid));
      const slot0 = canUseW(loadout && loadout[0]) ? loadout[0] : "r301";
      const slot1 = canUseW(loadout && loadout[1]) ? loadout[1] : (mode === "range" ? "flatline" : "peacekeeper");

      if (mode === "range") {
        this.inDropship = false;
        this.skydiving = false;
        this.pos.set(0, this.map.getTerrainHeight(0, 26) + 0.1, 26);
        this.yaw = 0;
        this.pitch = -0.08;
        this.setShieldLevel(3, true);
        this.ultCharge = 100;
        this.ammo = { light: 480, shotgun: 120, heavy: 480, energy: 480, sniper: 72 };
        this.ordnance = { arcstar: 4, frag: 4, thermite: 4 };
        this.heals = { battery: 6, cell: 8, medkit: 4, syringe: 8, phoenix: 2 };
      } else if (mode === "zombie_wave" || mode === "zombie_boss") {
        this.inDropship = false;
        this.skydiving = false;
        this.pos.set(0, 0.1, mode === "zombie_boss" ? 24 : 14);
        this.yaw = 0;
        this.pitch = 0;
        this.setShieldLevel(Math.max(2, (rules && rules.startShield) || 2), true);
        this.mats = 250;
        this.ultCharge = 60;
        this.ammo = { light: 360, shotgun: 96, heavy: 360, energy: 360, sniper: 48 };
        this.ordnance = { arcstar: 3, frag: 3, thermite: 2 };
        this.heals = { battery: 4, cell: 6, medkit: 3, syringe: 6, phoenix: 2 };
      } else if (mode === "spike") {
        this.inDropship = false;
        this.skydiving = false;
        this.pos.set(0, 0.1, 34);
        this.yaw = 0;
        this.pitch = 0;
        this.setShieldLevel(Math.max(2, (rules && rules.startShield) || 2), true);
        this.mats = 250;
        this.ultCharge = 50;
        this.ammo = { light: 240, shotgun: 60, heavy: 240, energy: 240, sniper: 40 };
        this.ordnance = { arcstar: 2, frag: 2, thermite: 1 };
        this.heals = { battery: 3, cell: 4, medkit: 2, syringe: 4, phoenix: 1 };
      } else {
        this.inDropship = true;
        this.skydiving = false;
        this.dropshipT = 0.08;
        const angle = Math.random() * Math.PI * 2;
        this.dropshipStart.set(Math.cos(angle) * -180, 94, Math.sin(angle) * -180);
        this.dropshipEnd.set(Math.cos(angle) * 180, 94, Math.sin(angle) * 180);
        this.pos.copy(this.dropshipStart);
        this.yaw = Math.atan2(-this.dropshipStart.x, -this.dropshipStart.z);
        this.pitch = -0.42;

        const startSh = (rules && rules.startShield) ? Math.max(1, Math.min(5, rules.startShield)) : 1;
        this.setShieldLevel(startSh, true);
        this.ultCharge = 35;
        this.ammo = { light: 120, shotgun: 24, heavy: 100, energy: 100, sniper: 16 };
        this.heals = { battery: 2, cell: 4, medkit: 1, syringe: 4, phoenix: 0 };
      }

      this.weapons = [this.makeWeaponSlot(slot0), this.makeWeaponSlot(slot1)];
      [slot0, slot1].forEach((wid) => {
        const sp = Config.WEAPONS[wid];
        if (sp && sp.startReserve) {
          this.ammo[sp.ammoType] = Math.max(this.ammo[sp.ammoType] || 0, sp.startReserve);
        }
        if (Career) Career.recordWeaponUsed(wid);
      });

      this.activeSlot = 0;
      this.buildWeaponViewModel();
    }

    equipLoadout(slot0Id, slot1Id) {
      const Career = window.Aapex.Career;
      const canUseW = (wid) => wid && Config.WEAPONS[wid] && (!Career || Career.isWeaponUnlocked(wid));
      if (canUseW(slot0Id)) {
        this.weapons[0] = this.makeWeaponSlot(slot0Id);
        const sp0 = Config.WEAPONS[slot0Id];
        this.ammo[sp0.ammoType] = Math.max(this.ammo[sp0.ammoType] || 0, sp0.startReserve || sp0.magSize * 4);
        if (Career) Career.recordWeaponUsed(slot0Id);
      }
      if (canUseW(slot1Id)) {
        this.weapons[1] = this.makeWeaponSlot(slot1Id);
        const sp1 = Config.WEAPONS[slot1Id];
        this.ammo[sp1.ammoType] = Math.max(this.ammo[sp1.ammoType] || 0, sp1.startReserve || sp1.magSize * 4);
        if (Career) Career.recordWeaponUsed(slot1Id);
      }
      this.reloading = false;
      this.burstRemaining = 0;
      this.buildWeaponViewModel();
    }

    setShieldLevel(level, fill = true) {
      const tier = Config.SHIELD_TIERS[level] || Config.SHIELD_TIERS[1];
      const diff = tier.max - this.maxShield;
      this.shieldLevel = level;
      this.maxShield = tier.max;
      if (fill) {
        this.shield = tier.max;
      } else {
        this.shield = Math.min(this.maxShield, Math.max(0, this.shield + Math.max(0, diff)));
      }
    }

    addScreenShake(amount) {
      this.shakeIntensity = Math.min(1.0, this.shakeIntensity + amount);
    }

    addLookSway(dx, dy) {
      this.swayX = Math.max(-0.048, Math.min(0.048, this.swayX - dx * 0.00018));
      this.swayY = Math.max(-0.042, Math.min(0.042, this.swayY + dy * 0.00016));
    }

    triggerFovPunch(amount) {
      this.fovPunch = Math.max(-6, Math.min(6, amount));
    }

    recordDamageDealt(dmg, onBanner) {
      this.damageDealt += dmg;
      this.ultCharge = Math.min(100, this.ultCharge + dmg * 0.14);

      // Evo shield progression (Levels 1 -> 2 -> 3 -> 4)
      if (this.shieldLevel >= 1 && this.shieldLevel <= 3) {
        this.evoProgress += dmg;
        const tier = Config.SHIELD_TIERS[this.shieldLevel];
        if (tier.nextDmg && this.evoProgress >= tier.nextDmg) {
          this.setShieldLevel(this.shieldLevel + 1, false);
          Audio.playEvoLevelUp();
          this.addScreenShake(0.32);
          const newTier = Config.SHIELD_TIERS[this.shieldLevel];
          if (this.onVfx) this.onVfx("evoLevelUp", this.pos.clone(), newTier);
          if (onBanner) onBanner(`進化シールド強化！ ${newTier.name}`);
        }
      }
    }

    getCurrentWeapon() {
      if (this.activeSlot < 0 || this.activeSlot > 1) return null;
      return this.weapons[this.activeSlot];
    }

    switchWeapon(slot) {
      if (slot === this.activeSlot) return;
      this.activeSlot = slot;
      this.reloading = false;
      this.isAds = false;
      this.chokeFactor = 0;
      this.equipAnim = 1.0;
      this.slashAnim = 0;
      this.reloadStage = 0;
      Audio.playEquip();
      this.buildWeaponViewModel();
    }

    buildWeaponViewModel() {
      const wSlot = this.getCurrentWeapon();
      this.viewModel.build(wSlot ? wSlot.spec : null, this.legend);
      this.muzzleFlashGroup = this.viewModel.muzzleFlashGroup;
      this.muzzleFlashMats = this.viewModel.muzzleFlashMats;
      this.muzzleFlash = this.viewModel.muzzleFlashGroup;
      this.muzzleLight = null;
    }

    launchFromDropship() {
      if (!this.inDropship) return;
      this.inDropship = false;
      this.skydiving = true;
      const forward = this.getLookDirection();
      this.vel.copy(forward).multiplyScalar(38);
      this.vel.y = Math.min(-14, this.vel.y);
      Audio.playSlide();
    }

    getLookDirection() {
      const dir = new THREE.Vector3(0, 0, -1);
      const euler = new THREE.Euler(this.pitch, this.yaw, 0, "YXZ");
      dir.applyEuler(euler);
      return dir;
    }

    startReload() {
      const w = this.getCurrentWeapon();
      if (!w || this.reloading || this.voidTimer > 0) return;
      const avail = this.ammo[w.spec.ammoType] || 0;
      if (w.mag >= w.spec.magSize || avail <= 0) return;
      this.reloading = true;
      this.reloadTimer = w.spec.reloadTime * (this.teamUpActive ? 0.75 : 1.0);
      this.reloadDuration = Math.max(0.2, this.reloadTimer);
      this.reloadStage = 0;
      this.activeHeal = null;
    }

    cycleHealItem() {
      this.selectedHealIdx = (this.selectedHealIdx + 1) % Config.HEAL_ITEMS.length;
    }

    cycleOrdnance() {
      this.selectedOrdIdx = (this.selectedOrdIdx + 1) % Config.ORDNANCE.length;
    }

    performMelee(onMeleeHit) {
      if (!this.alive || this.inDropship || this.skydiving || this.meleeCooldown > 0 || this.voidTimer > 0) return;
      this.meleeCooldown = 0.65;
      this.meleeTimer = 0.25;
      this.activeHeal = null;
      this.reloading = false;
      const fwd = this.getLookDirection();
      this.vel.x += fwd.x * 5.2;
      this.vel.z += fwd.z * 5.2;
      this.addScreenShake(0.18);
      if (this.onVfx) this.onVfx("meleeSlash", this.camera.position.clone().addScaledVector(fwd, 1.4), { dir: fwd });
      Audio.playMeleePunch(false);
      if (onMeleeHit) onMeleeHit(fwd);
    }

    startHealing() {
      if (this.voidTimer > 0 || this.inDropship || this.skydiving) return;
      if (this.activeHeal) {
        this.activeHeal = null;
        return;
      }

      let item = Config.HEAL_ITEMS[this.selectedHealIdx];
      // Smart fallback if count is 0 or already full on that stat
      const canUse = (it) => {
        if ((this.heals[it.id] || 0) <= 0) return false;
        const needSh = it.shield > 0 && this.shield < this.maxShield;
        const needHp = it.hp > 0 && this.hp < this.maxHp;
        return needSh || needHp;
      };

      if (!canUse(item)) {
        const order = ["battery", "cell", "medkit", "syringe", "phoenix"];
        for (const id of order) {
          const idx = Config.HEAL_ITEMS.findIndex((h) => h.id === id);
          if (idx >= 0 && canUse(Config.HEAL_ITEMS[idx])) {
            this.selectedHealIdx = idx;
            item = Config.HEAL_ITEMS[idx];
            break;
          }
        }
      }

      if (!canUse(item)) return;

      this.reloading = false;
      this.isAds = false;
      const fastMult = Config.SHIELD_TIERS[this.shieldLevel]?.fastHeal ? 0.55 : 1.0;
      const novaMult = this.legendId === "nova" ? 0.75 : 1.0;
      const domeMult = this.map.isInsideDome && this.map.isInsideDome(this.pos) ? 0.72 : 1.0;
      const dur = item.time * fastMult * novaMult * domeMult;
      this.activeHeal = { item, timer: dur, duration: dur };
    }

    useTactical(onBanner) {
      if (!this.alive || this.inDropship || this.skydiving || this.tacCooldown > 0) return;

      if (this.legendId === "phantom") {
        this.voidTimer = 3.5;
        this.tacCooldown = this.legend.tacCd;
        this.reloading = false;
        this.activeHeal = null;
        this.isAds = false;
        this.addScreenShake(0.2);
        if (this.onVfx) this.onVfx("voidBurst", this.pos.clone());
        Audio.playAbility("void");
        if (onBanner) onBanner("虚空へ潜行中 — 無敵＆高速移動！");
      } else if (this.legendId === "rush") {
        this.hp = Math.max(2, this.hp - 12);
        this.stimTimer = 6.0;
        this.tacCooldown = this.legend.tacCd + 5.5;
        this.addScreenShake(0.22);
        if (this.onVfx) this.onVfx("stimBurst", this.pos.clone());
        Audio.playAbility("stim");
      } else if (this.legendId === "seeker") {
        this.scanTimer = 4.5;
        this.tacCooldown = this.beastTimer > 0 ? 6 : this.legend.tacCd;
        this.addScreenShake(0.24);
        if (this.onVfx) this.onVfx("scanWave", this.pos.clone());
        Audio.playAbility("scan");
        if (onBanner) onBanner("全能の目 — 周囲の敵部隊をスキャン！");
      } else if (this.legendId === "valkyria") {
        const fwd = this.getLookDirection();
        const dashDir = new THREE.Vector3(fwd.x, 0, fwd.z);
        if (dashDir.lengthSq() < 0.01) dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        dashDir.normalize();
        this.vel.set(dashDir.x * 24.5, 9.2, dashDir.z * 24.5);
        this.onGround = false;
        this.canDoubleJump = true;
        this.tacCooldown = this.legend.tacCd;
        this.addScreenShake(0.24);
        if (this.onVfx) this.onVfx("windDash", this.pos.clone());
        Audio.playSuperglide();
        if (onBanner) onBanner("💨 ウィンドダッシュ！");
      } else if (this.legendId === "aegis") {
        this.map.addDomeShield(this.pos.clone());
        this.tacCooldown = this.legend.tacCd;
        this.addScreenShake(0.22);
        if (this.onVfx) this.onVfx("domeDeploy", this.pos.clone());
        Audio.playAbility("pad");
        if (onBanner) onBanner("🛡 プロテクトドーム展開！（12秒・弾遮断＆回復+30%）");
      } else if (this.legendId === "nova") {
        this.map.addHealDrone(this.pos.clone());
        this.tacCooldown = this.legend.tacCd;
        this.addScreenShake(0.18);
        if (this.onVfx) this.onVfx("droneDeploy", this.pos.clone());
        Audio.playHealComplete();
        if (onBanner) onBanner("💖 ヒールドローン展開！（周囲HP＆シールド自動回復）");
      }
    }

    useUltimate(onBanner) {
      if (!this.alive || this.inDropship || this.skydiving) return;

      // Special second click / press for Phantom portal finish
      if (this.legendId === "phantom" && this.portalPlacingStart) {
        const endPos = this.pos.clone();
        this.map.addPortalPair(this.portalPlacingStart, endPos);
        this.portalPlacingStart = null;
        this.portalCooldown = 1.5;
        this.addScreenShake(0.22);
        if (this.onVfx) this.onVfx("portalWarp", this.pos.clone());
        Audio.playAbility("void");
        if (onBanner) onBanner("ディメンショナルリフト開通！");
        return;
      }

      if (this.ultCharge < 100) return;

      if (this.legendId === "phantom") {
        this.ultCharge = 0;
        this.portalPlacingStart = this.pos.clone();
        this.addScreenShake(0.22);
        if (this.onVfx) this.onVfx("portalWarp", this.pos.clone());
        Audio.playAbility("void");
        if (onBanner) onBanner("ポータル入口を設置！ 移動してもう一度 [Z] で出口を開通");
      } else if (this.legendId === "rush") {
        this.ultCharge = 0;
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const px = this.pos.x + fwd.x * 3.2;
        const pz = this.pos.z + fwd.z * 3.2;
        const py = this.findSurfaceY(px, pz, this.pos.y + 1.5);
        this.map.addJumpPad(px, py, pz);
        this.addScreenShake(0.2);
        if (this.onVfx) this.onVfx("jumpPadLaunch", new THREE.Vector3(px, py, pz));
        Audio.playAbility("pad");
        if (onBanner) onBanner("ジャンプパッドを展開！");
      } else if (this.legendId === "seeker") {
        this.ultCharge = 0;
        this.beastTimer = 18.0;
        this.tacCooldown = Math.min(this.tacCooldown, 1.5);
        this.addScreenShake(0.35);
        if (this.onVfx) this.onVfx("beastBurst", this.pos.clone());
        Audio.playAbility("scan");
        if (onBanner) onBanner("ハンティングビースト発動！");
      } else if (this.legendId === "valkyria") {
        this.ultCharge = 0;
        const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.currentEyeH, this.pos.z);
        const dir = this.getLookDirection();
        const hit = this.map.raycastSolid(eye, dir, 90);
        const targetPt = hit ? hit.point.clone() : eye.clone().addScaledVector(dir, 32);
        targetPt.y = this.map.getTerrainHeight(targetPt.x, targetPt.z);
        this.addScreenShake(0.32);
        if (this.onVfx) this.onVfx("missileSwarm", targetPt);
        Audio.playRocketLaunch();
        if (onBanner) onBanner("🚀 ミサイルスウォーム着弾予告！ 6発降下！");
      } else if (this.legendId === "aegis") {
        this.ultCharge = 0;
        const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.currentEyeH, this.pos.z);
        const dir = this.getLookDirection();
        const hit = this.map.raycastSolid(eye, dir, 90);
        const targetPt = hit ? hit.point.clone() : eye.clone().addScaledVector(dir, 34);
        targetPt.y = this.map.getTerrainHeight(targetPt.x, targetPt.z);
        this.addScreenShake(0.38);
        if (this.onVfx) this.onVfx("orbitalStrike", targetPt);
        Audio.playRingAlarm();
        if (onBanner) onBanner("☄ オービタル・エアストライク要請！ 8発軌道爆撃！");
      } else if (this.legendId === "nova") {
        this.ultCharge = 0;
        this.hp = this.maxHp;
        this.shield = this.maxShield;
        this.addScreenShake(0.32);
        if (this.onVfx) this.onVfx("novaUlt", this.pos.clone());
        Audio.playFinisher();
        if (onBanner) onBanner("✨ ミラクル・リザレクション！ 全回復＆補給投下！");
      }
    }

    findSurfaceY(x, z, maxY) {
      let y = this.map.getTerrainHeight(x, z);
      const list = this.map.getNearbyColliders ? this.map.getNearbyColliders(x - 0.6, x + 0.6, z - 0.6, z + 0.6) : this.map.colliders;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY <= maxY + 0.5) {
          y = Math.max(y, b.maxY);
        }
      }
      return y;
    }

    takeDamage(amount, attackerPos, onDamageFlash) {
      if (!this.alive || this.voidTimer > 0 || this.inDropship) return 0;
      this.lastDamagedTime = performance.now() * 0.001;
      let rem = this.legendId === "aegis" ? amount * 0.85 : amount; // Aegis Fortified -15% dmg!
      // Aegis ADS Gun Shield absorbs front damage first!
      if (this.legendId === "aegis" && this.isAds && this.gunShieldHp > 0) {
        const gsAbs = Math.min(this.gunShieldHp, rem);
        this.gunShieldHp -= gsAbs;
        rem -= gsAbs;
        if (this.gunShieldHp <= 0) {
          Audio.playShieldCrack();
        }
      }
      if (this.shield > 0 && rem > 0) {
        const absorbed = Math.min(this.shield, rem);
        this.shield -= absorbed;
        rem -= absorbed;
        if (this.shield <= 0) {
          Audio.playShieldCrack();
        }
      }
      if (rem > 0) {
        this.hp = Math.max(0, this.hp - rem);
      }
      if (onDamageFlash) onDamageFlash(attackerPos);
      if (this.hp <= 0) {
        this.alive = false;
      }
      return amount;
    }

    takeRingDamage(amount) {
      if (!this.alive || this.voidTimer > 0 || this.inDropship) return;
      this.hp = Math.max(0, this.hp - amount);
      if (this.hp <= 0) {
        this.alive = false;
      }
    }

    tryGrapple(onBanner) {
      if (!this.alive || this.inDropship || this.skydiving || this.grappleCd > 0) return false;
      const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.currentEyeH, this.pos.z);
      const dir = this.getLookDirection();
      const hit = this.map.raycastSolid(eye, dir, 44);
      if (!hit) {
        if (onBanner) onBanner("🪝 グラップルが届きません（壁や屋根を狙おう）");
        return false;
      }
      this.grappleCd = 8.0;
      this.grappleState = { target: hit.point.clone(), timer: 1.05 };
      this.onGround = false;
      this.ziplineState = null;
      this.isSliding = false;
      this.addScreenShake(0.2);
      if (this.onVfx) this.onVfx("grapple", hit.point.clone());
      Audio.playGrapple();
      if (onBanner) onBanner("🪝 GRAPPLE!!");
      return true;
    }

    tryAttachZipline() {
      if (this.ziplineState) {
        this.ziplineState = null;
        this.vel.y = 8.5;
        return true;
      }
      for (const zip of this.map.ziplines) {
        const ab = new THREE.Vector3().subVectors(zip.end, zip.start);
        const ap = new THREE.Vector3().subVectors(this.pos, zip.start);
        ap.y += 1.1;
        const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq()));
        const closest = new THREE.Vector3().copy(zip.start).addScaledVector(ab, t);
        const dist = closest.distanceTo(new THREE.Vector3(this.pos.x, this.pos.y + 1.1, this.pos.z));
        if (dist < 2.9) {
          const look = this.getLookDirection();
          const dirSign = look.dot(ab.clone().normalize()) >= 0 ? 1 : -1;
          this.ziplineState = { zip, t, dirSign };
          this.isSliding = false;
          Audio.playSlide();
          return true;
        }
      }
      return false;
    }

    update(dt, keys, callbacks) {
      if (!this.alive) return;

      // Cooldowns & timers
      this.tacCooldown = Math.max(0, this.tacCooldown - dt);
      this.grappleCd = Math.max(0, this.grappleCd - dt);
      if (this.smokeCharges < 3) {
        this.smokeRechargeTimer += dt;
        if (this.smokeRechargeTimer >= 16) {
          this.smokeRechargeTimer = 0;
          this.smokeCharges++;
        }
      }
      this.ultCharge = Math.min(100, this.ultCharge + (100 / this.legend.ultChargeTime) * dt);
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      this.slideCooldown = Math.max(0, this.slideCooldown - dt);
      this.jumpPadCooldown = Math.max(0, this.jumpPadCooldown - dt);
      this.portalCooldown = Math.max(0, this.portalCooldown - dt);

      if (this.voidTimer > 0) this.voidTimer = Math.max(0, this.voidTimer - dt);
      if (this.stimTimer > 0) this.stimTimer = Math.max(0, this.stimTimer - dt);
      if (this.beastTimer > 0) this.beastTimer = Math.max(0, this.beastTimer - dt);
      if (this.scanTimer > 0) this.scanTimer = Math.max(0, this.scanTimer - dt);
      if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.mantleTimer > 0) this.mantleTimer = Math.max(0, this.mantleTimer - dt);
      if (this.meleeTimer > 0) this.meleeTimer = Math.max(0, this.meleeTimer - dt);
      if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);

      // Rush passive HP regen
      const nowSec = performance.now() * 0.001;
      if (this.legendId === "rush" && this.stimTimer <= 0 && nowSec - this.lastDamagedTime > 5.0) {
        this.hp = Math.min(this.maxHp, this.hp + 2.5 * dt);
      }
      // Aegis Gun Shield auto-recharge after 4s out of fire
      if (this.legendId === "aegis" && this.gunShieldHp < this.gunShieldMax && nowSec - this.lastDamagedTime > 4.0) {
        this.gunShieldHp = Math.min(this.gunShieldMax, this.gunShieldHp + 12 * dt);
      }
      // Valkyria VTOL Jetpack hover/climb when holding Space in midair!
      if (this.onGround || this.inDropship || this.skydiving) {
        this.airTime = 0;
        this.jetpackFuel = Math.min(1.0, this.jetpackFuel + 0.6 * dt);
      } else {
        this.airTime += dt;
        if (this.legendId === "valkyria" && keys.jump && this.airTime > 0.14 && this.jetpackFuel > 0.04) {
          this.vel.y = Math.min(10.5, this.vel.y + 38.0 * dt);
          this.jetpackFuel = Math.max(0, this.jetpackFuel - dt * 0.42);
          if (this.onVfx && Math.random() < 0.55) {
            this.onVfx("trail", this.pos.clone(), { kind: "jetpack" });
          }
        }
      }

      // Phantom auto-place portal if walked > 55m
      if (this.portalPlacingStart && this.pos.distanceTo(this.portalPlacingStart) > 55) {
        this.useUltimate(callbacks.onBanner);
      }

      // Reload timer + 3-stage foley audio cues ("out" -> "in" -> "rack")
      if (this.reloading) {
        this.reloadTimer -= dt;
        const prog = 1 - Math.max(0, this.reloadTimer) / Math.max(0.1, this.reloadDuration);
        if (this.reloadStage === 0 && prog >= 0.05) {
          this.reloadStage = 1;
          Audio.playReloadStage("out");
        } else if (this.reloadStage === 1 && prog >= 0.42) {
          this.reloadStage = 2;
          Audio.playReloadStage("in");
        } else if (this.reloadStage === 2 && prog >= 0.78) {
          this.reloadStage = 3;
          Audio.playReloadStage("rack");
        }
        if (this.reloadTimer <= 0) {
          this.reloading = false;
          this.reloadStage = 0;
          const w = this.getCurrentWeapon();
          if (w) {
            const need = w.spec.magSize - w.mag;
            const take = Math.min(need, this.ammo[w.spec.ammoType] || 0);
            w.mag += take;
            this.ammo[w.spec.ammoType] -= take;
          }
        }
      }

      // Active healing timer
      if (this.activeHeal) {
        this.activeHeal.timer -= dt;
        if (this.activeHeal.timer <= 0) {
          const it = this.activeHeal.item;
          if ((this.heals[it.id] || 0) > 0) {
            this.heals[it.id]--;
            if (it.shield > 0) this.shield = Math.min(this.maxShield, this.shield + it.shield);
            if (it.hp > 0) this.hp = Math.min(this.maxHp, this.hp + it.hp);
            if (this.onVfx) this.onVfx("healComplete", this.pos.clone(), it);
            Audio.playHealComplete();
          }
          this.activeHeal = null;
        }
      }

      // Dropship ride
      if (this.inDropship) {
        this.dropshipT += dt * 0.045;
        if (this.dropshipT >= 0.94) {
          this.launchFromDropship();
        } else {
          this.pos.lerpVectors(this.dropshipStart, this.dropshipEnd, this.dropshipT);
          // Dynamic trails during skydive / void / stim / slide
      if (this.onVfx && !this.inDropship && (this.skydiving || this.voidTimer > 0 || this.stimTimer > 0 || this.isSliding)) {
        this.trailAccum += dt;
        if (this.trailAccum >= 0.045) {
          this.trailAccum = 0;
          const kind = this.skydiving ? "skydive" : this.voidTimer > 0 ? "void" : this.stimTimer > 0 ? "stim" : "slide";
          this.onVfx("trail", this.pos.clone(), { kind });
        }
      }

      this.updateCamera(dt);
          return;
        }
      }

      // Skydive physics
      if (this.skydiving) {
        const look = this.getLookDirection();
        const diveSpeed = look.y < -0.5 ? 52 : 38;
        this.vel.lerp(look.multiplyScalar(diveSpeed), dt * 4.0);
        this.vel.y = Math.min(-8, this.vel.y - 9 * dt);
        this.pos.addScaledVector(this.vel, dt);

        const groundY = this.findSurfaceY(this.pos.x, this.pos.z, this.pos.y);
        if (this.pos.y <= groundY + 0.15) {
          this.pos.y = groundY;
          this.skydiving = false;
          this.onGround = true;
          this.vel.multiplyScalar(0.35);
          this.vel.y = 0;
          Audio.playSlide();
        }
        this.clampMapBounds();
        // Dynamic trails during skydive / void / stim / slide
      if (this.onVfx && !this.inDropship && (this.skydiving || this.voidTimer > 0 || this.stimTimer > 0 || this.isSliding)) {
        this.trailAccum += dt;
        if (this.trailAccum >= 0.045) {
          this.trailAccum = 0;
          const kind = this.skydiving ? "skydive" : this.voidTimer > 0 ? "void" : this.stimTimer > 0 ? "stim" : "slide";
          this.onVfx("trail", this.pos.clone(), { kind });
        }
      }

      this.updateCamera(dt);
        return;
      }

      // Zipline riding (with Jump Tower Redeploy Skydive at top!)
      if (this.ziplineState) {
        const { zip, dirSign } = this.ziplineState;
        const speed = (zip.isJumpTower ? 22.0 : 19.5) / Math.max(1, zip.length);
        this.ziplineState.t += dirSign * speed * dt;
        const clampedT = Math.max(0, Math.min(1, this.ziplineState.t));
        const cablePos = new THREE.Vector3().lerpVectors(zip.start, zip.end, clampedT);
        this.pos.set(cablePos.x, cablePos.y - 1.5, cablePos.z);

        if (keys.jumpPressed) {
          keys.jumpPressed = false;
          const dir = new THREE.Vector3().subVectors(zip.end, zip.start).normalize().multiplyScalar(dirSign * 11);
          this.vel.set(dir.x, 10.5, dir.z);
          this.ziplineState = null;
          Audio.playSlide();
        } else if (zip.isJumpTower && this.ziplineState.t >= 0.97) {
          // Automatic Apex Jump Tower Balloon Redeploy Skydive!
          this.ziplineState = null;
          this.skydiving = true;
          this.redeploying = true;
          this.pos.y += 12;
          const fwd = this.getLookDirection();
          this.vel.set(fwd.x * 38, 13, fwd.z * 38);
          Audio.playSuperglide();
          if (callbacks.onBanner) callbacks.onBanner("バルーン再降下（REDEPLOY SKYDIVE）！");
        } else if (this.ziplineState.t <= 0 || this.ziplineState.t >= 1) {
          this.ziplineState = null;
          this.vel.set(0, 4.0, 0);
        }
        // Dynamic trails during skydive / void / stim / slide
      if (this.onVfx && !this.inDropship && (this.skydiving || this.voidTimer > 0 || this.stimTimer > 0 || this.isSliding)) {
        this.trailAccum += dt;
        if (this.trailAccum >= 0.045) {
          this.trailAccum = 0;
          const kind = this.skydiving ? "skydive" : this.voidTimer > 0 ? "void" : this.stimTimer > 0 ? "stim" : "slide";
          this.onVfx("trail", this.pos.clone(), { kind });
        }
      }

      this.updateCamera(dt);
        return;
      }

      // Apex Grappling Hook high-speed pull + slingshot release!
      if (this.grappleState) {
        this.grappleState.timer -= dt;
        const toT = new THREE.Vector3().subVectors(this.grappleState.target, new THREE.Vector3(this.pos.x, this.pos.y + 1.0, this.pos.z));
        const dist = toT.length();
        if (dist < 2.4 || this.grappleState.timer <= 0 || keys.jumpPressed) {
          keys.jumpPressed = false;
          this.grappleState = null;
          this.vel.y = Math.max(this.vel.y, 11.5);
          this.onGround = false;
        } else {
          toT.normalize();
          this.vel.copy(toT.multiplyScalar(27.0));
          this.resolveCollisions(dt);
          this.clampMapBounds();
          this.updateCamera(dt);
          return;
        }
      }

      // Normal / Apex Ground & Air Movement
      this.updateMovement(dt, keys, callbacks);

      // Firing check (Peacekeeper choke OR 30-30 Repeater ADS charge!)
      const w = this.getCurrentWeapon();
      this.katanaDeflecting = !!(w && w.spec.canDeflect && this.isAds && !this.reloading && this.voidTimer <= 0);
      if (w && (w.spec.choke || w.spec.chargeDamage)) {
        if (this.isAds && !this.reloading) {
          this.chokeFactor = Math.min(1, this.chokeFactor + dt * 1.45);
        } else {
          this.chokeFactor = Math.max(0, this.chokeFactor - dt * 2.5);
        }
      } else {
        this.chokeFactor = 0;
      }

      if (this.burstRemaining > 0 && w) {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0 && w.mag > 0 && !this.reloading) {
          this.burstRemaining--;
          this.burstTimer = w.spec.burstInterval || 0.065;
          this.fireSingleShot(w, callbacks.onSpawnBullet);
        } else if (w.mag <= 0 || this.reloading) {
          this.burstRemaining = 0;
        }
      }

      if (this.isFiring && w && this.voidTimer <= 0) {
        if (this.activeHeal) this.activeHeal = null;
        if (w.mag <= 0 && !this.reloading) {
          this.startReload();
        } else if (!this.reloading && this.fireCooldown <= 0 && this.burstRemaining <= 0 && w.mag > 0) {
          this.fireWeapon(w, callbacks.onSpawnBullet);
          if (!w.spec.auto) {
            this.isFiring = false;
          }
        }
      }

      // Dynamic trails during skydive / void / stim / slide
      if (this.onVfx && !this.inDropship && (this.skydiving || this.voidTimer > 0 || this.stimTimer > 0 || this.isSliding)) {
        this.trailAccum += dt;
        if (this.trailAccum >= 0.045) {
          this.trailAccum = 0;
          const kind = this.skydiving ? "skydive" : this.voidTimer > 0 ? "void" : this.stimTimer > 0 ? "stim" : "slide";
          this.onVfx("trail", this.pos.clone(), { kind });
        }
      }

      this.updateCamera(dt);
    }

    updateMovement(dt, keys, callbacks) {
      const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      const moveInput = new THREE.Vector3();
      if (keys.w) moveInput.add(forward);
      if (keys.s) moveInput.sub(forward);
      if (keys.d) moveInput.add(right);
      if (keys.a) moveInput.sub(right);
      const hasInput = moveInput.lengthSq() > 0.001;
      if (hasInput) moveInput.normalize();

      // Speed modifiers (Void, Stim, Beast, Holstered, ADS, Healing)
      let speedMult = 1.0;
      if (this.activeSlot === -1) speedMult *= 1.14;
      if (this.voidTimer > 0) speedMult *= 1.3;
      if (this.stimTimer > 0) speedMult *= 1.38;
      if (this.beastTimer > 0) speedMult *= 1.28;
      if (this.slowTimer > 0) speedMult *= 0.55;
      if (this.activeHeal) speedMult *= 0.58;
      else if (this.isAds) speedMult *= 0.65;

      const wantSprint = keys.shift && keys.w && !this.isAds && !this.activeHeal;
      this.isSprinting = wantSprint && !this.isCrouching;

      // Slide trigger
      if (keys.crouchPressed) {
        keys.crouchPressed = false;
        const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
        if ((this.isSprinting || horizSpeed > 8.2) && this.slideCooldown <= 0 && this.onGround) {
          this.isSliding = true;
          this.slideTimer = 1.25;
          this.slideCooldown = 0.6;
          this.slideDir.copy(hasInput ? moveInput : forward);
          const boost = 16.5 * Math.max(1.0, speedMult * 0.95);
          this.vel.x = this.slideDir.x * boost;
          this.vel.z = this.slideDir.z * boost;
          Audio.playSlide();
        }
      }

      this.isCrouching = keys.crouch;
      if (!keys.crouch && this.isSliding) {
        this.isSliding = false;
      }

      if (this.isSliding) {
        this.slideTimer -= dt;
        // Downhill terrain slope bonus!
        const aheadH = this.map.getTerrainHeight(this.pos.x + this.slideDir.x * 1.5, this.pos.z + this.slideDir.z * 1.5);
        const curH = this.map.getTerrainHeight(this.pos.x, this.pos.z);
        const slope = curH - aheadH;
        if (slope > 0.08 && this.onGround) {
          this.vel.x += this.slideDir.x * slope * 12 * dt;
          this.vel.z += this.slideDir.z * slope * 12 * dt;
          this.slideTimer = Math.min(1.5, this.slideTimer + dt * 0.65);
        } else {
          const drag = Math.pow(0.22, dt);
          this.vel.x *= drag;
          this.vel.z *= drag;
        }
        // Subtle steering during slide
        if (hasInput) {
          this.vel.x += moveInput.x * 5.0 * dt;
          this.vel.z += moveInput.z * 5.0 * dt;
        }
        if (this.slideTimer <= 0 || Math.hypot(this.vel.x, this.vel.z) < 4.5) {
          this.isSliding = false;
        }
      } else if (this.onGround) {
        const baseSpeed = this.isCrouching ? 4.8 : this.isSprinting ? 10.6 : 7.4;
        const targetSpeed = baseSpeed * speedMult;
        const targetVx = moveInput.x * targetSpeed;
        const targetVz = moveInput.z * targetSpeed;
        const accel = 16.0;
        this.vel.x += (targetVx - this.vel.x) * Math.min(1, accel * dt);
        this.vel.z += (targetVz - this.vel.z) * Math.min(1, accel * dt);
      } else {
        // Air strafe (Apex tap-strafe friendly air control!)
        if (hasInput) {
          const airAccel = 18.0 * dt;
          this.vel.x += moveInput.x * airAccel;
          this.vel.z += moveInput.z * airAccel;
          const maxAir = 17.5 * speedMult;
          const hs = Math.hypot(this.vel.x, this.vel.z);
          if (hs > maxAir) {
            this.vel.x = (this.vel.x / hs) * maxAir;
            this.vel.z = (this.vel.z / hs) * maxAir;
          }
        }
      }

      // Gravity (respects custom gravity rule!)
      this.vel.y -= 24.5 * (this.gravityScale || 1.0) * dt;

      // Jump / Slide-Jump / SUPERGLIDE / Wall-Jump / Double-Jump
      if (keys.jumpPressed) {
        keys.jumpPressed = false;
        if (this.onGround && this.mantleTimer > 0 && keys.crouch) {
          // APEX SUPERGLIDE!! Instant blazing burst off ledges!
          this.mantleTimer = 0;
          const sgDir = hasInput ? moveInput : forward;
          this.vel.set(sgDir.x * 19.8, 7.6, sgDir.z * 19.8);
          this.onGround = false;
          this.isSliding = true;
          this.slideTimer = 0.9;
          Audio.playSuperglide();
          this.addScreenShake(0.25);
          if (this.onVfx) this.onVfx("superglide", this.pos.clone());
          if (callbacks.onBanner) callbacks.onBanner("⚡ SUPERGLIDE!!");
        } else if (this.onGround) {
          this.vel.y = 9.4;
          if (this.isSliding) {
            this.vel.x *= 1.1;
            this.vel.z *= 1.1;
            this.isSliding = false;
          }
          this.onGround = false;
        } else if (this.touchingWall) {
          // WALL JUMP! Kick away from wall normal + upward boost
          this.vel.x = this.wallNormal.x * 11.2 + moveInput.x * 3.5;
          this.vel.z = this.wallNormal.z * 11.2 + moveInput.z * 3.5;
          this.vel.y = 9.8;
          this.touchingWall = false;
          this.wallClimbTimer = 0;
          Audio.playSlide();
          this.addScreenShake(0.16);
          if (this.onVfx) this.onVfx("wallBounce", this.pos.clone());
          if (callbacks.onBanner) callbacks.onBanner("WALL BOUNCE!");
        } else if (this.canDoubleJump) {
          this.vel.y = 9.6;
          if (hasInput) {
            this.vel.x = moveInput.x * 13.5;
            this.vel.z = moveInput.z * 13.5;
          }
          this.canDoubleJump = false;
          this.addScreenShake(0.24);
          if (this.onVfx) this.onVfx("jumpPadLaunch", this.pos.clone());
          Audio.playAbility("pad");
        }
      }

      // Wall Climb (Hold Space + W while pushing into wall)
      if (!this.onGround && this.touchingWall && keys.jump && keys.w && this.wallClimbTimer < 1.65) {
        const facingDot = forward.dot(this.wallNormal);
        if (facingDot < -0.45) {
          this.wallClimbTimer += dt;
          this.vel.y = 6.4;
        }
      }

      // Move & collide X, Z, Y (capture pre-land vertical speed for viewmodel landing dip!)
      const prevOnGround = this.onGround;
      const prevVy = this.vel.y;
      this.touchingWall = false;
      this.resolveCollisions(dt);
      if (!prevOnGround && this.onGround && prevVy < -3.5) {
        this.landDip = Math.min(0.13, (-prevVy - 2.5) * 0.0075);
      }

      // Jump Pads check
      if (this.jumpPadCooldown <= 0) {
        for (const pad of this.map.jumpPads) {
          const d = Math.hypot(this.pos.x - pad.x, this.pos.z - pad.z);
          if (d < pad.radius && Math.abs(this.pos.y - pad.y) < 1.6) {
            this.jumpPadCooldown = 0.45;
            this.onGround = false;
            this.canDoubleJump = true;
            if (this.isSliding || this.isCrouching) {
              // Low long-distance horizontal launch
              const hDir = new THREE.Vector3(this.vel.x, 0, this.vel.z);
              if (hDir.lengthSq() < 0.1) hDir.copy(forward);
              hDir.normalize();
              this.vel.set(hDir.x * 21, 11.8, hDir.z * 21);
              this.isSliding = false;
            } else {
              // High vertical launch
              this.vel.y = 17.5;
              this.vel.x *= 1.25;
              this.vel.z *= 1.25;
            }
            this.addScreenShake(0.24);
            if (this.onVfx) this.onVfx("jumpPadLaunch", this.pos.clone());
            Audio.playAbility("pad");
            break;
          }
        }
      }

      // Portals check
      if (this.portalCooldown <= 0) {
        for (const p of this.map.portals) {
          if (this.pos.distanceTo(p.a) < 1.45) {
            this.pos.copy(p.b);
            this.portalCooldown = 1.4;
            this.addScreenShake(0.3);
            if (this.onVfx) this.onVfx("portalWarp", this.pos.clone());
            Audio.playAbility("void");
            break;
          } else if (this.pos.distanceTo(p.b) < 1.45) {
            this.pos.copy(p.a);
            this.portalCooldown = 1.4;
            this.addScreenShake(0.3);
            if (this.onVfx) this.onVfx("portalWarp", this.pos.clone());
            Audio.playAbility("void");
            break;
          }
        }
      }

      this.clampMapBounds();
    }

    resolveCollisions(dt) {
      const r = this.radius;
      const h = this.isSliding || this.isCrouching ? 1.15 : this.height;
      const stepHeight = 0.65; // Smoothly walk up ramp steps & low curbs!
      const margin = r + Math.max(Math.abs(this.vel.x), Math.abs(this.vel.z)) * dt + 2.5;
      const nearby = this.map.getNearbyColliders
        ? this.map.getNearbyColliders(this.pos.x - margin, this.pos.x + margin, this.pos.z - margin, this.pos.z + margin)
        : this.map.colliders;

      // Move X
      this.pos.x += this.vel.x * dt;
      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (this.pos.y + h <= b.minY + 0.05 || this.pos.y >= b.maxY - 0.05) continue;
        if (this.pos.z + r > b.minZ && this.pos.z - r < b.maxZ && this.pos.x + r > b.minX && this.pos.x - r < b.maxX) {
          // Step-up check
          if (b.maxY - this.pos.y <= stepHeight && this.vel.y <= 2.0) {
            this.pos.y = b.maxY;
            continue;
          }
          if (this.vel.x > 0) {
            this.pos.x = b.minX - r;
            this.touchingWall = true;
            this.wallNormal.set(-1, 0, 0);
          } else if (this.vel.x < 0) {
            this.pos.x = b.maxX + r;
            this.touchingWall = true;
            this.wallNormal.set(1, 0, 0);
          }
          this.vel.x = 0;
        }
      }

      // Move Z
      this.pos.z += this.vel.z * dt;
      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (this.pos.y + h <= b.minY + 0.05 || this.pos.y >= b.maxY - 0.05) continue;
        if (this.pos.x + r > b.minX && this.pos.x - r < b.maxX && this.pos.z + r > b.minZ && this.pos.z - r < b.maxZ) {
          if (b.maxY - this.pos.y <= stepHeight && this.vel.y <= 2.0) {
            this.pos.y = b.maxY;
            continue;
          }
          if (this.vel.z > 0) {
            this.pos.z = b.minZ - r;
            this.touchingWall = true;
            this.wallNormal.set(0, 0, -1);
          } else if (this.vel.z < 0) {
            this.pos.z = b.maxZ + r;
            this.touchingWall = true;
            this.wallNormal.set(0, 0, 1);
          }
          this.vel.z = 0;
        }
      }

      // Move Y
      const prevY = this.pos.y;
      this.pos.y += this.vel.y * dt;
      this.onGround = false;

      for (let i = 0; i < nearby.length; i++) {
        const b = nearby[i];
        if (this.pos.x + r > b.minX && this.pos.x - r < b.maxX && this.pos.z + r > b.minZ && this.pos.z - r < b.maxZ) {
          // Continuous landing check prevents high-speed tunneling through roofs!
          if (this.vel.y <= 0 && prevY >= b.maxY - 0.25 && this.pos.y <= b.maxY) {
            if (this.wallClimbTimer > 0.12) {
              // Just mantled onto ledge -> trigger Superglide window!
              this.mantleTimer = 0.34;
            }
            this.pos.y = b.maxY;
            this.vel.y = 0;
            this.onGround = true;
            this.wallClimbTimer = 0;
            this.canDoubleJump = false;
          } else if (this.vel.y > 0 && this.pos.y + h > b.minY && this.pos.y < b.minY) {
            // Head bump ceiling
            this.pos.y = b.minY - h;
            this.vel.y = 0;
          }
        }
      }

      // Terrain floor check
      const terrainY = this.map.getTerrainHeight(this.pos.x, this.pos.z);
      if (this.pos.y <= terrainY + 0.04 && this.vel.y <= 0) {
        this.pos.y = terrainY;
        this.vel.y = 0;
        this.onGround = true;
        this.wallClimbTimer = 0;
        this.canDoubleJump = false;
      }
    }

    clampMapBounds() {
      const lim = this.map.mode === "range" ? 105 : Config.MAP_HALF - 4;
      this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
      this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));
    }

    fireWeapon(wSlot, onSpawnBullet) {
      const spec = wSlot.spec;
      this.fireCooldown = 60 / spec.rpm;
      this.fireSingleShot(wSlot, onSpawnBullet);
      if (spec.burst && spec.burst > 1 && wSlot.mag > 0) {
        this.burstRemaining = spec.burst - 1;
        this.burstTimer = spec.burstInterval || 0.065;
      }
    }

    fireSingleShot(wSlot, onSpawnBullet) {
      const spec = wSlot.spec;
      if (wSlot.mag <= 0) return;
      wSlot.mag--;
      if (window.Aapex.Career) window.Aapex.Career.recordWeaponUsed(spec.id);
      this.recoilKick = Math.min(0.14, this.recoilKick + 0.055);
      this.viewModel.triggerShot(spec);
      if (spec.isSlash) {
        this.slashAnim = 1.0;
        this.slashDir = -this.slashDir;
      }

      const shakeAmt =
        spec.id === "apocalypse_zero" || spec.id === "nova_cannon" ? 0.34 :
        spec.id === "zeus_railgun" || spec.id === "kraber" ? 0.36 :
        spec.id === "inferno_sg" || spec.id === "sovereign_hc" ? 0.24 :
        spec.id === "peacekeeper" || spec.id === "mastiff" || spec.id === "sentinel" ? 0.28 :
        spec.id === "eva8" || spec.id === "wingman" || spec.id === "longbow" ? 0.20 :
        spec.pellets > 1 ? 0.22 :
        0.09;
      this.addScreenShake(shakeAmt);

      Audio.playGunshot(spec.id, 1.0);

      // Compute spread BEFORE applying recoil so shot goes dead-on crosshair!
      let spread = this.isAds ? spec.adsSpread : spec.hipSpread;
      if (spec.choke && this.isAds) {
        spread = spec.hipSpread * (1 - 0.72 * this.chokeFactor);
      }
      if (!this.onGround) spread *= 1.45;
      // Valorant Counter-Strafe Stopping bonus! Standing still grants pinpoint accuracy!
      if (this.onGround && Math.hypot(this.vel.x, this.vel.z) < 1.2) {
        spread *= 0.4;
      }

      const origin = new THREE.Vector3(this.pos.x, this.pos.y + this.currentEyeH, this.pos.z);
      const baseDir = this.getLookDirection();
      const upRef = new THREE.Vector3(0, 1, 0);
      const rightAxis = new THREE.Vector3().crossVectors(baseDir, upRef).normalize();
      const upAxis = new THREE.Vector3().crossVectors(rightAxis, baseDir).normalize();
      if (this.onVfx) this.onVfx("muzzle", origin.clone().addScaledVector(baseDir, 0.9), { spec, dir: baseDir, rightAxis, upAxis });

      const starOffsets = [
        [0, 0],
        [0, 1], [0.95, 0.31], [0.59, -0.81], [-0.59, -0.81], [-0.95, 0.31],
        [0, 0.52], [0.48, 0.16], [0.3, -0.4], [-0.3, -0.4], [-0.48, 0.16]
      ];
      const eightOffsets = [
        [0, 0.85], [0.48, 0.5], [-0.48, 0.5], [0, 0.0],
        [0.48, -0.5], [-0.48, -0.5], [0, -0.85], [0.28, 0.0]
      ];
      // Mastiff iconic horizontal spread line!
      const horizOffsets = [
        [-1.0, 0], [-0.7, 0.04], [-0.4, -0.03], [-0.14, 0.02],
        [0.14, -0.02], [0.4, 0.03], [0.7, -0.04], [1.0, 0]
      ];
      // Mythic Phantom Reaper 3-way slash wave spread!
      const triOffsets = [[-1.0, 0], [0, 0], [1.0, 0]];
      const dmgMult = (spec.chargeDamage ? 1 + 0.35 * this.chokeFactor : 1.0) * (this.teamUpActive ? 1.15 : 1.0);

      for (let i = 0; i < spec.pellets; i++) {
        let ox = 0;
        let oy = 0;
        if (spec.triPattern && i < triOffsets.length) {
          ox = triOffsets[i][0] * spread;
          oy = triOffsets[i][1] * spread;
        } else if (spec.starPattern && i < starOffsets.length) {
          ox = starOffsets[i % starOffsets.length][0] * spread;
          oy = starOffsets[i % starOffsets.length][1] * spread;
        } else if (spec.eightPattern && i < eightOffsets.length) {
          ox = eightOffsets[i][0] * spread;
          oy = eightOffsets[i][1] * spread;
        } else if (spec.horizontalPattern && i < horizOffsets.length) {
          ox = horizOffsets[i][0] * spread;
          oy = horizOffsets[i][1] * spread;
        } else {
          ox = (Math.random() - 0.5) * 2 * spread;
          oy = (Math.random() - 0.5) * 2 * spread;
        }
        const dir = baseDir
          .clone()
          .addScaledVector(rightAxis, ox)
          .addScaledVector(upAxis, oy)
          .normalize();

        if (onSpawnBullet) {
          onSpawnBullet({
            owner: "player",
            squadId: 0,
            weaponSpec: spec,
            damageMult: dmgMult,
            pos: origin.clone(),
            vel: dir.multiplyScalar(spec.bulletSpeed),
            life: spec.isSlash ? 0.24 : spec.isRocket ? 3.5 : 2.2
          });
        }
      }
      if (spec.chargeDamage) this.chokeFactor = 0;

      // Apply camera recoil kick AFTER spawning bullets so first shot matches crosshair!
      const nowS = performance.now() * 0.001;
      if (nowS - this.lastShotTime > 0.38) this.shotIdx = 0;
      this.lastShotTime = nowS;
      const adsScale = this.isAds ? 0.65 : 1.0;
      if (spec.recoilPattern && spec.recoilPattern.length > 0) {
        const pat = spec.recoilPattern[Math.min(this.shotIdx, spec.recoilPattern.length - 1)];
        this.pitch = Math.min(1.48, this.pitch + pat[0] * adsScale);
        this.yaw += pat[1] * adsScale;
        this.shotIdx++;
      } else {
        this.pitch = Math.min(1.48, this.pitch + spec.recoilPitch * adsScale);
        this.yaw += (Math.random() - 0.5) * spec.recoilYaw * 2;
      }

      if (wSlot.mag <= 0) {
        this.startReload();
      }
    }

    updateCamera(dt) {
      const targetEye = this.isSliding || this.isCrouching ? 0.98 : this.eyeHeight;
      this.currentEyeH += (targetEye - this.currentEyeH) * Math.min(1, dt * 13);

      // Head bob when moving on ground
      const hSpeed = Math.hypot(this.vel.x, this.vel.z);
      let bobY = 0;
      let bobX = 0;
      if (this.onGround && !this.isSliding && hSpeed > 1.2 && !this.inDropship) {
        this.bobPhase += dt * (this.isSprinting ? 13 : 9);
        bobY = Math.sin(this.bobPhase) * (this.isAds ? 0.012 : 0.038);
        bobX = Math.cos(this.bobPhase * 0.5) * (this.isAds ? 0.01 : 0.025);
      }

      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
      let shakeX = 0;
      let shakeY = 0;
      let shakeZ = 0;
      let shakePosX = 0;
      let shakePosY = 0;
      if (this.shakeIntensity > 0.002) {
        const s = this.shakeIntensity * this.shakeIntensity;
        shakeX = (Math.random() - 0.5) * s * 0.095;
        shakeY = (Math.random() - 0.5) * s * 0.095;
        shakeZ = (Math.random() - 0.5) * s * 0.14;
        shakePosX = (Math.random() - 0.5) * s * 0.22;
        shakePosY = (Math.random() - 0.5) * s * 0.22;
      }

      this.camera.position.set(this.pos.x + shakePosX, this.pos.y + this.currentEyeH + bobY + shakePosY, this.pos.z);

      const roll = (this.isSliding ? -0.055 : 0) + shakeZ;
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.y = this.yaw + shakeY;
      this.camera.rotation.x = this.pitch + shakeX;
      this.camera.rotation.z = roll;

      // Dynamic FOV (ADS zoom vs Stim/Sprint/Slide wide FOV + impact FOV punch!)
      const w = this.getCurrentWeapon();
      this.fovPunch += (0 - this.fovPunch) * Math.min(1, dt * 15);
      let targetFov = 78;
      if (this.inDropship || this.skydiving) {
        targetFov = 92;
      } else if (this.isAds && w && !this.reloading && this.voidTimer <= 0) {
        targetFov = w.spec.adsFov;
      } else {
        if (this.isSprinting || this.isSliding) targetFov += 7;
        if (this.stimTimer > 0 || this.beastTimer > 0 || this.voidTimer > 0) targetFov += 9;
      }
      targetFov += this.fovPunch;

      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
        this.camera.updateProjectionMatrix();
      }

      // Viewmodel positioning & procedural animations (delegated to WeaponViewModel)
      this.recoilKick = Math.max(0, this.recoilKick - dt * 0.55);
      this.swayX += (0 - this.swayX) * Math.min(1, dt * 12);
      this.swayY += (0 - this.swayY) * Math.min(1, dt * 12);
      this.equipAnim = Math.max(0, this.equipAnim - dt * 4.2);
      this.landDip += (0 - this.landDip) * Math.min(1, dt * 11);
      this.slashAnim = Math.max(0, this.slashAnim - dt * 4.8);

      const hideGun =
        this.inDropship ||
        this.skydiving ||
        this.voidTimer > 0 ||
        !!(this.isAds && w && w.spec.sniperScope);

      const reloadProgress = this.reloading
        ? 1 - Math.max(0, this.reloadTimer) / Math.max(0.1, this.reloadDuration)
        : 0;
      const ammoRatio = w ? w.mag / Math.max(1, w.spec.magSize) : 1;

      this.viewModel.update(dt, {
        isAds: this.isAds,
        isSprinting: this.isSprinting,
        isSliding: this.isSliding,
        reloading: this.reloading,
        reloadProgress,
        equipAnim: this.equipAnim,
        swayX: this.swayX,
        swayY: this.swayY,
        bobX,
        bobY,
        recoilKick: this.recoilKick,
        landDip: this.landDip,
        meleeTimer: this.meleeTimer,
        slashAnim: this.slashAnim,
        slashDir: this.slashDir,
        katanaDeflecting: this.katanaDeflecting,
        ammoRatio,
        hidden: hideGun
      });
    }
  }

  window.Aapex.Player = Player;
})();
