window.Aapex = window.Aapex || {};

(function () {
  const { Config, Audio } = window.Aapex;

  // Dedicated Combat System: bullets, ray-cylinder hitboxes, grenades, thermite, RPG, Katana parry, sky strikes!
  class CombatSystem {
    constructor(game) {
      this.game = game;
      this.scene = game.scene;
      this.camera = game.camera;
      this.vfx = game.vfx;

      this.bullets = [];
      this.grenades = [];
      this.fireZones = [];
      this.skyStrikes = [];
      this.killStreakCount = 0;
      this.killStreakTimer = 0;

      this.group = new THREE.Group();
      this.scene.add(this.group);

      // Zero-GC scratch vectors
      this._step = new THREE.Vector3();
      this._dir = new THREE.Vector3();
      this._segEnd = new THREE.Vector3();
      this._headBase = new THREE.Vector3();
      this._tmp = new THREE.Vector3();

      // Grenade trajectory arc preview
      const arcGeo = new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 24 }, () => new THREE.Vector3())
      );
      this.grenadeArcLine = new THREE.Line(
        arcGeo,
        new THREE.LineBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.85 })
      );
      this.grenadeArcLine.visible = false;
      this.scene.add(this.grenadeArcLine);

      this.grenadeLandingRing = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.85, 20),
        new THREE.MeshBasicMaterial({ color: 0x38e8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      this.grenadeLandingRing.rotation.x = -Math.PI / 2;
      this.grenadeLandingRing.visible = false;
      this.scene.add(this.grenadeLandingRing);
    }

    clear() {
      while (this.group.children.length > 0) {
        const ch = this.group.children[0];
        this.group.remove(ch);
        this.vfx.disposeMeshMaterials(ch);
      }
      this.bullets = [];
      this.grenades = [];
      this.fireZones = [];
      this.skyStrikes = [];
      this.killStreakCount = 0;
      this.killStreakTimer = 0;
    }

    spawnBullet(bData) {
      const isPlayer = bData.owner === "player";
      const sp = bData.weaponSpec;
      const col = sp.tracerColor
        ? sp.tracerColor
        : sp.isCarePackage || sp.sniperScope
        ? 0xffd54a
        : sp.isEnergy
        ? 0x22f3ff
        : sp.pellets > 1
        ? 0xff7b29
        : isPlayer || bData.squadId === 0
        ? 0xfff0a6
        : 0xff4530;

      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const core = new THREE.Mesh(this.vfx.geo.bulletCore, coreMat);
      const glowMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: sp.isMythic ? 0.88 : 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const glow = new THREE.Mesh(this.vfx.geo.bulletGlow, glowMat);
      group.add(glow, core);

      if (sp.isSlash) {
        group.scale.set(sp.isMythic ? 19.0 : 16.0, sp.isMythic ? 2.2 : 1.9, sp.isMythic ? 0.85 : 0.72);
      } else if (sp.isRocket) {
        group.scale.set(sp.isMythic ? 3.0 : 2.4, sp.isMythic ? 3.0 : 2.4, sp.isMythic ? 1.65 : 1.35);
        if (isPlayer) Audio.playRocketLaunch();
      } else if (sp.isCarePackage || sp.sniperScope) {
        group.scale.set(1.35, 1.35, 1.85);
      } else if (sp.isEnergy) {
        group.scale.set(1.15, 1.15, 1.3);
      } else if (sp.pellets > 1) {
        group.scale.set(0.9, 0.9, 0.75);
      }
      if (sp.isMythic && !sp.isSlash && !sp.isRocket) {
        group.scale.multiplyScalar(1.28);
      }

      group.position.copy(bData.pos);
      this._tmp.copy(bData.pos).add(bData.vel);
      group.lookAt(this._tmp);
      this.group.add(group);

      this.bullets.push({
        ...bData,
        mesh: group,
        pierced: 0,
        hitBotIds: sp.pierceCount > 0 ? new Set() : null
      });
    }

    onPlayerAchievedKill(killedBot, isDummy) {
      const g = this.game;
      if (!isDummy) g.player.kills++;
      this.killStreakCount++;
      this.killStreakTimer = 10.0;
      g.player.mats = Math.min(999, g.player.mats + 50);
      if (window.Aapex.Career) {
        const coinGain = killedBot && killedBot.isBoss ? 500 : isDummy ? 5 : 25;
        window.Aapex.Career.addCoins(
          coinGain,
          killedBot && killedBot.isBoss ? "BOSS討伐 +500 AC" : isDummy ? "訓練 +5 AC" : "キル報酬 +25 AC"
        );
        if (g.ui && g.ui.renderCoinsDisplay) g.ui.renderCoinsDisplay();
      }
      Audio.playValorantKill(this.killStreakCount);
      g.ui.triggerValorantKill(this.killStreakCount, killedBot.name);
      this.vfx.spawnKillExplosion(killedBot.pos, !!killedBot.isShadow, g.player, g.ui);
      g.ui.triggerHitmarker(true, false);
      Audio.playKillConfirm();
    }

    detonateMiniSplash(pos, owner, spec, excludeBotId = null) {
      const g = this.game;
      const radius = (spec && spec.splashRadius) || 3.5;
      const baseDmg = (spec && spec.splashDamage) || 40;
      const col = (spec && spec.tracerColor) || 0xff6a1a;
      this._tmp.set(pos.x, pos.y + 0.25, pos.z);
      this.vfx.spawnRingWave(this._tmp, col, 0.45, radius * 1.15, 0.34);
      this.vfx.spawnSparkBurst(pos, col, 10, 5, 13, 0.18, 0.42, 8, "ember", 0.95);
      this.vfx.triggerLight(pos, col, 9.0, 26, 0.22);

      for (const bot of g.bots.bots) {
        if (!bot.alive || bot.isAlly || !bot.deployed || bot.id === excludeBotId) continue;
        const d = bot.pos.distanceTo(pos);
        if (d < radius) {
          const dmg = Math.max(8, Math.round(baseDmg * (1 - (d / radius) * 0.45)));
          g.bots.damageBot(bot, dmg, owner, false, {
            isPlayerAlive: () => g.player.alive,
            onKillFeed: (msg) => g.ui.addKillFeed(msg),
            onBanner: (msg) => g.ui.showBanner(msg),
            onPlayerHitEnemy: (info) => {
              g.player.recordDamageDealt(info.damage, (msg) => g.ui.showBanner(msg));
              g.ui.triggerHitmarker(false, false);
              g.ui.spawnDamagePopup(bot.pos, this.camera, info.damage, info.color || "#ffaa00", false, bot.id);
              if (info.shieldBrokenNow && !info.isKnockShield) {
                Audio.playShieldCrack();
                this.vfx.spawnShieldBreakBurst(bot.pos, new THREE.Color(info.color).getHex(), g.player);
                g.ui.triggerShieldCracked();
              }
            },
            onPlayerKnock: (kb) => {
              Audio.playKnockdown();
              g.ui.triggerKnockBanner(`💀 KNOCKED DOWN — ${kb.name}`);
            },
            onPlayerKill: (kb, isDummy) => this.onPlayerAchievedKill(kb, isDummy)
          });
        }
      }
    }

    detonateRocket(pos, owner = "player", spec = null) {
      const g = this.game;
      const distToPlayer = g.player.pos.distanceTo(pos);
      const radius = (spec && spec.blastRadius) || 7.8;
      const baseDmg = (spec && spec.rocketDamage) || 135;
      const blastCol = (spec && spec.tracerColor) || 0xff5a1a;
      Audio.playExplosion(false);
      this.vfx.spawnDomePulse(pos, 0xfff3b0, 0.6, radius * 0.62, 0.28, 0.95);
      this.vfx.spawnDomePulse(pos, blastCol, 0.9, radius * 1.1, 0.56, 0.78);
      this._tmp.set(pos.x, pos.y + 0.2, pos.z);
      this.vfx.spawnRingWave(this._tmp, blastCol, 0.9, radius * 1.56, 0.58);
      this.vfx.spawnSparkBurst(pos, blastCol, 24, 9, 24, 0.35, 0.88, 12, "ember", 1.25);
      this.vfx.triggerLight(pos, blastCol, 16.0, 44, 0.56);
      g.player.addScreenShake(Math.max(0.22, (1 - distToPlayer / 55) * 0.82));

      // Rocket Jump boost (capped 10 HP self-damage)
      if (distToPlayer < 6.5 && g.player.alive && !g.player.inDropship) {
        const push = new THREE.Vector3().subVectors(g.player.pos, pos);
        push.y = Math.max(0.8, push.y + 1.8);
        push.normalize();
        g.player.vel.addScaledVector(push, 18.0);
        g.player.vel.y = Math.max(g.player.vel.y, 13.5);
        g.player.onGround = false;
        if (g.player.hp > 12) g.player.hp = Math.max(2, g.player.hp - 10);
      }

      if (g.map.builds && g.map.builds.length > 0) {
        for (let bi = g.map.builds.length - 1; bi >= 0; bi--) {
          const bd = g.map.builds[bi];
          if (Math.hypot(bd.cx - pos.x, bd.cz - pos.z) < radius + 1.6) {
            if (g.map.damageBuild(bd, 220)) {
              Audio.playBuildBreak();
              this._tmp.set(bd.cx, bd.baseY + 1.5, bd.cz);
              this.vfx.spawnSparkBurst(this._tmp, 0xc98a4a, 12, 4, 12, 0.25, 0.55, 16, "shard", 1.1);
            }
          }
        }
      }

      for (const bot of g.bots.bots) {
        if (!bot.alive || bot.isAlly || !bot.deployed) continue;
        const d = bot.pos.distanceTo(pos);
        if (d < radius) {
          const dmg = Math.round(baseDmg * (1 - (d / radius) * 0.5));
          g.bots.damageBot(bot, dmg, owner, false, {
            isPlayerAlive: () => g.player.alive,
            onKillFeed: (msg) => g.ui.addKillFeed(msg),
            onBanner: (msg) => g.ui.showBanner(msg),
            onPlayerHitEnemy: (info) => {
              g.player.recordDamageDealt(info.damage, (msg) => g.ui.showBanner(msg));
              g.ui.triggerHitmarker(false, false);
              g.ui.spawnDamagePopup(bot.pos, this.camera, info.damage, "#ff7a24", false, bot.id);
              if (info.shieldBrokenNow) {
                Audio.playShieldCrack();
                this.vfx.spawnShieldBreakBurst(bot.pos, new THREE.Color(info.color).getHex(), g.player);
                g.ui.triggerShieldCracked();
              }
            },
            onPlayerKnock: (kb) => {
              Audio.playKnockdown();
              g.ui.triggerKnockBanner(`💀 KNOCKED DOWN — ${kb.name}`);
            },
            onPlayerKill: (kb, isDummy) => this.onPlayerAchievedKill(kb, isDummy)
          });
        }
      }
    }

    updateBullets(dt) {
      const g = this.game;
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.group.remove(b.mesh);
          this.vfx.disposeMeshMaterials(b.mesh);
          this.bullets.splice(i, 1);
          continue;
        }

        this._step.copy(b.vel).multiplyScalar(dt);
        const stepLen = this._step.length();
        this._dir.copy(this._step).normalize();
        let hitSomething = false;

        const wallHit = g.map.raycastSolid(b.pos, this._dir, stepLen);
        let maxCheckDist = wallHit ? wallHit.distance : stepLen;

        // Aegis Dome Shield check
        this._segEnd.copy(b.pos).addScaledVector(this._dir, maxCheckDist);
        const domeHit = g.map.bulletHitsDome ? g.map.bulletHitsDome(b.pos, this._segEnd) : null;
        if (domeHit) {
          this.vfx.spawnImpactSpark(domeHit.point, 0xffd54a, false, false);
          this.group.remove(b.mesh);
          this.vfx.disposeMeshMaterials(b.mesh);
          this.bullets.splice(i, 1);
          continue;
        }

        // Player hit / Katana Deflect check
        if (b.squadId !== 0 && g.player.alive && !g.player.inDropship && g.player.voidTimer <= 0) {
          const hitP = this.segmentHitsCylinder(
            b.pos, this._dir, maxCheckDist, g.player.pos, 0.46, g.player.isSliding ? 1.15 : 1.85
          );
          if (hitP) {
            if (g.player.katanaDeflecting) {
              b.squadId = 0;
              b.owner = "player";
              const rDir = g.player.getLookDirection();
              b.vel.copy(rDir.multiplyScalar(240));
              b.pos.copy(this.camera.position).addScaledVector(this._tmp.copy(b.vel).normalize(), 1.2);
              b.life = 2.0;
              b.mesh.lookAt(this._tmp.copy(b.pos).add(b.vel));
              Audio.playKatanaParry();
              this.vfx.spawnImpactSpark(hitP.point, 0x22f3ff, true, false);
              g.player.addScreenShake(0.18);
              g.ui.showBanner("⚔ KATANA DEFLECT!!");
              continue;
            }
            const hadSh = g.player.shield > 0;
            g.player.takeDamage(b.weaponSpec.damage * 0.62, b.pos, (attackerPos) => {
              g.ui.triggerDamageFlash();
              g.player.addScreenShake(0.18);
              if (attackerPos) {
                const toAtk = Math.atan2(attackerPos.x - g.player.pos.x, attackerPos.z - g.player.pos.z);
                const rel = toAtk - (g.player.yaw + Math.PI);
                g.ui.triggerDamageDirection(-rel, hadSh);
              }
            });
            this.vfx.spawnImpactSpark(hitP.point, 0xff3b30, false, false);
            hitSomething = true;
          }
        }

        if (!hitSomething) {
          let bestBot = null;
          let bestHit = null;
          let bestDist = maxCheckDist;
          for (let k = 0; k < g.bots.bots.length; k++) {
            const bot = g.bots.bots[k];
            if (!bot.alive || !bot.deployed || bot.squadId === b.squadId) continue;
            if (b.hitBotIds && b.hitBotIds.has(bot.id)) continue;
            const hitB = this.segmentHitsBot(b.pos, this._dir, bestDist, bot);
            if (hitB && hitB.t < bestDist) {
              bestDist = hitB.t;
              bestBot = bot;
              bestHit = hitB;
            }
          }

          if (bestBot && bestHit) {
            const isHeadshot = bestHit.isHeadshot;
            const dmg = b.weaponSpec.damage * (b.damageMult || 1.0) * (isHeadshot ? b.weaponSpec.headMult : 1.0);
            g.bots.damageBot(bestBot, dmg, b.owner, isHeadshot, {
              isPlayerAlive: () => g.player.alive,
              onKillFeed: (msg) => g.ui.addKillFeed(msg),
              onBanner: (msg) => g.ui.showBanner(msg),
              onPlayerHitEnemy: (info) => {
                g.player.recordDamageDealt(info.damage, (msg) => g.ui.showBanner(msg));
                g.ui.triggerHitmarker(false, info.isHeadshot);
                g.ui.spawnDamagePopup(bestBot.pos, this.camera, info.damage, info.color, info.isHeadshot, bestBot.id);
              if (info.shieldBrokenNow && !info.isKnockShield) {
                Audio.playShieldCrack();
                this.vfx.spawnShieldBreakBurst(bestBot.pos, new THREE.Color(info.color).getHex(), g.player);
                g.ui.triggerShieldCracked();
                g.triggerHitStop(0.032);
                g.player.triggerFovPunch(-2.2);
                g.ui.sayVoiceline(g.player.legend, "crack");
              } else if (info.isHeadshot) {
                Audio.playHeadshotDink();
              } else {
                Audio.playHit(info.isShield, info.isHeadshot);
              }
              },
              onPlayerKnock: (knockedBot) => {
                Audio.playKnockdown();
                g.ui.triggerKnockBanner(`💀 KNOCKED DOWN — ${knockedBot.name}`);
                g.ui.sayVoiceline(g.player.legend, "knock");
              },
              onSquadWipe: () => {
                g.ui.showBanner("SQUAD ELIMINATED — 部隊全滅！");
                g.ui.triggerKillFlash();
                g.player.addScreenShake(0.45);
                g.ui.sayVoiceline(g.player.legend, "wipe");
              },
              onPlayerKill: (killedBot, isDummy) => {
                if (isHeadshot) {
                  g.triggerHitStop(0.032);
                  g.player.triggerFovPunch(-2.2);
                }
                this.onPlayerAchievedKill(killedBot, isDummy);
              }
            }, b.pos);

            if (b.weaponSpec.isRocket) {
              this.detonateRocket(bestHit.point, b.owner, b.weaponSpec);
              hitSomething = true;
            } else {
              this.vfx.spawnImpactSpark(bestHit.point, isHeadshot ? 0xffe44d : (b.weaponSpec.tracerColor || 0x38e8ff), isHeadshot, false);
              if (b.weaponSpec.splashRadius > 0) {
                this.detonateMiniSplash(bestHit.point, b.owner, b.weaponSpec, bestBot.id);
              }
              if (b.weaponSpec.pierceCount > 0 && b.hitBotIds) {
                b.hitBotIds.add(bestBot.id);
                b.pierced = (b.pierced || 0) + 1;
                hitSomething = b.pierced > b.weaponSpec.pierceCount;
              } else {
                hitSomething = true;
              }
            }
          }
        }

        if (!hitSomething && wallHit) {
          if (b.weaponSpec.isRocket) {
            this.detonateRocket(wallHit.point, b.owner, b.weaponSpec);
          } else {
            this.vfx.spawnImpactSpark(wallHit.point, b.weaponSpec.tracerColor || 0xffc478, false, true);
            if (b.weaponSpec.splashRadius > 0) {
              this.detonateMiniSplash(wallHit.point, b.owner, b.weaponSpec, null);
            }
            if (wallHit.collider && wallHit.collider.buildRef) {
              const bd = wallHit.collider.buildRef;
              if (g.map.damageBuild(bd, Math.max(20, b.weaponSpec.damage * 1.1))) {
                Audio.playBuildBreak();
                this._tmp.set(bd.cx, bd.baseY + 1.5, bd.cz);
                this.vfx.spawnSparkBurst(this._tmp, 0xc98a4a, 12, 4, 12, 0.25, 0.55, 16, "shard", 1.1);
              }
            }
          }
          hitSomething = true;
        }

        if (hitSomething) {
          this.group.remove(b.mesh);
          this.vfx.disposeMeshMaterials(b.mesh);
          this.bullets.splice(i, 1);
        } else {
          b.pos.add(this._step);
          b.mesh.position.copy(b.pos);
          if (b.weaponSpec.isRocket && Math.random() < 0.6) {
            this.vfx.spawnSparkBurst(b.pos, Math.random() < 0.5 ? 0xffaa2b : 0xff451a, 1, 0.5, 2.5, 0.16, 0.34, -2, "ember", 0.72);
          }
        }
      }

      if (this.killStreakTimer > 0) {
        this.killStreakTimer -= dt;
        if (this.killStreakTimer <= 0) this.killStreakCount = 0;
      }
    }

    segmentHitsCylinder(origin, dir, maxDist, cylBase, radius, height) {
      const ox = origin.x - cylBase.x;
      const oz = origin.z - cylBase.z;
      const dx = dir.x;
      const dz = dir.z;

      let tCylMin = 0;
      let tCylMax = maxDist;
      const a = dx * dx + dz * dz;

      if (a < 1e-8) {
        if (ox * ox + oz * oz > radius * radius) return null;
      } else {
        const b = 2 * (ox * dx + oz * dz);
        const c = ox * ox + oz * oz - radius * radius;
        const disc = b * b - 4 * a * c;
        if (disc < 0) return null;
        const sq = Math.sqrt(disc);
        const inv2a = 0.5 / a;
        tCylMin = (-b - sq) * inv2a;
        tCylMax = (-b + sq) * inv2a;
      }

      const yMin = cylBase.y;
      const yMax = cylBase.y + height;
      let tYMin = -Infinity;
      let tYMax = Infinity;
      if (Math.abs(dir.y) < 1e-8) {
        if (origin.y < yMin || origin.y > yMax) return null;
      } else {
        let t1 = (yMin - origin.y) / dir.y;
        let t2 = (yMax - origin.y) / dir.y;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tYMin = t1;
        tYMax = t2;
      }

      const tEnter = Math.max(0, tCylMin, tYMin);
      const tExit = Math.min(maxDist, tCylMax, tYMax);
      if (tEnter > tExit) return null;

      return {
        point: new THREE.Vector3(origin.x + dir.x * tEnter, origin.y + dir.y * tEnter, origin.z + dir.z * tEnter),
        t: tEnter
      };
    }

    segmentHitsBot(origin, dir, maxDist, bot) {
      const sc = bot.hitboxScale || 1.0;
      if (bot.downed) {
        const hitD = this.segmentHitsCylinder(origin, dir, maxDist, bot.pos, 0.52 * sc, 1.08 * sc);
        return hitD ? { ...hitD, isHeadshot: false } : null;
      }
      this._headBase.set(bot.pos.x, bot.pos.y + 1.50 * sc, bot.pos.z);
      const hitHead = this.segmentHitsCylinder(origin, dir, maxDist, this._headBase, 0.30 * sc, 0.46 * sc);
      const hitBody = this.segmentHitsCylinder(origin, dir, maxDist, bot.pos, 0.48 * sc, 1.54 * sc);
      if (hitHead && hitBody) {
        return hitHead.t <= hitBody.t ? { ...hitHead, isHeadshot: true } : { ...hitBody, isHeadshot: false };
      }
      if (hitHead) return { ...hitHead, isHeadshot: true };
      if (hitBody) return { ...hitBody, isHeadshot: false };
      return null;
    }

    triggerMelee() {
      const g = this.game;
      g.player.performMelee((fwd) => {
        const origin = this.camera.position;
        for (const bot of g.bots.bots) {
          if (!bot.alive || bot.isAlly || !bot.deployed) continue;
          const toB = new THREE.Vector3(bot.pos.x - g.player.pos.x, (bot.pos.y + 1.1) - origin.y, bot.pos.z - g.player.pos.z);
          if (toB.length() < 3.8 && toB.normalize().dot(fwd) > 0.45) {
            Audio.playMeleePunch(true);
            bot.pos.addScaledVector(fwd, 1.8);
            g.bots.damageBot(bot, 30, "player", false, {
              isPlayerAlive: () => g.player.alive,
              onKillFeed: (msg) => g.ui.addKillFeed(msg),
              onBanner: (msg) => g.ui.showBanner(msg),
              onPlayerHitEnemy: (info) => {
                g.player.recordDamageDealt(info.damage, (msg) => g.ui.showBanner(msg));
                g.ui.triggerHitmarker(false, false);
                g.ui.spawnDamagePopup(bot.pos, this.camera, info.damage, info.color, false, bot.id);
              },
              onPlayerKnock: (kb) => {
                Audio.playKnockdown();
                g.ui.triggerKnockBanner(`💀 MELEE KNOCK — ${kb.name}`);
              },
              onPlayerKill: (kb, isDummy) => this.onPlayerAchievedKill(kb, isDummy)
            }, g.player.pos);
            break;
          }
        }
      });
    }

    throwSelectedGrenade() {
      const g = this.game;
      const ord = Config.ORDNANCE[g.player.selectedOrdIdx];
      if (!ord || (g.player.ordnance[ord.id] || 0) <= 0) return;
      g.player.ordnance[ord.id]--;
      const dir = g.player.getLookDirection();
      const startPos = this.camera.position.clone().addScaledVector(dir, 0.85);
      const vel = dir.multiplyScalar(ord.speed);
      vel.y += 4.5;

      const geo = ord.id === "arcstar"
        ? new THREE.OctahedronGeometry(0.18, 0)
        : ord.id === "thermite"
        ? new THREE.CylinderGeometry(0.1, 0.1, 0.34, 8)
        : new THREE.SphereGeometry(0.16, 8, 8);
      const col = new THREE.Color(ord.color).getHex();
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col }));
      mesh.position.copy(startPos);
      this.group.add(mesh);

      this.grenades.push({ spec: ord, pos: startPos, vel, fuse: ord.fuse, stuck: false, stuckBot: null, mesh });
      Audio.playSlide();
    }

    updateGrenadePreview() {
      const g = this.game;
      const show = g.player.aimingGrenade && g.state === "playing";
      this.grenadeArcLine.visible = show;
      this.grenadeLandingRing.visible = show;
      if (!show) return;

      const ord = Config.ORDNANCE[g.player.selectedOrdIdx];
      if (!ord) return;
      const col = new THREE.Color(ord.color).getHex();
      this.grenadeArcLine.material.color.setHex(col);
      this.grenadeLandingRing.material.color.setHex(col);

      const dir = g.player.getLookDirection();
      const p = this._tmp.copy(this.camera.position).addScaledVector(dir, 0.85);
      const v = dir.multiplyScalar(ord.speed);
      v.y += 4.5;

      const posArr = this.grenadeArcLine.geometry.attributes.position.array;
      let lx = p.x, ly = p.y, lz = p.z;
      for (let i = 0; i < 24; i++) {
        const t = i * 0.085;
        const x = p.x + v.x * t;
        const y = p.y + v.y * t - 0.5 * ord.gravity * t * t;
        const z = p.z + v.z * t;
        const th = g.map.getTerrainHeight(x, z);
        if (y <= th + 0.1) {
          posArr[i * 3] = x; posArr[i * 3 + 1] = th + 0.12; posArr[i * 3 + 2] = z;
          lx = x; ly = th + 0.14; lz = z;
        } else {
          posArr[i * 3] = x; posArr[i * 3 + 1] = y; posArr[i * 3 + 2] = z;
          lx = x; ly = y; lz = z;
        }
      }
      this.grenadeArcLine.geometry.attributes.position.needsUpdate = true;
      this.grenadeLandingRing.position.set(lx, ly, lz);
    }

    updateGrenades(dt) {
      const game = this.game;
      for (let i = this.grenades.length - 1; i >= 0; i--) {
        const g = this.grenades[i];
        g.mesh.rotation.x += dt * 10;
        g.mesh.rotation.y += dt * 12;

        if (!g.stuck) {
          g.vel.y -= g.spec.gravity * dt;
          g.pos.addScaledVector(g.vel, dt);

          if (g.spec.id === "arcstar") {
            for (const bot of game.bots.bots) {
              if (!bot.alive || bot.isAlly || !bot.deployed) continue;
              const hd = Math.hypot(g.pos.x - bot.pos.x, g.pos.z - bot.pos.z);
              if (hd < 0.9 && g.pos.y >= bot.pos.y && g.pos.y <= bot.pos.y + 1.95) {
                g.stuck = true;
                g.stuckBot = bot;
                Audio.playArcStarStick();
                game.ui.showBanner("⚡ アークスター直撃（STICK）！");
                break;
              }
            }
          }

          const th = game.map.getTerrainHeight(g.pos.x, g.pos.z);
          if (!g.stuck && g.pos.y <= th + 0.15) {
            g.pos.y = th + 0.15;
            if (g.spec.id === "arcstar") {
              g.stuck = true;
              Audio.playArcStarStick();
            } else if (g.spec.id === "thermite") {
              g.fuse = 0;
            } else {
              g.vel.y = Math.abs(g.vel.y) * 0.42;
              g.vel.x *= 0.65;
              g.vel.z *= 0.65;
            }
          }
        } else if (g.stuckBot && g.stuckBot.alive) {
          g.pos.set(g.stuckBot.pos.x, g.stuckBot.pos.y + 1.2, g.stuckBot.pos.z);
        }

        g.mesh.position.copy(g.pos);
        g.fuse -= dt;

        if (g.fuse <= 0) {
          this.group.remove(g.mesh);
          this.vfx.disposeMeshMaterials(g.mesh);
          this.detonateGrenade(g);
          this.grenades.splice(i, 1);
        }
      }

      for (let i = this.fireZones.length - 1; i >= 0; i--) {
        const fz = this.fireZones[i];
        fz.timer -= dt;
        fz.tick += dt;
        fz.emberAccum = (fz.emberAccum || 0) + dt;
        const fade = Math.min(1.0, (fz.timer / fz.maxTimer) * 1.4);
        if (fz.mats) {
          for (let m = 0; m < fz.mats.length; m++) fz.mats[m].opacity = fade * (m === 0 ? 0.85 : 0.72);
        }
        if (fz.fins) {
          const nowT = performance.now() * 0.012;
          for (let f = 0; f < fz.fins.length; f++) {
            fz.fins[f].scale.y = 0.78 + Math.abs(Math.sin(nowT + f * 1.3)) * 0.65;
          }
        }
        if (fz.emberAccum >= 0.09) {
          fz.emberAccum = 0;
          const off = (Math.random() - 0.5) * 8.0;
          this._tmp.set(fz.pos.x + Math.cos(fz.rotY) * off, fz.pos.y + 0.4 + Math.random() * 0.7, fz.pos.z - Math.sin(fz.rotY) * off);
          this.vfx.spawnSparkBurst(this._tmp, Math.random() < 0.5 ? 0xffaa2b : 0xff451a, 2, 1.5, 4.5, 0.25, 0.55, -6.5, "ember", 0.72);
        }
        if (fz.tick >= 0.35) {
          fz.tick = 0;
          for (const bot of game.bots.bots) {
            if (!bot.alive || bot.isAlly || !bot.deployed) continue;
            if (bot.pos.distanceTo(fz.pos) < 4.5) {
              game.bots.damageBot(bot, 12, "player", false, {
                isPlayerAlive: () => game.player.alive,
                onKillFeed: (msg) => game.ui.addKillFeed(msg),
                onPlayerHitEnemy: (info) => {
                  game.player.recordDamageDealt(info.damage);
                  game.ui.spawnDamagePopup(bot.pos, this.camera, info.damage, "#ff9d2e", false, bot.id);
                },
                onPlayerKill: (kb, isDummy) => this.onPlayerAchievedKill(kb, isDummy)
              });
            }
          }
        }
        if (fz.timer <= 0) {
          this.group.remove(fz.mesh);
          this.vfx.disposeMeshMaterials(fz.mesh);
          this.fireZones.splice(i, 1);
        }
      }
    }

    detonateGrenade(g) {
      const game = this.game;
      const distToPlayer = game.player.pos.distanceTo(g.pos);
      if (g.spec.id === "thermite") {
        const flameGroup = new THREE.Group();
        const mats = [];
        const fins = [];

        const coreMat = new THREE.MeshBasicMaterial({
          color: 0xffd166, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false
        });
        mats.push(coreMat);
        const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.32, 0.75), coreMat);
        coreStrip.position.y = 0.16;
        flameGroup.add(coreStrip);

        for (let k = 0; k < 7; k++) {
          const finMat = new THREE.MeshBasicMaterial({
            color: k % 2 === 0 ? 0xff5a1a : 0xff9f1c, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false
          });
          mats.push(finMat);
          const fin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.85, 0.95), finMat);
          fin.position.set(-3.6 + k * 1.2, 0.92, (Math.random() - 0.5) * 0.25);
          fins.push(fin);
          flameGroup.add(fin);
        }

        flameGroup.position.copy(g.pos);
        flameGroup.rotation.y = game.player.yaw;
        this.group.add(flameGroup);
        this.fireZones.push({
          pos: g.pos.clone(), mesh: flameGroup, mats, fins, rotY: game.player.yaw,
          timer: g.spec.duration, maxTimer: g.spec.duration, tick: 0, emberAccum: 0
        });
        this._tmp.set(g.pos.x, g.pos.y + 0.15, g.pos.z);
        this.vfx.spawnRingWave(this._tmp, 0xff6a1a, 0.6, 6.2, 0.45);
        this._tmp.set(g.pos.x, g.pos.y + 0.6, g.pos.z);
        this.vfx.spawnSparkBurst(this._tmp, 0xffae33, 16, 5, 14, 0.3, 0.7, 9, "ember", 0.9);
        this._tmp.set(g.pos.x, g.pos.y + 1.5, g.pos.z);
        this.vfx.triggerLight(this._tmp, 0xff6a1a, 12.0, 28, 0.6);
        game.player.addScreenShake(Math.max(0.15, (1 - distToPlayer / 45) * 0.45));
        Audio.playExplosion(false);
        return;
      }

      const isArc = g.spec.id === "arcstar";
      Audio.playExplosion(isArc);

      if (isArc) {
        this.vfx.spawnDomePulse(g.pos, 0x22f3ff, 0.6, 8.2, 0.48, 0.7);
        this.vfx.spawnDomePulse(g.pos, 0xffffff, 0.4, 4.4, 0.25, 0.85);
        this.vfx.spawnRingWave(g.pos, 0x38e8ff, 0.8, 10.5, 0.52, -Math.PI / 2, 0);
        this.vfx.spawnRingWave(g.pos, 0x80f8ff, 0.6, 8.5, 0.44, Math.PI / 4, 0.3);
        this.vfx.spawnRingWave(g.pos, 0xffffff, 0.5, 7.2, 0.36, -Math.PI / 3, -0.4);
        this.vfx.spawnSparkBurst(g.pos, 0x38e8ff, 20, 9, 24, 0.28, 0.62, 6, "spark", 1.35);
        this.vfx.triggerLight(g.pos, 0x38e8ff, 14.0, 36, 0.48);
        game.player.addScreenShake(Math.max(0.12, (1 - distToPlayer / 48) * 0.65));
      } else {
        this.vfx.spawnDomePulse(g.pos, 0xfff3b0, 0.5, 4.2, 0.28, 0.92);
        this.vfx.spawnDomePulse(g.pos, 0xff621a, 0.8, 7.8, 0.52, 0.72);
        this._tmp.set(g.pos.x, g.pos.y + 0.2, g.pos.z);
        this.vfx.spawnRingWave(this._tmp, 0xffaa2b, 0.8, 11.2, 0.55);
        this.vfx.spawnSparkBurst(g.pos, 0xff8a24, 22, 8, 22, 0.35, 0.88, 12, "ember", 1.15);
        this.vfx.spawnSparkBurst(g.pos, 0xffe066, 10, 10, 25, 0.22, 0.48, 10, "spark", 1.3);
        this.vfx.triggerLight(g.pos, 0xff7a1a, 15.0, 40, 0.55);
        game.player.addScreenShake(Math.max(0.18, (1 - distToPlayer / 52) * 0.75));
      }

      for (const bot of game.bots.bots) {
        if (!bot.alive || bot.isAlly || !bot.deployed) continue;
        const d = bot.pos.distanceTo(g.pos);
        if (d < g.spec.radius) {
          const mult = isArc && bot.shield > 0 ? g.spec.shieldMult : 1.0;
          const dmg = Math.round(g.spec.damage * (1 - (d / g.spec.radius) * 0.55) * mult);
          if (isArc) bot.slowTimer = 3.0;
          game.bots.damageBot(bot, dmg, "player", false, {
            isPlayerAlive: () => game.player.alive,
            onKillFeed: (msg) => game.ui.addKillFeed(msg),
            onBanner: (msg) => game.ui.showBanner(msg),
            onPlayerHitEnemy: (info) => {
              game.player.recordDamageDealt(info.damage, (msg) => game.ui.showBanner(msg));
              game.ui.triggerHitmarker(false, false);
              game.ui.spawnDamagePopup(bot.pos, this.camera, info.damage, isArc ? "#38e8ff" : "#ff7a24", false, bot.id);
              if (info.shieldBrokenNow) {
                Audio.playShieldCrack();
                this.vfx.spawnShieldBreakBurst(bot.pos, new THREE.Color(info.color).getHex(), game.player);
                game.ui.triggerShieldCracked();
              }
            },
            onPlayerKnock: (kb) => {
              Audio.playKnockdown();
              game.ui.triggerKnockBanner(`💀 KNOCKED DOWN — ${kb.name}`);
            },
            onPlayerKill: (kb, isDummy) => this.onPlayerAchievedKill(kb, isDummy)
          });
        }
      }
    }

    scheduleSkyStrikes(type, pos) {
      const map = this.game.map;
      if (type === "missileSwarm") {
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + Math.random() * 0.4;
          const dist = 2.0 + Math.random() * 6.5;
          const sx = pos.x + Math.cos(ang) * dist;
          const sz = pos.z + Math.sin(ang) * dist;
          const pt = new THREE.Vector3(sx, map.getTerrainHeight(sx, sz), sz);
          this._tmp.set(pt.x, pt.y + 0.22, pt.z);
          this.vfx.spawnRingWave(this._tmp, 0x38e8ff, 0.8, 5.2, 0.55 + k * 0.14);
          this.skyStrikes.push({ pos: pt, delay: 0.32 + k * 0.15, damage: 65, radius: 6.5, color: 0x38e8ff, slow: true, breakBuild: false });
        }
      } else {
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + Math.random() * 0.35;
          const dist = k === 0 ? 0.5 : 3.5 + Math.random() * 8.5;
          const sx = pos.x + Math.cos(ang) * dist;
          const sz = pos.z + Math.sin(ang) * dist;
          const pt = new THREE.Vector3(sx, map.getTerrainHeight(sx, sz), sz);
          this._tmp.set(pt.x, pt.y + 0.24, pt.z);
          this.vfx.spawnRingWave(this._tmp, 0xff3b2f, 1.0, 7.6, 0.65 + k * 0.26);
          this.skyStrikes.push({ pos: pt, delay: 0.52 + k * 0.26, damage: 95, radius: 8.5, color: 0xff3b2f, slow: false, breakBuild: true });
        }
      }
    }

    updateSkyStrikes(dt) {
      const game = this.game;
      for (let si = this.skyStrikes.length - 1; si >= 0; si--) {
        const st = this.skyStrikes[si];
        st.delay -= dt;
        if (st.delay <= 0) {
          const p = st.pos;
          Audio.playExplosion(st.color === 0x38e8ff);
          this.vfx.spawnBeamPillar(p, st.color, 2.2, 0.4, 0.36, 18, 6.0, 0.9);
          this.vfx.spawnDomePulse(p, st.color, 0.8, st.radius * 0.95, 0.45, 0.72);
          this._tmp.set(p.x, p.y + 0.25, p.z);
          this.vfx.spawnRingWave(this._tmp, st.color, 0.8, st.radius * 1.4, 0.52);
          this._tmp.set(p.x, p.y + 0.8, p.z);
          this.vfx.spawnSparkBurst(this._tmp, st.color, 16, 7, 20, 0.28, 0.65, 11, "ember", 1.15);
          this._tmp.set(p.x, p.y + 2.0, p.z);
          this.vfx.triggerLight(this._tmp, st.color, 14.0, 38, 0.45);
          const distP = game.player.pos.distanceTo(p);
          game.player.addScreenShake(Math.max(0.16, (1 - distP / 65) * 0.62));

          if (st.breakBuild && game.map.builds && game.map.builds.length > 0) {
            for (let bi = game.map.builds.length - 1; bi >= 0; bi--) {
              const bd = game.map.builds[bi];
              if (Math.hypot(bd.cx - p.x, bd.cz - p.z) < st.radius + 1.5) {
                if (game.map.damageBuild(bd, 240)) Audio.playBuildBreak();
              }
            }
          }

          for (const bot of game.bots.bots) {
            if (!bot.alive || bot.isAlly || !bot.deployed) continue;
            const d = bot.pos.distanceTo(p);
            if (d < st.radius) {
              if (st.slow) bot.slowTimer = 3.0;
              const dmg = Math.round(st.damage * (1 - (d / st.radius) * 0.45));
              game.bots.damageBot(bot, dmg, "player", false, {
                isPlayerAlive: () => game.player.alive,
                onKillFeed: (msg) => game.ui.addKillFeed(msg),
                onBanner: (msg) => game.ui.showBanner(msg),
                onPlayerHitEnemy: (info) => {
                  game.player.recordDamageDealt(info.damage, (msg) => game.ui.showBanner(msg));
                  game.ui.triggerHitmarker(false, false);
                  gDamagePopup(game, bot, info.damage, st.color === 0x38e8ff ? "#38e8ff" : "#ff5a36");
                  if (info.shieldBrokenNow) {
                    Audio.playShieldCrack();
                    this.vfx.spawnShieldBreakBurst(bot.pos, new THREE.Color(info.color).getHex(), game.player);
                    game.ui.triggerShieldCracked();
                  }
                },
                onPlayerKnock: (kb) => {
                  Audio.playKnockdown();
                  game.ui.triggerKnockBanner(`💀 KNOCKED DOWN — ${kb.name}`);
                },
                onPlayerKill: (kb, isDummy) => this.onPlayerAchievedKill(kb, isDummy)
              });
            }
          }
          this.skyStrikes.splice(si, 1);
        }
      }
    }
  }

  function gDamagePopup(game, bot, damage, color) {
    game.ui.spawnDamagePopup(bot.pos, game.camera, damage, color, false, bot.id);
  }

  window.Aapex.CombatSystem = CombatSystem;
})();
