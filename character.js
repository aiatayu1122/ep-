window.Aapex = window.Aapex || {};

(function () {
  // Phase 3 Articulated 3D Character Factory for all 6 Legends + Horror Shadows + Ground Contact Shadows.
  // Performance guardrails: MeshPhongMaterial / MeshBasicMaterial ONLY, ZERO PointLights, shared GEO pool & shadow texture, safe per-bot material disposal.

  let GEO = null;
  let SHADOW_TEX = null;
  let SHADOW_MAT = null;

  function ensureSharedAssets() {
    if (GEO) return;
    GEO = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
      cone6: new THREE.ConeGeometry(1, 1, 6),
      cone4: new THREE.ConeGeometry(1, 1, 4),
      sphere8: new THREE.SphereGeometry(1, 8, 6),
      torus: new THREE.TorusGeometry(0.24, 0.032, 6, 16),
      haloBig: new THREE.TorusGeometry(0.28, 0.034, 6, 18),
      ring: new THREE.RingGeometry(0.50, 0.66, 16),
      shadowDisk: new THREE.CircleGeometry(0.62, 12),
      kdDome: new THREE.SphereGeometry(0.92, 12, 8, -Math.PI * 0.45, Math.PI * 0.9, Math.PI * 0.18, Math.PI * 0.62)
    };

    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.78)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.36)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    SHADOW_TEX = new THREE.CanvasTexture(canvas);
    SHADOW_MAT = new THREE.MeshBasicMaterial({
      map: SHADOW_TEX,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });
  }

  function makeBox(mat, sx, sy, sz, px = 0, py = 0, pz = 0) {
    const m = new THREE.Mesh(GEO.box, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    return m;
  }

  function makeCyl(mat, rx, ry, rz, px = 0, py = 0, pz = 0) {
    const m = new THREE.Mesh(GEO.cyl8, mat);
    m.scale.set(rx, ry, rz);
    m.position.set(px, py, pz);
    return m;
  }

  function disposeRig(parts) {
    if (!parts || !parts.root) return;
    const mats = new Set();
    parts.root.traverse((obj) => {
      if (!obj.material) return;
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) {
          const m = obj.material[i];
          if (m && m !== SHADOW_MAT) mats.add(m);
        }
      } else if (obj.material !== SHADOW_MAT) {
        mats.add(obj.material);
      }
    });
    mats.forEach((m) => {
      if (m && m.dispose) m.dispose();
    });
  }

  function getLegendAccentHex(legendId) {
    if (legendId === "phantom") return 0xb17cff;
    if (legendId === "rush") return 0x3ef068;
    if (legendId === "valkyria") return 0x38e8ff;
    if (legendId === "aegis") return 0xffd54a;
    if (legendId === "nova") return 0xff4fd8;
    return 0xff6a1a;
  }

  function buildThirdPersonWeapon(weaponSpec, accentHex) {
    const gunGroup = new THREE.Group();
    const bodyCol = weaponSpec && weaponSpec.bodyColor ? weaponSpec.bodyColor : 0x3a4352;
    const wLen = Math.max(0.46, Math.min(0.95, (weaponSpec && weaponSpec.length) || 0.68));
    const isKatana = weaponSpec && weaponSpec.id === "katana";
    const isRpg = weaponSpec && weaponSpec.id === "rpg";

    const gunDarkMat = new THREE.MeshPhongMaterial({ color: 0x1b212b, shininess: 30 });
    const gunBodyMat = new THREE.MeshPhongMaterial({ color: bodyCol, shininess: 40 });
    const gunAccentMat = new THREE.MeshBasicMaterial({ color: accentHex });

    let muzzleZ = wLen * 0.72;

    if (isKatana) {
      const hilt = makeCyl(gunDarkMat, 0.028, 0.24, 0.028, 0, 0, 0.02);
      hilt.rotation.x = Math.PI / 2;
      const guard = makeBox(new THREE.MeshBasicMaterial({ color: 0xffd54a }), 0.12, 0.04, 0.06, 0, 0.02, 0.15);
      const blade = makeBox(new THREE.MeshBasicMaterial({ color: 0x22f3ff, transparent: true, opacity: 0.92 }), 0.024, 0.055, 0.88, 0, 0.04, 0.60);
      gunGroup.add(hilt, guard, blade);
      muzzleZ = 0.98;
    } else if (isRpg) {
      const tube = makeCyl(gunBodyMat, 0.065, 0.92, 0.065, 0, 0.04, 0.28);
      tube.rotation.x = Math.PI / 2;
      const warhead = new THREE.Mesh(GEO.cone6, new THREE.MeshBasicMaterial({ color: 0xff7b29 }));
      warhead.scale.set(0.11, 0.28, 0.11);
      warhead.rotation.x = Math.PI / 2;
      warhead.position.set(0, 0.04, 0.84);
      gunGroup.add(tube, warhead);
      muzzleZ = 0.96;
    } else {
      const receiver = makeBox(gunBodyMat, 0.10, 0.12, wLen * 0.72, 0, 0.02, wLen * 0.26);
      const lower = makeBox(gunDarkMat, 0.08, 0.09, wLen * 0.48, 0, -0.05, wLen * 0.20);
      const barrel = makeCyl(gunDarkMat, 0.022, wLen * 0.46, 0.022, 0, 0.03, wLen * 0.68);
      barrel.rotation.x = Math.PI / 2;
      const mag = makeBox(gunDarkMat, 0.055, 0.16, 0.09, 0, -0.12, wLen * 0.30);
      const rail = makeBox(gunAccentMat, 0.112, 0.022, wLen * 0.38, 0, 0.03, wLen * 0.38);
      const optic = makeBox(gunDarkMat, 0.065, 0.055, 0.14, 0, 0.10, wLen * 0.20);
      gunGroup.add(receiver, lower, barrel, mag, rail, optic);
      muzzleZ = wLen * 0.94;
    }

    const flashColor = weaponSpec && weaponSpec.isEnergy ? 0x38f8ff : 0xffcc55;
    const gunFlashMat = new THREE.MeshBasicMaterial({
      color: flashColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const gunFlash = new THREE.Mesh(GEO.cone6, gunFlashMat);
    gunFlash.scale.set(0.14, 0.38, 0.14);
    gunFlash.rotation.x = Math.PI / 2;
    gunFlash.position.set(0, 0.03, muzzleZ + 0.14);
    gunGroup.add(gunFlash);

    return { gunGroup, gunFlash, gunFlashMat };
  }

  function createLegendRig(colorHex, shieldColorHex, isAlly, legendId, weaponSpec) {
    ensureSharedAssets();
    const root = new THREE.Group();
    const accentHex = getLegendAccentHex(legendId);
    const isHeavy = legendId === "aegis";
    const torsoW = isHeavy ? 0.66 : legendId === "rush" ? 0.50 : 0.56;

    const bodyMat = new THREE.MeshPhongMaterial({ color: colorHex, shininess: 38, specular: 0x444444 });
    const darkMat = new THREE.MeshPhongMaterial({ color: 0x1a2029, shininess: 28, specular: 0x303846 });
    const metalMat = new THREE.MeshPhongMaterial({ color: 0x5c687a, shininess: 68, specular: 0x9aa4b5 });
    const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });
    const vestMat = new THREE.MeshPhongMaterial({
      color: shieldColorHex,
      emissive: shieldColorHex,
      emissiveIntensity: 0.45,
      shininess: 55
    });
    const headMat = new THREE.MeshPhongMaterial({
      color: isAlly ? 0x3c97b8 : legendId === "seeker" ? 0x3a2f2e : 0x252c38,
      shininess: 42
    });
    const visorMat = new THREE.MeshBasicMaterial({
      color: isAlly ? 0x38e8ff : legendId === "seeker" ? 0xff7722 : accentHex
    });

    // Soft ground contact shadow blob
    const shadowBlob = new THREE.Mesh(GEO.shadowDisk, SHADOW_MAT);
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.035;
    if (isHeavy) shadowBlob.scale.setScalar(1.18);
    root.add(shadowBlob);

    // Pelvis (root hip height 0.88m)
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.88, 0);
    pelvis.add(makeBox(darkMat, torsoW * 0.78, 0.14, 0.30, 0, 0.02, 0));
    root.add(pelvis);

    // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Boot)
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * (isHeavy ? 0.18 : 0.15), 0, 0);

      const isBionic = legendId === "rush";
      const thighW = isHeavy ? 0.24 : 0.20;
      const thigh = makeBox(darkMat, thighW, 0.40, 0.22, 0, -0.20, 0);
      const kneeCap = makeBox(isHeavy ? new THREE.MeshPhongMaterial({ color: 0xffd54a, shininess: 60 }) : metalMat, thighW * 0.85, 0.11, 0.10, 0, -0.41, 0.09);
      hip.add(thigh, kneeCap);

      const knee = new THREE.Group();
      knee.position.set(0, -0.44, 0);

      if (isBionic) {
        // Rush bionic spring-blade prosthetic legs!
        const strut = makeCyl(metalMat, 0.048, 0.36, 0.055, 0, -0.18, -0.02);
        const blade = makeBox(accentMat, 0.042, 0.26, 0.12, 0, -0.32, 0.04);
        const piston = makeCyl(new THREE.MeshBasicMaterial({ color: 0x3ef068 }), 0.024, 0.20, 0.024, side * 0.06, -0.16, -0.04);
        knee.add(strut, blade, piston);
      } else {
        const shinW = isHeavy ? 0.22 : 0.175;
        const shin = makeBox(isHeavy ? bodyMat : darkMat, shinW, 0.34, 0.19, 0, -0.17, 0);
        const greave = makeBox(isHeavy ? new THREE.MeshPhongMaterial({ color: 0xffd54a, shininess: 55 }) : metalMat, shinW * 0.86, 0.22, 0.08, 0, -0.16, 0.08);
        const boot = makeBox(darkMat, shinW * 1.05, 0.11, 0.29, 0, -0.385, 0.055);
        knee.add(shin, greave, boot);
      }

      hip.add(knee);
      return { hip, knee };
    };

    const legL = buildLeg(-1);
    const legR = buildLeg(1);
    pelvis.add(legL.hip, legR.hip);

    // Articulated Spine & Upper Body
    const spine = new THREE.Group();
    spine.position.set(0, 0.06, 0);
    pelvis.add(spine);

    // Primary torso mesh (used by updateHighlight emissive tinting!)
    const torso = makeBox(bodyMat, torsoW, 0.44, 0.32, 0, 0.36, 0);
    const abs = makeBox(darkMat, torsoW * 0.72, 0.22, 0.26, 0, 0.10, 0);
    const belt = makeBox(metalMat, torsoW * 0.82, 0.065, 0.31, 0, 0.03, 0);
    const vest = makeBox(vestMat, torsoW * 0.78, 0.32, 0.355, 0, 0.37, 0.015);
    spine.add(torso, abs, belt, vest);

    // Jump-kit backpack + twin glowing thruster nozzles
    const pack = makeBox(darkMat, 0.40, 0.44, 0.19, 0, 0.35, -0.22);
    const jetMat = new THREE.MeshBasicMaterial({ color: isAlly ? 0x38e8ff : accentHex });
    const jetL = makeCyl(jetMat, 0.055, 0.14, 0.055, -0.12, 0.10, -0.22);
    const jetR = makeCyl(jetMat, 0.055, 0.14, 0.055, 0.12, 0.10, -0.22);
    spine.add(pack, jetL, jetR);

    // Articulated Head Pivot + Sculpted Helmet & Glowing Visor
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.63, 0);
    const neck = makeCyl(darkMat, 0.09, 0.10, 0.09, 0, 0.04, 0);
    const head = makeBox(headMat, 0.32, 0.32, 0.32, 0, 0.21, 0);
    const helmetCap = makeBox(bodyMat, 0.35, 0.14, 0.35, 0, 0.31, -0.01);
    const visor = makeBox(visorMat, legendId === "seeker" ? 0.32 : 0.27, legendId === "seeker" ? 0.11 : 0.085, 0.055, 0, 0.22, 0.155);
    headPivot.add(neck, head, helmetCap, visor);
    spine.add(headPivot);

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Glove)
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (torsoW * 0.5 + 0.10), 0.51, 0);

      const padScale = isHeavy ? 1.32 : 1.0;
      const padMat = isHeavy ? new THREE.MeshPhongMaterial({ color: 0xffd54a, shininess: 60 }) : darkMat;
      const pauldron = makeBox(padMat, 0.22 * padScale, 0.20 * padScale, 0.26 * padScale, side * 0.03, 0.02, 0);
      pauldron.rotation.z = side * -0.22;
      const upperArm = makeBox(bodyMat, 0.15, 0.26, 0.16, 0, -0.13, 0);
      shoulder.add(pauldron, upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);
      const forearm = makeBox(darkMat, 0.135, 0.24, 0.14, 0, -0.12, 0);
      const cuff = makeBox(accentMat, 0.145, 0.04, 0.15, 0, -0.21, 0);
      const glove = makeBox(darkMat, 0.12, 0.11, 0.13, 0, -0.28, 0.02);
      elbow.add(forearm, cuff, glove);

      shoulder.add(elbow);
      return { shoulder, elbow };
    };

    const armL = buildArm(-1);
    const armR = buildArm(1);
    spine.add(armL.shoulder, armR.shoulder);

    // Attach detailed 3rd-person weapon to right forearm
    const { gunGroup, gunFlash, gunFlashMat } = buildThirdPersonWeapon(weaponSpec, accentHex);
    gunGroup.position.set(-0.02, -0.25, 0.08);
    armR.elbow.add(gunGroup);

    // ===== 6 Distinct Legend Silhouettes & Animated Accessories =====
    let halo = null;
    let wings = null;
    let scarf = null;
    let armShield = null;

    if (legendId === "phantom") {
      // Cowl hood crest + glowing purple neck halo + trailing scarf
      const cowl = makeBox(darkMat, 0.37, 0.24, 0.36, 0, 0.25, -0.02);
      headPivot.add(cowl);
      const neckHalo = new THREE.Mesh(GEO.torus, new THREE.MeshBasicMaterial({ color: 0xb17cff }));
      neckHalo.rotation.x = Math.PI / 2;
      neckHalo.position.set(0, 0.59, 0);
      spine.add(neckHalo);
      scarf = new THREE.Group();
      scarf.position.set(0, 0.54, -0.19);
      const scarfPiece = makeBox(new THREE.MeshPhongMaterial({ color: 0x6b32c9, emissive: 0x2d0f5e, emissiveIntensity: 0.4 }), 0.26, 0.54, 0.05, 0, -0.26, -0.06);
      scarfPiece.rotation.x = 0.22;
      scarf.add(scarfPiece);
      spine.add(scarf);
    } else if (legendId === "rush") {
      // Green stim canister on pack + neon goggles
      const tank = makeCyl(new THREE.MeshBasicMaterial({ color: 0x3ef068 }), 0.06, 0.34, 0.06, 0.25, 0.40, -0.20);
      spine.add(tank);
      const goggleL = makeCyl(accentMat, 0.065, 0.05, 0.065, -0.08, 0.22, 0.165);
      goggleL.rotation.x = Math.PI / 2;
      const goggleR = makeCyl(accentMat, 0.065, 0.05, 0.065, 0.08, 0.22, 0.165);
      goggleR.rotation.x = Math.PI / 2;
      headPivot.add(goggleL, goggleR);
    } else if (legendId === "seeker") {
      // Wide hunter brim + dual orange optical lenses + ammo strap
      const brim = makeCyl(new THREE.MeshPhongMaterial({ color: 0x4b3b31, shininess: 22 }), 0.30, 0.04, 0.30, 0, 0.34, 0);
      const lensL = makeCyl(accentMat, 0.06, 0.055, 0.06, -0.085, 0.21, 0.168);
      lensL.rotation.x = Math.PI / 2;
      const lensR = makeCyl(accentMat, 0.06, 0.055, 0.06, 0.085, 0.21, 0.168);
      lensR.rotation.x = Math.PI / 2;
      headPivot.add(brim, lensL, lensR);
      const strap = makeBox(new THREE.MeshPhongMaterial({ color: 0x6b4f34 }), 0.09, 0.56, 0.37, 0.04, 0.33, 0.01);
      strap.rotation.z = 0.48;
      spine.add(strap);
    } else if (legendId === "valkyria") {
      // Articulated twin cyan VTOL jetpack wings!
      const wingMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.9 });
      const wingFrameMat = new THREE.MeshPhongMaterial({ color: 0x243447, shininess: 50 });
      const makeWing = (side) => {
        const wg = new THREE.Group();
        wg.position.set(side * 0.20, 0.46, -0.26);
        const strut = makeBox(wingFrameMat, 0.52, 0.11, 0.07, side * 0.26, 0.06, -0.04);
        const blade = makeBox(wingMat, 0.62, 0.08, 0.045, side * 0.32, 0.02, -0.06);
        const tip = makeBox(wingMat, 0.24, 0.20, 0.045, side * 0.56, -0.06, -0.08);
        wg.add(strut, blade, tip);
        wg.rotation.set(0, side * -0.35, side * -0.32);
        return wg;
      };
      const wL = makeWing(-1);
      const wR = makeWing(1);
      spine.add(wL, wR);
      wings = [wL, wR];
    } else if (legendId === "aegis") {
      // Juggernaut golden collar + translucent arm shield on left elbow!
      const collar = makeBox(new THREE.MeshPhongMaterial({ color: 0xffd54a, shininess: 65 }), 0.62, 0.10, 0.40, 0, 0.58, -0.02);
      spine.add(collar);
      armShield = makeBox(
        new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false }),
        0.58, 0.56, 0.06, 0, -0.14, 0.18
      );
      armL.elbow.add(armShield);
    } else if (legendId === "nova") {
      // Floating glowing magenta halo + white/pink medic backpack
      halo = new THREE.Mesh(GEO.haloBig, new THREE.MeshBasicMaterial({ color: 0xff4fd8 }));
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 0.50, 0);
      headPivot.add(halo);
      const medPack = makeBox(
        new THREE.MeshPhongMaterial({ color: 0xf8fafc, emissive: 0xff4fd8, emissiveIntensity: 0.25, shininess: 40 }),
        0.38, 0.34, 0.15, 0, 0.38, -0.33
      );
      const crossH = makeBox(new THREE.MeshBasicMaterial({ color: 0xff4fd8 }), 0.18, 0.055, 0.02, 0, 0.38, -0.415);
      const crossV = makeBox(new THREE.MeshBasicMaterial({ color: 0xff4fd8 }), 0.055, 0.18, 0.02, 0, 0.38, -0.415);
      spine.add(medPack, crossH, crossV);
    }

    // Curved semi-transparent Knockdown Shield Dome (hidden until downed!)
    const kdMat = new THREE.MeshBasicMaterial({
      color: shieldColorHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const kdShield = new THREE.Mesh(GEO.kdDome, kdMat);
    kdShield.rotation.y = Math.PI / 2;
    kdShield.position.set(0, 0.72, 0.36);
    kdShield.visible = false;
    root.add(kdShield);

    return {
      root,
      torso,
      head,
      vest,
      legL: legL.hip,
      legR: legR.hip,
      kdShield,
      pelvis,
      spine,
      headPivot,
      hipL: legL.hip,
      hipR: legR.hip,
      kneeL: legL.knee,
      kneeR: legR.knee,
      shoulderL: armL.shoulder,
      shoulderR: armR.shoulder,
      elbowL: armL.elbow,
      elbowR: armR.elbow,
      gunGroup,
      gunFlash,
      gunFlashMat,
      shadowBlob,
      halo,
      wings,
      scarf,
      armShield,
      isShadow: false
    };
  }

  function createShadowRig() {
    ensureSharedAssets();
    const root = new THREE.Group();
    const darkMat = new THREE.MeshPhongMaterial({
      color: 0x0b0812,
      emissive: 0x1a040c,
      emissiveIntensity: 0.45,
      shininess: 30
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a });
    const clawMat = new THREE.MeshBasicMaterial({ color: 0xff2848 });
    const ribMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });

    const shadowBlob = new THREE.Mesh(GEO.shadowDisk, SHADOW_MAT);
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.03;
    root.add(shadowBlob);

    const auraRing = new THREE.Mesh(
      GEO.ring,
      new THREE.MeshBasicMaterial({ color: 0xff1e38, side: THREE.DoubleSide, transparent: true, opacity: 0.48, depthWrite: false })
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.055;
    root.add(auraRing);

    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.88, 0);
    root.add(pelvis);

    const buildShadowLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.14, 0, 0);
      hip.add(makeBox(darkMat, 0.14, 0.42, 0.15, 0, -0.21, 0));
      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);
      knee.add(makeBox(darkMat, 0.11, 0.44, 0.12, 0, -0.22, -0.02));
      hip.add(knee);
      return { hip, knee };
    };
    const legL = buildShadowLeg(-1);
    const legR = buildShadowLeg(1);
    pelvis.add(legL.hip, legR.hip);

    const spine = new THREE.Group();
    spine.position.set(0, 0.05, 0);
    pelvis.add(spine);

    const torso = makeBox(darkMat, 0.44, 0.68, 0.24, 0, 0.34, 0);
    spine.add(torso);
    for (let i = 0; i < 3; i++) {
      spine.add(makeBox(ribMat, 0.30, 0.035, 0.27, 0, 0.24 + i * 0.12, 0));
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.68, 0.04);
    const head = makeBox(darkMat, 0.30, 0.34, 0.30, 0, 0.18, 0);
    const eyeL = makeBox(eyeMat, 0.085, 0.042, 0.045, -0.075, 0.20, 0.155);
    const eyeR = makeBox(eyeMat, 0.085, 0.042, 0.045, 0.075, 0.20, 0.155);
    const hornL = new THREE.Mesh(GEO.cone4, darkMat);
    hornL.scale.set(0.05, 0.24, 0.05);
    hornL.position.set(-0.12, 0.42, -0.04);
    hornL.rotation.z = 0.28;
    const hornR = hornL.clone();
    hornR.position.x = 0.12;
    hornR.rotation.z = -0.28;
    headPivot.add(head, eyeL, eyeR, hornL, hornR);
    spine.add(headPivot);

    const buildShadowArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.29, 0.54, 0);
      shoulder.add(makeBox(darkMat, 0.12, 0.36, 0.12, 0, -0.18, 0));
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.35, 0);
      elbow.add(makeBox(darkMat, 0.10, 0.34, 0.10, 0, -0.17, 0));
      // Triple glowing crimson energy claws!
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(GEO.cone4, clawMat);
        claw.scale.set(0.025, 0.34, 0.025);
        claw.rotation.x = Math.PI;
        claw.position.set(c * 0.045, -0.44, 0.03);
        elbow.add(claw);
      }
      shoulder.add(elbow);
      return { shoulder, elbow };
    };
    const armL = buildShadowArm(-1);
    const armR = buildShadowArm(1);
    spine.add(armL.shoulder, armR.shoulder);

    return {
      root,
      torso,
      head,
      vest: null,
      legL: legL.hip,
      legR: legR.hip,
      kdShield: null,
      pelvis,
      spine,
      headPivot,
      hipL: legL.hip,
      hipR: legR.hip,
      kneeL: legL.knee,
      kneeR: legR.knee,
      shoulderL: armL.shoulder,
      shoulderR: armR.shoulder,
      elbowL: armL.elbow,
      elbowR: armR.elbow,
      auraRing,
      shadowBlob,
      isShadow: true
    };
  }

  // ===== Articulated 3D Zombie Archetypes (walker / runner / brute / boss) =====
  function createZombieRig(variant = "walker") {
    ensureSharedAssets();
    const root = new THREE.Group();
    const isBoss = variant === "boss";
    const isBrute = variant === "brute";
    const isRunner = variant === "runner";
    const scale = isBoss ? 2.45 : isBrute ? 1.45 : isRunner ? 0.96 : 1.0;

    const skinHex = isBoss ? 0x2d3b32 : isBrute ? 0x3e5638 : isRunner ? 0x7a484c : 0x5c7a4e;
    const armorHex = isBoss ? 0x2b1f3a : isBrute ? 0x283229 : 0x262b24;
    const eyeHex = isBoss ? 0xff1e42 : isBrute ? 0x3ef068 : isRunner ? 0xff6a1a : 0xb8ff3b;
    const accentHex = isBoss ? 0x3ef068 : isBrute ? 0x3ef068 : eyeHex;

    const skinMat = new THREE.MeshPhongMaterial({ color: skinHex, shininess: 22 });
    const armorMat = new THREE.MeshPhongMaterial({ color: armorHex, shininess: 32, specular: 0x353b45 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeHex });
    const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });
    const bossCoreMat = new THREE.MeshBasicMaterial({ color: isBoss ? 0xff1e56 : accentHex });

    const shadowBlob = new THREE.Mesh(GEO.shadowDisk, SHADOW_MAT);
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.y = 0.035;
    shadowBlob.scale.setScalar(isBoss ? 2.4 : isBrute ? 1.45 : 1.0);
    root.add(shadowBlob);

    let auraRing = null;
    if (isBoss || isBrute) {
      auraRing = new THREE.Mesh(
        GEO.ring,
        new THREE.MeshBasicMaterial({
          color: isBoss ? 0xff1e56 : 0x3ef068,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: isBoss ? 0.62 : 0.35,
          depthWrite: false
        })
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.055;
      auraRing.scale.setScalar(isBoss ? 2.8 : 1.5);
      root.add(auraRing);
    }

    const rig = new THREE.Group();
    rig.scale.setScalar(scale);
    root.add(rig);

    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.88, 0);
    pelvis.add(makeBox(armorMat, isBrute || isBoss ? 0.56 : 0.44, 0.14, 0.28, 0, 0.02, 0));
    rig.add(pelvis);

    const buildZLeg = (side) => {
      const w = isBrute || isBoss ? 0.23 : 0.17;
      const hip = new THREE.Group();
      hip.position.set(side * (isBrute || isBoss ? 0.18 : 0.14), 0, 0);
      hip.add(makeBox(armorMat, w, 0.42, w, 0, -0.21, 0));
      const knee = new THREE.Group();
      knee.position.set(0, -0.42, 0);
      knee.add(makeBox(skinMat, w * 0.86, 0.38, w * 0.88, 0, -0.19, 0));
      knee.add(makeBox(armorMat, w * 1.05, 0.11, 0.26, 0, -0.39, 0.05));
      hip.add(knee);
      return { hip, knee };
    };
    const legL = buildZLeg(-1);
    const legR = buildZLeg(1);
    pelvis.add(legL.hip, legR.hip);

    const spine = new THREE.Group();
    spine.position.set(0, 0.06, 0);
    pelvis.add(spine);

    const torsoW = isBoss ? 0.72 : isBrute ? 0.66 : isRunner ? 0.44 : 0.50;
    const torso = makeBox(skinMat, torsoW, 0.56, 0.32, 0, 0.32, 0);
    spine.add(torso);
    spine.add(makeBox(armorMat, torsoW * 0.88, 0.24, 0.34, 0, 0.16, 0));

    // Toxic glowing crystals / chest core for Brute & Boss
    if (isBrute || isBoss) {
      spine.add(makeBox(glowMat, torsoW * 0.52, 0.22, 0.36, 0, 0.40, 0.02));
      for (let i = -1; i <= 1; i++) {
        const cryst = new THREE.Mesh(GEO.cone4, isBoss ? bossCoreMat : glowMat);
        cryst.scale.set(0.08, isBoss ? 0.34 : 0.24, 0.08);
        cryst.position.set(i * 0.18, 0.50, -0.22);
        cryst.rotation.x = -0.55;
        spine.add(cryst);
      }
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.64, 0.04);
    const head = makeBox(skinMat, 0.32, 0.32, 0.32, 0, 0.18, 0);
    const jaw = makeBox(armorMat, 0.28, 0.10, 0.30, 0, 0.06, 0.02);
    const eyeL = makeBox(eyeMat, 0.075, 0.045, 0.045, -0.075, 0.21, 0.155);
    const eyeR = makeBox(eyeMat, 0.075, 0.045, 0.045, 0.075, 0.21, 0.155);
    headPivot.add(head, jaw, eyeL, eyeR);

    if (isBoss) {
      // Towering Necron Overlord horns & crown crest
      const hornL = new THREE.Mesh(GEO.cone4, bossCoreMat);
      hornL.scale.set(0.075, 0.38, 0.075);
      hornL.position.set(-0.15, 0.42, -0.03);
      hornL.rotation.z = 0.32;
      const hornR = hornL.clone();
      hornR.position.x = 0.15;
      hornR.rotation.z = -0.32;
      const crown = makeBox(bossCoreMat, 0.36, 0.08, 0.34, 0, 0.36, 0);
      headPivot.add(hornL, hornR, crown);
    }
    spine.add(headPivot);

    const buildZArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (torsoW * 0.5 + 0.11), 0.50, 0);
      if (isBoss || isBrute) {
        const pad = makeBox(isBoss ? armorMat : skinMat, 0.28, 0.26, 0.30, side * 0.04, 0.04, 0);
        shoulder.add(pad);
        if (isBoss) {
          const spike = new THREE.Mesh(GEO.cone4, bossCoreMat);
          spike.scale.set(0.07, 0.28, 0.07);
          spike.position.set(side * 0.09, 0.24, 0);
          spike.rotation.z = side * -0.35;
          shoulder.add(spike);
        }
      }
      const armW = isBoss ? 0.20 : isBrute ? 0.18 : 0.13;
      shoulder.add(makeBox(skinMat, armW, 0.30, armW, 0, -0.15, 0));
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.29, 0);
      elbow.add(makeBox(skinMat, armW * 0.9, 0.28, armW * 0.9, 0, -0.14, 0));
      const fist = makeBox(isBoss ? bossCoreMat : armorMat, armW * 1.15, armW * 1.05, armW * 1.25, 0, -0.30, 0.02);
      elbow.add(fist);
      shoulder.add(elbow);
      return { shoulder, elbow };
    };
    const armL = buildZArm(-1);
    const armR = buildZArm(1);
    spine.add(armL.shoulder, armR.shoulder);

    return {
      root,
      torso,
      head,
      vest: null,
      legL: legL.hip,
      legR: legR.hip,
      kdShield: null,
      pelvis,
      spine,
      headPivot,
      hipL: legL.hip,
      hipR: legR.hip,
      kneeL: legL.knee,
      kneeR: legR.knee,
      shoulderL: armL.shoulder,
      shoulderR: armR.shoulder,
      elbowL: armL.elbow,
      elbowR: armR.elbow,
      auraRing,
      shadowBlob,
      isShadow: false,
      isZombie: true,
      zombieVariant: variant
    };
  }

  function animateBot(bot, dt, time, isMoving, moveSpeed = 6.4) {
    const p = bot.parts;
    if (!p || !p.pelvis) return;

    bot.fireAnim = Math.max(0, (bot.fireAnim || 0) - dt * 6.5);
    bot.flinchTimer = Math.max(0, (bot.flinchTimer || 0) - dt);
    bot.slashAnim = Math.max(0, (bot.slashAnim || 0) - dt * 4.5);
    if (bot.animPhase === undefined) bot.animPhase = Math.random() * Math.PI * 2;

    const phaseRate = isMoving
      ? (p.isShadow ? 14.5 : p.isZombie ? (p.zombieVariant === "runner" ? 13.5 : p.zombieVariant === "boss" ? 5.8 : p.zombieVariant === "brute" ? 5.2 : 7.8) : Math.max(7.5, moveSpeed * 1.45))
      : 2.1;
    bot.animPhase += dt * phaseRate;
    const ph = bot.animPhase;
    const flinch = bot.flinchTimer > 0 ? Math.sin((bot.flinchTimer / 0.18) * Math.PI) : 0;

    // 0) Zombie shambling / sprinting / Boss stomp animation
    if (p.isZombie) {
      const s = isMoving ? Math.sin(ph) : Math.sin(ph) * 0.12;
      const isHeavy = p.zombieVariant === "boss" || p.zombieVariant === "brute";
      p.pelvis.position.y = 0.88 + (isMoving ? Math.abs(Math.cos(ph)) * (isHeavy ? 0.05 : 0.08) : Math.sin(ph) * 0.02);
      p.hipL.rotation.x = s * (isHeavy ? 0.44 : 0.62);
      p.hipR.rotation.x = -s * (isHeavy ? 0.44 : 0.62);
      p.kneeL.rotation.x = Math.max(0.06, -s * 0.65 + 0.18);
      p.kneeR.rotation.x = Math.max(0.06, s * 0.65 + 0.18);

      p.spine.rotation.x = (p.zombieVariant === "runner" ? 0.34 : 0.22) - flinch * 0.3;
      p.spine.rotation.z = Math.sin(ph) * (isHeavy ? 0.05 : 0.09);
      p.spine.rotation.y = s * 0.12;
      p.headPivot.rotation.x = -0.18 - flinch * 0.22;
      p.headPivot.rotation.z = Math.sin(time * 2.8 + bot.pos.x) * 0.14;

      if (bot.slashAnim > 0) {
        const sw = Math.sin(bot.slashAnim * Math.PI);
        p.shoulderR.rotation.x = -1.75 + sw * 1.45;
        p.shoulderL.rotation.x = -1.65 + sw * 1.35;
        p.elbowR.rotation.x = -0.25;
        p.elbowL.rotation.x = -0.25;
      } else {
        // Outstretched lurching zombie arms!
        p.shoulderL.rotation.x = -1.32 + s * 0.18;
        p.shoulderR.rotation.x = -1.24 - s * 0.18;
        p.elbowL.rotation.x = -0.28;
        p.elbowR.rotation.x = -0.28;
      }
      if (p.auraRing) {
        const base = p.zombieVariant === "boss" ? 2.8 : 1.5;
        const pulse = base * (1.0 + Math.sin(time * 4.5 + ph) * 0.09);
        p.auraRing.scale.set(pulse, pulse, 1);
      }
      return;
    }

    // 1) Shadow Ghost predatory animation
    if (p.isShadow) {
      const s = isMoving ? Math.sin(ph) : Math.sin(ph) * 0.15;
      p.pelvis.position.y = 0.88 + (isMoving ? Math.abs(Math.cos(ph)) * 0.08 : Math.sin(ph) * 0.03);
      p.hipL.rotation.x = s * 0.65;
      p.hipR.rotation.x = -s * 0.65;
      p.kneeL.rotation.x = Math.max(0.08, -s * 0.72 + 0.25);
      p.kneeR.rotation.x = Math.max(0.08, s * 0.72 + 0.25);

      p.spine.rotation.x = 0.34 - flinch * 0.32;
      p.spine.rotation.y = s * 0.14;
      p.headPivot.rotation.x = -0.22 - flinch * 0.2;
      p.headPivot.rotation.z = Math.sin(time * 4.2 + bot.pos.x) * 0.18;

      if (bot.slashAnim > 0) {
        const sw = Math.sin(bot.slashAnim * Math.PI);
        p.shoulderR.rotation.x = -1.65 + sw * 1.4;
        p.shoulderL.rotation.x = -1.45 + sw * 1.1;
        p.elbowR.rotation.x = -0.3;
        p.elbowL.rotation.x = -0.3;
      } else {
        p.shoulderL.rotation.x = -1.12 + s * 0.25;
        p.shoulderR.rotation.x = -1.12 - s * 0.25;
        p.elbowL.rotation.x = -0.45;
        p.elbowR.rotation.x = -0.45;
      }

      if (p.auraRing) {
        const pulse = 1.0 + Math.sin(time * 6 + ph) * 0.12;
        p.auraRing.scale.set(pulse, pulse, 1);
      }
      return;
    }

    // 2) Downed crawling/kneeling pose (real skeleton pose instead of squishing root!)
    if (bot.downed) {
      p.pelvis.position.y = 0.42;
      p.spine.rotation.x = 0.62;
      p.spine.rotation.y = 0;
      p.headPivot.rotation.x = -0.48;
      p.headPivot.rotation.y = Math.sin(time * 1.5) * 0.15;
      p.hipL.rotation.x = -1.05;
      p.kneeL.rotation.x = 1.65;
      p.hipR.rotation.x = -0.82;
      p.kneeR.rotation.x = 1.55;
      p.shoulderL.rotation.x = -1.25;
      p.elbowL.rotation.x = -0.35;
      p.shoulderR.rotation.x = -0.55;
      p.elbowR.rotation.x = -0.6;
      if (p.gunFlashMat) p.gunFlashMat.opacity = 0;
      return;
    }

    // 3) Evo Shield chest emissive reflects live shield status
    if (p.vest && p.vest.material) {
      p.vest.material.emissiveIntensity = bot.shield > 0 ? 0.48 : 0.04;
    }

    // 4) Standing / Running Legend Skeleton Animation
    const stride = isMoving ? Math.sin(ph) : 0;
    const bounce = isMoving ? Math.abs(Math.cos(ph)) * 0.075 : Math.sin(ph) * 0.018;
    p.pelvis.position.y = 0.88 + bounce;

    if (isMoving) {
      p.hipL.rotation.x = stride * 0.68;
      p.hipR.rotation.x = -stride * 0.68;
      p.kneeL.rotation.x = Math.max(0.06, -stride * 0.88 + 0.18);
      p.kneeR.rotation.x = Math.max(0.06, stride * 0.88 + 0.18);
      p.spine.rotation.x = 0.15 - flinch * 0.28;
      p.spine.rotation.y = -stride * 0.12;
    } else {
      p.hipL.rotation.x += (0 - p.hipL.rotation.x) * Math.min(1, dt * 10);
      p.hipR.rotation.x += (0 - p.hipR.rotation.x) * Math.min(1, dt * 10);
      p.kneeL.rotation.x += (0.06 - p.kneeL.rotation.x) * Math.min(1, dt * 10);
      p.kneeR.rotation.x += (0.06 - p.kneeR.rotation.x) * Math.min(1, dt * 10);
      p.spine.rotation.x = 0.04 - flinch * 0.28 + Math.sin(ph) * 0.02;
      p.spine.rotation.y = 0;
    }

    // Gentle head scan + flinch snap
    p.headPivot.rotation.x = -flinch * 0.25;
    p.headPivot.rotation.y = isMoving ? stride * 0.06 : Math.sin(ph * 0.7) * 0.14;

    // Two-handed aiming / healing / firing kick / walking arm swing
    if (bot.healTimer > 0) {
      p.shoulderR.rotation.x = -0.35;
      p.elbowR.rotation.x = -0.45;
      p.shoulderL.rotation.x = -1.05;
      p.shoulderL.rotation.y = 0.35;
      p.elbowL.rotation.x = -0.95;
    } else if (isMoving && bot.fireAnim <= 0.1) {
      p.shoulderR.rotation.x = -1.18 - stride * 0.22;
      p.shoulderR.rotation.y = -0.05;
      p.elbowR.rotation.x = -0.28;

      p.shoulderL.rotation.x = -1.12 + stride * 0.22;
      p.shoulderL.rotation.y = 0.36;
      p.elbowL.rotation.x = -0.46;
    } else {
      const kick = bot.fireAnim * 0.24;
      p.shoulderR.rotation.x = -1.35 - kick + (isMoving ? stride * 0.05 : 0);
      p.shoulderR.rotation.y = -0.05;
      p.elbowR.rotation.x = -0.18 + kick * 0.35;

      p.shoulderL.rotation.x = -1.28 - kick * 0.4;
      p.shoulderL.rotation.y = 0.42;
      p.elbowL.rotation.x = -0.42;
    }

    // Brief 3rd-person muzzle flash cone when firing
    if (p.gunFlash && p.gunFlashMat) {
      if (bot.fireAnim > 0.55) {
        p.gunFlashMat.opacity = Math.min(0.95, (bot.fireAnim - 0.45) * 1.8);
        p.gunFlash.rotation.z = Math.random() * Math.PI * 2;
      } else {
        p.gunFlashMat.opacity = 0;
      }
    }

    // Legend-specific animated accessories
    if (p.halo) {
      p.halo.position.y = 0.50 + Math.sin(time * 3.8 + bot.pos.x) * 0.035;
      p.halo.rotation.z += dt * 1.4;
    }
    if (p.scarf) {
      p.scarf.rotation.x = (isMoving ? 0.38 : 0.08) + Math.sin(time * 6.5 + ph) * 0.14;
    }
    if (p.wings && p.wings.length === 2) {
      const flare = (isMoving ? 0.16 : 0.0) + Math.sin(time * 4.5 + ph) * 0.04;
      p.wings[0].rotation.y = 0.35 + flare;
      p.wings[1].rotation.y = -0.35 - flare;
    }
  }

  window.Aapex.CharacterFactory = {
    createLegendRig,
    createShadowRig,
    createZombieRig,
    animateBot,
    disposeRig
  };
})();
