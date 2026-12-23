window.Aapex = window.Aapex || {};

(function () {
  const { Config, Audio, CharacterFactory } = window.Aapex;

  class BotManager {
    constructor(scene, gameMap) {
      this.scene = scene;
      this.map = gameMap;
      this.group = new THREE.Group();
      this.scene.add(this.group);
      this.bots = [];
      this.rules = { botDifficulty: "normal", shadowCount: 6 };
      this.spikeTargetPos = null;
      this.zombieWaveQueue = null;
      this._tmpDir = new THREE.Vector3();
      this._tmpOrigin = new THREE.Vector3();
      this._tmpAim = new THREE.Vector3();
      this._frameIdx = 0;
    }

    clear() {
      for (let i = 0; i < this.bots.length; i++) {
        CharacterFactory.disposeRig(this.bots[i].parts);
      }
      while (this.group.children.length > 0) {
        this.group.remove(this.group.children[0]);
      }
      this.bots = [];
      this.rules = { botDifficulty: "normal", shadowCount: 6 };
      this.spikeTargetPos = null;
      this.zombieWaveQueue = null;
      this._tmpDir = new THREE.Vector3();
      this._tmpOrigin = new THREE.Vector3();
      this._tmpAim = new THREE.Vector3();
      this._frameIdx = 0;
    }

    createBotMesh(colorHex, shieldColorHex, isAlly, legendId, weaponSpec) {
      const parts = CharacterFactory.createLegendRig(colorHex, shieldColorHex, isAlly, legendId, weaponSpec);
      this.group.add(parts.root);
      return parts;
    }

    createShadowMesh() {
      const parts = CharacterFactory.createShadowRig();
      this.group.add(parts.root);
      return parts;
    }

    spawnAmbushShadow(pos) {
      const y = this.map.getTerrainHeight(pos.x, pos.z);
      const parts = this.createShadowMesh();
      parts.root.position.set(pos.x, y, pos.z);
      const sh = {
        id: `shadow_ambush_${Date.now()}_${Math.floor(Math.random() * 999)}`,
        name: "シャドウ亡霊",
        squadId: 77,
        isAlly: false,
        isDummy: false,
        isShadow: true,
        deployed: true,
        pos: new THREE.Vector3(pos.x, y, pos.z),
        vel: new THREE.Vector3(),
        yaw: 0,
        alive: true,
        downed: false,
        knockShield: 0,
        slowTimer: 0,
        kills: 0,
        hp: 55,
        maxHp: 55,
        shieldLevel: 0,
        shield: 0,
        maxShield: 0,
        slashCooldown: 0.6,
        screechCooldown: 0,
        animPhase: Math.random() * Math.PI * 2,
        fireAnim: 0,
        flinchTimer: 0,
        slashAnim: 0,
        weaponSpec: Config.WEAPONS.r99,
        parts
      };
      this.bots.push(sh);
      return sh;
    }

    spawnZombie(variant, pos, waveNum = 1) {
      const y = (this.map.mode === "zombie_wave" || this.map.mode === "zombie_boss") ? 0 : this.map.getTerrainHeight(pos.x, pos.z);
      const parts = CharacterFactory.createZombieRig(variant);
      this.group.add(parts.root);
      parts.root.position.set(pos.x, y, pos.z);

      const hpMult = 1 + Math.min(25, (Math.max(1, waveNum) - 1) * 0.12);
      const spdMult = Math.min(1.42, 1 + (Math.max(1, waveNum) - 1) * 0.0025);
      const baseStats =
        variant === "boss"   ? { name: waveNum > 1 ? `ネクロン・オーバーロード W${waveNum}` : "ネクロン・オーバーロード", hp: 2400, speed: 4.4, dmg: 38, sc: 2.35 } :
        variant === "brute"  ? { name: "ブルートゾンビ", hp: 260, speed: 3.7, dmg: 32, sc: 1.40 } :
        variant === "runner" ? { name: "ランナーゾンビ", hp: 55, speed: 8.4, dmg: 15, sc: 0.96 } :
                               { name: "ゾンビ", hp: 80, speed: 4.9, dmg: 18, sc: 1.00 };
      const stats = {
        ...baseStats,
        hp: Math.round(baseStats.hp * hpMult),
        speed: baseStats.speed * spdMult,
        dmg: Math.min(60, Math.round(baseStats.dmg * (1 + Math.min(0.6, (waveNum - 1) * 0.002))))
      };

      const z = {
        id: `zombie_${variant}_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
        name: stats.name,
        squadId: 88,
        isAlly: false,
        isDummy: false,
        isShadow: false,
        isZombie: true,
        isBoss: variant === "boss",
        zombieVariant: variant,
        hitboxScale: stats.sc,
        moveSpeed: stats.speed,
        meleeDmg: stats.dmg,
        bossPhase: 1,
        spitCooldown: 3.6,
        stompCooldown: 5.5,
        deployed: true,
        pos: new THREE.Vector3(pos.x, y, pos.z),
        vel: new THREE.Vector3(),
        yaw: 0,
        alive: true,
        downed: false,
        knockShield: 0,
        slowTimer: 0,
        kills: 0,
        hp: stats.hp,
        maxHp: stats.hp,
        shieldLevel: 0,
        shield: 0,
        maxShield: 0,
        slashCooldown: 0.7,
        animPhase: Math.random() * Math.PI * 2,
        fireAnim: 0,
        flinchTimer: 0,
        slashAnim: 0,
        weaponSpec: Config.WEAPONS.r99,
        parts
      };
      this.bots.push(z);
      return z;
    }

    getZombieWaveTotal(waveNum) {
      const w = Math.max(1, Math.min(500, Math.floor(waveNum)));
      return Math.min(99999, Math.round(6 * Math.pow(1.5, w - 1)));
    }

    getRemainingZombieCount() {
      let alive = 0;
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.isZombie && b.alive) alive++;
      }
      const pending = (this.zombieWaveQueue && this.zombieWaveQueue.remaining) || 0;
      return alive + pending;
    }

    cleanupDeadZombies() {
      for (let i = this.bots.length - 1; i >= 0; i--) {
        const b = this.bots[i];
        if (!b.alive && b.isZombie) {
          this.group.remove(b.parts.root);
          CharacterFactory.disposeRig(b.parts);
          this.bots.splice(i, 1);
        }
      }
    }

    clearAllZombies() {
      for (let i = this.bots.length - 1; i >= 0; i--) {
        const b = this.bots[i];
        if (b.isZombie) {
          this.group.remove(b.parts.root);
          CharacterFactory.disposeRig(b.parts);
          this.bots.splice(i, 1);
        }
      }
      this.zombieWaveQueue = null;
    }

    spawnNextQueuedZombie() {
      const q = this.zombieWaveQueue;
      if (!q || q.remaining <= 0) return false;
      const lanes = [[0, -44], [0, 44], [-44, 0], [44, 0]];
      const ln = lanes[q.laneIdx % lanes.length];
      q.laneIdx++;
      const ox = (Math.random() - 0.5) * 10;
      const oz = (Math.random() - 0.5) * 10;
      let variant = "walker";
      if (q.hasBossPending) {
        variant = "boss";
        q.hasBossPending = false;
      } else {
        const r = Math.random();
        if (r < q.bruteRatio) variant = "brute";
        else if (r < q.bruteRatio + q.runnerRatio) variant = "runner";
      }
      this.spawnZombie(variant, new THREE.Vector3(ln[0] + ox, 0, ln[1] + oz), q.wave);
      q.remaining--;
      return true;
    }

    updateZombieWaveReinforcements(dt) {
      if (this.map.mode !== "zombie_wave") return;
      this.cleanupDeadZombies();
      const q = this.zombieWaveQueue;
      if (!q || q.remaining <= 0) return;
      let aliveZ = 0;
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.isZombie && b.alive) aliveZ++;
      }
      if (aliveZ >= q.maxActive) return;
      q.spawnCooldown -= dt;
      if (q.spawnCooldown <= 0) {
        const toSpawn = Math.min(2, q.maxActive - aliveZ, q.remaining);
        for (let i = 0; i < toSpawn; i++) this.spawnNextQueuedZombie();
        q.spawnCooldown = 0.28;
      }
    }

    spawnZombieWave(waveNum = 1) {
      const w = Math.max(1, Math.min(500, Math.floor(waveNum)));
      // Clean up all existing zombies (alive & dead) so mid-wave warping starts fresh!
      this.clearAllZombies();

      // ×1.5 scaling per wave (Wave 1: 6, Wave 2: 9, Wave 3: 14, Wave 4: 20, Wave 5: 30, ...)
      const total = this.getZombieWaveTotal(w);
      const maxActive = 24;
      const hasBoss = (w % 10 === 0);
      const bruteRatio = Math.min(0.42, 0.06 + w * 0.0022);
      const runnerRatio = Math.min(0.45, 0.22 + w * 0.0012);

      this.zombieWaveQueue = {
        wave: w,
        total,
        remaining: total,
        hasBossPending: hasBoss,
        bruteRatio,
        runnerRatio,
        laneIdx: 0,
        spawnCooldown: 0.28,
        maxActive
      };

      const initCount = Math.min(maxActive, total);
      for (let i = 0; i < initCount; i++) {
        this.spawnNextQueuedZombie();
      }
      return total;
    }

    spawnForMatch(mode, playerLegendId, horrorActive = false, rules = null, startWave = 1) {
      this.clear();
      this.spikeTargetPos = null;
      this.rules = {
        botDifficulty: (rules && rules.botDifficulty) || "normal",
        shadowCount: (rules && typeof rules.shadowCount === "number") ? rules.shadowCount : 6
      };

      if (mode === "zombie_wave" || mode === "zombie_boss") {
        // Solo Zombie Modes: NO ally legends!
        if (mode === "zombie_wave") {
          this.spawnZombieWave(startWave);
        } else {
          // Boss Raid: Giant Necron Overlord + 4 initial Runner minions!
          this.spawnZombie("boss", new THREE.Vector3(0, 0, -28));
          [[-14, -22], [14, -22], [-18, -14], [18, -14]].forEach(([rx, rz]) => {
            this.spawnZombie("runner", new THREE.Vector3(rx, 0, rz));
          });
        }
        return;
      }

      if (mode === "spike") {
        // Valorant-style Spike Rush: 2 Attacking Allies + 5 Defending Enemies guarding Sites A & B!
        const allLegends = Object.keys(Config.LEGENDS);
        const allyPool = allLegends.filter((l) => l !== playerLegendId);
        allyPool.slice(0, 2).forEach((legId, idx) => {
          const leg = Config.LEGENDS[legId];
          const tier = Config.SHIELD_TIERS[2];
          const wSpec = idx === 0 ? Config.WEAPONS.vandal : Config.WEAPONS.r301;
          const ax = idx === 0 ? -5 : 5;
          const az = 34;
          const parts = this.createBotMesh(new THREE.Color(leg.color).getHex(), new THREE.Color(tier.color).getHex(), true, legId, wSpec);
          parts.root.position.set(ax, 0, az);
          parts.root.visible = true;
          this.bots.push({
            id: `ally_${idx}`, name: `${leg.name} (味方)`, legendId: legId, squadId: 0,
            isAlly: true, isDummy: false, deployed: true, pos: new THREE.Vector3(ax, 0, az), vel: new THREE.Vector3(),
            yaw: Math.PI, alive: true, downed: false, hp: 100, maxHp: 100, shieldLevel: 2, shield: tier.max, maxShield: tier.max,
            weaponSpec: wSpec, fireTimer: 0.4, healTimer: 0, strafeDir: idx === 0 ? 1 : -1, strafeSwitch: 1.5, stepAccum: 0,
            animPhase: Math.random() * 6.28, fireAnim: 0, flinchTimer: 0, slashAnim: 0, buildCooldown: 0,
            flankSign: idx === 0 ? -1 : 1, flankTimer: 2, reviveTimer: 0, aiRole: "anchor", parts
          });
        });

        const defenders = [
          [-26, -24, "aegis", "flatline", 3],
          [-20, -14, "phantom", "vandal", 2],
          [26, -24, "seeker", "operator", 3],
          [20, -14, "rush", "r99", 2],
          [0, -18, "valkyria", "car", 2]
        ];
        defenders.forEach(([dx, dz, legId, wid, shLv], idx) => {
          const leg = Config.LEGENDS[legId];
          const tier = Config.SHIELD_TIERS[shLv];
          const wSpec = Config.WEAPONS[wid];
          const parts = this.createBotMesh(new THREE.Color(leg.color).getHex(), new THREE.Color(tier.color).getHex(), false, legId, wSpec);
          parts.root.position.set(dx, 0, dz);
          this.bots.push({
            id: `def_${idx}`, name: `${leg.enName} (DEF)`, legendId: legId, squadId: 1,
            isAlly: false, isDummy: false, deployed: true, pos: new THREE.Vector3(dx, 0, dz), vel: new THREE.Vector3(),
            yaw: 0, alive: true, downed: false, knockShield: 0, slowTimer: 0, kills: 0,
            hp: 100, maxHp: 100, shieldLevel: shLv, shield: tier.max, maxShield: tier.max,
            weaponSpec: wSpec, fireTimer: 0.6 + Math.random() * 0.5, healTimer: 0,
            wanderTarget: new THREE.Vector3(dx, 0, dz), wanderTimer: 3, strafeDir: idx % 2 === 0 ? 1 : -1, strafeSwitch: 1.4,
            stepAccum: 0, animPhase: Math.random() * 6.28, fireAnim: 0, flinchTimer: 0, slashAnim: 0,
            buildCooldown: 0, flankSign: idx % 2 === 0 ? 1 : -1, flankTimer: 2.5, reviveTimer: 0,
            aiRole: idx === 3 || idx === 4 ? "flanker" : "anchor", parts
          });
        });
        return;
      }

      if (mode === "range") {
        // Spawn 6 Firing Range Dummies showcasing all 6 articulated legends!
        const dummyConfigs = [
          { x: -10, z: -6, shieldLv: 1, strafe: 0, legendId: "phantom", weaponId: "r301", name: "PHANTOM (白)" },
          { x: 0, z: -14, shieldLv: 2, strafe: 3.8, legendId: "rush", weaponId: "r99", name: "RUSH (青・移動)" },
          { x: 10, z: -10, shieldLv: 3, strafe: 0, legendId: "valkyria", weaponId: "flatline", name: "VALKYRIA (紫)" },
          { x: -14, z: -28, shieldLv: 4, strafe: 5.0, legendId: "aegis", weaponId: "peacekeeper", name: "AEGIS (赤・高速)" },
          { x: 4, z: -34, shieldLv: 3, strafe: 3.5, legendId: "nova", weaponId: "spitfire", name: "NOVA (中距離)" },
          { x: 18, z: -56, shieldLv: 4, strafe: 2.5, legendId: "seeker", weaponId: "wingman", name: "SEEKER (遠距離)" }
        ];
        dummyConfigs.forEach((dc, idx) => {
          const y = this.map.getTerrainHeight(dc.x, dc.z);
          const tier = Config.SHIELD_TIERS[dc.shieldLv];
          const leg = Config.LEGENDS[dc.legendId] || Config.LEGENDS.seeker;
          const wSpec = Config.WEAPONS[dc.weaponId] || Config.WEAPONS.r301;
          const parts = this.createBotMesh(new THREE.Color(leg.color).getHex(), new THREE.Color(tier.color).getHex(), false, dc.legendId, wSpec);
          parts.root.position.set(dc.x, y, dc.z);

          this.bots.push({
            id: `dummy_${idx}`,
            name: dc.name,
            legendId: dc.legendId,
            squadId: 90 + idx,
            isAlly: false,
            isDummy: true,
            spawnX: dc.x,
            spawnZ: dc.z,
            strafeSpeed: dc.strafe,
            strafePhase: idx * 1.3,
            pos: new THREE.Vector3(dc.x, y, dc.z),
            vel: new THREE.Vector3(),
            yaw: 0,
            alive: true,
            deployed: true,
            downed: false,
            knockShield: 0,
            slowTimer: 0,
            kills: 0,
            respawnTimer: 0,
            animPhase: idx * 0.9,
            fireAnim: 0,
            flinchTimer: 0,
            slashAnim: 0,
            hp: 100,
            maxHp: 100,
            shieldLevel: dc.shieldLv,
            shield: tier.max,
            maxShield: tier.max,
            weaponSpec: wSpec,
            parts
          });
        });

        return;
      }

      if (mode === "horror") {
        // SHADOWFALL: 2 Ally squadmates + 20 relentless Shadow ghosts hunting across the dark maze city!
        const allLegends = Object.keys(Config.LEGENDS);
        const pool = allLegends.filter((l) => l !== playerLegendId);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const allyLegends = pool.slice(0, 2);
        allyLegends.forEach((legId, idx) => {
          const leg = Config.LEGENDS[legId];
          const tier = Config.SHIELD_TIERS[2];
          const wSpec = idx === 0 ? Config.WEAPONS.spitfire : Config.WEAPONS.eva8;
          const parts = this.createBotMesh(new THREE.Color(leg.color).getHex(), new THREE.Color(tier.color).getHex(), true, legId, wSpec);
          parts.root.visible = false;
          this.bots.push({
            id: `ally_${idx}`,
            name: `${leg.name} (味方)`,
            legendId: legId,
            squadId: 0,
            isAlly: true,
            isDummy: false,
            deployed: false,
            pos: new THREE.Vector3(0, 80, 0),
            vel: new THREE.Vector3(),
            yaw: 0,
            alive: true,
            downed: false,
            hp: 100,
            maxHp: 100,
            shieldLevel: 2,
            shield: tier.max,
            maxShield: tier.max,
            weaponSpec: wSpec,
            fireTimer: 0.4,
            healTimer: 0,
            strafeDir: idx === 0 ? 1 : -1,
            strafeSwitch: 1.5,
            stepAccum: 0,
            animPhase: Math.random() * Math.PI * 2,
            fireAnim: 0,
            flinchTimer: 0,
            slashAnim: 0,
            parts
          });
        });

        const shadowRing = [
          [0, -68], [0, 68], [68, 0], [-68, 0],
          [68, -68], [-68, -68], [-68, 68], [68, 68],
          [0, -134], [0, 134], [134, 0], [-134, 0],
          [-34, -68], [34, -68], [-34, 68], [34, 68],
          [-68, -34], [68, -34], [-68, 34], [68, 34]
        ];
        shadowRing.forEach(([sx, sz], idx) => {
          const s = this.spawnAmbushShadow(new THREE.Vector3(sx, 0, sz));
          s.id = `shadow_${idx}`;
          s.name = `シャドウ-${idx + 1}`;
          s.hp = 60;
          s.maxHp = 60;
          s.screechCooldown = 3 + Math.random() * 6;
        });
        return;
      }

      // Battle Royale: Spawn 2 Friendly AI Teammates (Squad 0)
      const allLegends = Object.keys(Config.LEGENDS);
      const allyPool = allLegends.filter((l) => l !== playerLegendId);
      for (let i = allyPool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allyPool[i], allyPool[j]] = [allyPool[j], allyPool[i]];
      }
      const allyLegends = allyPool.slice(0, 2);
      allyLegends.forEach((legId, idx) => {
        const leg = Config.LEGENDS[legId];
        const tier = Config.SHIELD_TIERS[2]; // Lv2 Blue
        const wSpec = idx === 0 ? Config.WEAPONS.r301 : Config.WEAPONS.r99;
        const parts = this.createBotMesh(
          new THREE.Color(leg.color).getHex(),
          new THREE.Color(tier.color).getHex(),
          true,
          legId,
          wSpec
        );
        parts.root.visible = false; // Appears once player drops!

        this.bots.push({
          id: `ally_${idx}`,
          name: `${leg.name} (味方)`,
          legendId: legId,
          squadId: 0,
          isAlly: true,
          isDummy: false,
          deployed: false,
          pos: new THREE.Vector3(0, 80, 0),
          vel: new THREE.Vector3(),
          yaw: 0,
          alive: true,
          downed: false,
          hp: 100,
          maxHp: 100,
          shieldLevel: 2,
          shield: tier.max,
          maxShield: tier.max,
          weaponSpec: wSpec,
          fireTimer: 0.5,
          healTimer: 0,
          strafeDir: idx === 0 ? 1 : -1,
          strafeSwitch: 1.5,
          stepAccum: 0,
          animPhase: Math.random() * Math.PI * 2,
          fireAnim: 0,
          flinchTimer: 0,
          slashAnim: 0,
          parts
        });
      });

      // Spawn 7 Enemy Squads directly on clear city avenues & intersections!
      const squadSpawns = [
        { x: 0, z: -68 },
        { x: 0, z: 68 },
        { x: 68, z: 0 },
        { x: -68, z: 0 },
        { x: 68, z: -68 },
        { x: -68, z: -68 },
        { x: -68, z: 68 }
      ];
      const wPool = [
        Config.WEAPONS.r301, Config.WEAPONS.flatline, Config.WEAPONS.hemlok, Config.WEAPONS.havoc,
        Config.WEAPONS.r99, Config.WEAPONS.volt, Config.WEAPONS.car, Config.WEAPONS.prowler,
        Config.WEAPONS.spitfire, Config.WEAPONS.devotion,
        Config.WEAPONS.wingman, Config.WEAPONS.re45,
        Config.WEAPONS.peacekeeper, Config.WEAPONS.eva8, Config.WEAPONS.mastiff,
        Config.WEAPONS.g7scout, Config.WEAPONS.repeater3030, Config.WEAPONS.longbow
      ];

      squadSpawns.forEach((sp, sIdx) => {
        const squadId = sIdx + 1;
        for (let m = 0; m < 3; m++) {
          const legId = allLegends[(sIdx * 3 + m) % allLegends.length];
          const leg = Config.LEGENDS[legId];
          const shLv = m === 0 ? 3 : m === 1 ? 2 : 1; // Squad leader has Purple, others Blue/White
          const tier = Config.SHIELD_TIERS[shLv];
          const bx = sp.x + (m - 1) * 5.5 + (Math.random() - 0.5) * 3;
          const bz = sp.z + (Math.random() - 0.5) * 6;
          const by = this.map.getTerrainHeight(bx, bz);

          const wSpec = wPool[(sIdx + m) % wPool.length];
          const parts = this.createBotMesh(
            new THREE.Color(leg.color).getHex(),
            new THREE.Color(tier.color).getHex(),
            false,
            legId,
            wSpec
          );
          parts.root.position.set(bx, by, bz);

          this.bots.push({
            id: `enemy_${squadId}_${m}`,
            name: `${leg.enName}-${squadId}${String.fromCharCode(65 + m)}`,
            legendId: legId,
            squadId,
            isAlly: false,
            isDummy: false,
            deployed: true,
            pos: new THREE.Vector3(bx, by, bz),
            vel: new THREE.Vector3(),
            yaw: Math.random() * Math.PI * 2,
            alive: true,
            downed: false,
            knockShield: 0,
            slowTimer: 0,
            kills: 0,
            hp: 100,
            maxHp: 100,
            shieldLevel: shLv,
            shield: tier.max,
            maxShield: tier.max,
            weaponSpec: wSpec,
            fireTimer: 0.4 + Math.random() * 0.8,
            healTimer: 0,
            wanderTarget: new THREE.Vector3(bx, by, bz),
            wanderTimer: 1 + Math.random() * 3,
            strafeDir: Math.random() < 0.5 ? 1 : -1,
            strafeSwitch: 1.5,
            stepAccum: 0,
            animPhase: Math.random() * Math.PI * 2,
            fireAnim: 0,
            flinchTimer: 0,
            slashAnim: 0,
            buildCooldown: 0,
            flankSign: m % 2 === 0 ? 1 : -1,
            flankTimer: 2 + Math.random() * 2,
            reviveTimer: 0,
            aiRole: m === 1 ? "flanker" : "anchor",
            parts
          });
        }
      });
    }

    damageBot(bot, rawDmg, attacker, isHeadshot, callbacks, hitFromPos = null) {
      if (!bot.alive) return;
      bot.flinchTimer = 0.18;

      // Zombie damage & death handling (normal HP, boss multi-phase summons, Brute/Boss loot drops!)
      if (bot.isZombie) {
        bot.hp = Math.max(0, bot.hp - rawDmg);
        if (attacker === "player" && callbacks.onPlayerHitEnemy) {
          callbacks.onPlayerHitEnemy({
            bot,
            damage: Math.round(rawDmg),
            color: bot.isBoss ? "#ff4fd8" : "#a3ff47",
            isHeadshot,
            isShield: false,
            shieldBrokenNow: false
          });
        }
        if (bot.isBoss && bot.alive && bot.hp > 0) {
          const hpRatio = bot.hp / bot.maxHp;
          if (bot.bossPhase === 1 && hpRatio <= 0.65) {
            bot.bossPhase = 2;
            [[-18, -16], [18, -16], [-14, 16], [14, 16]].forEach(([x, z]) => this.spawnZombie("runner", new THREE.Vector3(x, 0, z)));
            if (callbacks.onBanner) callbacks.onBanner("⚠ BOSS PHASE 2 — ネクロン激昂！ランナー召喚！");
            Audio.playShadowScreech();
          } else if (bot.bossPhase === 2 && hpRatio <= 0.30) {
            bot.bossPhase = 3;
            [[-18, -16], [18, -16], [-14, 16], [14, 16]].forEach(([x, z]) => this.spawnZombie("runner", new THREE.Vector3(x, 0, z)));
            this.spawnZombie("brute", new THREE.Vector3(0, 0, -28));
            if (callbacks.onBanner) callbacks.onBanner("☠ FINAL PHASE — ネクロン暴走！ブルート出現！");
            Audio.playShadowScreech();
          }
        }
        if (bot.hp <= 0) {
          bot.alive = false;
          bot.parts.root.visible = false;
          if (bot.zombieVariant === "brute" || bot.isBoss) {
            this.map.spawnLootItem(bot.pos.x, bot.pos.y + 0.1, bot.pos.z, { kind: "heal", id: "battery", count: 1 });
            this.map.spawnLootItem(bot.pos.x + 0.8, bot.pos.y + 0.1, bot.pos.z, { kind: "ammo", ammoType: "heavy", count: 80 });
          }
          if (callbacks.onKillFeed) {
            callbacks.onKillFeed(`☣ ${attacker === "player" ? "YOU" : attacker?.name || "ALLY"} ➔ ${bot.name}`);
          }
          if (attacker === "player" && callbacks.onPlayerKill) {
            callbacks.onPlayerKill(bot, false);
          }
        }
        return;
      }

      // Shadow ghost instant death burst!
      if (bot.isShadow) {
        bot.alive = false;
        bot.parts.root.visible = false;
        if (callbacks.onKillFeed) {
          callbacks.onKillFeed(`☠ ${attacker === "player" ? "YOU" : attacker?.name || "ALLY"} が ${bot.name} を祓った`);
        }
        if (attacker === "player" && callbacks.onPlayerKill) {
          callbacks.onPlayerKill(bot, false);
        }
        if (bot.isRangeShadow) {
          setTimeout(() => {
            if (!bot.parts || !bot.parts.root) return;
            bot.alive = true;
            bot.hp = bot.maxHp;
            bot.parts.root.visible = true;
          }, 5000);
        }
        return;
      }

      // Check front-facing Knockdown Shield Dome when bot is downed!
      if (bot.downed && bot.knockShield > 0 && hitFromPos && bot.parts.kdShield && bot.parts.kdShield.visible) {
        const toAttacker = new THREE.Vector3(hitFromPos.x - bot.pos.x, 0, hitFromPos.z - bot.pos.z).normalize();
        const botFwd = new THREE.Vector3(Math.sin(bot.yaw), 0, Math.cos(bot.yaw));
        if (toAttacker.dot(botFwd) > 0.25) {
          bot.knockShield = Math.max(0, bot.knockShield - rawDmg);
          if (bot.knockShield <= 0) {
            bot.parts.kdShield.visible = false;
            Audio.playShieldCrack();
          }
          if (attacker === "player" && callbacks.onPlayerHitEnemy) {
            callbacks.onPlayerHitEnemy({
              bot,
              damage: Math.round(rawDmg),
              color: "#7dd3fc",
              isHeadshot: false,
              isShield: true,
              shieldBrokenNow: bot.knockShield <= 0,
              isKnockShield: true
            });
          }
          return;
        }
      }

      const hadShield = bot.shield > 0;
      let shieldBrokenNow = false;
      let rem = rawDmg;

      if (bot.shield > 0) {
        const abs = Math.min(bot.shield, rem);
        bot.shield -= abs;
        rem -= abs;
        if (bot.shield <= 0) {
          shieldBrokenNow = true;
        }
      }
      if (rem > 0) {
        bot.hp = Math.max(0, bot.hp - rem);
      }

      // Phase 5 Tactical AI: Panic defensive Fortnite wall building when cracked or low HP!
      if (
        !bot.isDummy && !bot.isShadow && !bot.downed && bot.hp > 0 &&
        (shieldBrokenNow || bot.hp < 45) &&
        (bot.buildCooldown || 0) <= 0 &&
        hitFromPos &&
        this.map.placeFortniteBuild
      ) {
        const diff = (this.rules && this.rules.botDifficulty) || "normal";
        const buildChance = diff === "predator" ? 0.90 : diff === "casual" ? 0.25 : 0.65;
        if (Math.random() < buildChance) {
          const faceYaw = Math.atan2(-(hitFromPos.x - bot.pos.x), -(hitFromPos.z - bot.pos.z));
          this.map.placeFortniteBuild("wall", bot.pos, faceYaw);
          bot.buildCooldown = 14;
          bot.healTimer = Math.max(bot.healTimer || 0, 3.0);
          Audio.playBuildPlace();
        } else {
          bot.buildCooldown = 6;
        }
      }

      if (attacker === "player") {
        const tierColor = hadShield
          ? Config.SHIELD_TIERS[bot.shieldLevel].color
          : "#ff6e59";
        if (callbacks.onPlayerHitEnemy) {
          callbacks.onPlayerHitEnemy({
            bot,
            damage: Math.round(rawDmg),
            color: tierColor,
            isHeadshot,
            isShield: hadShield,
            shieldBrokenNow
          });
        }
      }

      if (bot.hp <= 0) {
        if (bot.isDummy) {
          bot.alive = false;
          bot.respawnTimer = 2.4;
          bot.parts.root.visible = false;
          if (attacker === "player" && callbacks.onPlayerKill) {
            callbacks.onPlayerKill(bot, true);
          }
          return;
        }

        if (!bot.downed) {
          const standingMates = this.bots.filter(
            (b) => b !== bot && b.squadId === bot.squadId && b.alive && !b.downed
          );
          const playerAlsoStanding = bot.squadId === 0 && (
            callbacks && callbacks.isPlayerAlive
              ? callbacks.isPlayerAlive()
              : !!(window.Aapex.App && window.Aapex.App.player && window.Aapex.App.player.alive)
          );

          if (standingMates.length > 0 || playerAlsoStanding) {
            bot.downed = true;
            bot.hp = 80;
            bot.knockShield = 120;
            if (bot.parts.kdShield) bot.parts.kdShield.visible = true;
            if (attacker === "player" && callbacks.onPlayerKnock) {
              callbacks.onPlayerKnock(bot);
            }
            if (callbacks.onKillFeed) {
              const killerName = attacker === "player" ? "YOU" : attacker.name || "ENEMY";
              callbacks.onKillFeed(`${killerName} が ${bot.name} をノックダウン`);
            }
          } else {
            this.eliminateSquad(bot.squadId, attacker, callbacks);
          }
        } else {
          this.eliminateBot(bot, attacker, callbacks);
        }
      }
    }

    eliminateSquad(squadId, attacker, callbacks) {
      if (squadId === 0) {
        const playerAlive = (callbacks && callbacks.isPlayerAlive)
          ? callbacks.isPlayerAlive()
          : !!(window.Aapex.App && window.Aapex.App.player && window.Aapex.App.player.alive);
        if (playerAlive) return;
      }
      const members = this.bots.filter((b) => b.squadId === squadId && b.alive);
      members.forEach((m) => this.eliminateBot(m, attacker, callbacks));
      if (squadId !== 0 && attacker === "player") {
        Audio.playSquadWipe();
        if (callbacks.onSquadWipe) callbacks.onSquadWipe();
        else if (callbacks.onBanner) callbacks.onBanner("SQUAD ELIMINATED — 部隊を丸ごと撃破！");
      }
    }

    eliminateBot(bot, attacker, callbacks) {
      if (!bot.alive) return;
      bot.alive = false;
      bot.downed = false;
      bot.parts.root.visible = false;
      if (bot.parts.kdShield) bot.parts.kdShield.visible = false;
      if (attacker && attacker !== "player" && typeof attacker.kills === "number") {
        attacker.kills++;
      }

      const tier = Config.SHIELD_TIERS[Math.max(1, bot.shieldLevel)];
      const items = [
        {
          kind: "shield",
          level: Math.max(1, bot.shieldLevel),
          fullShield: tier.max,
          label: `${tier.name} [満タン ${tier.max}]`,
          color: tier.color
        },
        {
          kind: "weapon",
          id: bot.weaponSpec.id,
          label: bot.weaponSpec.name,
          color: "#ff9b37"
        },
        {
          kind: "heal",
          id: "battery",
          count: 2,
          label: "シールドバッテリー x2",
          color: "#3898ff"
        },
        {
          kind: "ordnance",
          id: Math.random() < 0.5 ? "arcstar" : "frag",
          count: 1,
          label: Math.random() < 0.5 ? "アークスター x1" : "フラググレネード x1",
          color: "#38e8ff"
        },
        {
          kind: "ammo",
          ammoType: bot.weaponSpec.ammoType,
          count: 80,
          label: `${bot.weaponSpec.ammoType.toUpperCase()}弾 x80`,
          color: "#ffd54a"
        }
      ];
      this.map.spawnDeathBox(bot.pos.x, bot.pos.y, bot.pos.z, bot.name, bot.shieldLevel, items);

      const killerName = attacker === "player" ? "YOU" : attacker?.name || "RING";
      if (callbacks.onKillFeed) {
        callbacks.onKillFeed(`💀 ${killerName} ➔ ${bot.name}`);
      }
      if (attacker === "player" && !bot.isAlly && callbacks.onPlayerKill) {
        callbacks.onPlayerKill(bot, false);
      }
      if (bot.isAlly && !this.bots.some((b) => b.isAlly && b.alive)) {
        const playerAlive = (callbacks && callbacks.isPlayerAlive)
          ? callbacks.isPlayerAlive()
          : !!(window.Aapex.App && window.Aapex.App.player && window.Aapex.App.player.alive);
        if (playerAlive && callbacks && callbacks.onBanner) {
          callbacks.onBanner(
            this.map.mode === "br"
              ? "⚠ 味方は全滅 — あなたが生存中のため部隊生存中！（ビーコンで蘇生可能）"
              : "⚠ 味方は全滅 — あなたが生存中のため試合続行！"
          );
        }
      }
    }

    reviveAlly(bot) {
      if (!bot || !bot.alive || !bot.downed) return;
      bot.downed = false;
      bot.knockShield = 0;
      bot.hp = 40;
      bot.parts.root.scale.y = 1.0;
      if (bot.parts.kdShield) bot.parts.kdShield.visible = false;
      Audio.playHealComplete();
    }

    respawnDeadAllies(nearPos) {
      let revived = 0;
      for (const b of this.bots) {
        if (b.isAlly && !b.alive) {
          b.alive = true;
          b.downed = false;
          b.deployed = true;
          b.hp = 100;
          b.shield = 50;
          b.shieldLevel = 1;
          b.pos.set(nearPos.x + (revived === 0 ? -3 : 3), nearPos.y + 18, nearPos.z);
          b.parts.root.scale.y = 1.0;
          b.parts.root.visible = true;
          if (b.parts.kdShield) b.parts.kdShield.visible = false;
          revived++;
        }
      }
      return revived;
    }

    getKillLeader(playerKills) {
      let bestName = "YOU";
      let bestKills = playerKills;
      for (const b of this.bots) {
        if (!b.isDummy && (b.kills || 0) > bestKills) {
          bestKills = b.kills;
          bestName = b.name;
        }
      }
      return bestKills >= 3 ? { name: bestName, kills: bestKills, isPlayer: bestName === "YOU" } : null;
    }

    update(dt, time, player, callbacks) {
      player.aimedAtByEnemy = false;
      const beastActive = player.beastTimer > 0;
      this._frameIdx = (this._frameIdx + 1) & 1023;
      const isFlatArena = this.map.mode === "zombie_wave" || this.map.mode === "zombie_boss" || this.map.mode === "spike";
      this.updateZombieWaveReinforcements(dt);

      for (const bot of this.bots) {
          // Firing range dummy update (all 6 move autonomously and turn away from walls!)
          if (bot.isDummy) {
            if (!bot.alive) {
              bot.respawnTimer -= dt;
              if (bot.respawnTimer <= 0) {
                bot.alive = true;
                bot.hp = bot.maxHp;
                bot.shield = bot.maxShield;
                bot.parts.root.visible = true;
              }
              continue;
            }
            const dSpd = bot.strafeSpeed > 0 ? bot.strafeSpeed * 0.85 : 2.8;
            if (!bot.patrolDir) bot.patrolDir = (bot.spawnX <= 0 ? 1 : -1);
            if (!bot.wanderTarget) bot.wanderTarget = new THREE.Vector3(bot.spawnX + bot.patrolDir * 8, 0, bot.spawnZ);
            if (Math.hypot(bot.wanderTarget.x - bot.pos.x, bot.wanderTarget.z - bot.pos.z) < 2.2) {
              bot.patrolDir *= -1;
              bot.wanderTarget.set(
                Math.max(-34, Math.min(34, bot.spawnX + bot.patrolDir * (6 + Math.random() * 10))),
                0,
                Math.max(-68, Math.min(-2, bot.spawnZ + (Math.random() - 0.5) * 16))
              );
            }
            const dmRes = this.steerAndMoveBot(
              bot,
              bot.wanderTarget.x - bot.pos.x,
              bot.wanderTarget.z - bot.pos.z,
              dSpd,
              dt
            );
            bot.pos.y = this.map.getTerrainHeight(bot.pos.x, bot.pos.z);
            if (dmRes.moved) {
              bot.yaw = this.smoothTurnYaw(bot.yaw, Math.atan2(dmRes.dirX, dmRes.dirZ), dt * 9);
            }
            bot.parts.root.position.copy(bot.pos);
            bot.parts.root.rotation.y = bot.yaw;
            CharacterFactory.animateBot(bot, dt, time, dmRes.moved, dSpd);
            this.updateHighlight(bot, beastActive);
            continue;
          }

        if (!bot.alive) continue;

        // Deploy allies once player exits dropship and gets close to ground
        if (bot.isAlly && !bot.deployed) {
          if (!player.inDropship && !player.skydiving) {
            bot.deployed = true;
            const offsetAng = bot.id === "ally_0" ? 0.8 : -0.8;
            bot.pos.set(
              player.pos.x + Math.cos(offsetAng) * 6,
              this.map.getTerrainHeight(player.pos.x + 5, player.pos.z + 5),
              player.pos.z + Math.sin(offsetAng) * 6
            );
            bot.parts.root.visible = true;
          } else {
            continue;
          }
        }

        this.updateHighlight(bot, beastActive);

        // ===== Zombie & Giant Boss AI =====
        if (bot.isZombie) {
          bot.slashCooldown = Math.max(0, (bot.slashCooldown || 0) - dt);
          if (bot.slowTimer > 0) bot.slowTimer = Math.max(0, bot.slowTimer - dt);

          let targetPos = null;
          let targetIsPlayer = false;
          let targetAlly = null;
          let minDist = 180;
          if (player.alive && player.voidTimer <= 0) {
            const dp = bot.pos.distanceTo(player.pos);
            if (dp < minDist) {
              minDist = dp;
              targetPos = player.pos;
              targetIsPlayer = true;
            }
          }
          for (const other of this.bots) {
            if (!other.isAlly || !other.alive || !other.deployed || other.downed) continue;
            const da = bot.pos.distanceTo(other.pos);
            if (da < minDist) {
              minDist = da;
              targetPos = other.pos;
              targetIsPlayer = false;
              targetAlly = other;
            }
          }

          let movedZ = false;
          if (targetPos) {
            const dx = targetPos.x - bot.pos.x;
            const dz = targetPos.z - bot.pos.z;
            const horizD = Math.hypot(dx, dz);
            const spd = (bot.moveSpeed || 4.8) * (bot.isBoss && bot.bossPhase >= 2 ? 1.24 : 1.0) * (bot.slowTimer > 0 ? 0.45 : 1.0);
            const stopDist = bot.isBoss ? 3.2 : 1.7;
            if (horizD > stopDist) {
              const res = this.steerAndMoveBot(bot, dx, dz, spd, dt);
              movedZ = res.moved;
              if (movedZ) {
                bot.yaw = this.smoothTurnYaw(bot.yaw, Math.atan2(res.dirX, res.dirZ), dt * 10);
              }
            } else if (horizD > 0.01) {
              bot.yaw = this.smoothTurnYaw(bot.yaw, Math.atan2(dx, dz), dt * 10);
            }
            bot.pos.y = isFlatArena ? 0 : this.findBotGroundY(bot.pos.x, bot.pos.z, bot.pos.y);

            // Boss Acid Spit (Phase 2/3) & Ground Shockwave Stomp!
            if (bot.isBoss) {
              bot.spitCooldown = (bot.spitCooldown || 3.5) - dt;
              if (bot.bossPhase >= 2 && bot.spitCooldown <= 0 && horizD > 8 && horizD < 48 && callbacks.onSpawnBullet) {
                bot.spitCooldown = bot.bossPhase === 3 ? 2.4 : 3.4;
                const acidSpeed = 52;
                const origin = this._tmpOrigin.set(bot.pos.x, bot.pos.y + 3.6, bot.pos.z).clone();
                const tv = targetIsPlayer ? player.vel : (targetAlly && targetAlly.vel);
                const approxDist = origin.distanceTo(targetPos);
                const leadT = Math.min(0.6, approxDist / acidSpeed);
                const lx = targetPos.x + (tv ? tv.x * leadT : 0);
                const ly = (targetPos.y + (targetIsPlayer ? 1.35 : 1.1)) + (tv && targetIsPlayer ? tv.y * leadT * 0.5 : 0);
                const lz = targetPos.z + (tv ? tv.z * leadT : 0);
                const aim = this._tmpAim.set(lx - origin.x, ly - origin.y, lz - origin.z).normalize();
                callbacks.onSpawnBullet({
                  owner: bot,
                  squadId: bot.squadId,
                  weaponSpec: { ...Config.WEAPONS.volt, id: "acid", damage: 22, isEnergy: true, bulletSpeed: acidSpeed, headMult: 1.0 },
                  pos: origin,
                  vel: aim.clone().multiplyScalar(acidSpeed),
                  life: 2.4
                });
              }
              bot.stompCooldown = (bot.stompCooldown || 5.5) - dt;
              if (bot.stompCooldown <= 0 && horizD < 10.5) {
                bot.stompCooldown = bot.bossPhase === 3 ? 4.2 : 6.0;
                bot.slashAnim = 1.0;
                if (callbacks.onBossStomp) callbacks.onBossStomp(bot.pos.clone());
                if (targetIsPlayer && player.alive && player.voidTimer <= 0 && horizD < 9.5) {
                  player.takeDamage(28, bot.pos, () => {
                    if (callbacks.onShadowClawHit) callbacks.onShadowClawHit(bot);
                  });
                }
              }
            }

            // Melee claw/slam hit
            const reach = bot.isBoss ? 4.6 : bot.zombieVariant === "brute" ? 2.9 : 2.3;
            if (horizD < reach && bot.slashCooldown <= 0) {
              bot.slashCooldown = bot.isBoss ? 1.35 : 1.1;
              bot.slashAnim = 1.0;
              Audio.playClawSlash();
              if (targetIsPlayer && player.alive && player.voidTimer <= 0) {
                player.takeDamage(bot.meleeDmg || 18, bot.pos, () => {
                  if (callbacks.onShadowClawHit) callbacks.onShadowClawHit(bot);
                });
              } else if (targetAlly) {
                this.damageBot(targetAlly, bot.meleeDmg || 18, bot, false, callbacks, bot.pos);
              }
            }
          } else {
            // Autonomous patrol when no target visible (turns away from walls!)
            if (!bot.wanderTarget) bot.wanderTarget = new THREE.Vector3(bot.pos.x, 0, bot.pos.z);
            bot.wanderTimer = (bot.wanderTimer || 0) - dt;
            if (bot.wanderTimer <= 0 || Math.hypot(bot.wanderTarget.x - bot.pos.x, bot.wanderTarget.z - bot.pos.z) < 2.5) {
              this.pickNewWanderTarget(bot, 0, 0, 38);
            }
            const spd = (bot.moveSpeed || 4.8) * 0.8 * (bot.slowTimer > 0 ? 0.45 : 1.0);
            const res = this.steerAndMoveBot(bot, bot.wanderTarget.x - bot.pos.x, bot.wanderTarget.z - bot.pos.z, spd, dt);
            movedZ = res.moved;
            if (movedZ) bot.yaw = this.smoothTurnYaw(bot.yaw, Math.atan2(res.dirX, res.dirZ), dt * 9);
            bot.pos.y = isFlatArena ? 0 : this.findBotGroundY(bot.pos.x, bot.pos.z, bot.pos.y);
          }

          if (minDist < 80 || (this._frameIdx & 1) === 0) {
            CharacterFactory.animateBot(bot, dt, time, movedZ, bot.moveSpeed || 5.0);
          }
          bot.parts.root.position.copy(bot.pos);
          bot.parts.root.rotation.y = bot.yaw;
          continue;
        }

        // ===== Shadow Ghost AI (Relentless melee hunter!) =====
        if (bot.isShadow) {
          bot.slashCooldown = Math.max(0, (bot.slashCooldown || 0) - dt);
          bot.screechCooldown = Math.max(0, (bot.screechCooldown || 0) - dt);
          if (bot.slowTimer > 0) bot.slowTimer = Math.max(0, bot.slowTimer - dt);

          // Chase player (or nearest standing ally)
          let targetPos = null;
          let targetIsPlayer = false;
          let targetAlly = null;
          let minDist = 180;
          if (player.alive && !player.inDropship && !player.skydiving && player.voidTimer <= 0) {
            const dp = bot.pos.distanceTo(player.pos);
            // In Firing Range, only aggro if player gets close or shoots the shadow (keeps spawn clear for testing!)
            const rangeAggro = !bot.isRangeShadow || dp < 34 || bot.hp < bot.maxHp;
            if (dp < minDist && rangeAggro) {
              minDist = dp;
              targetPos = player.pos;
              targetIsPlayer = true;
            }
          }
          for (const other of this.bots) {
            if (!other.isAlly || !other.alive || !other.deployed || other.downed) continue;
            const da = bot.pos.distanceTo(other.pos);
            if (da < minDist) {
              minDist = da;
              targetPos = other.pos;
              targetIsPlayer = false;
              targetAlly = other;
            }
          }

          if (targetPos) {
            const dir = new THREE.Vector3(targetPos.x - bot.pos.x, 0, targetPos.z - bot.pos.z);
            const horizD = dir.length();
            if (horizD > 0.01) {
              dir.normalize();
              bot.yaw = Math.atan2(dir.x, dir.z);
              const sSpeed = (this.map.mode === "range" ? 5.8 : 9.6) * (bot.slowTimer > 0 ? 0.45 : 1.0);
              const nx = bot.pos.x + dir.x * sSpeed * dt;
              const nz = bot.pos.z + dir.z * sSpeed * dt;
              if (!this.hitsObstacle(nx, bot.pos.y, bot.pos.z)) {
                bot.pos.x = nx;
              } else {
                // Slide sideways around maze walls
                const sideZ = bot.pos.z + (Math.sin(time * 2) >= 0 ? 1 : -1) * sSpeed * 0.75 * dt;
                if (!this.hitsObstacle(bot.pos.x, bot.pos.y, sideZ)) bot.pos.z = sideZ;
              }
              if (!this.hitsObstacle(bot.pos.x, bot.pos.y, nz)) {
                bot.pos.z = nz;
              }
            }
            bot.pos.y = this.findBotGroundY(bot.pos.x, bot.pos.z, bot.pos.y);

            // Eerie screech when closing in
            if (targetIsPlayer && horizD < 15 && bot.screechCooldown <= 0) {
              bot.screechCooldown = 14 + Math.random() * 8;
              Audio.playShadowScreech();
            }

            // Claw slash melee hit!
            if (horizD < 2.35 && bot.slashCooldown <= 0) {
              bot.slashCooldown = 1.15;
              bot.slashAnim = 1.0;
              Audio.playClawSlash();
              if (targetIsPlayer && player.alive && player.voidTimer <= 0) {
                player.takeDamage(28, bot.pos, () => {
                  if (callbacks.onShadowClawHit) callbacks.onShadowClawHit(bot);
                });
              } else if (targetAlly) {
                this.damageBot(targetAlly, 24, bot, false, callbacks, bot.pos);
              }
            }
          }

          CharacterFactory.animateBot(bot, dt, time, !!targetPos, this.map.mode === "range" ? 5.8 : 9.6);
          bot.parts.root.position.copy(bot.pos);
          bot.parts.root.rotation.y = bot.yaw;
          continue;
        }

        // Ring damage for bots
        if (this.map.isOutsideRing(bot.pos.x, bot.pos.z)) {
          bot.hp -= this.map.ring.dps * 0.75 * dt;
          if (bot.hp <= 0) {
            this.eliminateBot(bot, { name: "RING" }, callbacks);
            continue;
          }
        }

        // Downed bleedout state (keeps articulated kneeling knockdown pose live!)
        if (bot.downed) {
          bot.hp -= 2.2 * dt;
          CharacterFactory.animateBot(bot, dt, time, false, 0);
          bot.parts.root.position.copy(bot.pos);
          bot.parts.root.rotation.y = bot.yaw;
          if (bot.hp <= 0) {
            this.eliminateBot(bot, { name: "BLEEDOUT" }, callbacks);
          }
          continue;
        }

        // Tactical cooldown ticks + Self-heal battery & HP med
        if (bot.buildCooldown > 0) bot.buildCooldown = Math.max(0, bot.buildCooldown - dt);
        if (bot.healTimer > 0) {
          bot.healTimer -= dt;
          if (bot.healTimer <= 0) {
            bot.shield = bot.maxShield;
            bot.hp = Math.min(bot.maxHp, bot.hp + 30);
          }
        } else if ((bot.shield <= 10 || bot.hp < 55) && Math.random() < 0.45 * dt) {
          bot.healTimer = 3.0;
        }

        // Phase 5 Squadmate Revive AI (both Ally & Enemy squads revive downed teammates!)
        let revivingMate = null;
        if (bot.hp > 38 && bot.healTimer <= 0) {
          let bestMate = null;
          let bestMateDist = 28;
          for (const mate of this.bots) {
            if (mate === bot || !mate.alive || !mate.downed || mate.squadId !== bot.squadId) continue;
            const md = bot.pos.distanceTo(mate.pos);
            if (md < bestMateDist) {
              bestMateDist = md;
              bestMate = mate;
            }
          }
          if (bestMate) {
            revivingMate = bestMate;
            if (bestMateDist <= 3.2) {
              const reviveNeed = bot.legendId === "nova" ? 1.5 : 2.8;
              bot.reviveTimer = (bot.reviveTimer || 0) + dt;
              if (bot.reviveTimer >= reviveNeed) {
                bot.reviveTimer = 0;
                this.reviveAlly(bestMate);
                if (bestMate.isAlly && callbacks.onBanner) {
                  callbacks.onBanner(`💉 ${bot.name} が ${bestMate.name} を蘇生！`);
                }
              }
            }
          } else {
            bot.reviveTimer = 0;
          }
        }

        // Find nearest hostile target within 160m (maximized acquisition range for allies & enemies)
        let bestTarget = null;
        let bestDist = 160;

        // Consider player if enemy bot
        if (!bot.isAlly && player.alive && !player.inDropship && !player.skydiving && player.voidTimer <= 0) {
          const dp = bot.pos.distanceTo(player.pos);
          if (dp < bestDist) {
            bestDist = dp;
            bestTarget = { isPlayer: true, pos: player.pos, ref: player };
          }
        }

        // Consider bots of other squads
        for (const other of this.bots) {
          if (!other.alive || other.downed || !other.deployed || other.squadId === bot.squadId) continue;
          const d = bot.pos.distanceTo(other.pos);
          if (d < bestDist) {
            bestDist = d;
            bestTarget = { isPlayer: false, pos: other.pos, ref: other };
          }
        }

        // Movement decision
        const moveVec = new THREE.Vector3();
        const distToNextRing = Math.hypot(bot.pos.x - this.map.ring.nextCx, bot.pos.z - this.map.ring.nextCz);

        if (this.map.isOutsideRing(bot.pos.x, bot.pos.z) || distToNextRing > this.map.ring.nextRadius * 0.96) {
          // Urgent rotation into safe zone!
          moveVec.set(this.map.ring.nextCx - bot.pos.x, 0, this.map.ring.nextCz - bot.pos.z).normalize();
        } else if (revivingMate) {
          const toMate = new THREE.Vector3(revivingMate.pos.x - bot.pos.x, 0, revivingMate.pos.z - bot.pos.z);
          if (toMate.length() > 2.8) moveVec.copy(toMate.normalize());
        } else if (this.spikeTargetPos && !bot.isAlly && bot.pos.distanceTo(this.spikeTargetPos) > 2.4 && (!bestTarget || bestDist > 16)) {
          // Spike planted -> Defenders actively rush to contest & defuse!
          moveVec.set(this.spikeTargetPos.x - bot.pos.x, 0, this.spikeTargetPos.z - bot.pos.z).normalize();
        } else if (bot.isAlly) {
          // Autonomous Ally AI: follow player, engage/strafe, OR actively patrol around player (never stands frozen!)
          const pDx = player.pos.x - bot.pos.x;
          const pDz = player.pos.z - bot.pos.z;
          const pDist = Math.hypot(pDx, pDz);
          if (pDist > 15) {
            moveVec.set(pDx / pDist, 0, pDz / pDist);
          } else if (bestTarget) {
            bot.strafeSwitch -= dt;
            if (bot.strafeSwitch <= 0) {
              bot.strafeDir *= -1;
              bot.strafeSwitch = 0.9 + Math.random() * 1.2;
            }
            const ex = bestTarget.pos.x - bot.pos.x;
            const ez = bestTarget.pos.z - bot.pos.z;
            const el = Math.hypot(ex, ez) || 1;
            const nx = ex / el;
            const nz = ez / el;
            // Forward-dominant tactical advance with subtle diagonal weave (no crab-walking)
            if (el > 28) moveVec.set(nx * 0.92 - nz * bot.strafeDir * 0.35, 0, nz * 0.92 + nx * bot.strafeDir * 0.35).normalize();
            else if (el < 9) moveVec.set(-nx * 0.85 - nz * bot.strafeDir * 0.45, 0, -nz * 0.85 + nx * bot.strafeDir * 0.45).normalize();
            else moveVec.set(nx * 0.82 - nz * bot.strafeDir * 0.48, 0, nz * 0.82 + nx * bot.strafeDir * 0.48).normalize();
          } else {
            if (!bot.wanderTarget) bot.wanderTarget = new THREE.Vector3(bot.pos.x, 0, bot.pos.z);
            bot.wanderTimer = (bot.wanderTimer || 0) - dt;
            if (bot.wanderTimer <= 0 || Math.hypot(bot.wanderTarget.x - bot.pos.x, bot.wanderTarget.z - bot.pos.z) < 2.2) {
              this.pickNewWanderTarget(bot, player.pos.x, player.pos.z, 13);
            }
            const wx = bot.wanderTarget.x - bot.pos.x;
            const wz = bot.wanderTarget.z - bot.pos.z;
            const wl = Math.hypot(wx, wz);
            if (wl > 0.5) moveVec.set(wx / wl, 0, wz / wl);
          }
        } else if (bestTarget) {
          // Tactical Combat AI: cover-seeking while healing + flanking pincers + dynamic strafing!
          bot.strafeSwitch -= dt;
          if (bot.strafeSwitch <= 0) {
            bot.strafeDir *= -1;
            bot.strafeSwitch = 0.9 + Math.random() * 1.5;
          }
          bot.flankTimer = (bot.flankTimer || 0) - dt;
          if (bot.flankTimer <= 0) {
            bot.flankTimer = 3.2 + Math.random() * 2.4;
            bot.flankSign = (bot.flankSign || 1) * -1;
          }
          const toT = new THREE.Vector3(bestTarget.pos.x - bot.pos.x, 0, bestTarget.pos.z - bot.pos.z);
          const d = toT.length();
          toT.normalize();
          const strafe = new THREE.Vector3(-toT.z * bot.strafeDir, 0, toT.x * bot.strafeDir);
          if (bot.healTimer > 0) {
            // Seek nearest solid cover collider away from target!
            moveVec.copy(toT).multiplyScalar(-0.92).addScaledVector(strafe, 0.35);
            if (this.map.getNearbyColliders) {
              const near = this.map.getNearbyColliders(bot.pos.x - 10, bot.pos.x + 10, bot.pos.z - 10, bot.pos.z + 10);
              let bestCov = null;
              let bestCovDist = 11;
              for (let c = 0; c < near.length; c++) {
                const col = near[c];
                if (col.maxY - col.minY < 1.2) continue;
                const cx = (col.minX + col.maxX) * 0.5;
                const cz = (col.minZ + col.maxZ) * 0.5;
                const cd = Math.hypot(cx - bot.pos.x, cz - bot.pos.z);
                if (cd > 1.8 && cd < bestCovDist) {
                  bestCovDist = cd;
                  bestCov = { x: cx, z: cz };
                }
              }
              if (bestCov) {
                moveVec.set(bestCov.x - bot.pos.x, 0, bestCov.z - bot.pos.z);
              }
            }
            if (moveVec.lengthSq() > 0.01) moveVec.normalize();
          } else if (d < 10) {
            moveVec.copy(toT).multiplyScalar(-0.85).addScaledVector(strafe, 0.42).normalize();
          } else if (bot.aiRole === "flanker" && d >= 12 && d <= 45) {
            const flankVec = new THREE.Vector3(-toT.z * (bot.flankSign || 1), 0, toT.x * (bot.flankSign || 1));
            moveVec.copy(toT).multiplyScalar(0.82).addScaledVector(flankVec, 0.52).normalize();
          } else if (d > 26) {
            moveVec.copy(toT).multiplyScalar(0.95).addScaledVector(strafe, 0.28).normalize();
          } else {
            moveVec.copy(toT).multiplyScalar(0.85).addScaledVector(strafe, 0.38).normalize();
          }
        } else {
          // Autonomous Patrol (keeps enemies constantly moving and turning around walls!)
          if (!bot.wanderTarget) bot.wanderTarget = new THREE.Vector3(bot.pos.x, 0, bot.pos.z);
          bot.wanderTimer = (bot.wanderTimer || 0) - dt;
          if (bot.wanderTimer <= 0 || Math.hypot(bot.wanderTarget.x - bot.pos.x, bot.wanderTarget.z - bot.pos.z) < 2.6) {
            this.pickNewWanderTarget(bot, bot.pos.x, bot.pos.z, 26);
          }
          const wx = bot.wanderTarget.x - bot.pos.x;
          const wz = bot.wanderTarget.z - bot.pos.z;
          const wl = Math.hypot(wx, wz);
          if (wl > 0.5) moveVec.set(wx / wl, 0, wz / wl);
        }

        // Apply autonomous wall-avoiding steering & movement (respects Arc Star slow!)
        if (bot.slowTimer > 0) bot.slowTimer = Math.max(0, bot.slowTimer - dt);
        const speed = (bot.healTimer > 0 ? 3.8 : 6.4) * (bot.slowTimer > 0 ? 0.45 : 1.0);
        let isMoving = false;
        let steerDirX = moveVec.x;
        let steerDirZ = moveVec.z;
        if (moveVec.lengthSq() > 0.01) {
          const res = this.steerAndMoveBot(bot, moveVec.x, moveVec.z, speed, dt);
          isMoving = res.moved;
          steerDirX = res.dirX;
          steerDirZ = res.dirZ;

          // Leave footprints for Seeker passive
          if (!bot.isAlly && isMoving) {
            bot.stepAccum += speed * dt;
            if (bot.stepAccum > 4.5) {
              bot.stepAccum = 0;
              this.map.addFootprint(bot.pos.x, bot.pos.y, bot.pos.z);
            }
          }
        } else if (bot.vel) {
          bot.vel.set(0, 0, 0);
        }

        bot.pos.y = isFlatArena ? 0 : this.findBotGroundY(bot.pos.x, bot.pos.z, bot.pos.y);

        // Aim, Shoot & Movement-First Facing (maximized zero-spread headshot aim + velocity lead for BOTH allies & enemies!)
        let blocked = true;
        let shootTarget = null;
        let shootAimDir = null;
        const getAimCenter = (tgt, outVec) => {
          if (tgt.isPlayer) {
            return outVec.set(tgt.pos.x, tgt.pos.y + (tgt.ref.isSliding ? 0.72 : 1.48), tgt.pos.z);
          }
          const sc = (tgt.ref && tgt.ref.hitboxScale) || 1.0;
          return outVec.set(tgt.pos.x, tgt.pos.y + (tgt.ref && tgt.ref.downed ? 0.55 * sc : 1.72 * sc), tgt.pos.z);
        };
        const isValidShootTarget = (tgt) => {
          if (!tgt || !tgt.ref) return false;
          if (tgt.isPlayer) return !bot.isAlly && player.alive && !player.inDropship && !player.skydiving && player.voidTimer <= 0;
          return tgt.ref.alive && !tgt.ref.downed && tgt.ref.deployed && tgt.ref.squadId !== bot.squadId;
        };

        if (bestTarget && bot.healTimer <= 0) {
          const eyeOrigin = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.55, bot.pos.z);
          const tmpCenter = new THREE.Vector3();
          const tmpDir = new THREE.Vector3();
          const hasClearLOS = (tgt) => {
            getAimCenter(tgt, tmpCenter);
            tmpDir.subVectors(tmpCenter, eyeOrigin);
            const d = tmpDir.length();
            if (d < 0.05) return true;
            tmpDir.divideScalar(d);
            return !(
              this.map.raycastSolid(eyeOrigin, tmpDir, Math.max(0.1, d - 0.5)) ||
              (this.map.isLineBlockedBySmoke && this.map.isLineBlockedBySmoke(eyeOrigin, tmpCenter))
            );
          };

          // Fast LOS refresh (every 0.05s) + visible-target fallback scan
          bot.losTimer = (bot.losTimer || 0) - dt;
          if (bot.losTimer <= 0 || bot.cachedBlocked === undefined) {
            bot.losTimer = 0.05;
            if (hasClearLOS(bestTarget)) {
              bot.cachedShootTarget = bestTarget;
              bot.cachedBlocked = false;
            } else {
              // Fallback: pick nearest alternative hostile with clear LOS (up to 5 candidates)
              const cands = [];
              if (!bot.isAlly && player.alive && !player.inDropship && !player.skydiving && player.voidTimer <= 0) {
                const dp = bot.pos.distanceTo(player.pos);
                if (dp <= 160 && bestTarget.ref !== player) cands.push({ dist: dp, tgt: { isPlayer: true, pos: player.pos, ref: player } });
              }
              for (let k = 0; k < this.bots.length; k++) {
                const other = this.bots[k];
                if (!other.alive || other.downed || !other.deployed || other.squadId === bot.squadId || other === bestTarget.ref) continue;
                const d = bot.pos.distanceTo(other.pos);
                if (d <= 160) cands.push({ dist: d, tgt: { isPlayer: false, pos: other.pos, ref: other } });
              }
              cands.sort((a, b) => a.dist - b.dist);
              let picked = null;
              const scanLim = Math.min(5, cands.length);
              for (let k = 0; k < scanLim; k++) {
                if (hasClearLOS(cands[k].tgt)) {
                  picked = cands[k].tgt;
                  break;
                }
              }
              bot.cachedShootTarget = picked;
              bot.cachedBlocked = !picked;
            }
          }

          if (!bot.cachedBlocked && isValidShootTarget(bot.cachedShootTarget)) {
            shootTarget = bot.cachedShootTarget;
            blocked = false;
          } else {
            bot.cachedShootTarget = null;
            blocked = true;
          }

          if (!blocked && shootTarget) {
            if (shootTarget.isPlayer) {
              player.aimedAtByEnemy = true;
            }
            const targetCenter = getAimCenter(shootTarget, new THREE.Vector3());
            const dist = eyeOrigin.distanceTo(targetCenter);
            const bulletSpd = Math.max(260, (bot.weaponSpec.bulletSpeed || 180) * 1.4);
            const leadT = Math.min(0.45, dist / bulletSpd);
            const tv = shootTarget.ref && shootTarget.ref.vel;
            const leadX = targetCenter.x + (tv ? tv.x * leadT : 0);
            const leadY = targetCenter.y + (tv && shootTarget.isPlayer ? tv.y * leadT * 0.5 : 0);
            const leadZ = targetCenter.z + (tv ? tv.z * leadT : 0);
            shootAimDir = new THREE.Vector3(leadX - eyeOrigin.x, leadY - eyeOrigin.y, leadZ - eyeOrigin.z).normalize();

            bot.fireTimer -= dt;
            if (bot.fireTimer <= 0) {
              const rpm = bot.weaponSpec.rpm || 600;
              const baseInterval = 60 / rpm;
              bot.fireTimer = bot.weaponSpec.auto
                ? Math.max(0.08, Math.min(0.18, baseInterval * 1.05))
                : Math.max(0.24, Math.min(0.45, baseInterval * 1.05));

              // ZERO spread for maximum aim accuracy!
              const soundAtten = Math.max(0, 1 - bot.pos.distanceTo(player.pos) / 95);
              if (soundAtten > 0.05) {
                const pan = Audio.computeStereoPan ? Audio.computeStereoPan(bot.pos, player.pos, player.yaw) : 0;
                Audio.playGunshot(bot.weaponSpec.id, soundAtten * 0.45, pan);
              }

              if (callbacks.onSpawnBullet) {
                bot.fireAnim = 1.0;
                callbacks.onSpawnBullet({
                  owner: bot,
                  squadId: bot.squadId,
                  weaponSpec: bot.weaponSpec,
                  pos: eyeOrigin.clone().addScaledVector(shootAimDir, 0.7),
                  vel: shootAimDir.clone().multiplyScalar(bulletSpd),
                  life: 2.0
                });
              }
            }
          }
        }

        // Only turn to face target while actively firing with clear LOS and not wall-turning;
        // otherwise always face the actual walking direction so bots never crab-walk.
        const isFiringLOS = shootTarget && shootAimDir && bot.healTimer <= 0 && !blocked && bot.fireAnim > 0.15 && (bot.wallTurnTimer || 0) <= 0;
        if (isFiringLOS) {
          bot.yaw = Math.atan2(shootAimDir.x, shootAimDir.z);
        } else if (isMoving) {
          bot.yaw = this.smoothTurnYaw(bot.yaw, Math.atan2(steerDirX, steerDirZ), dt * 10);
        } else if (shootTarget && bot.healTimer <= 0 && !blocked) {
          bot.yaw = this.smoothTurnYaw(bot.yaw, Math.atan2(shootTarget.pos.x - bot.pos.x, shootTarget.pos.z - bot.pos.z), dt * 14);
        }

        if (bestDist < 80 || (this._frameIdx & 1) === 0) {
          CharacterFactory.animateBot(bot, dt, time, isMoving, speed);
        }
        bot.parts.root.position.copy(bot.pos);
        bot.parts.root.rotation.y = bot.yaw;
      }
    }

    updateHighlight(bot, beastActive) {
      if (!bot.parts || !bot.parts.torso) return;
      const key = (!bot.isAlly && beastActive) ? 1 : (bot.flinchTimer > 0) ? 2 : bot.isShadow ? 3 : 0;
      if (bot._hlState === key) return;
      bot._hlState = key;
      if (key === 1) {
        bot.parts.torso.material.emissive.setHex(0xff1e14);
        bot.parts.torso.material.emissiveIntensity = 0.75;
      } else if (key === 2) {
        bot.parts.torso.material.emissive.setHex(0xffaa55);
        bot.parts.torso.material.emissiveIntensity = 0.45;
      } else if (key === 3) {
        bot.parts.torso.material.emissive.setHex(0x1a040c);
        bot.parts.torso.material.emissiveIntensity = 0.45;
      } else {
        bot.parts.torso.material.emissive.setHex(0x000000);
        bot.parts.torso.material.emissiveIntensity = 0;
      }
    }

    isPointClear(x, y, z) {
      const m = this.map.mode;
      const lim = m === "range" ? 96 : (m === "spike" || m === "zombie_wave" || m === "zombie_boss") ? 46 : 196;
      if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
      return !this.hitsObstacle(x, y, z);
    }

    smoothTurnYaw(cur, target, t) {
      let diff = target - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return cur + diff * Math.min(1, t);
    }

    pickNewWanderTarget(bot, centerX, centerZ, maxRad = 22) {
      const m = this.map.mode;
      const lim = m === "range" ? 92 : (m === "spike" || m === "zombie_wave" || m === "zombie_boss") ? 42 : 185;
      if (!bot.wanderTarget) bot.wanderTarget = new THREE.Vector3(bot.pos.x, 0, bot.pos.z);
      for (let attempt = 0; attempt < 6; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.max(5, Math.random() * maxRad);
        const tx = Math.max(-lim, Math.min(lim, centerX + Math.cos(ang) * rad));
        const tz = Math.max(-lim, Math.min(lim, centerZ + Math.sin(ang) * rad));
        if (this.isPointClear(tx, bot.pos.y, tz)) {
          bot.wanderTarget.set(tx, 0, tz);
          bot.wanderTimer = 2.6 + Math.random() * 3.0;
          return;
        }
      }
      bot.wanderTarget.set(
        Math.max(-lim, Math.min(lim, -bot.pos.x * 0.5)),
        0,
        Math.max(-lim, Math.min(lim, -bot.pos.z * 0.5))
      );
      bot.wanderTimer = 2.5;
    }

    // Zero-GC look-ahead wall-avoiding steering: turns smoothly around walls & corners!
    steerAndMoveBot(bot, desX, desZ, speed, dt) {
      const len = Math.hypot(desX, desZ);
      if (len < 1e-4) {
        if (bot.vel) bot.vel.set(0, 0, 0);
        return { moved: false, dirX: 0, dirZ: 0 };
      }
      const goalX = desX / len;
      const goalZ = desZ / len;
      if (!bot.turnSide) bot.turnSide = Math.random() < 0.5 ? 1 : -1;

      const clearAhead = (dx, dz, d1 = 1.65, d2 = 2.8) =>
        this.isPointClear(bot.pos.x + dx * d1, bot.pos.y, bot.pos.z + dz * d1) &&
        this.isPointClear(bot.pos.x + dx * d2, bot.pos.y, bot.pos.z + dz * d2);

      let dirX = goalX;
      let dirZ = goalZ;

      if ((bot.wallTurnTimer || 0) > 0) {
        bot.wallTurnTimer -= dt;
        if (clearAhead(goalX, goalZ, 1.8, 3.0) && bot.wallTurnTimer < 0.35) {
          bot.wallTurnTimer = 0;
        } else if (clearAhead(bot.steerX || goalX, bot.steerZ || goalZ, 1.35, 2.2)) {
          dirX = bot.steerX;
          dirZ = bot.steerZ;
        } else {
          bot.wallTurnTimer = 0;
        }
      }

      if ((bot.wallTurnTimer || 0) <= 0 && !clearAhead(dirX, dirZ, 1.65, 2.8)) {
        // Wall detected ahead! Scan angled turns preferring bot.turnSide so corners flow smoothly
        const s = bot.turnSide;
        const angles = [0.78 * s, -0.78 * s, 1.48 * s, -1.48 * s, 2.1 * s, -2.1 * s, 2.7 * s, -2.7 * s, Math.PI];
        let found = false;
        for (let i = 0; i < angles.length; i++) {
          const a = angles[i];
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const rx = goalX * ca - goalZ * sa;
          const rz = goalX * sa + goalZ * ca;
          if (clearAhead(rx, rz, 1.6, 2.55)) {
            dirX = rx;
            dirZ = rz;
            bot.steerX = rx;
            bot.steerZ = rz;
            bot.wallTurnTimer = 0.55 + Math.random() * 0.35;
            if (a !== Math.PI) bot.turnSide = a >= 0 ? 1 : -1;
            found = true;
            break;
          }
        }
        if (!found) {
          dirX = -goalX;
          dirZ = -goalZ;
          bot.steerX = dirX;
          bot.steerZ = dirZ;
          bot.wallTurnTimer = 0.7;
          bot.turnSide = -s;
        }
      }

      const oldX = bot.pos.x;
      const oldZ = bot.pos.z;
      const nx = oldX + dirX * speed * dt;
      const nz = oldZ + dirZ * speed * dt;
      if (this.isPointClear(nx, bot.pos.y, oldZ)) bot.pos.x = nx;
      if (this.isPointClear(bot.pos.x, bot.pos.y, nz)) bot.pos.z = nz;

      const movedDist = Math.hypot(bot.pos.x - oldX, bot.pos.z - oldZ);
      if (bot.vel && dt > 1e-4) {
        bot.vel.set((bot.pos.x - oldX) / dt, 0, (bot.pos.z - oldZ) / dt);
      }

      // Stuck detector: if barely moved over 0.45s, flip turn direction & reroute!
      bot.stuckTimer = (bot.stuckTimer || 0) + dt;
      if (bot.stuckX === undefined) {
        bot.stuckX = oldX;
        bot.stuckZ = oldZ;
      }
      if (bot.stuckTimer >= 0.45) {
        const netDist = Math.hypot(bot.pos.x - bot.stuckX, bot.pos.z - bot.stuckZ);
        if (netDist < 0.45) {
          bot.turnSide = -(bot.turnSide || 1);
          const ang = (1.6 + Math.random() * 1.1) * bot.turnSide;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          bot.steerX = dirX * ca - dirZ * sa;
          bot.steerZ = dirX * sa + dirZ * ca;
          bot.wallTurnTimer = 0.85;
          if (bot.wanderTarget) this.pickNewWanderTarget(bot, bot.pos.x, bot.pos.z, 22);
        }
        bot.stuckTimer = 0;
        bot.stuckX = bot.pos.x;
        bot.stuckZ = bot.pos.z;
      }

      return { moved: movedDist > 0.002, dirX, dirZ };
    }

    hitsObstacle(x, y, z) {
      const r = 0.55;
      const list = this.map.getNearbyColliders ? this.map.getNearbyColliders(x - r, x + r, z - r, z + r) : this.map.colliders;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (y + 1.7 <= b.minY || y >= b.maxY - 0.55) continue;
        if (x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) {
          return true;
        }
      }
      return false;
    }

    findBotGroundY(x, z, curY) {
      let y = this.map.getTerrainHeight(x, z);
      const list = this.map.getNearbyColliders ? this.map.getNearbyColliders(x - 0.6, x + 0.6, z - 0.6, z + 0.6) : this.map.colliders;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY <= curY + 0.9) {
          y = Math.max(y, b.maxY);
        }
      }
      return y;
    }

    getAliveStats(playerAlive) {
      const squadSet = new Set();
      let aliveCount = 0;
      if (playerAlive) {
        squadSet.add(0);
        aliveCount++;
      }
      for (const b of this.bots) {
        if (b.alive && !b.isDummy && !(this.map.mode === "br" && b.isShadow)) {
          squadSet.add(b.squadId);
          aliveCount++;
        }
      }
      return { squads: squadSet.size, alive: aliveCount };
    }
  }

  window.Aapex.BotManager = BotManager;
})();
