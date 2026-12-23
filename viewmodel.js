window.Aapex = window.Aapex || {};

(function () {
  // Phase 2 Detailed First-Person Weapon Viewmodel + Legend Cyber Arms & Procedural Animations.
  // Performance guardrails: MeshPhongMaterial / MeshBasicMaterial ONLY, ZERO PointLights, full dispose() on rebuild.
  class WeaponViewModel {
    constructor(rigGroup) {
      this.rig = rigGroup;
      this.root = new THREE.Group();
      this.rig.add(this.root);

      this.spec = null;
      this.legend = null;
      this.mode = "none"; // "gun" | "katana" | "rpg" | "fists"

      // Animated sub-parts
      this.gunGroup = null;
      this.leftArm = null;
      this.rightArm = null;
      this.magMesh = null;
      this.magBasePos = new THREE.Vector3();
      this.magBaseRot = new THREE.Euler();
      this.boltMesh = null;
      this.boltBaseZ = 0;
      this.ammoLedMesh = null;
      this.ammoLedMat = null;
      this.ammoLedBaseColor = 0x38e8ff;
      this.leftArmBasePos = new THREE.Vector3();
      this.leftArmBaseRot = new THREE.Euler();
      this.rightArmBasePos = new THREE.Vector3();
      this.rightArmBaseRot = new THREE.Euler();

      this.muzzleFlashGroup = null;
      this.muzzleFlashMats = [];
      this.boltKick = 0;

      // Scratch objects for zero-GC update
      this._targetPos = new THREE.Vector3();
      this._tmpColor = new THREE.Color();
      this._blinkPhase = 0;
    }

    disposeObject(obj) {
      if (!obj) return;
      obj.traverse((child) => {
        if (child.geometry && child.geometry.dispose) {
          child.geometry.dispose();
        }
        if (child.material) {
          if (Array.isArray(child.material)) {
            for (let i = 0; i < child.material.length; i++) {
              if (child.material[i] && child.material[i].dispose) child.material[i].dispose();
            }
          } else if (child.material.dispose) {
            child.material.dispose();
          }
        }
      });
    }

    clear() {
      while (this.root.children.length > 0) {
        const ch = this.root.children[0];
        this.root.remove(ch);
        this.disposeObject(ch);
      }
      this.gunGroup = null;
      this.leftArm = null;
      this.rightArm = null;
      this.magMesh = null;
      this.boltMesh = null;
      this.ammoLedMesh = null;
      this.ammoLedMat = null;
      this.muzzleFlashGroup = null;
      this.muzzleFlashMats = [];
      this.boltKick = 0;
    }

    getAccentHex(spec) {
      if (!spec) return 0xff8c2b;
      if (typeof spec.accentHex === "number") return spec.accentHex;
      const id = spec.id;
      if (id === "peacekeeper" || id === "havoc" || id === "devotion" || id === "katana") return 0x38e8ff;
      if (id === "eva8" || id === "car" || id === "vandal" || id === "operator") return 0xff3650;
      if (id === "mastiff" || id === "rpg") return 0xff6a1a;
      if (id === "volt") return 0x7ef29a;
      if (id === "flatline" || id === "hemlok" || id === "prowler" || id === "repeater3030" || id === "wingman") return 0x36e2aa;
      if (id === "sentinel") return 0x818cf8;
      if (id === "kraber" || id === "longbow") return 0xffd54a;
      if (id === "r99") return 0xff4040;
      return 0xff8c2b;
    }

    createMaterials(spec, legend) {
      const legendHex = legend && legend.color ? new THREE.Color(legend.color).getHex() : 0x9b64ff;
      const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
      const mb = texSet ? texSet.metalBump : null;
      return {
        body: new THREE.MeshPhongMaterial({ color: spec ? spec.bodyColor : 0x2f3744, shininess: 68, specular: 0x8ea0b8, bumpMap: mb, bumpScale: 0.008 }),
        dark: new THREE.MeshPhongMaterial({ color: 0x1a1f28, shininess: 38, specular: 0x3b485b }),
        metal: new THREE.MeshPhongMaterial({ color: 0x4b5566, shininess: 86, specular: 0xb0c2d8, bumpMap: mb, bumpScale: 0.009 }),
        wood: new THREE.MeshPhongMaterial({ color: 0x7b4a26, shininess: 20, specular: 0x22160c }),
        rubber: new THREE.MeshPhongMaterial({ color: 0x14171d, shininess: 14 }),
        accent: new THREE.MeshBasicMaterial({ color: this.getAccentHex(spec) }),
        suit: new THREE.MeshPhongMaterial({ color: 0x222833, shininess: 26 }),
        armor: new THREE.MeshPhongMaterial({ color: legendHex, shininess: 76, specular: 0x9cb0c8 }),
        glove: new THREE.MeshPhongMaterial({ color: 0x171b22, shininess: 30 }),
        cuffGlow: new THREE.MeshBasicMaterial({ color: legendHex })
      };
    }

    // Build a legend-colored cyber forearm + glowing cuff + armored tactical glove + fingers
    buildCyberArm(side, mats) {
      const arm = new THREE.Group();
      const s = side === "right" ? 1 : -1;

      // Forearm sleeve
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.082, 0.36), mats.suit);
      forearm.position.set(0, 0, 0.19);
      arm.add(forearm);

      // Legend-colored armored bracer plate on outer side
      const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.056, 0.24), mats.armor);
      bracer.position.set(s * 0.008, 0.016, 0.18);
      arm.add(bracer);

      // Glowing cyber cuff ring near wrist
      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.09, 0.024), mats.cuffGlow);
      cuff.position.set(0, 0.002, 0.032);
      arm.add(cuff);

      // Armored glove palm
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.072, 0.095), mats.glove);
      palm.position.set(0, -0.004, -0.028);
      arm.add(palm);

      // Knuckle guard bar
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.032), mats.armor);
      knuckle.position.set(0, 0.028, -0.052);
      arm.add(knuckle);

      // Curled tactical fingers (subtle silhouette depth)
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.046), mats.rubber);
        finger.position.set(-0.027 + i * 0.018, -0.008, -0.082);
        finger.rotation.x = 0.45;
        arm.add(finger);
      }

      // Thumb
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.048), mats.armor);
      thumb.position.set(-s * 0.046, 0.012, -0.04);
      thumb.rotation.y = s * 0.55;
      arm.add(thumb);

      return arm;
    }

    buildMuzzleFlash(spec, zPos) {
      const mfColor = (spec && spec.tracerColor) ? spec.tracerColor : spec.isEnergy ? 0x38f8ff : (spec.isCarePackage || spec.sniperScope) ? 0xffe066 : 0xffbe4a;
      const mfCoreColor = spec.isEnergy ? 0xe0ffff : 0xfff8d6;

      const group = new THREE.Group();
      group.position.set(0, 0.026, zPos);
      const mats = [];

      const mkMat = (col) => {
        const m = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        mats.push(m);
        return m;
      };

      const coneGeo = new THREE.ConeGeometry(0.11, 0.42, 7);
      coneGeo.rotateX(-Math.PI / 2);
      const cone = new THREE.Mesh(coneGeo, mkMat(mfColor));
      cone.position.z = -0.14;
      group.add(cone);

      const coreGeo = new THREE.ConeGeometry(0.055, 0.28, 6);
      coreGeo.rotateX(-Math.PI / 2);
      const coreCone = new THREE.Mesh(coreGeo, mkMat(mfCoreColor));
      coreCone.position.z = -0.09;
      group.add(coreCone);

      const finGeo = new THREE.PlaneGeometry(0.42, 0.10);
      const finMat = mkMat(mfColor);
      const finA = new THREE.Mesh(finGeo, finMat);
      finA.rotation.z = Math.PI / 4;
      const finB = new THREE.Mesh(finGeo, finMat);
      finB.rotation.z = -Math.PI / 4;
      group.add(finA, finB);

      const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.16, 12), mkMat(mfCoreColor));
      group.add(ring);

      this.muzzleFlashGroup = group;
      this.muzzleFlashMats = mats;
      return group;
    }

    build(spec, legend) {
      this.clear();
      this.spec = spec;
      this.legend = legend;

      const mats = this.createMaterials(spec, legend);
      this.ammoLedBaseColor = this.getAccentHex(spec);

      // 1) Unarmed -> dual cyber-glove combat fists (Apex melee stance, clearly visible in FOV)
      if (!spec) {
        this.mode = "fists";
        this.rightArm = this.buildCyberArm("right", mats);
        this.rightArm.position.set(0.24, 0.03, -0.14);
        this.rightArm.rotation.set(0.28, -0.34, -0.18);
        this.rightArmBasePos.copy(this.rightArm.position);
        this.rightArmBaseRot.copy(this.rightArm.rotation);

        this.leftArm = this.buildCyberArm("left", mats);
        this.leftArm.position.set(-0.24, 0.03, -0.14);
        this.leftArm.rotation.set(0.28, 0.34, 0.18);
        this.leftArmBasePos.copy(this.leftArm.position);
        this.leftArmBaseRot.copy(this.leftArm.rotation);

        this.root.add(this.rightArm, this.leftArm);
        return;
      }

      this.gunGroup = new THREE.Group();
      this.root.add(this.gunGroup);

      // 2) Rivals Cyber Katana / Mythic Phantom Reaper Blade
      if (spec.id === "katana" || spec.id === "phantom_reaper") {
        this.mode = "katana";
        const isReaper = spec.id === "phantom_reaper";
        const bladeHex = isReaper ? 0xe879f9 : 0x22f3ff;
        const edgeHex = isReaper ? 0xfdf4ff : 0xe6ffff;
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.30, 8), mats.dark);
        hilt.rotation.x = Math.PI / 2 - 0.16;
        hilt.position.set(0, -0.02, -0.06);
        this.gunGroup.add(hilt);

        // Grip wraps
        for (let i = 0; i < 5; i++) {
          const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.016, 0.024), isReaper ? mats.accent : mats.armor);
          wrap.position.set(0, -0.045 + i * 0.013, 0.04 - i * 0.052);
          wrap.rotation.x = -0.16;
          this.gunGroup.add(wrap);
        }

        const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.036, 8), new THREE.MeshBasicMaterial({ color: 0xffd54a }));
        pommel.rotation.x = Math.PI / 2 - 0.16;
        pommel.position.set(0, -0.044, 0.095);
        this.gunGroup.add(pommel);

        // Ornate tsuba handguard
        const guard = new THREE.Mesh(new THREE.BoxGeometry(isReaper ? 0.165 : 0.135, 0.028, 0.076), new THREE.MeshBasicMaterial({ color: 0xffd54a }));
        guard.position.set(0, 0.01, -0.21);
        const guardCore = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.038, 0.055), mats.dark);
        guardCore.position.set(0, 0.01, -0.21);
        this.gunGroup.add(guard, guardCore);

        // Layered neon plasma blade + bright core edge
        const spine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.020, isReaper ? 0.98 : 0.92), mats.dark);
        spine.position.set(0, 0.062, -0.66);
        spine.rotation.x = 0.14;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.012, isReaper ? 0.066 : 0.052, isReaper ? 1.02 : 0.94),
          new THREE.MeshBasicMaterial({ color: bladeHex, transparent: true, opacity: 0.95 })
        );
        blade.position.set(0, 0.086, -0.67);
        blade.rotation.x = 0.14;
        const edge = new THREE.Mesh(
          new THREE.BoxGeometry(0.016, 0.016, isReaper ? 1.06 : 0.98),
          new THREE.MeshBasicMaterial({ color: edgeHex })
        );
        edge.position.set(0, 0.114, -0.68);
        edge.rotation.x = 0.14;
        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(isReaper ? 0.04 : 0.032, 0.16, 4),
          new THREE.MeshBasicMaterial({ color: edgeHex })
        );
        tip.rotation.x = -Math.PI / 2 + 0.14;
        tip.scale.set(0.35, 1.0, 1.0);
        tip.position.set(0, 0.158, isReaper ? -1.20 : -1.16);
        this.gunGroup.add(spine, blade, edge, tip);

        // Two-handed arms gripping katana hilt
        this.rightArm = this.buildCyberArm("right", mats);
        this.rightArm.position.set(0.055, -0.055, 0.015);
        this.rightArm.rotation.set(0.08, -0.22, -0.18);
        this.rightArmBasePos.copy(this.rightArm.position);
        this.rightArmBaseRot.copy(this.rightArm.rotation);

        this.leftArm = this.buildCyberArm("left", mats);
        this.leftArm.position.set(-0.07, -0.095, 0.13);
        this.leftArm.rotation.set(0.18, 0.34, 0.16);
        this.leftArmBasePos.copy(this.leftArm.position);
        this.leftArmBaseRot.copy(this.leftArm.rotation);

        this.root.add(this.rightArm, this.leftArm);
        return;
      }

      // 3) RPG-7 Launcher / Mythic Supernova 4-Tube Plasma Cannon
      if (spec.id === "rpg" || spec.id === "nova_cannon") {
        this.mode = "rpg";
        const isNova = spec.id === "nova_cannon";
        if (isNova) {
          const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.17, 0.88), mats.body);
          housing.position.set(0, 0.025, -0.45);
          this.gunGroup.add(housing);
          const offsets = [[-0.048, 0.042], [0.048, 0.042], [-0.048, -0.042], [0.048, -0.042]];
          offsets.forEach(([ox, oy]) => {
            const subTube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.94, 8), mats.dark);
            subTube.rotation.x = Math.PI / 2;
            subTube.position.set(ox, 0.025 + oy, -0.46);
            const coreTip = new THREE.Mesh(
              new THREE.SphereGeometry(0.028, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xffaa00 })
            );
            coreTip.position.set(ox, 0.025 + oy, -0.94);
            this.gunGroup.add(subTube, coreTip);
          });
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.024, 0.12), mats.accent);
          band.position.set(0, 0.112, -0.45);
          this.gunGroup.add(band);
        } else {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.98, 12), mats.body);
          tube.rotation.x = Math.PI / 2;
          tube.position.set(0, 0.025, -0.45);
          const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.073, 0.32, 12), mats.wood);
          wood.rotation.x = Math.PI / 2;
          wood.position.set(0, 0.025, -0.40);
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.058, 0.16, 12), mats.dark);
          nozzle.rotation.x = Math.PI / 2;
          nozzle.position.set(0, 0.025, 0.09);
          const frontBand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.045, 12), mats.metal);
          frontBand.rotation.x = Math.PI / 2;
          frontBand.position.set(0, 0.025, -0.92);
          const ironSight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.09, 0.018), mats.dark);
          ironSight.position.set(0, 0.115, -0.82);
          this.gunGroup.add(tube, wood, nozzle, frontBand, ironSight);
        }

        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.052), mats.dark);
        grip.position.set(0, -0.095, -0.34);
        grip.rotation.x = 0.22;
        const foreGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.046), isNova ? mats.dark : mats.wood);
        foreGrip.position.set(0, -0.088, -0.58);
        foreGrip.rotation.x = -0.1;

        // Detachable warhead (magMesh animates out/in on reload!)
        const warheadGroup = new THREE.Group();
        const whBody = new THREE.Mesh(
          new THREE.ConeGeometry(isNova ? 0.08 : 0.11, isNova ? 0.28 : 0.36, 10),
          new THREE.MeshBasicMaterial({ color: isNova ? 0xffaa00 : 0xff7b29 })
        );
        whBody.rotation.x = -Math.PI / 2;
        whBody.position.z = -0.12;
        const whRing = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10), mats.metal);
        whRing.rotation.x = Math.PI / 2;
        whRing.position.z = 0.05;
        warheadGroup.add(whBody, whRing);
        warheadGroup.position.set(0, 0.025, -0.95);
        this.magMesh = warheadGroup;
        this.magBasePos.copy(warheadGroup.position);
        this.magBaseRot.copy(warheadGroup.rotation);

        this.gunGroup.add(grip, foreGrip, warheadGroup);
        this.gunGroup.add(this.buildMuzzleFlash(spec, -1.2));

        this.rightArm = this.buildCyberArm("right", mats);
        this.rightArm.position.set(0.075, -0.115, -0.14);
        this.rightArm.rotation.set(0.14, -0.22, -0.14);
        this.rightArmBasePos.copy(this.rightArm.position);
        this.rightArmBaseRot.copy(this.rightArm.rotation);

        this.leftArm = this.buildCyberArm("left", mats);
        this.leftArm.position.set(-0.115, -0.105, -0.34);
        this.leftArm.rotation.set(0.12, 0.42, 0.22);
        this.leftArmBasePos.copy(this.leftArm.position);
        this.leftArmBaseRot.copy(this.leftArm.rotation);

        this.root.add(this.rightArm, this.leftArm);
        return;
      }

      // 4) Detailed Multi-Part 3D Firearms (21 specs)
      this.mode = "gun";
      const len = spec.length || 0.7;
      const isPistol = spec.category === "PISTOL";
      const isSniper = !!(spec.sniperScope || spec.id === "kraber" || spec.id === "sentinel" || spec.id === "longbow" || spec.id === "operator");
      const isShotgun = spec.category === "SG";

      // Upper receiver (main body)
      const upperW = isPistol ? 0.068 : isSniper ? 0.092 : 0.088;
      const upperH = isPistol ? 0.066 : 0.082;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, len * 0.78), mats.body);
      upper.position.set(0, 0.022, -len * 0.36);
      this.gunGroup.add(upper);

      // Receiver chamfer cap & rear housing
      const topCap = new THREE.Mesh(new THREE.BoxGeometry(upperW * 0.76, 0.018, len * 0.74), mats.metal);
      topCap.position.set(0, 0.022 + upperH * 0.5 + 0.005, -len * 0.35);
      this.gunGroup.add(topCap);

      // Lower receiver frame
      const lower = new THREE.Mesh(new THREE.BoxGeometry(upperW * 0.80, 0.062, len * 0.54), mats.dark);
      lower.position.set(0, -0.032, -len * 0.28);
      this.gunGroup.add(lower);

      // Pistol grip (behind trigger guard)
      const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.125, 0.048), mats.rubber);
      pGrip.position.set(0, -0.098, -0.085);
      pGrip.rotation.x = 0.28;
      const trGuard = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.075), mats.dark);
      trGuard.position.set(0, -0.078, -0.155);
      this.gunGroup.add(pGrip, trGuard);

      // Tactical buttstock & cheek rest (rifles/SMGs/LMGs/SGs/snipers)
      if (!isPistol) {
        const stockBar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.042, 0.22), mats.dark);
        stockBar.position.set(0, 0.012, 0.08);
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.028, 0.15), mats.body);
        cheek.position.set(0, 0.042, 0.06);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.115, 0.026), mats.rubber);
        pad.position.set(0, -0.008, 0.19);
        this.gunGroup.add(stockBar, cheek, pad);
      }

      // Top Picatinny rail notches
      const railBaseZ = -len * 0.14;
      const railSpan = len * 0.56;
      const toothCount = Math.max(4, Math.min(9, Math.round(railSpan / 0.055)));
      for (let i = 0; i < toothCount; i++) {
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.020), mats.dark);
        tooth.position.set(0, 0.022 + upperH * 0.5 + 0.016, railBaseZ - i * (railSpan / toothCount));
        this.gunGroup.add(tooth);
      }

      // Vented handguard shroud around barrel
      if (!isPistol) {
        const shroudLen = len * 0.36;
        const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.068, shroudLen), mats.dark);
        shroud.position.set(0, 0.018, -len * 0.68);
        this.gunGroup.add(shroud);

        for (let v = 0; v < 3; v++) {
          const ventZ = -len * 0.58 - v * (shroudLen * 0.28);
          const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.024, 0.034), mats.accent);
          ventL.position.set(-0.039, 0.02, ventZ);
          const ventR = ventL.clone();
          ventR.position.x = 0.039;
          this.gunGroup.add(ventL, ventR);
        }
      }

      // Fluted barrel & muzzle brake
      const barrelRadius = spec.id === "kraber" || spec.id === "operator" ? 0.024 : isShotgun ? 0.022 : 0.015;
      const barrelLen = len * (isSniper ? 0.62 : isPistol ? 0.44 : 0.50);
      const barrelZ = -len * (isSniper ? 0.96 : 0.85);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(barrelRadius, barrelRadius * 1.05, barrelLen, 8),
        mats.metal
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.026, barrelZ);
      this.gunGroup.add(barrel);

      // Muzzle tip & brake
      const muzzleZ = barrelZ - barrelLen * 0.5;
      const brake = new THREE.Mesh(
        new THREE.BoxGeometry(isSniper ? 0.068 : 0.044, isSniper ? 0.056 : 0.042, isSniper ? 0.13 : 0.068),
        isSniper ? mats.body : mats.dark
      );
      brake.position.set(0, 0.026, muzzleZ);
      this.gunGroup.add(brake);

      // Peacekeeper dual glowing cyan plasma rails / Mythic special geometry
      if (spec.isMinigun) {
        const mgOffsets = [[-0.026, 0.026], [0.026, 0.026], [-0.026, -0.016], [0.026, -0.016]];
        mgOffsets.forEach(([ox, oy]) => {
          const bPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, barrelLen * 1.15, 6), mats.metal);
          bPipe.rotation.x = Math.PI / 2;
          bPipe.position.set(ox, 0.026 + oy, barrelZ - 0.05);
          this.gunGroup.add(bPipe);
        });
        const clampA = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.032, 10), mats.accent);
        clampA.rotation.x = Math.PI / 2;
        clampA.position.set(0, 0.031, muzzleZ + 0.14);
        const clampB = clampA.clone();
        clampB.position.z = muzzleZ + 0.02;
        this.gunGroup.add(clampA, clampB);
      } else if (spec.id === "aapex_infinity" || spec.id === "aapex_infinity_scope") {
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, barrelLen * 1.12), new THREE.MeshBasicMaterial({ color: 0xffd54a }));
        railL.position.set(-0.048, 0.030, barrelZ);
        const railR = railL.clone();
        railR.position.x = 0.048;
        const coreBeam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, barrelLen * 1.15), new THREE.MeshBasicMaterial({ color: 0x00ffea }));
        coreBeam.position.set(0, 0.030, barrelZ);
        const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), new THREE.MeshBasicMaterial({ color: 0xff4fd8 }));
        prism.position.set(0, 0.044, -len * 0.42);
        this.gunGroup.add(railL, railR, coreBeam, prism);
      } else if (spec.id === "zeus_railgun" || spec.id === "apocalypse_zero") {
        const rCoilL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.030, barrelLen * 1.04), mats.accent);
        rCoilL.position.set(-0.048, 0.028, barrelZ);
        const rCoilR = rCoilL.clone();
        rCoilR.position.x = 0.048;
        const coreBeam = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, barrelLen * 1.08), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        coreBeam.position.set(0, 0.028, barrelZ);
        this.gunGroup.add(rCoilL, rCoilR, coreBeam);
      } else if (spec.id === "peacekeeper") {
        const pRailL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.42), mats.accent);
        pRailL.position.set(-0.056, 0.028, -len * 0.72);
        const pRailR = pRailL.clone();
        pRailR.position.x = 0.056;
        this.gunGroup.add(pRailL, pRailR);
      } else {
        // Side accent stripes
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, len * 0.46), mats.accent);
        railL.position.set(-upperW * 0.5 - 0.003, 0.024, -len * 0.46);
        const railR = railL.clone();
        railR.position.x = upperW * 0.5 + 0.003;
        this.gunGroup.add(railL, railR);
      }
      if (spec.isMythic) {
        const topTrim = new THREE.Mesh(new THREE.BoxGeometry(upperW * 0.52, 0.010, len * 0.66), mats.accent);
        topTrim.position.set(0, 0.022 + upperH * 0.5 + 0.013, -len * 0.36);
        this.gunGroup.add(topTrim);
      }

      // Reciprocating bolt / charging handle (right side)
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.020, 0.095), mats.metal);
      bolt.position.set(upperW * 0.5 + 0.012, 0.036, -len * 0.30);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.034, 8), mats.accent);
      knob.rotation.z = Math.PI / 2;
      knob.position.set(0.018, 0, 0.028);
      bolt.add(knob);
      this.boltMesh = bolt;
      this.boltBaseZ = bolt.position.z;
      this.gunGroup.add(bolt);

      // Detachable Magazine / Drum / Cylinder
      if (spec.id === "wingman") {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.11, 8), mats.accent);
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(0, -0.012, -0.22);
        this.magMesh = cyl;
      } else if (spec.id === "eva8") {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.092, 12), mats.dark);
        drum.rotation.z = Math.PI / 2;
        drum.position.set(0, -0.092, -0.34);
        const drumBand = new THREE.Mesh(new THREE.CylinderGeometry(0.079, 0.079, 0.02, 12), mats.accent);
        drum.add(drumBand);
        this.magMesh = drum;
      } else if (spec.id === "spitfire" || spec.id === "devotion") {
        const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.165, 0.118), mats.dark);
        boxMag.position.set(0, -0.105, -0.34);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.024, 0.085), mats.accent);
        strip.position.y = -0.03;
        boxMag.add(strip);
        this.magMesh = boxMag;
      } else {
        const mag = new THREE.Mesh(new THREE.BoxGeometry(isPistol ? 0.038 : 0.048, isPistol ? 0.12 : 0.165, isPistol ? 0.062 : 0.082), mats.dark);
        mag.position.set(0, -0.105, isPistol ? -0.095 : -len * 0.36);
        mag.rotation.x = isPistol ? 0.28 : 0.20;
        const basePlate = new THREE.Mesh(new THREE.BoxGeometry(isPistol ? 0.044 : 0.056, 0.02, isPistol ? 0.068 : 0.09), mats.accent);
        basePlate.position.y = isPistol ? -0.058 : -0.08;
        mag.add(basePlate);
        this.magMesh = mag;
      }
      this.magBasePos.copy(this.magMesh.position);
      this.magBaseRot.copy(this.magMesh.rotation);
      this.gunGroup.add(this.magMesh);

      // Rear live LED ammo counter strip (raised clearly behind sight base; shrinks & blinks red ≤25%)
      const ledBg = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.022, 0.014), mats.rubber);
      ledBg.position.set(0, 0.068, -0.102);
      this.ammoLedMat = new THREE.MeshBasicMaterial({ color: this.ammoLedBaseColor });
      this.ammoLedMesh = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.014, 0.016), this.ammoLedMat);
      this.ammoLedMesh.position.set(0, 0.068, -0.098);
      this.gunGroup.add(ledBg, this.ammoLedMesh);

      // Optic: heavy sniper scope OR hooded translucent Holo/HCOG sight
      if (isSniper) {
        const mountA = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.038, 0.028), mats.dark);
        mountA.position.set(0, 0.084, -0.19);
        const mountB = mountA.clone();
        mountB.position.z = -0.32;
        const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.34, 12), mats.dark);
        scope.rotation.x = Math.PI / 2;
        scope.position.set(0, 0.112, -0.25);
        const bellFront = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.033, 0.09, 12), mats.metal);
        bellFront.rotation.x = Math.PI / 2;
        bellFront.position.set(0, 0.112, -0.44);
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(0.026, 12),
          new THREE.MeshBasicMaterial({ color: this.ammoLedBaseColor, transparent: true, opacity: 0.72 })
        );
        lens.position.set(0, 0.112, -0.079);
        this.gunGroup.add(mountA, mountB, scope, bellFront, lens);
      } else {
        const sightBase = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.016, 0.118), mats.dark);
        sightBase.position.set(0, 0.072, -0.185);
        const hoodL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.046), mats.dark);
        hoodL.position.set(-0.027, 0.098, -0.185);
        const hoodR = hoodL.clone();
        hoodR.position.x = 0.027;
        const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.008, 0.046), mats.dark);
        hoodTop.position.set(0, 0.122, -0.185);
        const holoGlass = new THREE.Mesh(
          new THREE.PlaneGeometry(0.046, 0.040),
          new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })
        );
        holoGlass.position.set(0, 0.098, -0.185);
        const redDot = new THREE.Mesh(
          new THREE.SphereGeometry(0.0052, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xff3b30 })
        );
        redDot.position.set(0, 0.096, -0.185);
        this.gunGroup.add(sightBase, hoodL, hoodR, hoodTop, holoGlass, redDot);
      }

      // Foregrip for non-pistols
      if (!isPistol) {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.098, 0.044), mats.rubber);
        grip.position.set(0, -0.072, -len * 0.56);
        grip.rotation.x = -0.16;
        this.gunGroup.add(grip);
      }

      // Multi-layer additive starburst muzzle flash at barrel tip
      this.gunGroup.add(this.buildMuzzleFlash(spec, muzzleZ - 0.05));

      // Legend-colored cyber arms gripping gun & handguard (clearly framed above weapon HUD)
      this.rightArm = this.buildCyberArm("right", mats);
      this.rightArm.position.set(0.066, -0.095, isPistol ? 0.025 : 0.015);
      this.rightArm.rotation.set(0.18, -0.16, -0.14);
      this.rightArmBasePos.copy(this.rightArm.position);
      this.rightArmBaseRot.copy(this.rightArm.rotation);

      this.leftArm = this.buildCyberArm("left", mats);
      if (isPistol) {
        this.leftArm.position.set(-0.088, -0.108, -0.04);
        this.leftArm.rotation.set(0.24, 0.42, 0.28);
      } else {
        this.leftArm.position.set(-0.122, -0.076, -len * 0.38);
        this.leftArm.rotation.set(0.18, 0.52, 0.26);
      }
      this.leftArmBasePos.copy(this.leftArm.position);
      this.leftArmBaseRot.copy(this.leftArm.rotation);

      this.root.add(this.rightArm, this.leftArm);
    }

    triggerShot(spec) {
      this.boltKick = 1.0;
      if (this.muzzleFlashGroup) {
        const heavyMf = spec && (spec.pellets > 1 || spec.sniperScope);
        const sc = (0.85 + Math.random() * 0.52) * (heavyMf ? 1.45 : 1.0);
        this.muzzleFlashGroup.scale.set(sc, sc, sc * (0.9 + Math.random() * 0.35));
        this.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
        for (let i = 0; i < this.muzzleFlashMats.length; i++) {
          this.muzzleFlashMats[i].opacity = 0.98;
        }
      }
    }

    // state: { isAds, isSprinting, isSliding, reloading, reloadProgress, equipAnim, swayX, swayY, bobX, bobY, recoilKick, landDip, meleeTimer, slashAnim, slashDir, katanaDeflecting, ammoRatio, hidden }
    update(dt, state) {
      this.root.visible = !state.hidden;
      if (state.hidden) return;

      this._blinkPhase += dt * 10;

      // Decay bolt kick & muzzle flash opacity
      this.boltKick = Math.max(0, this.boltKick - dt * 12);
      if (this.muzzleFlashMats.length > 0) {
        for (let i = 0; i < this.muzzleFlashMats.length; i++) {
          if (this.muzzleFlashMats[i].opacity > 0) {
            this.muzzleFlashMats[i].opacity = Math.max(0, this.muzzleFlashMats[i].opacity - dt * 17);
          }
        }
      }

      // Live ammo LED bar shrinking & red low-ammo blink
      if (this.ammoLedMesh && this.ammoLedMat) {
        const ratio = Math.max(0.06, Math.min(1, state.ammoRatio != null ? state.ammoRatio : 1));
        this.ammoLedMesh.scale.x = ratio;
        if (ratio <= 0.25) {
          this.ammoLedMat.color.setHex(Math.sin(this._blinkPhase) > 0 ? 0xff2b2b : 0x550000);
        } else {
          this.ammoLedMat.color.setHex(this.ammoLedBaseColor);
        }
      }

      // Reciprocating bolt blowback
      if (this.boltMesh) {
        const reloadRack = state.reloading && state.reloadProgress > 0.72
          ? Math.sin(((state.reloadProgress - 0.72) / 0.28) * Math.PI)
          : 0;
        this.boltMesh.position.z = this.boltBaseZ + Math.max(this.boltKick * 0.065, reloadRack * 0.085);
      }

      // 3-Stage Mag Swap & Left Support Hand Animation
      const p = state.reloading ? Math.max(0, Math.min(1, state.reloadProgress || 0)) : 0;
      if (this.magMesh) {
        if (state.reloading && this.spec) {
          if (this.spec.id === "wingman") {
            // Revolver cylinder swings out to the left
            const swing = p < 0.25 ? p / 0.25 : p < 0.75 ? 1 : (1 - p) / 0.25;
            this.magMesh.position.set(this.magBasePos.x - 0.075 * swing, this.magBasePos.y - 0.02 * swing, this.magBasePos.z);
            this.magMesh.rotation.set(this.magBaseRot.x, this.magBaseRot.y, this.magBaseRot.z + swing * 0.9);
          } else if (this.spec.id === "rpg") {
            // Warhead pulls out forward & slides back in
            const pull = p < 0.45 ? p / 0.45 : (1 - p) / 0.55;
            this.magMesh.position.set(this.magBasePos.x, this.magBasePos.y - 0.06 * pull, this.magBasePos.z - 0.22 * pull);
            this.magMesh.rotation.copy(this.magBaseRot);
          } else if (p < 0.30) {
            // Stage 1: pull mag down & out
            const t = p / 0.30;
            this.magMesh.position.set(this.magBasePos.x - 0.03 * t, this.magBasePos.y - 0.24 * t, this.magBasePos.z + 0.04 * t);
            this.magMesh.rotation.set(this.magBaseRot.x + 0.35 * t, this.magBaseRot.y, this.magBaseRot.z - 0.2 * t);
          } else if (p < 0.72) {
            // Stage 2: raise fresh mag up & lock in
            const t = (p - 0.30) / 0.42;
            const e = 1 - Math.pow(1 - t, 2);
            this.magMesh.position.set(this.magBasePos.x - 0.03 * (1 - e), this.magBasePos.y - 0.24 * (1 - e), this.magBasePos.z + 0.04 * (1 - e));
            this.magMesh.rotation.set(this.magBaseRot.x + 0.35 * (1 - e), this.magBaseRot.y, this.magBaseRot.z - 0.2 * (1 - e));
          } else {
            this.magMesh.position.copy(this.magBasePos);
            this.magMesh.rotation.copy(this.magBaseRot);
          }
        } else {
          this.magMesh.position.copy(this.magBasePos);
          this.magMesh.rotation.copy(this.magBaseRot);
        }
      }

      if (this.leftArm && this.mode === "gun") {
        if (state.reloading) {
          if (p < 0.30) {
            const t = p / 0.30;
            this.leftArm.position.set(this.leftArmBasePos.x + 0.05 * t, this.leftArmBasePos.y - 0.14 * t, this.leftArmBasePos.z + 0.06 * t);
            this.leftArm.rotation.set(this.leftArmBaseRot.x - 0.28 * t, this.leftArmBaseRot.y - 0.25 * t, this.leftArmBaseRot.z + 0.3 * t);
          } else if (p < 0.72) {
            const t = (p - 0.30) / 0.42;
            this.leftArm.position.set(this.leftArmBasePos.x + 0.05 * (1 - t), this.leftArmBasePos.y - 0.14 * (1 - t), this.leftArmBasePos.z + 0.06 * (1 - t));
            this.leftArm.rotation.set(this.leftArmBaseRot.x - 0.28 * (1 - t), this.leftArmBaseRot.y - 0.25 * (1 - t), this.leftArmBaseRot.z + 0.3 * (1 - t));
          } else {
            // Stage 3: reach up to rack bolt
            const rack = Math.sin(((p - 0.72) / 0.28) * Math.PI);
            this.leftArm.position.set(this.leftArmBasePos.x + 0.09 * rack, this.leftArmBasePos.y + 0.11 * rack, this.leftArmBasePos.z + 0.10 * rack);
            this.leftArm.rotation.set(this.leftArmBaseRot.x + 0.25 * rack, this.leftArmBaseRot.y - 0.3 * rack, this.leftArmBaseRot.z - 0.25 * rack);
          }
        } else {
          this.leftArm.position.copy(this.leftArmBasePos);
          this.leftArm.rotation.copy(this.leftArmBaseRot);
        }
      }

      // Unarmed Melee Punch animation on dual fists
      if (this.mode === "fists" && this.rightArm && this.leftArm) {
        const punch = state.meleeTimer > 0 ? Math.sin((state.meleeTimer / 0.25) * Math.PI) : 0;
        this.rightArm.position.set(
          this.rightArmBasePos.x - 0.08 * punch,
          this.rightArmBasePos.y + 0.05 * punch,
          this.rightArmBasePos.z - 0.28 * punch
        );
        this.rightArm.rotation.set(
          this.rightArmBaseRot.x - 0.35 * punch,
          this.rightArmBaseRot.y + 0.18 * punch,
          this.rightArmBaseRot.z
        );
        this.leftArm.position.set(
          this.leftArmBasePos.x,
          this.leftArmBasePos.y - 0.04 * punch + state.bobY * 0.4,
          this.leftArmBasePos.z + 0.08 * punch
        );
        this.leftArm.rotation.copy(this.leftArmBaseRot);
      }

      // Rig position & rotation (ADS, sway, sprint tilt, slide tilt, equip draw, land dip, reload tilt, katana slash)
      const equipDrop = (state.equipAnim || 0) * 0.22;
      const reloadTiltZ = state.reloading ? (p < 0.72 ? 0.52 : 0.28) : 0;
      const reloadTiltX = state.reloading ? (p < 0.72 ? -0.32 : -0.14) : 0;
      const sprintTiltZ = state.isSprinting && !state.isAds && !state.reloading ? -0.34 : 0;
      const sprintTiltY = state.isSprinting && !state.isAds && !state.reloading ? 0.26 : 0;

      let targetX = state.isAds && this.mode === "gun" ? 0 : (this.mode === "fists" ? 0 : 0.22) + state.bobX + state.swayX;
      let targetY = state.isAds && this.mode === "gun" ? -0.092 : (this.mode === "fists" ? -0.15 : -0.175) + state.bobY * 0.55 - state.landDip - equipDrop + state.swayY;
      let targetZ = (state.isAds && this.mode === "gun" ? -0.24 : (this.mode === "fists" ? -0.28 : -0.37)) + state.recoilKick;

      let rotX = reloadTiltX + state.recoilKick * 1.45 - equipDrop * 1.4 + state.swayY * 1.6;
      let rotY = sprintTiltY + state.swayX * 1.8;
      let rotZ = reloadTiltZ + sprintTiltZ + (state.isSliding ? 0.24 : 0) - state.swayX * 1.2;

      if (this.mode === "katana") {
        if (state.katanaDeflecting) {
          targetX = 0.06;
          targetY = -0.12;
          targetZ = -0.26;
          rotX = 0.34;
          rotY = 0.18;
          rotZ = 0.94;
        } else if (state.slashAnim > 0) {
          const s = Math.sin(state.slashAnim * Math.PI);
          const d = state.slashDir || 1;
          targetX += -0.28 * d * s;
          targetY += 0.04 * s;
          targetZ += -0.14 * s;
          rotX += 0.42 * s;
          rotY += 0.85 * d * s;
          rotZ += -1.05 * d * s;
        }
      } else if (state.meleeTimer > 0 && this.mode !== "fists") {
        const m = Math.sin((state.meleeTimer / 0.25) * Math.PI);
        rotX += 0.52 * m;
        rotZ -= 0.42 * m;
        targetZ -= 0.08 * m;
      }

      if (state.reloading) {
        targetY -= 0.06;
      }

      this._targetPos.set(targetX, targetY, targetZ);
      this.rig.position.lerp(this._targetPos, Math.min(1, dt * 18));
      this.rig.rotation.x += (rotX - this.rig.rotation.x) * Math.min(1, dt * 16);
      this.rig.rotation.y += (rotY - this.rig.rotation.y) * Math.min(1, dt * 16);
      this.rig.rotation.z += (rotZ - this.rig.rotation.z) * Math.min(1, dt * 16);
    }
  }

  window.Aapex.WeaponViewModel = WeaponViewModel;
})();
