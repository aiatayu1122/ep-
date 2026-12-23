window.Aapex = window.Aapex || {};

(function () {
  const { Config } = window.Aapex;

  class GameMap {
    constructor(scene) {
      this.scene = scene;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.colliders = []; // { minX, maxX, minY, maxY, minZ, maxZ, mesh }
      this.supplyBins = [];
      this.lootItems = [];
      this.deathBoxes = [];
      this.ziplines = [];
      this.jumpPads = [];
      this.jumpTowers = [];
      this.respawnBeacons = [];
      this.portals = [];
      this.footprints = [];
      this.pois = [];
      this.buildingRects = [];
      this.roadRects = [];
      this.builds = [];
      this.smokes = [];
      this.domeShields = [];
      this.healDrones = [];
      this.matCache = new Map();
      this.basicMatCache = new Map();
      this.spriteMatCache = new Map();
      this.geoCache = new Map();
      this.staticBatches = new Map();
      this.animatedLandmarks = [];
      this.spikeSites = [];
      this.spikeObj = null;
      this.batchingActive = false;
      this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
      this.lightPoolGeo = new THREE.CircleGeometry(3.4, 12);
      this.lightPoolGeo.rotateX(-Math.PI / 2);
      this.colliderGrid = new Map();
      this.gridCellSize = 24;
      this._queryStamp = 1;
      this.mode = "br";
      this.horrorActive = false;
      this.ringSpeedMult = 1.0;
      this.spikeSites = [];
      this.spikeObj = null;

      // Ring state
      this.ring = {
        active: true,
        phaseIdx: 0,
        state: "waiting", // waiting | shrinking
        timer: 45,
        cx: 0,
        cz: 0,
        radius: 235,
        startCx: 0,
        startCz: 0,
        startRadius: 235,
        nextCx: 18,
        nextCz: -15,
        nextRadius: 145,
        dps: 3,
        mesh: null
      };
    }

    clear() {
      while (this.group.children.length > 0) {
        const obj = this.group.children[0];
        this.group.remove(obj);
      }
      this.colliders = [];
      this.supplyBins = [];
      this.lootItems = [];
      this.deathBoxes = [];
      this.ziplines = [];
      this.jumpPads = [];
      this.jumpTowers = [];
      this.respawnBeacons = [];
      this.portals = [];
      this.footprints = [];
      this.pois = [];
      this.buildingRects = [];
      this.roadRects = [];
      this.builds = [];
      this.smokes = [];
      this.domeShields = [];
      this.healDrones = [];
      this.staticBatches = new Map();
      this.animatedLandmarks = [];
      this.spikeSites = [];
      this.spikeObj = null;
      this.batchingActive = false;
      this.colliderGrid = new Map();
      this._queryStamp = 1;
    }

    registerCollider(col) {
      this.colliders.push(col);
      this.indexCollider(col);
    }

    indexCollider(col) {
      const cs = this.gridCellSize;
      const gx0 = Math.floor(col.minX / cs);
      const gx1 = Math.floor(col.maxX / cs);
      const gz0 = Math.floor(col.minZ / cs);
      const gz1 = Math.floor(col.maxZ / cs);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx + 1000) * 2000 + (gz + 1000);
          let bucket = this.colliderGrid.get(key);
          if (!bucket) {
            bucket = [];
            this.colliderGrid.set(key, bucket);
          }
          bucket.push(col);
        }
      }
    }

    unindexCollider(col) {
      const cs = this.gridCellSize;
      const gx0 = Math.floor(col.minX / cs);
      const gx1 = Math.floor(col.maxX / cs);
      const gz0 = Math.floor(col.minZ / cs);
      const gz1 = Math.floor(col.maxZ / cs);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx + 1000) * 2000 + (gz + 1000);
          const bucket = this.colliderGrid.get(key);
          if (!bucket) continue;
          const idx = bucket.indexOf(col);
          if (idx >= 0) bucket.splice(idx, 1);
        }
      }
    }

    getNearbyColliders(minX, maxX, minZ, maxZ) {
      const cs = this.gridCellSize;
      const gx0 = Math.floor(minX / cs);
      const gx1 = Math.floor(maxX / cs);
      const gz0 = Math.floor(minZ / cs);
      const gz1 = Math.floor(maxZ / cs);
      const stamp = ++this._queryStamp;
      const out = [];
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = (gx + 1000) * 2000 + (gz + 1000);
          const bucket = this.colliderGrid.get(key);
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const c = bucket[i];
            if (c._qs !== stamp) {
              c._qs = stamp;
              out.push(c);
            }
          }
        }
      }
      return out;
    }

    finalizeStaticBatches() {
      this.batchingActive = false;
      const dummy = new THREE.Object3D();
      for (const [mat, list] of this.staticBatches.entries()) {
        if (!list || list.length === 0) continue;
        const inst = new THREE.InstancedMesh(this.unitBoxGeo, mat, list.length);
        inst.castShadow = false;
        inst.receiveShadow = false;
        inst.frustumCulled = false; // CRITICAL: prevent disappearing walls/houses!
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          dummy.position.set(it.cx, it.cy, it.cz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(it.w, it.h, it.d);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.updateMatrix();
        inst.matrixAutoUpdate = false;
        this.group.add(inst);
      }
      this.staticBatches.clear();
    }

    getTerrainHeight(x, z) {
      if (this.mode === "range") {
        // Firing range: elevated spawn hill on south (z > 25) sloping down to flat city arena!
        if (z > 18) {
          return Math.min(11, (z - 18) * 0.32);
        }
        return 0;
      }
      if (this.mode === "spike" || this.mode === "zombie_wave" || this.mode === "zombie_boss") {
        return 0; // Crisp flat tactical Arena
      }
      // Battle Royale Full City: dead-flat urban grid inside ±192m so all roads, houses & vehicles sit flush!
      const edge = Math.max(Math.abs(x), Math.abs(z));
      if (edge <= 192) return 0;
      return Math.min(26, (edge - 192) * 0.35);
    }

    build(mode = "br", horrorActive = false, rules = null) {
      this.clear();
      this.mode = mode;
      this.horrorActive = !!horrorActive || mode === "horror";
      this.ringSpeedMult = (rules && rules.ringSpeed) || 1.0;

      this.batchingActive = true;
      if (mode === "range") {
        this.buildFiringRange();
      } else if (mode === "spike") {
        this.buildSpikeMap();
      } else if (mode === "zombie_wave" || mode === "zombie_boss") {
        this.buildZombieArenaMap(mode);
      } else {
        this.buildBattleRoyaleMap();
      }
      this.finalizeStaticBatches();
      this.buildSkyAndRocks();
      this.buildRingMesh();
    }

    buildSkyAndRocks() {
      // InstancedMesh Megacity skyline ring (collapses ~60 draw calls down to <=7!)
      const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
      const winTex = texSet ? texSet.cityWindow : null;
      const towerPalette = [0x3b4859, 0x2d3748, 0x4b5563, 0x334155, 0x525d6d];
      const beaconMat = this.getSharedBasicMaterial(0xff3b2f);
      const glowCyan = this.getSharedBasicMaterial(0x38e8ff);
      const skyCount = this.mode === "range" ? 18 : 30;
      const ringDist = this.mode === "range" ? 132 : Config.MAP_HALF + 16;

      const paletteBuckets = new Map();
      const roofCyan = [];
      const roofRed = [];
      for (let i = 0; i < skyCount; i++) {
        const ang = (i / skyCount) * Math.PI * 2;
        const dist = ringDist + (i % 3) * 18;
        const bw = 20 + (i % 4) * 7;
        const bd = 18 + (i % 3) * 6;
        const bh = 46 + (i % 5) * 20;
        const bx = Math.cos(ang) * dist;
        const bz = Math.sin(ang) * dist;
        const ry = -ang + Math.PI / 2;
        const pal = towerPalette[i % towerPalette.length];
        if (!paletteBuckets.has(pal)) paletteBuckets.set(pal, []);
        paletteBuckets.get(pal).push({ x: bx, y: bh / 2 - 2, z: bz, ry, sx: bw, sy: bh, sz: bd });
        const roofItem = { x: bx, y: bh - 2.2, z: bz, ry, sx: bw + 0.5, sy: 0.9, sz: bd + 0.5 };
        if (i % 3 === 0) roofCyan.push(roofItem);
        else roofRed.push(roofItem);
      }

      const dummy = new THREE.Object3D();
      const addInst = (mat, items) => {
        if (!items || items.length === 0) return;
        const inst = new THREE.InstancedMesh(this.unitBoxGeo, mat, items.length);
        inst.frustumCulled = false;
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.ry, 0);
          dummy.scale.set(it.sx, it.sy, it.sz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.group.add(inst);
      };

      for (const [pal, items] of paletteBuckets.entries()) {
        addInst(this.getSharedBoxMaterial(pal, winTex, 0.55, 0.35), items);
      }
      addInst(glowCyan, roofCyan);
      addInst(beaconMat, roofRed);

      // Tall distant Repulsor / World's Edge skyline spires
      const towerMat = new THREE.MeshPhongMaterial({ color: 0x454e5a, shininess: 28, specular: 0x566478 });
      const towerCoords = this.mode === "range"
        ? [[85, -92], [-95, -78]]
        : [[195, -195], [-195, -195], [195, 195]];
      towerCoords.forEach(([tx, tz]) => {
        const tg = new THREE.Group();
        tg.position.set(tx, 0, tz);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 4.8, 138, 4), towerMat);
        mast.position.y = 68;
        const ringLight = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.6, 6, 16), beaconMat);
        ringLight.rotation.x = Math.PI / 2;
        ringLight.position.y = 132;
        tg.add(mast, ringLight);
        this.group.add(tg);
      });
    }

    buildTerrainMesh(halfSize, segments) {
      const size = halfSize * 2;
      const geo = new THREE.PlaneGeometry(size, size, segments, segments);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const colors = [];
      const isCity = this.mode === "br" || this.mode === "horror";
      const cSidewalk = new THREE.Color(0x8a929e);
      const cPlaza = new THREE.Color(0x9ca4b0);
      const cOuter = new THREE.Color(0x636b78);
      const cSand = new THREE.Color(0xab8256);
      const cGrass = new THREE.Color(0x5d7a4a);
      const cRock = new THREE.Color(0x74695f);

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const vy = this.getTerrainHeight(vx, vz);
        pos.setY(i, vy);

        let col;
        if (isCity) {
          col = vy > 1.0 ? cOuter.clone() : Math.hypot(vx, vz) < 42 ? cPlaza.clone() : cSidewalk.clone();
        } else {
          col = cSand.clone();
          if (vy < 3.0) col.lerp(cGrass, 0.52);
          else if (vy > 7.5) col.lerp(cRock, 0.72);
          else col.lerp(cGrass, 0.2);
        }
        colors.push(col.r, col.g, col.b);
      }

      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
      const tex = texSet ? (isCity ? texSet.cityAsphalt : texSet.terrainDetail) : null;
      const mat = new THREE.MeshPhongMaterial({
        vertexColors: true,
        map: tex,
        bumpMap: texSet ? texSet.floorBump : null,
        bumpScale: 0.05,
        shininess: 18,
        specular: 0x2d3644
      });
      const terrain = new THREE.Mesh(geo, mat);
      terrain.receiveShadow = false;
      this.group.add(terrain);
    }

    getSharedBoxGeo(w, h, d) {
      const key = `${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}`;
      if (!this.geoCache.has(key)) {
        this.geoCache.set(key, new THREE.BoxGeometry(w, h, d));
      }
      return this.geoCache.get(key);
    }

    getSharedBoxMaterial(color, mapTex, roughness, metalness) {
      const texKey = mapTex ? mapTex.uuid : "none";
      const key = `${color}|${texKey}|${roughness}|${metalness}`;
      if (!this.matCache.has(key)) {
        const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
        let bumpMap = null;
        let bumpScale = 0.07;
        if (texSet && mapTex) {
          if (mapTex === texSet.wallPanel) { bumpMap = texSet.wallBump; bumpScale = 0.09; }
          else if (mapTex === texSet.concreteFloor) { bumpMap = texSet.floorBump; bumpScale = 0.06; }
          else if (mapTex === texSet.cratePanel) { bumpMap = texSet.crateBump; bumpScale = 0.10; }
        }
        this.matCache.set(
          key,
          new THREE.MeshPhongMaterial({
            color,
            map: mapTex,
            bumpMap,
            bumpScale,
            shininess: 32,
            specular: 0x4b586b
          })
        );
      }
      return this.matCache.get(key);
    }

    getSharedBasicMaterial(colorHex) {
      if (!this.basicMatCache.has(colorHex)) {
        this.basicMatCache.set(colorHex, new THREE.MeshBasicMaterial({ color: colorHex }));
      }
      return this.basicMatCache.get(colorHex);
    }

    // Batched glowing neon strip / screen / trim (collapses into InstancedMesh draw calls!)
    addGlowBox(cx, bottomY, cz, w, h, d, colorHex, opts = {}) {
      const mat = this.getSharedBasicMaterial(colorHex);
      let mesh = null;
      if (this.batchingActive) {
        let list = this.staticBatches.get(mat);
        if (!list) {
          list = [];
          this.staticBatches.set(mat, list);
        }
        list.push({ cx, cy: bottomY + h / 2, cz, w, h, d });
      } else {
        mesh = new THREE.Mesh(this.getSharedBoxGeo(w, h, d), mat);
        mesh.position.set(cx, bottomY + h / 2, cz);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        this.group.add(mesh);
      }
      if (opts.collide) {
        this.registerCollider({
          minX: cx - w / 2,
          maxX: cx + w / 2,
          minY: bottomY,
          maxY: bottomY + h,
          minZ: cz - d / 2,
          maxZ: cz + d / 2,
          isClimbable: opts.climbable !== false,
          mesh
        });
      }
      return mesh;
    }

    // Zero-cost cached additive bloom halo sprite (no PointLight, no post-process pass!)
    addBloomHalo(x, y, z, scale, colorHex, opacity = 0.42) {
      const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
      if (!texSet || !texSet.bloomHalo) return null;
      const key = `${colorHex}|${opacity.toFixed(2)}`;
      let mat = this.spriteMatCache.get(key);
      if (!mat) {
        mat = new THREE.SpriteMaterial({
          map: texSet.bloomHalo,
          color: colorHex,
          transparent: true,
          opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        this.spriteMatCache.set(key, mat);
      }
      const sp = new THREE.Sprite(mat);
      sp.position.set(x, y, z);
      sp.scale.set(scale, scale, 1);
      sp.matrixAutoUpdate = false;
      sp.updateMatrix();
      this.group.add(sp);
      return sp;
    }

    addNeonSign(cx, cy, cz, w, h, rotY, signIdx = 0, glowColor = 0x38e8ff) {
      const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
      if (!texSet || !texSet.neonSigns || texSet.neonSigns.length === 0) return null;
      const tex = texSet.neonSigns[signIdx % texSet.neonSigns.length];
      const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      sign.position.set(cx, cy, cz);
      sign.rotation.y = rotY;
      sign.matrixAutoUpdate = false;
      sign.updateMatrix();
      this.group.add(sign);
      if (glowColor != null) {
        this.addBloomHalo(cx, cy, cz, Math.max(w, h) * 1.15, glowColor, 0.24);
      }
      return sign;
    }

    // Cyber street gantry archway spanning boulevards / lanes
    addNeonArch(cx, cz, baseY, span = 14, height = 7.4, axis = "X", signIdx = 1, accentHex = 0x38e8ff) {
      const half = span / 2;
      if (axis === "X") {
        this.addBox(cx - half, baseY - 0.2, cz, 0.9, height + 0.2, 0.9, 0x2a313e, { textured: false });
        this.addBox(cx + half, baseY - 0.2, cz, 0.9, height + 0.2, 0.9, 0x2a313e, { textured: false });
        this.addBox(cx, baseY + height - 0.5, cz, span + 1.0, 0.9, 1.1, 0x1e2530, { textured: false });
        this.addGlowBox(cx, baseY + height - 0.65, cz, span + 0.6, 0.16, 1.25, accentHex);
        this.addGlowBox(cx - half, baseY + 0.4, cz, 0.18, height - 1.2, 1.0, accentHex);
        this.addGlowBox(cx + half, baseY + 0.4, cz, 0.18, height - 1.2, 1.0, accentHex);
        this.addNeonSign(cx, baseY + height + 0.95, cz, Math.min(8.6, span * 0.62), 2.9, 0, signIdx, accentHex);
        this.addBloomHalo(cx - half, baseY + height - 0.2, cz, 4.2, accentHex, 0.34);
        this.addBloomHalo(cx + half, baseY + height - 0.2, cz, 4.2, accentHex, 0.34);
      } else {
        this.addBox(cx, baseY - 0.2, cz - half, 0.9, height + 0.2, 0.9, 0x2a313e, { textured: false });
        this.addBox(cx, baseY - 0.2, cz + half, 0.9, height + 0.2, 0.9, 0x2a313e, { textured: false });
        this.addBox(cx, baseY + height - 0.5, cz, 1.1, 0.9, span + 1.0, 0x1e2530, { textured: false });
        this.addGlowBox(cx, baseY + height - 0.65, cz, 1.25, 0.16, span + 0.6, accentHex);
        this.addGlowBox(cx, baseY + 0.4, cz - half, 1.0, height - 1.2, 0.18, accentHex);
        this.addGlowBox(cx, baseY + 0.4, cz + half, 1.0, height - 1.2, 0.18, accentHex);
        this.addNeonSign(cx, baseY + height + 0.95, cz, Math.min(8.6, span * 0.62), 2.9, Math.PI / 2, signIdx, accentHex);
        this.addBloomHalo(cx, baseY + height - 0.2, cz - half, 4.2, accentHex, 0.34);
        this.addBloomHalo(cx, baseY + height - 0.2, cz + half, 4.2, accentHex, 0.34);
      }
    }

    addBox(cx, bottomY, cz, w, h, d, color, opts = {}) {
      const texSet = window.Aapex.Textures ? window.Aapex.Textures.get() : null;
      let mapTex = null;
      if (texSet && opts.textured !== false) {
        if (opts.texType === "floor" || (h <= 0.8 && Math.max(w, d) >= 6)) {
          mapTex = texSet.concreteFloor;
        } else if (opts.texType === "crate" || (Math.max(w, h, d) <= 4.2 && Math.min(w, h, d) >= 0.9)) {
          mapTex = texSet.cratePanel;
        } else {
          mapTex = texSet.wallPanel;
        }
      }
      const mat = this.getSharedBoxMaterial(
        color,
        mapTex,
        opts.roughness ?? 0.62,
        opts.metalness ?? 0.22
      );

      let mesh = null;
      if (this.batchingActive) {
        let list = this.staticBatches.get(mat);
        if (!list) {
          list = [];
          this.staticBatches.set(mat, list);
        }
        list.push({ cx, cy: bottomY + h / 2, cz, w, h, d });
      } else {
        const geo = this.getSharedBoxGeo(w, h, d);
        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, bottomY + h / 2, cz);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        this.group.add(mesh);
      }

      if (opts.collide !== false) {
        this.registerCollider({
          minX: cx - w / 2,
          maxX: cx + w / 2,
          minY: bottomY,
          maxY: bottomY + h,
          minZ: cz - d / 2,
          maxZ: cz + d / 2,
          isClimbable: opts.climbable !== false,
          mesh
        });
      }
      return mesh;
    }

    addRamp(cx, bottomY, cz, w, h, length, dir, color = 0x5c6672) {
      // Stepped smooth collision ramp (8 steps so player can sprint & slide up/down effortlessly!)
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const frac1 = (i + 1) / steps;
        const stepH = h * frac1;
        if (dir === "N" || dir === "S") {
          const segD = length / steps;
          const offset = -length / 2 + segD * (i + 0.5);
          const zPos = dir === "N" ? cz - offset : cz + offset;
          this.addBox(cx, bottomY, zPos, w, stepH, segD + 0.05, color);
        } else {
          const segW = length / steps;
          const offset = -length / 2 + segW * (i + 0.5);
          const xPos = dir === "E" ? cx + offset : cx - offset;
          this.addBox(xPos, bottomY, cz, segW + 0.05, stepH, w, color);
        }
      }
    }

    buildCompoundBuilding(x, z, baseY, accentColor = 0xd94b38) {
      this.buildingRects.push({ x, z, w: 18, d: 14, kind: "house" });
      // Floor slab
      this.addBox(x, baseY - 0.5, z, 18, 0.7, 14, 0x3b424d);
      // 4 corner pillars & partial walls with doorways & windows
      const wallCol = 0xc9ced6;
      const wallH = 4.6;
      // Back wall with window gap
      this.addBox(x - 5.5, baseY + 0.2, z - 6.7, 7, wallH, 0.6, wallCol);
      this.addBox(x + 5.5, baseY + 0.2, z - 6.7, 7, wallH, 0.6, wallCol);
      this.addBox(x, baseY + 0.2, z - 6.7, 4, 1.3, 0.6, wallCol);
      // Front wall with wide doorway
      this.addBox(x - 6, baseY + 0.2, z + 6.7, 6, wallH, 0.6, wallCol);
      this.addBox(x + 6, baseY + 0.2, z + 6.7, 6, wallH, 0.6, wallCol);
      this.addBox(x, baseY + 3.4, z + 6.7, 6, 1.4, 0.6, accentColor);
      // Side walls
      this.addBox(x - 8.7, baseY + 0.2, z - 3.5, 0.6, wallH, 6.5, wallCol);
      this.addBox(x - 8.7, baseY + 0.2, z + 4.2, 0.6, wallH, 5.0, wallCol);
      this.addBox(x + 8.7, baseY + 0.2, z, 0.6, wallH, 13.4, wallCol);
      // Roof deck (walkable high ground!)
      this.addBox(x, baseY + 4.8, z, 18.4, 0.5, 14.4, 0x454d59);
      // Roof cover walls
      this.addBox(x, baseY + 5.3, z + 6.9, 12, 1.15, 0.45, accentColor);
      this.addBox(x, baseY + 5.3, z - 6.9, 12, 1.15, 0.45, accentColor);
      // Side exterior ramp up to roof
      this.addRamp(x + 11.0, baseY + 0.2, z, 3.2, 4.6, 10.5, "N", 0x56606e);

      // Phase 4: Neon trims, front signage & interior command furniture
      this.addGlowBox(x, baseY + 4.82, z + 7.22, 18.4, 0.18, 0.16, accentColor);
      this.addGlowBox(x, baseY + 4.82, z - 7.22, 18.4, 0.18, 0.16, accentColor);
      this.addGlowBox(x, baseY + 3.45, z + 7.05, 5.2, 0.12, 0.12, 0x38e8ff);
      this.addNeonSign(x, baseY + 6.45, z + 7.15, 5.8, 2.0, 0, Math.abs(Math.floor(x + z)) % 6, accentColor);
      // Interior tactical desk + glowing monitor + cover crates
      this.addBox(x + 4.2, baseY + 0.2, z - 3.6, 3.8, 1.05, 1.3, 0x2e3642, { texType: "crate" });
      this.addGlowBox(x + 4.2, baseY + 1.25, z - 3.8, 2.0, 0.85, 0.12, 0x38e8ff);
      this.addBox(x - 6.0, baseY + 0.2, z + 2.5, 1.6, 1.2, 2.4, 0x4b5563, { texType: "crate" });

      // Spawn loot inside & on roof
      this.spawnRandomLootCluster(x - 3, baseY + 0.3, z);
      this.spawnRandomLootCluster(x + 2, baseY + 5.35, z - 2);
    }

    // Skull Town / Market style single-story Apex House (12m x 10m) with doors, peek windows, interior cover & climbable roof!
    buildApexHouse(x, z, baseY, accentColor = 0xd94b38) {
      this.buildingRects.push({ x, z, w: 12, d: 10, kind: "house" });
      const wallCol = 0xcfd4dc;
      const wallH = 4.0;
      // Floor slab
      this.addBox(x, baseY - 0.6, z, 12.2, 0.8, 10.2, 0x3b424d, { texType: "floor" });

      // Front wall (+Z) with wide doorway (3.2m)
      this.addBox(x - 3.85, baseY + 0.2, z + 4.75, 4.3, wallH, 0.5, wallCol);
      this.addBox(x + 3.85, baseY + 0.2, z + 4.75, 4.3, wallH, 0.5, wallCol);
      this.addBox(x, baseY + 2.9, z + 4.75, 3.4, 1.3, 0.5, accentColor);

      // Back wall (-Z) with doorway (3.2m)
      this.addBox(x - 3.85, baseY + 0.2, z - 4.75, 4.3, wallH, 0.5, wallCol);
      this.addBox(x + 3.85, baseY + 0.2, z - 4.75, 4.3, wallH, 0.5, wallCol);
      this.addBox(x, baseY + 2.9, z - 4.75, 3.4, 1.3, 0.5, accentColor);

      // Left & Right walls with Apex peek windows (1.2m waist wall + top lintel)
      [-5.75, 5.75].forEach((ox) => {
        this.addBox(x + ox, baseY + 0.2, z - 3.3, 0.5, wallH, 3.2, wallCol);
        this.addBox(x + ox, baseY + 0.2, z + 3.3, 0.5, wallH, 3.2, wallCol);
        this.addBox(x + ox, baseY + 0.2, z, 0.5, 1.2, 3.4, wallCol);
        this.addBox(x + ox, baseY + 2.9, z, 0.5, 1.3, 3.4, accentColor);
      });

      // Interior tactical partition wall (for close-quarters peeking & healing!)
      this.addBox(x + 1.5, baseY + 0.2, z + 0.4, 3.4, 2.3, 0.45, 0x626c7a);

      // Walkable Roof Deck
      this.addBox(x, baseY + 4.2, z, 12.6, 0.45, 10.6, 0x454d59, { texType: "floor" });
      // Roof parapet headglitch cover walls + AC unit crate
      this.addBox(x - 2.6, baseY + 4.65, z + 5.0, 5.6, 1.05, 0.4, accentColor);
      this.addBox(x + 2.6, baseY + 4.65, z - 5.0, 5.6, 1.05, 0.4, accentColor);
      this.addBox(x - 3.6, baseY + 4.65, z - 2.2, 1.8, 1.25, 1.8, 0x56606e, { texType: "crate" });

      // Exterior step-up crates so players can climb/superglide right onto the roof!
      this.addBox(x + 6.95, baseY, z + 2.6, 1.9, 1.45, 1.9, 0xd46a2e, { texType: "crate" });
      this.addBox(x + 6.95, baseY, z + 0.5, 1.9, 2.8, 1.9, 0x5c6672, { texType: "crate" });

      // Phase 4: Glowing doorway header, window sills, roof neon trim & interior desk/monitor
      this.addGlowBox(x, baseY + 2.9, z + 5.04, 3.4, 0.14, 0.12, accentColor);
      this.addGlowBox(x, baseY + 4.25, z + 5.32, 12.6, 0.14, 0.14, accentColor);
      this.addGlowBox(x - 6.05, baseY + 1.42, z, 0.12, 0.10, 3.2, 0x78e6ff);
      this.addGlowBox(x + 6.05, baseY + 1.42, z, 0.12, 0.10, 3.2, 0x78e6ff);
      // Interior tactical counter & glowing terminal
      this.addBox(x - 2.6, baseY + 0.2, z - 2.8, 3.0, 0.98, 1.2, 0x2f3744, { texType: "crate" });
      this.addGlowBox(x - 2.6, baseY + 1.18, z - 3.0, 1.6, 0.68, 0.10, accentColor);

      // Loot inside and on roof
      this.spawnRandomLootCluster(x - 2.2, baseY + 0.3, z - 1.2);
      if (Math.random() < 0.75) {
        this.spawnRandomLootCluster(x + 1.8, baseY + 4.75, z + 0.6);
      }
    }

    // Fragment-style Two-Story House (14m x 12m) with vertical zipline shaft, balcony & rooftop cover!
    buildTwoStoryHouse(x, z, baseY, accentColor = 0x3898ff) {
      this.buildingRects.push({ x, z, w: 14, d: 12, kind: "house" });
      const wallCol = 0xc5ccd6;
      const flH = 4.2;

      // 1F Floor slab
      this.addBox(x, baseY - 0.6, z, 14.4, 0.8, 12.4, 0x38404c, { texType: "floor" });

      // 1F Perimeter walls (doorways on +Z and -Z, windows on +/-X)
      this.addBox(x - 4.4, baseY + 0.2, z + 5.75, 5.2, flH, 0.55, wallCol);
      this.addBox(x + 4.4, baseY + 0.2, z + 5.75, 5.2, flH, 0.55, wallCol);
      this.addBox(x, baseY + 3.0, z + 5.75, 3.8, 1.4, 0.55, accentColor);

      this.addBox(x - 4.4, baseY + 0.2, z - 5.75, 5.2, flH, 0.55, wallCol);
      this.addBox(x + 4.4, baseY + 0.2, z - 5.75, 5.2, flH, 0.55, wallCol);
      this.addBox(x, baseY + 3.0, z - 5.75, 3.8, 1.4, 0.55, accentColor);

      [-6.75, 6.75].forEach((ox) => {
        this.addBox(x + ox, baseY + 0.2, z - 3.9, 0.55, flH, 3.8, wallCol);
        this.addBox(x + ox, baseY + 0.2, z + 3.9, 0.55, flH, 3.8, wallCol);
        this.addBox(x + ox, baseY + 0.2, z, 0.55, 1.25, 4.0, wallCol);
        this.addBox(x + ox, baseY + 3.0, z, 0.55, 1.4, 4.0, accentColor);
      });

      // 1F interior cover wall
      this.addBox(x + 1.8, baseY + 0.2, z + 1.2, 3.6, 2.5, 0.45, 0x5c6675);

      // 2F Floor slab (leaves a stairwell/zipline opening on the west side: x-5.6..x-2.8)
      const f2Y = baseY + 4.4;
      this.addBox(x + 1.8, f2Y, z, 10.8, 0.45, 12.4, 0x454e5c, { texType: "floor" });
      this.addBox(x - 5.2, f2Y, z + 4.0, 4.0, 0.45, 4.4, 0x454e5c, { texType: "floor" });
      this.addBox(x - 5.2, f2Y, z - 4.0, 4.0, 0.45, 4.4, 0x454e5c, { texType: "floor" });

      // 2F Walls with wide sniper/AR peek windows on all 4 sides
      const f2WallY = f2Y + 0.45;
      const f2H = 3.9;
      [-5.75, 5.75].forEach((oz) => {
        this.addBox(x - 4.5, f2WallY, z + oz, 5.0, f2H, 0.5, wallCol);
        this.addBox(x + 4.5, f2WallY, z + oz, 5.0, f2H, 0.5, wallCol);
        this.addBox(x, f2WallY, z + oz, 4.0, 1.2, 0.5, wallCol);
        this.addBox(x, f2WallY + 2.8, z + oz, 4.0, 1.1, 0.5, accentColor);
      });
      [-6.75, 6.75].forEach((ox) => {
        this.addBox(x + ox, f2WallY, z - 3.9, 0.5, f2H, 3.8, wallCol);
        this.addBox(x + ox, f2WallY, z + 3.9, 0.5, f2H, 3.8, wallCol);
        this.addBox(x + ox, f2WallY, z, 0.5, 1.2, 4.0, wallCol);
        this.addBox(x + ox, f2WallY + 2.8, z, 0.5, 1.1, 4.0, accentColor);
      });

      // Exterior ramp to 2F balcony on east side
      this.addBox(x + 8.6, f2Y, z, 3.2, 0.45, 5.2, 0x3b434f, { texType: "floor" });
      this.addBox(x + 10.0, f2WallY, z, 0.35, 1.05, 5.2, accentColor);
      this.addRamp(x + 8.6, baseY + 0.2, z + 7.2, 3.0, 4.2, 9.2, "N", 0x5a6473);

      // Rooftop deck with zipline hatch opening on west side
      const roofY = f2WallY + f2H;
      this.addBox(x + 1.8, roofY, z, 11.2, 0.5, 12.8, 0x3e4653, { texType: "floor" });
      this.addBox(x - 5.2, roofY, z + 4.2, 4.2, 0.5, 4.4, 0x3e4653, { texType: "floor" });
      this.addBox(x - 5.2, roofY, z - 4.2, 4.2, 0.5, 4.4, 0x3e4653, { texType: "floor" });

      // Roof cover parapets + solar crate
      this.addBox(x, roofY + 0.5, z + 6.1, 10.5, 1.1, 0.42, accentColor);
      this.addBox(x, roofY + 0.5, z - 6.1, 10.5, 1.1, 0.42, accentColor);
      this.addBox(x + 6.9, roofY + 0.5, z, 0.42, 1.1, 9.0, accentColor);
      this.addBox(x + 2.8, roofY + 0.5, z - 1.5, 2.4, 1.4, 2.4, 0x525d6c, { texType: "crate" });

      // Phase 4: Walkable Interior Staircase (1F -> 2F through west opening) + side-by-side zipline shaft!
      this.addRamp(x - 4.4, baseY + 0.2, z + 1.1, 1.65, 4.2, 5.2, "N", 0x566172);
      this.addZipline(
        new THREE.Vector3(x - 5.9, baseY + 1.3, z - 0.6),
        new THREE.Vector3(x - 5.9, roofY + 1.8, z - 0.6)
      );

      // Phase 4: Glowing neon trims, 2F exterior billboard sign & interior furniture on 1F/2F
      this.addGlowBox(x, roofY + 0.08, z + 6.45, 14.4, 0.18, 0.16, accentColor);
      this.addGlowBox(x, roofY + 0.08, z - 6.45, 14.4, 0.18, 0.16, accentColor);
      this.addGlowBox(x, baseY + 3.05, z + 6.08, 3.8, 0.14, 0.12, 0x38e8ff);
      this.addNeonSign(x + 1.2, f2WallY + 2.35, z + 6.22, 5.6, 2.0, 0, Math.abs(Math.floor(x * 0.1 + z * 0.1)) % 7, accentColor);
      // 1F & 2F interior tactical desks + glowing screens
      this.addBox(x + 3.8, baseY + 0.2, z - 3.6, 3.2, 1.0, 1.25, 0x2e3642, { texType: "crate" });
      this.addGlowBox(x + 3.8, baseY + 1.2, z - 3.8, 1.8, 0.72, 0.10, 0x38e8ff);
      this.addBox(x + 3.4, f2WallY, z - 3.8, 3.0, 0.98, 1.2, 0x313a48, { texType: "crate" });
      this.addGlowBox(x + 3.4, f2WallY + 0.98, z - 4.0, 1.6, 0.68, 0.10, accentColor);

      // Loot across all 3 levels
      this.spawnRandomLootCluster(x + 2.0, baseY + 0.3, z - 1.5);
      this.spawnRandomLootCluster(x + 2.0, f2WallY + 0.1, z + 1.0);
      this.spawnRandomLootCluster(x + 0.5, roofY + 0.6, z + 1.8);
    }

    // Long perimeter / compound defense wall (optional doorway gap & peek slit)
    addDefenseWall(cx, cz, baseY, length = 14, height = 4.2, axis = "X", color = 0x737d8c, withGap = true) {
      const thick = 0.9;
      if (axis === "X") {
        this.buildingRects.push({ x: cx, z: cz, w: length, d: thick + 0.6, kind: "wall" });
        if (withGap && length >= 10) {
          const seg = (length - 3.6) / 2;
          this.addBox(cx - seg / 2 - 1.8, baseY - 0.5, cz, seg, height + 0.5, thick, color);
          this.addBox(cx + seg / 2 + 1.8, baseY - 0.5, cz, seg, height + 0.5, thick, color);
          this.addBox(cx, baseY + height - 1.0, cz, 3.8, 1.0, thick, 0x3b434f);
        } else {
          this.addBox(cx, baseY - 0.5, cz, length, height + 0.5, thick, color);
        }
      } else {
        this.buildingRects.push({ x: cx, z: cz, w: thick + 0.6, d: length, kind: "wall" });
        if (withGap && length >= 10) {
          const seg = (length - 3.6) / 2;
          this.addBox(cx, baseY - 0.5, cz - seg / 2 - 1.8, thick, height + 0.5, seg, color);
          this.addBox(cx, baseY - 0.5, cz + seg / 2 + 1.8, thick, height + 0.5, seg, color);
          this.addBox(cx, baseY + height - 1.0, cz, thick, 1.0, 3.8, 0x3b434f);
        } else {
          this.addBox(cx, baseY - 0.5, cz, thick, height + 0.5, length, color);
        }
      }
    }

    // L-shaped tactical cover wall cluster for open-field gunfights & wall jumps
    addTacticalWallCluster(cx, cz, baseY, variant = 0) {
      const horiz = variant % 2 === 0;
      const flip = variant % 4 < 2 ? 1 : -1;
      // Tall wall-bounce wall (3.8m)
      if (horiz) {
        this.addBox(cx, baseY - 0.5, cz, 6.8, 4.3, 1.1, 0x677282);
        this.buildingRects.push({ x: cx, z: cz, w: 6.8, d: 1.4, kind: "wall" });
        // Connected low headglitch wall
        this.addBox(cx + flip * 3.1, baseY - 0.5, cz + flip * 2.4, 1.0, 1.75, 4.2, 0xd46a2e);
      } else {
        this.addBox(cx, baseY - 0.5, cz, 1.1, 4.3, 6.8, 0x677282);
        this.buildingRects.push({ x: cx, z: cz, w: 1.4, d: 6.8, kind: "wall" });
        this.addBox(cx + flip * 2.4, baseY - 0.5, cz + flip * 3.1, 4.2, 1.75, 1.0, 0x3898ff);
      }
      // Side supply crate cover
      this.addBox(cx - flip * 2.8, baseY - 0.4, cz - flip * 2.2, 2.1, 1.85, 2.1, 0x56606e, { texType: "crate" });
    }

    // Compact alleyway town house (9m x 8m) for dense urban maze streets!
    buildCompactHouse(x, z, baseY, accentColor = 0xe5322c) {
      this.buildingRects.push({ x, z, w: 9, d: 8, kind: "house" });
      const wallCol = 0xcad0d8;
      const h = 3.8;
      // Floor
      this.addBox(x, baseY - 0.3, z, 9.2, 0.5, 8.2, 0x3b424d, { texType: "floor", shadow: false });
      // Front/Back doorway walls
      [-3.8, 3.8].forEach((oz) => {
        this.addBox(x - 2.9, baseY + 0.2, z + oz, 3.2, h, 0.45, wallCol, { shadow: false });
        this.addBox(x + 2.9, baseY + 0.2, z + oz, 3.2, h, 0.45, wallCol, { shadow: false });
        this.addBox(x, baseY + 2.8, z + oz, 2.6, 1.2, 0.45, accentColor, { shadow: false });
      });
      // Side peek-window walls
      [-4.3, 4.3].forEach((ox) => {
        this.addBox(x + ox, baseY + 0.2, z - 2.5, 0.45, h, 2.8, wallCol, { shadow: false });
        this.addBox(x + ox, baseY + 0.2, z + 2.5, 0.45, h, 2.8, wallCol, { shadow: false });
        this.addBox(x + ox, baseY + 0.2, z, 0.45, 1.2, 2.4, wallCol, { shadow: false });
      });
      // Roof deck + parapet
      this.addBox(x, baseY + 4.0, z, 9.4, 0.4, 8.4, 0x454d59, { texType: "floor", shadow: false });
      this.addBox(x, baseY + 4.4, z + 3.9, 6.2, 0.9, 0.35, accentColor, { shadow: false });
      // Exterior climb crate
      this.addBox(x + 5.3, baseY, z + 1.8, 1.5, 1.8, 1.5, 0xd46a2e, { texType: "crate", shadow: false });
      // Phase 4: Glowing awning strip, side window sills & interior cover table
      this.addGlowBox(x, baseY + 2.84, z + 4.06, 2.6, 0.12, 0.12, accentColor);
      this.addGlowBox(x - 4.56, baseY + 1.42, z, 0.10, 0.08, 2.2, 0x78e6ff);
      this.addGlowBox(x + 4.56, baseY + 1.42, z, 0.10, 0.08, 2.2, 0x78e6ff);
      this.addBox(x - 1.2, baseY + 0.2, z - 1.4, 2.4, 0.95, 1.1, 0x353d4b, { texType: "crate" });
    }

    // Intricate CQC Maze District (30m x 30m labyrinth of tall walls, narrow 4m alleys & doorways!)
    addMazeDistrict(cx, cz, baseY, seed = 0) {
      const wallH = 3.8;
      const wallCol = seed % 2 === 0 ? 0x6f7a8a : 0x7b756e;
      const accent = seed % 3 === 0 ? 0xe5322c : seed % 3 === 1 ? 0x3898ff : 0xff7722;
      const flip = seed % 2 === 0 ? 1 : -1;

      const putWall = (ox, oz, w, d, col = wallCol, h = wallH) => {
        this.addBox(cx + ox, baseY - 0.2, cz + oz, w, h + 0.2, d, col, { shadow: false });
        this.buildingRects.push({ x: cx + ox, z: cz + oz, w, d, kind: "wall" });
      };

      // Outer staggered maze corridor walls (with multiple exits so player never gets trapped!)
      putWall(-6 * flip, -12, 13, 0.85, wallCol);
      putWall(8 * flip, -12, 9, 0.85, accent);
      putWall(-12 * flip, 2, 0.85, 16, wallCol);
      putWall(12 * flip, -1, 0.85, 14, wallCol);
      putWall(5 * flip, 12, 13, 0.85, wallCol);
      putWall(-8 * flip, 12, 8, 0.85, accent);

      // Inner winding labyrinth baffles creating tight 4m alleyways!
      putWall(-4 * flip, -5, 0.85, 9, accent);
      putWall(3 * flip, -4, 9, 0.85, wallCol);
      putWall(4 * flip, 3, 0.85, 9, accent);
      putWall(-3 * flip, 5, 10, 0.85, wallCol);
      putWall(0, 0, 2.2, 2.2, 0xd46a2e, 2.4); // Center peek pillar
      // One loot cluster hidden inside the maze center!
      this.spawnRandomLootCluster(cx - 2.6 * flip, baseY + 0.15, cz + 1.5);
    }

    // Staggered barricade wall on wide boulevards to turn long streets into tactical CQC corridors!
    addAvenueChokeWall(cx, cz, axis = "X", offset = 2.6) {
      if (axis === "X") {
        this.addBox(cx - 4.0, -0.2, cz - offset, 0.9, 3.3, 6.2, 0x677282, { shadow: false });
        this.addBox(cx + 4.0, -0.2, cz + offset, 0.9, 3.3, 6.2, 0xd46a2e, { shadow: false });
        this.buildingRects.push({ x: cx - 4.0, z: cz - offset, w: 1.2, d: 6.2, kind: "wall" });
        this.buildingRects.push({ x: cx + 4.0, z: cz + offset, w: 1.2, d: 6.2, kind: "wall" });
      } else {
        this.addBox(cx - offset, -0.2, cz - 4.0, 6.2, 3.3, 0.9, 0x677282, { shadow: false });
        this.addBox(cx + offset, -0.2, cz + 4.0, 6.2, 3.3, 0.9, 0xd46a2e, { shadow: false });
        this.buildingRects.push({ x: cx - offset, z: cz - 4.0, w: 6.2, d: 1.2, kind: "wall" });
        this.buildingRects.push({ x: cx + offset, z: cz + 4.0, w: 6.2, d: 1.2, kind: "wall" });
      }
    }

    buildWatchtower(x, z, baseY) {
      const h = 11.5;
      // Central shaft & legs
      this.addBox(x - 3.5, baseY - 0.5, z - 3.5, 1.1, h, 1.1, 0x4a525d);
      this.addBox(x + 3.5, baseY - 0.5, z - 3.5, 1.1, h, 1.1, 0x4a525d);
      this.addBox(x - 3.5, baseY - 0.5, z + 3.5, 1.1, h, 1.1, 0x4a525d);
      this.addBox(x + 3.5, baseY - 0.5, z + 3.5, 1.1, h, 1.1, 0x4a525d);
      // Top sniper platform
      this.addBox(x, baseY + h - 0.5, z, 10.5, 0.6, 10.5, 0x363d47);
      // Half-height cover rails
      this.addBox(x, baseY + h + 0.1, z + 5.0, 9.5, 1.1, 0.4, 0xff7722);
      this.addBox(x, baseY + h + 0.1, z - 5.0, 9.5, 1.1, 0.4, 0xff7722);
      this.addBox(x + 5.0, baseY + h + 0.1, z, 0.4, 1.1, 6.0, 0xff7722);
      // Vertical zipline pole on tower
      this.addZipline(
        new THREE.Vector3(x - 5.4, baseY + 1.4, z),
        new THREE.Vector3(x - 4.8, baseY + h + 1.3, z)
      );
      this.spawnRandomLootCluster(x, baseY + h + 0.15, z);
      return baseY + h + 0.1;
    }

    addZipline(startVec, endVec, opts = {}) {
      const poleMat = new THREE.MeshPhongMaterial({ color: 0xf4b41a});
      [startVec, endVec].forEach((pt) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), poleMat);
        pole.position.set(pt.x, pt.y - 0.6, pt.z);
        this.group.add(pole);
      });

      const dir = new THREE.Vector3().subVectors(endVec, startVec);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);

      const cableGeo = new THREE.CylinderGeometry(opts.isJumpTower ? 0.08 : 0.055, opts.isJumpTower ? 0.08 : 0.055, len, 6);
      cableGeo.rotateX(Math.PI / 2);
      const cableMat = new THREE.MeshBasicMaterial({ color: opts.isJumpTower ? 0xff4c3b : 0xffd54a });
      const cable = new THREE.Mesh(cableGeo, cableMat);
      cable.position.copy(mid);
      cable.lookAt(endVec);
      this.group.add(cable);

      const zipObj = { start: startVec.clone(), end: endVec.clone(), length: len, isJumpTower: !!opts.isJumpTower };
      this.ziplines.push(zipObj);
      return zipObj;
    }

    addJumpTower(x, z, baseY) {
      const h = 38;
      const redMat = new THREE.MeshPhongMaterial({ color: 0xe5322c});
      const whiteMat = new THREE.MeshPhongMaterial({ color: 0xe6eaf0});

      // Striped red/white lattice tower mast
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.52, h / 5, 6),
          s % 2 === 0 ? redMat : whiteMat
        );
        seg.position.set(x, baseY + (s + 0.5) * (h / 5), z);
        this.group.add(seg);
      }
      // Base platform
      this.addBox(x, baseY - 0.3, z, 4.4, 0.6, 4.4, 0x3b434f, { texType: "floor" });

      // Giant floating red Apex Balloon!
      const balloon = new THREE.Mesh(
        new THREE.SphereGeometry(5.6, 18, 14),
        new THREE.MeshPhongMaterial({
          color: 0xff3b2f,
          emissive: 0xaa1a14,
          emissiveIntensity: 0.38})
      );
      balloon.scale.set(1, 0.85, 1);
      balloon.position.set(x, baseY + h + 8.5, z);
      this.group.add(balloon);

      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(4.9, 0.28, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xffd54a })
      );
      strap.rotation.x = Math.PI / 2;
      strap.position.set(x, baseY + h + 8.4, z);
      this.group.add(strap);

      // Vertical Jump Tower Zipline leading straight to Redeploy Skydive!
      this.addZipline(
        new THREE.Vector3(x + 1.5, baseY + 1.5, z),
        new THREE.Vector3(x + 1.5, baseY + h + 0.5, z),
        { isJumpTower: true }
      );
      this.jumpTowers.push({ x, y: baseY, z, topY: baseY + h, balloon, phase: Math.random() * 6.28 });
    }

    addRespawnBeacon(x, z, baseY) {
      const g = new THREE.Group();
      g.position.set(x, baseY, z);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.9, 0.65, 8),
        new THREE.MeshPhongMaterial({ color: 0x36404d})
      );
      base.position.y = 0.32;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.72, 2.2, 8),
        new THREE.MeshPhongMaterial({ color: 0xd8dfe8})
      );
      body.position.y = 1.65;
      const greenOrb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshBasicMaterial({ color: 0x3ef068 })
      );
      greenOrb.position.y = 3.1;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.32, 32, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x3ef068, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = 17.5;
      g.add(base, body, greenOrb, beam);
      this.group.add(g);

      this.respawnBeacons.push({ x, y: baseY, z, used: false, orb: greenOrb, beam });
    }

    addSupplyBin(x, baseY, z, rotY = 0) {
      const binGroup = new THREE.Group();
      binGroup.position.set(x, baseY, z);
      binGroup.rotation.y = rotY;

      const isCursed = false; // Horror is visual/audio effects only (no cursed ambush bins)
      const isBlueHighTier = Math.random() < 0.22;
      const lidColor = isBlueHighTier ? 0x2679e8 : 0xdc382c;

      // Sleek Apex rounded capsule base
      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.85, 1.48),
        new THREE.MeshPhongMaterial({ color: 0x394350})
      );
      baseMesh.position.y = 0.425;
      baseMesh.castShadow = false;
      binGroup.add(baseMesh);

      // Side hydraulic arms
      const armMat = new THREE.MeshPhongMaterial({ color: 0x202630});
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 1.56), armMat);
      armL.position.set(-1.58, 0.65, 0);
      const armR = armL.clone();
      armR.position.x = 1.58;
      binGroup.add(armL, armR);

      // Rounded half-cylinder hinged lid!
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.86, -0.7);
      const lidGeo = new THREE.CylinderGeometry(0.74, 0.74, 3.12, 12, 1, false, 0, Math.PI);
      lidGeo.rotateZ(Math.PI / 2);
      const lidMesh = new THREE.Mesh(
        lidGeo,
        new THREE.MeshPhongMaterial({ color: lidColor})
      );
      lidMesh.position.set(0, 0.0, 0.7);
      lidPivot.add(lidMesh);

      const glowStrip = new THREE.Mesh(
        new THREE.BoxGeometry(2.55, 0.1, 0.1),
        new THREE.MeshBasicMaterial({ color: isCursed ? 0xff1e56 : isBlueHighTier ? 0xffd54a : 0x38e8ff })
      );
      glowStrip.position.set(0, 0.12, 1.42);
      lidPivot.add(glowStrip);

      binGroup.add(lidPivot);
      this.group.add(binGroup);

      const halfX = Math.abs(Math.cos(rotY)) * 1.62 + Math.abs(Math.sin(rotY)) * 0.78;
      const halfZ = Math.abs(Math.sin(rotY)) * 1.62 + Math.abs(Math.cos(rotY)) * 0.78;
      this.registerCollider({
        minX: x - halfX,
        maxX: x + halfX,
        minY: baseY,
        maxY: baseY + 1.4,
        minZ: z - halfZ,
        maxZ: z + halfZ,
        isClimbable: true,
        mesh: baseMesh
      });

      this.supplyBins.push({
        x,
        y: baseY,
        z,
        opened: false,
        openAnim: 0,
        lidPivot,
        glowStrip,
        isBlueHighTier,
        isCursed
      });
    }

    openSupplyBin(bin, onCurseAmbush) {
      if (bin.opened) return;
      bin.opened = true;
      bin.glowStrip.material.color.setHex(0x666666);

      if (bin.isCursed) {
        if (onCurseAmbush) onCurseAmbush(bin);
        // High-risk high-reward mythic loot from cursed bin!
        this.spawnLootItem(bin.x - 0.9, bin.y + 0.92, bin.z + 0.25, { kind: "weapon", id: "kraber" });
        this.spawnLootItem(bin.x, bin.y + 0.92, bin.z + 0.25, { kind: "shield", level: 5 });
        this.spawnLootItem(bin.x + 0.9, bin.y + 0.92, bin.z + 0.25, { kind: "heal", id: "phoenix", count: 1 });
        return;
      }

      const wKeys = [
        "r301", "flatline", "hemlok", "havoc", "r99", "volt", "car", "prowler",
        "spitfire", "devotion", "peacekeeper", "eva8", "mastiff",
        "wingman", "re45", "g7scout", "repeater3030", "sentinel", "longbow"
      ];
      const ordKeys = ["arcstar", "frag", "thermite"];
      const pool = [
        { kind: "weapon", id: wKeys[Math.floor(Math.random() * wKeys.length)] },
        { kind: "shield", level: bin.isBlueHighTier ? 3 : Math.random() < 0.35 ? 3 : 2 },
        { kind: "ordnance", id: ordKeys[Math.floor(Math.random() * ordKeys.length)], count: 2 },
        { kind: "heal", id: Math.random() < 0.6 ? "battery" : "medkit", count: 2 }
      ];
      for (let i = 0; i < 4; i++) {
        this.spawnLootItem(bin.x + (i - 1.5) * 0.78, bin.y + 0.92, bin.z + 0.25, pool[i]);
      }
    }

    spawnRandomLootCluster(x, y, z) {
      const wKeys = [
        "r301", "flatline", "hemlok", "havoc", "r99", "volt", "car", "prowler",
        "spitfire", "devotion", "peacekeeper", "eva8", "mastiff",
        "wingman", "re45", "g7scout", "repeater3030", "sentinel", "longbow"
      ];
      const wId = wKeys[Math.floor(Math.random() * wKeys.length)];
      this.spawnLootItem(x - 0.7, y, z, { kind: "weapon", id: wId });
      this.spawnLootItem(x + 0.7, y, z, {
        kind: "ammo",
        ammoType: Config.WEAPONS[wId].ammoType,
        count: wId === "peacekeeper" ? 16 : 60
      });
      if (Math.random() < 0.55) {
        const shieldLv = Math.random() < 0.25 ? 3 : 2;
        this.spawnLootItem(x, y, z + 0.85, { kind: "shield", level: shieldLv });
      } else {
        const ordKeys = ["arcstar", "frag", "thermite"];
        this.spawnLootItem(x, y, z + 0.85, { kind: "ordnance", id: ordKeys[Math.floor(Math.random() * ordKeys.length)], count: 1 });
      }
    }

    spawnLootItem(x, y, z, data) {
      let color = 0xffffff;
      let label = "";
      if (data.kind === "weapon") {
        const w = Config.WEAPONS[data.id];
        color = w.isCarePackage ? 0xffd54a : w.bodyColor;
        label = w.name;
      } else if (data.kind === "shield") {
        const st = Config.SHIELD_TIERS[data.level];
        color = new THREE.Color(st.color).getHex();
        label = st.name;
      } else if (data.kind === "heal") {
        const hi = Config.HEAL_ITEMS.find((h) => h.id === data.id);
        color = new THREE.Color(hi.color).getHex();
        label = `${hi.name} x${data.count || 1}`;
      } else if (data.kind === "ordnance") {
        const ord = Config.ORDNANCE.find((o) => o.id === data.id);
        color = new THREE.Color(ord.color).getHex();
        label = `${ord.name} x${data.count || 1}`;
      } else if (data.kind === "ammo") {
        color = data.ammoType === "shotgun" ? 0xe5322c : data.ammoType === "energy" ? 0x22d3ee : data.ammoType === "heavy" ? 0x36e2aa : 0xff9b37;
        label = `${data.ammoType.toUpperCase()}弾 x${data.count}`;
      }

      const group = new THREE.Group();
      group.position.set(x, y + 0.25, z);

      const geo =
        data.kind === "weapon"
          ? new THREE.BoxGeometry(0.75, 0.22, 0.25)
          : data.kind === "shield"
          ? new THREE.OctahedronGeometry(0.28, 0)
          : new THREE.CylinderGeometry(0.18, 0.18, 0.34, 10);

      const mat = new THREE.MeshPhongMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.32});
      const mesh = new THREE.Mesh(geo, mat);
      group.add(mesh);

      const ringGeo = new THREE.RingGeometry(0.3, 0.38, 16);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      ringMesh.position.y = -0.2;
      group.add(ringMesh);

      this.group.add(group);

      const loot = { x, y, z, data, label, color, mesh: group, phase: Math.random() * 6.28 };
      this.lootItems.push(loot);
      return loot;
    }

    spawnCarePackage(x, z) {
      const y = this.getTerrainHeight(x, z);
      const pod = this.addBox(x, y, z, 2.2, 2.8, 2.2, 0xd8dce3, { texType: "crate" });
      this.addBox(x, y + 2.8, z, 2.4, 0.45, 2.4, 0xff8c1a, { textured: false });
      const coreBand = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.25, 2.3),
        new THREE.MeshBasicMaterial({ color: 0x38e8ff })
      );
      coreBand.position.set(x, y + 1.5, z);
      this.group.add(coreBand);

      // Orange beacon beam skyward
      const beamGeo = new THREE.CylinderGeometry(0.25, 0.55, 85, 10, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xff9d2e,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(x, y + 43, z);
      this.group.add(beam);

      // Spawn Mythic Kraber + Gold Armor + Phoenix Kit around Care Package!
      this.spawnLootItem(x + 1.8, y, z, { kind: "weapon", id: "kraber" });
      this.spawnLootItem(x - 1.8, y, z, { kind: "shield", level: 5 });
      this.spawnLootItem(x, y, z + 1.8, { kind: "heal", id: "phoenix", count: 1 });
      return pod;
    }

    spawnDeathBox(x, y, z, ownerName, tierLevel, items) {
      const tier = Config.SHIELD_TIERS[Math.max(1, tierLevel)];
      const colHex = new THREE.Color(tier.color).getHex();

      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.72, 0.85),
        new THREE.MeshPhongMaterial({
          color: 0x2b313c,
          emissive: colHex,
          emissiveIntensity: 0.38})
      );
      mesh.position.set(x, y + 0.36, z);
      mesh.castShadow = false;
      this.group.add(mesh);

      const dbox = {
        x,
        y,
        z,
        ownerName,
        tierLevel,
        items, // array of { kind, label, color, ... }
        mesh
      };
      this.deathBoxes.push(dbox);
      return dbox;
    }

    addJumpPad(x, y, z) {
      const group = new THREE.Group();
      group.position.set(x, y + 0.12, z);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.55, 0.24, 16),
        new THREE.MeshPhongMaterial({ color: 0x2b332e})
      );
      group.add(base);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.12, 1.12, 0.28, 16),
        new THREE.MeshPhongMaterial({
          color: 0x3ef068,
          emissive: 0x24b849,
          emissiveIntensity: 0.5
        })
      );
      pad.position.y = 0.06;
      group.add(pad);

      this.group.add(group);
      this.jumpPads.push({ x, y, z, radius: 1.65, mesh: group });
    }

    addPortalPair(posA, posB) {
      const makePortalMesh = (pos) => {
        const g = new THREE.Group();
        g.position.set(pos.x, pos.y + 1.35, pos.z);
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(0.95, 0.12, 10, 24),
          new THREE.MeshBasicMaterial({ color: 0xa56eff })
        );
        const core = new THREE.Mesh(
          new THREE.CircleGeometry(0.88, 20),
          new THREE.MeshBasicMaterial({
            color: 0x5624b8,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.78
          })
        );
        g.add(torus);
        g.add(core);
        this.group.add(g);
        return g;
      };

      const meshA = makePortalMesh(posA);
      const meshB = makePortalMesh(posB);
      this.portals.push({
        a: posA.clone(),
        b: posB.clone(),
        meshA,
        meshB,
        expireTimer: 45
      });
    }

    addFootprint(x, y, z) {
      if (this.footprints.length > 70) {
        const old = this.footprints.shift();
        this.group.remove(old.mesh);
      }
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.26, 8),
        new THREE.MeshBasicMaterial({
          color: 0xff3b2f,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y + 0.08, z);
      mesh.visible = false; // Only visible to Seeker passive!
      this.group.add(mesh);
      this.footprints.push({ x, y, z, age: 0, mesh });
    }

    // ===== City Urban Architecture Helpers =====
    addRoad(cx, cz, w, d, axis = "X") {
      this.roadRects.push({ x: cx, z: cz, w, d });
      const roadMat = this.getSharedBoxMaterial(0x282e38, null, 0.9, 0.05);
      const road = new THREE.Mesh(this.getSharedBoxGeo(w, 0.05, d), roadMat);
      road.position.set(cx, 0.025, cz);
      road.receiveShadow = true;
      this.group.add(road);

      // Dashed white lane divider (batched into InstancedMesh!)
      const len = axis === "X" ? w : d;
      const step = 12;
      for (let off = -len / 2 + 8; off < len / 2 - 4; off += step) {
        this.addBox(
          axis === "X" ? cx + off : cx,
          0.032,
          axis === "X" ? cz : cz + off,
          axis === "X" ? 5.2 : 0.36,
          0.04,
          axis === "X" ? 0.36 : 5.2,
          0xe5eaf2,
          { collide: false, textured: false }
        );
      }
    }

    addCrosswalk(cx, cz, roadW = 14) {
      const offsets = [-roadW * 0.62, roadW * 0.62];
      for (const off of offsets) {
        for (let s = -roadW * 0.36; s <= roadW * 0.36; s += 2.2) {
          this.addBox(cx + off, 0.035, cz + s, 2.8, 0.04, 0.95, 0xf1f5f9, { collide: false, textured: false });
          this.addBox(cx + s, 0.035, cz + off, 0.95, 0.04, 2.8, 0xf1f5f9, { collide: false, textured: false });
        }
      }
      // Corner futuristic street lamps
      const lampOff = roadW * 0.66;
      this.addStreetLamp(cx - lampOff, cz - lampOff, 0);
      this.addStreetLamp(cx + lampOff, cz + lampOff, 0);
    }

    addStreetLamp(x, z, baseY) {
      this.addBox(x, baseY, z, 0.28, 6.4, 0.28, 0x3a4250, { collide: false, textured: false });
      this.addBox(x, baseY + 6.32, z, 1.3, 0.25, 0.45, 0x3a4250, { collide: false, textured: false });
      const isCyan = (Math.abs(Math.floor(x + z)) % 2 === 0);
      const lampCol = isCyan ? 0x7ceeff : 0xffdf9e;
      this.addGlowBox(x, baseY + 6.22, z, 1.1, 0.14, 0.3, lampCol);
      // Zero-cost bloom halo + soft ground light pool!
      this.addBloomHalo(x, baseY + 6.25, z, 5.2, lampCol, 0.44);
      const poolMat = new THREE.MeshBasicMaterial({
        color: lampCol,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const pool = new THREE.Mesh(this.lightPoolGeo, poolMat);
      pool.position.set(x, baseY + 0.055, z);
      pool.matrixAutoUpdate = false;
      pool.updateMatrix();
      this.group.add(pool);
    }

    addStreetProp(x, z, baseY, axis = "X", color = 0x3b82f6) {
      const w = axis === "X" ? 4.8 : 2.3;
      const d = axis === "X" ? 2.3 : 4.8;
      // Parked sci-fi car / armored van (usable as headglitch & crouch cover!)
      this.addBox(x, baseY, z, w, 1.05, d, color, { texType: "crate", shadow: true });
      const cabW = axis === "X" ? 2.6 : 2.0;
      const cabD = axis === "X" ? 2.0 : 2.6;
      this.addBox(x, baseY + 1.05, z, cabW, 0.85, cabD, 0x1e293b, { textured: false, shadow: false });
      const headMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
      const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f });
      const light1 = new THREE.Mesh(this.getSharedBoxGeo(0.25, 0.22, 1.6), headMat);
      const light2 = new THREE.Mesh(this.getSharedBoxGeo(0.25, 0.22, 1.6), tailMat);
      if (axis === "X") {
        light1.position.set(x + w / 2 + 0.04, baseY + 0.62, z);
        light2.position.set(x - w / 2 - 0.04, baseY + 0.62, z);
      } else {
        light1.rotation.y = Math.PI / 2;
        light2.rotation.y = Math.PI / 2;
        light1.position.set(x, baseY + 0.62, z + d / 2 + 0.04);
        light2.position.set(x, baseY + 0.62, z - d / 2 - 0.04);
      }
      this.group.add(light1, light2);
    }

    buildPlazaMonument(x, z, baseY) {
      // Central city rotary plaza pedestal & glowing Apex beacon spire
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(8.5, 9.5, 0.5, 16),
        this.getSharedBoxMaterial(0x4b5563, null, 0.7, 0.2)
      );
      base.position.set(x, baseY + 0.25, z);
      base.receiveShadow = true;
      this.group.add(base);

      const pillar = this.addBox(x, baseY + 0.5, z, 2.8, 12.5, 2.8, 0xe5322c, { textured: false });
      // Vertical glowing neon accent ribs up the central spire
      this.addGlowBox(x + 1.44, baseY + 1.0, z, 0.12, 11.4, 0.42, 0xffd54a);
      this.addGlowBox(x - 1.44, baseY + 1.0, z, 0.12, 11.4, 0.42, 0xffd54a);
      this.addGlowBox(x, baseY + 1.0, z + 1.44, 0.42, 11.4, 0.12, 0x38e8ff);
      this.addGlowBox(x, baseY + 1.0, z - 1.44, 0.42, 11.4, 0.12, 0x38e8ff);

      // Glowing pedestal trim ring
      const pedRing = new THREE.Mesh(
        new THREE.TorusGeometry(8.8, 0.16, 6, 32),
        this.getSharedBasicMaterial(0x38e8ff)
      );
      pedRing.rotation.x = Math.PI / 2;
      pedRing.position.set(x, baseY + 0.54, z);
      this.group.add(pedRing);

      // Rotating golden apex crystal + counter-rotating holographic rings!
      const topCrystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.2, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd54a })
      );
      topCrystal.position.set(x, baseY + 15.8, z);
      this.group.add(topCrystal);

      const holoOuter = new THREE.Mesh(
        new THREE.TorusGeometry(5.6, 0.16, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      holoOuter.position.set(x, baseY + 15.8, z);
      const holoInner = new THREE.Mesh(
        new THREE.TorusGeometry(3.8, 0.12, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      holoInner.position.set(x, baseY + 15.8, z);
      this.group.add(holoOuter, holoInner);
      this.addBloomHalo(x, baseY + 15.8, z, 15.0, 0xffd54a, 0.42);
      this.animatedLandmarks.push({ crystal: topCrystal, ringA: holoOuter, ringB: holoInner, baseY: baseY + 15.8 });

      // 4 surrounding waist-high plaza cover planters with neon trim
      this.addBox(x, baseY, z + 10.5, 6.5, 1.35, 1.2, 0x64748b);
      this.addBox(x, baseY, z - 10.5, 6.5, 1.35, 1.2, 0x64748b);
      this.addBox(x + 10.5, baseY, z, 1.2, 1.35, 6.5, 0x64748b);
      this.addBox(x - 10.5, baseY, z, 1.2, 1.35, 6.5, 0x64748b);
      this.addGlowBox(x, baseY + 1.36, z + 10.5, 6.5, 0.10, 0.18, 0x38e8ff);
      this.addGlowBox(x, baseY + 1.36, z - 10.5, 6.5, 0.10, 0.18, 0x38e8ff);
      this.addGlowBox(x + 10.5, baseY + 1.36, z, 0.18, 0.10, 6.5, 0xff3b2f);
      this.addGlowBox(x - 10.5, baseY + 1.36, z, 0.18, 0.10, 6.5, 0xff3b2f);
      return pillar;
    }

    buildBattleRoyaleMap() {
      // 8 named urban districts of Neo Fragment Megacity!
      this.pois = [
        { name: "キャピトル中央広場", x: 0, z: 0, baseY: 0, flatRadius: 42 },
        { name: "ノース・フラグメント", x: 0, z: -102, baseY: 0, flatRadius: 34 },
        { name: "サウス・マーケット街", x: 0, z: 102, baseY: 0, flatRadius: 34 },
        { name: "イースト・スカイライン", x: 102, z: 0, baseY: 0, flatRadius: 34 },
        { name: "ウェスト・オールドタウン", x: -102, z: 0, baseY: 0, flatRadius: 34 },
        { name: "スカル商店街", x: -102, z: 102, baseY: 0, flatRadius: 34 },
        { name: "ネオン住宅街", x: 102, z: -102, baseY: 0, flatRadius: 34 },
        { name: "サウスイースト駅区", x: 102, z: 102, baseY: 0, flatRadius: 34 }
      ];

      this.buildTerrainMesh(Config.MAP_HALF, 56);

      // 1. Complete City Grid Road Network (Main boulevards + ring avenues!)
      this.addRoad(0, 0, 368, 16, "X");
      this.addRoad(0, 0, 16, 368, "Z");
      [-68, 68, -134, 134].forEach((coord) => {
        this.addRoad(0, coord, 368, 12, "X");
        this.addRoad(coord, 0, 12, 368, "Z");
      });

      // Major crosswalks & street lamps at 9 core intersections
      [0, -68, 68].forEach((ix) => {
        [0, -68, 68].forEach((iz) => {
          this.addCrosswalk(ix, iz, ix === 0 || iz === 0 ? 15 : 12);
        });
      });

      // 2. Central Rotary Monument + 4 iconic facing 2-story Fragment Towers connected by skybridges!
      this.buildPlazaMonument(0, 0, 0);
      // 4 Inner Neon Gantry Arches framing Capitol Central Plaza + 4 Outer District Arches!
      this.addNeonArch(0, -48, 0, 17, 7.6, "X", 1, 0x38e8ff);
      this.addNeonArch(0, 48, 0, 17, 7.6, "X", 0, 0xff3b2f);
      this.addNeonArch(-48, 0, 0, 17, 7.6, "Z", 3, 0xb85cff);
      this.addNeonArch(48, 0, 0, 17, 7.6, "Z", 4, 0x3ef068);
      this.addNeonArch(0, -118, 0, 17, 7.6, "X", 2, 0xffd54a);
      this.addNeonArch(0, 118, 0, 17, 7.6, "X", 5, 0xff7722);
      this.addNeonArch(-118, 0, 0, 17, 7.6, "Z", 6, 0xff4fd8);
      this.addNeonArch(118, 0, 0, 17, 7.6, "Z", 1, 0x38e8ff);
      this.buildTwoStoryHouse(-32, -32, 0, 0xe5322c);
      this.buildTwoStoryHouse(32, -32, 0, 0x3898ff);
      this.buildTwoStoryHouse(-32, 32, 0, 0xff7722);
      this.buildTwoStoryHouse(32, 32, 0, 0xb85cff);
      // Skybridges connecting north & south tower pairs across central boulevards
      this.addBox(0, 8.75, -32, 50, 0.5, 3.2, 0x4b5361, { texType: "floor" });
      this.addBox(0, 8.75, 32, 50, 0.5, 3.2, 0x4b5361, { texType: "floor" });
      // Ziplines diagonally linking central roofs to outer avenues
      this.addZipline(new THREE.Vector3(-26, 10.6, -26), new THREE.Vector3(-62, 2.0, -62));
      this.addZipline(new THREE.Vector3(26, 10.6, 26), new THREE.Vector3(62, 2.0, 62));

      // 3. Populate ALL 12 surrounding city blocks with dense Apex houses, Market compounds & towers!
      const accentCycle = [0xe5322c, 0x3898ff, 0xff7722, 0x36c77b, 0xb85cff, 0xf5b935];
      const blockCenters = [
        // Inner ring 8 blocks (around central ±34, ±102 and ±102, ±34)
        [-34, -100, "compound"], [34, -100, "two"],
        [-34, 100, "two"], [34, 100, "compound"],
        [-100, -34, "two"], [-100, 34, "compound"],
        [100, -34, "compound"], [100, 34, "two"],
        // 4 Outer corner urban districts (±100, ±100)
        [-102, -102, "corner"], [102, -102, "corner"],
        [-102, 102, "corner"], [102, 102, "corner"]
      ];
      blockCenters.forEach(([bx, bz, type], idx) => {
        const col = accentCycle[idx % accentCycle.length];
        const col2 = accentCycle[(idx + 2) % accentCycle.length];
        if (type === "compound") {
          this.buildCompoundBuilding(bx, bz - 10, 0, col);
          this.buildApexHouse(bx + 4, bz + 12, 0, col2);
          this.addDefenseWall(bx, bz + 24, 0, 18, 4.0, "X", 0x6f7987, true);
        } else if (type === "two") {
          this.buildTwoStoryHouse(bx - 6, bz, 0, col);
          this.buildApexHouse(bx + 14, bz + 10, 0, col2);
          this.addTacticalWallCluster(bx + 12, bz - 14, 0, idx);
        } else {
          // Dense corner neighborhood: 1 Two-Story + 2 Apex Houses + watchtower!
          this.buildTwoStoryHouse(bx - 12, bz - 10, 0, col);
          this.buildApexHouse(bx + 12, bz - 12, 0, col2);
          this.buildApexHouse(bx + 6, bz + 12, 0, accentCycle[(idx + 4) % accentCycle.length]);
          this.addDefenseWall(bx - 12, bz + 14, 0, 16, 4.0, "X", 0x6f7987, true);
        }
      });

      // 4. Ultra-Dense Mega Labyrinth City: 95+ Houses & Buildings, 16 Maze Districts & 40+ Defense/Choke Walls!
      const extraHouses = [
        // Inner & mid-block pockets
        [-48, -48], [48, -48], [-48, 48], [48, 48],
        [-16, -50], [16, -50], [-16, 50], [16, 50],
        [-50, -18], [-50, 18], [50, -18], [50, 18],
        // Added inner alley pocket houses (+16!)
        [-18, -84], [18, -84], [-18, 84], [18, 84],
        [-84, -18], [84, -18], [-84, 18], [84, 18],
        [-122, -52], [122, -52], [-122, 52], [122, 52],
        [-52, -122], [52, -122], [-52, 122], [52, 122],
        // Outer fringe town houses along ±158 avenues
        [-36, -158], [36, -158], [-36, 158], [36, 158],
        [-158, -36], [-158, 36], [158, -36], [158, 36],
        [-102, -158], [102, -158], [-102, 158], [102, 158],
        [-158, -102], [-158, 102], [158, -102], [158, 102],
        // Added ultra-outer avenue houses (+16!)
        [-14, -158], [14, -158], [-14, 158], [14, 158],
        [-158, -14], [-158, 14], [158, -14], [158, 14],
        [-128, -158], [128, -158], [-128, 158], [128, 158],
        [-158, -128], [-158, 128], [158, -128], [158, 128]
      ];
      extraHouses.forEach(([ox, oz], idx) => {
        this.buildCompactHouse(ox, oz, 0, accentCycle[idx % accentCycle.length]);
      });

      // 4 New Outer Corner 2-Story Apartment Towers (±158, ±158)
      [[-158, -158], [158, -158], [-158, 158], [158, 158]].forEach(([cx, cz], idx) => {
        this.buildTwoStoryHouse(cx, cz, 0, accentCycle[(idx + 1) % accentCycle.length]);
      });

      // 16 Intricate CQC Maze Wall Districts (Inner 8 + Outer 8!)
      const mazeCoords = [
        [-34, -82], [34, -82], [-34, 82], [34, 82],
        [-84, -34], [84, -34], [-84, 34], [84, 34],
        [-68, -152], [68, -152], [-68, 152], [68, 152],
        [-152, -68], [-152, 68], [152, -68], [152, 68]
      ];
      mazeCoords.forEach(([mx, mz], idx) => {
        this.addMazeDistrict(mx, mz, 0, idx);
      });

      // 32 Avenue choke barricades + 8 extra district defense walls!
      // (Kept clear of bot spawn circles at (0,±68), (±68,0), (±68,±68))
      [
        [-36, 0, "X"], [36, 0, "X"], [-102, 0, "X"], [102, 0, "X"],
        [0, -36, "Z"], [0, 36, "Z"], [0, -102, "Z"], [0, 102, "Z"],
        [-34, -68, "X"], [34, -68, "X"], [-34, 68, "X"], [34, 68, "X"],
        [-68, -34, "Z"], [-68, 34, "Z"], [68, -34, "Z"], [68, 34, "Z"],
        // Outer ±134 ring avenue choke walls (+16!)
        [-102, -134, "X"], [-34, -134, "X"], [34, -134, "X"], [102, -134, "X"],
        [-102, 134, "X"], [-34, 134, "X"], [34, 134, "X"], [102, 134, "X"],
        [-134, -102, "Z"], [-134, -34, "Z"], [-134, 34, "Z"], [-134, 102, "Z"],
        [134, -102, "Z"], [134, -34, "Z"], [134, 34, "Z"], [134, 102, "Z"]
      ].forEach(([ax, az, axis]) => {
        this.addAvenueChokeWall(ax, az, axis, 3.0);
      });

      [
        [-18, -118, "X"], [18, -118, "X"], [-18, 118, "X"], [18, 118, "X"],
        [-118, -18, "Z"], [-118, 18, "Z"], [118, -18, "Z"], [118, 18, "Z"]
      ].forEach(([wx, wz, ax]) => {
        this.addDefenseWall(wx, wz, 0, 14, 4.0, ax, 0x677282, true);
      });

      // 5. Central & avenue Watchtowers
      this.buildWatchtower(-54, 0, 0);
      this.buildWatchtower(54, 0, 0);

      // 6. Parked sci-fi cars & street barricades along main avenues (great CQC cover!)
      const carPalette = [0x3b82f6, 0xe5322c, 0xf59e0b, 0x10b981, 0xe2e8f0];
      const carSpots = [
        [-18, -5, "X"], [18, 5, "X"], [-5, -18, "Z"], [5, 18, "Z"],
        [-48, -64, "X"], [48, 64, "X"], [-64, 48, "Z"], [64, -48, "Z"],
        [-106, -64, "X"], [106, 64, "X"], [-64, -106, "Z"], [64, 106, "Z"],
        [-20, 72, "X"], [20, -72, "X"]
      ];
      carSpots.forEach(([cx, cz, ax], idx) => {
        this.addStreetProp(cx, cz, 0, ax, carPalette[idx % carPalette.length]);
      });

      // Supply bins placed neatly along sidewalks & intersections
      const binCoords = [
        [-14, 12], [14, -12], [-58, -14], [58, 14], [-14, -58], [14, 58],
        [-80, -80], [80, -80], [-80, 80], [80, 80], [-126, 12], [126, -12]
      ];
      binCoords.forEach(([bx, bz], i) => {
        this.addSupplyBin(bx, 0, bz, (i % 4) * 1.57);
      });

      // Care Package right beside Central Rotary!
      this.spawnCarePackage(14, 14);

      // Jump Towers (Apex Balloons!) towering above city intersections
      this.addJumpTower(-68, 28, 0);
      this.addJumpTower(68, -28, 0);

      // Respawn Beacons in city squares
      this.addRespawnBeacon(0, -48, 0);
      this.addRespawnBeacon(76, 76, 0);
      this.addRespawnBeacon(-76, -76, 0);

      // Initialize Battle Royale Ring
      const firstPhase = Config.RING_PHASES[0];
      this.ring.active = true;
      this.ring.phaseIdx = 0;
      this.ring.state = "waiting";
      this.ring.timer = firstPhase.waitTime;
      this.ring.cx = 0;
      this.ring.cz = 0;
      this.ring.radius = 230;
      this.ring.nextCx = (Math.random() - 0.5) * 65;
      this.ring.nextCz = (Math.random() - 0.5) * 65;
      this.ring.nextRadius = firstPhase.targetRadius;
      this.ring.dps = firstPhase.dps;
    }

    buildFiringRange() {
      this.buildTerrainMesh(115, 48);

      // Mini-town urban street layout in Firing Range (central target lane kept clear!)
      this.addRoad(0, 14, 110, 10, "X");
      this.addRoad(-24, -18, 10, 80, "Z");
      this.addRoad(24, -18, 10, 80, "Z");
      this.addCrosswalk(-24, 14, 10);
      this.addCrosswalk(24, 14, 10);
      this.addStreetProp(-16, 16, 0, "X", 0x3b82f6);
      this.addStreetProp(16, 16, 0, "X", 0xe5322c);

      // Spawn ALL 24 weapons (20 Apex racks at z=12/8.2 + 4 Crossover Specials at z=4.6!)
      const wRow1 = ["r301", "flatline", "hemlok", "havoc", "r99", "volt", "car", "prowler", "spitfire", "devotion"];
      const wRow2 = ["peacekeeper", "eva8", "mastiff", "wingman", "re45", "g7scout", "repeater3030", "sentinel", "longbow", "kraber"];
      wRow1.forEach((id, idx) => {
        const wx = -18.9 + idx * 4.2;
        this.addBox(wx, 0, 12, 2.4, 1.0, 1.3, 0x39414d);
        this.addGlowBox(wx, 0.96, 12.66, 2.2, 0.08, 0.06, 0x38e8ff);
        this.spawnLootItem(wx - 0.45, 1.02, 12, { kind: "weapon", id });
        this.spawnLootItem(wx + 0.45, 1.02, 12, { kind: "ammo", ammoType: Config.WEAPONS[id].ammoType, count: 160 });
      });
      wRow2.forEach((id, idx) => {
        const wx = -18.9 + idx * 4.2;
        this.addBox(wx, 0, 8.2, 2.4, 1.0, 1.3, 0x39414d);
        this.addGlowBox(wx, 0.96, 8.86, 2.2, 0.08, 0.06, 0xffd54a);
        this.spawnLootItem(wx - 0.45, 1.02, 8.2, { kind: "weapon", id });
        this.spawnLootItem(wx + 0.45, 1.02, 8.2, { kind: "ammo", ammoType: Config.WEAPONS[id].ammoType, count: 160 });
      });
      // Special Crossover Weapon Rack (Vandal, Operator, Cyber Katana, RPG-7 -> ALL 24 weapons physically available!)
      const wCollab = ["vandal", "operator", "katana", "rpg"];
      wCollab.forEach((id, idx) => {
        const wx = 4.5 + idx * 4.2;
        this.addBox(wx, 0, 4.6, 2.4, 1.0, 1.3, 0x2f2642);
        this.addGlowBox(wx, 0.96, 5.26, 2.2, 0.10, 0.08, 0xff4fd8);
        this.spawnLootItem(wx - 0.45, 1.02, 4.6, { kind: "weapon", id });
        this.spawnLootItem(wx + 0.45, 1.02, 4.6, { kind: "ammo", ammoType: Config.WEAPONS[id].ammoType, count: 120 });
      });

      // Phase 4: Iconic Firing Range Neon Gantry Entrance Arch + 2 Side District Arches!
      this.addNeonArch(0, 19, 0, 22, 7.2, "X", 7, 0x38e8ff);
      this.addNeonArch(-24, -4, 0, 12, 6.2, "X", 2, 0xffd54a);
      this.addNeonArch(24, -4, 0, 12, 6.2, "X", 5, 0xff7722);

      // Ordnance rack
      ["arcstar", "frag", "thermite"].forEach((oid, i) => {
        this.spawnLootItem(-6 + i * 3, 0.1, 4.5, { kind: "ordnance", id: oid, count: 3 });
      });

      // Firing Range Jump Tower (Balloon) + Respawn Beacon
      this.addJumpTower(-32, 4, 0);
      this.addRespawnBeacon(18, 6, 0);

      // Armor & Heal rack on right
      [2, 3, 4, 5].forEach((lv, i) => {
        this.spawnLootItem(22 + i * 2.2, 0.1, 12, { kind: "shield", level: lv });
      });
      ["battery", "medkit", "phoenix"].forEach((hid, i) => {
        this.spawnLootItem(-22 - i * 2.2, 0.1, 12, { kind: "heal", id: hid, count: 4 });
      });

      // Wall-jump & parkour course on left side
      this.addBox(-26, 0, -8, 1.4, 5.2, 14, 0xd94b38);
      this.addBox(-19, 0, -14, 1.4, 5.2, 14, 0x3898ff);
      // High platform + Zipline + Jump Pad!
      const towerY = this.buildWatchtower(28, -18, 0);
      this.addZipline(new THREE.Vector3(0, 2.2, 10), new THREE.Vector3(24, towerY + 1.3, -18));
      this.addJumpPad(-8, 0, 2);

      // Cover blocks downrange
      this.addBox(0, 0, -8, 5, 1.5, 1.2, 0x56606e);
      this.addBox(-11, 0, -18, 4, 2.8, 1.4, 0x56606e);
      this.addBox(12, 0, -22, 4, 2.8, 1.4, 0x56606e);

      // Firing Range CQC Houses, Compact Homes & Maze Wall Districts (central dummy lane kept open!)
      this.buildApexHouse(-36, -26, 0, 0xe5322c);
      this.buildTwoStoryHouse(34, -36, 0, 0x3898ff);
      this.buildCompactHouse(-42, -52, 0, 0xff7722);
      this.buildCompactHouse(42, -62, 0, 0x36c77b);
      this.buildCompactHouse(-42, 4, 0, 0xb85cff);
      // Extra Firing Range town expansion (+6 houses, +2 maze districts, +6 defense/cover walls!)
      this.buildCompactHouse(-56, -26, 0, 0x3898ff);
      this.buildCompactHouse(56, -24, 0, 0xe5322c);
      this.buildCompactHouse(-58, -68, 0, 0xf5b935);
      this.buildCompactHouse(58, -68, 0, 0xb85cff);
      this.buildCompactHouse(-24, -76, 0, 0x36c77b);
      this.buildCompactHouse(24, -76, 0, 0xff7722);
      this.addMazeDistrict(-44, -82, 0, 0);
      this.addMazeDistrict(44, -88, 0, 1);
      this.addMazeDistrict(-72, -44, 0, 2);
      this.addMazeDistrict(72, -44, 0, 3);
      this.addTacticalWallCluster(-20, -2, 0, 0);
      this.addTacticalWallCluster(20, -4, 0, 1);
      this.addTacticalWallCluster(-16, -40, 0, 2);
      this.addTacticalWallCluster(16, -42, 0, 3);
      this.addTacticalWallCluster(-32, -62, 0, 4);
      this.addTacticalWallCluster(32, -62, 0, 5);
      this.addDefenseWall(-32, -2, 0, 12, 4.0, "X", 0x6f7987, true);
      this.addDefenseWall(32, -6, 0, 12, 4.0, "X", 0x6f7987, true);
      this.addDefenseWall(-48, -12, 0, 14, 4.0, "Z", 0x677282, true);
      this.addDefenseWall(48, -12, 0, 14, 4.0, "Z", 0x677282, true);
      this.addAvenueChokeWall(-24, -22, "Z", 2.2);
      this.addAvenueChokeWall(24, -22, "Z", 2.2);

      this.ring.active = false;
      this.ring.radius = 999;
    }

    // ===== Phase 6 Valorant-Style Spike Plant & Defuse Arena =====
    buildSpikeMap() {
      this.buildTerrainMesh(92, 24);
      this.addRoad(0, -4, 16, 108, "Z");
      this.addRoad(0, -22, 92, 14, "X");
      this.addRoad(0, 22, 76, 12, "X");
      this.addCrosswalk(0, -22, 14);
      this.addCrosswalk(0, 22, 12);

      // Perimeter tactical arena walls
      this.addDefenseWall(0, -56, 0, 100, 6.5, "X", 0x3b4352, false);
      this.addDefenseWall(0, 48, 0, 100, 6.5, "X", 0x3b4352, false);
      this.addDefenseWall(-50, -4, 0, 104, 6.5, "Z", 0x3b4352, false);
      this.addDefenseWall(50, -4, 0, 104, 6.5, "Z", 0x3b4352, false);

      // Mid cover blocks & two-story flank houses
      this.addBox(0, 0, 2, 5.2, 2.2, 2.4, 0x525d6e, { texType: "crate" });
      this.addStreetProp(-11, 8, 0, "X", 0x3b82f6);
      this.addStreetProp(11, 8, 0, "X", 0xe5322c);
      this.buildTwoStoryHouse(-36, 4, 0, 0xff4655);
      this.buildTwoStoryHouse(36, 4, 0, 0x38e8ff);

      // Mid neon entrance arch
      this.addNeonArch(0, 10, 0, 18, 6.8, "X", 0, 0xff4655);

      // Bomb Sites A & B
      const sites = [
        { id: "A", label: "SITE A", x: -26, z: -22, radius: 5.8, color: 0xff4655, signIdx: 3 },
        { id: "B", label: "SITE B", x: 26, z: -22, radius: 5.8, color: 0x38e8ff, signIdx: 1 }
      ];
      sites.forEach((st) => {
        const ringGeo = new THREE.RingGeometry(st.radius - 0.35, st.radius, 28);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({ color: st.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.set(st.x, 0.08, st.z);
        this.group.add(ringMesh);
        this.addBloomHalo(st.x, 1.2, st.z, 10.0, st.color, 0.24);
        this.addNeonArch(st.x, st.z - 6.5, 0, 13, 6.4, "X", st.signIdx, st.color);
        this.addBox(st.x, 0, st.z + 1.4, 2.2, 1.8, 2.2, 0xd46a2e, { texType: "crate" });
        this.addGlowBox(st.x, 1.82, st.z + 1.4, 2.2, 0.12, 2.2, st.color);
        this.spikeSites.push({ id: st.id, label: st.label, x: st.x, z: st.z, radius: st.radius, color: st.color, ringMesh });
      });

      this.addStreetLamp(-18, -12, 0);
      this.addStreetLamp(18, -12, 0);
      this.addStreetLamp(-12, 26, 0);
      this.addStreetLamp(12, 26, 0);

      this.ring.active = false;
      this.ring.radius = 999;
    }

    spawnSpikeMesh(pos) {
      this.clearSpikeMesh();
      const g = new THREE.Group();
      g.position.set(pos.x, pos.y + 0.05, pos.z);
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd54a })
      );
      core.position.y = 0.72;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.34, 0.9, 6),
        new THREE.MeshPhongMaterial({ color: 0x1a1f2b, emissive: 0xff3040, emissiveIntensity: 0.45 })
      );
      body.position.y = 0.45;
      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.07, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xff3040 })
      );
      ringA.rotation.x = Math.PI / 2;
      ringA.position.y = 0.72;
      const ringB = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.05, 6, 24),
        new THREE.MeshBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.85 })
      );
      ringB.position.y = 0.72;
      g.add(body, core, ringA, ringB);
      this.group.add(g);
      this.spikeObj = { group: g, core, ringA, ringB, pos: pos.clone() };
      return this.spikeObj;
    }

    clearSpikeMesh() {
      if (this.spikeObj && this.spikeObj.group) {
        this.group.remove(this.spikeObj.group);
      }
      this.spikeObj = null;
    }

    // ===== Zombie Quarantine Plaza (Bright Daylight Visibility for Horde & Boss Raid!) =====
    buildZombieArenaMap(mode) {
      this.buildTerrainMesh(104, 24);
      this.addRoad(0, 0, 112, 14, "X");
      this.addRoad(0, 0, 14, 112, "Z");
      this.addCrosswalk(0, 0, 14);

      // Perimeter containment walls
      this.addDefenseWall(0, -56, 0, 112, 5.2, "X", 0x4b5563, false);
      this.addDefenseWall(0, 56, 0, 112, 5.2, "X", 0x4b5563, false);
      this.addDefenseWall(-56, 0, 0, 112, 5.2, "Z", 0x4b5563, false);
      this.addDefenseWall(56, 0, 0, 112, 5.2, "Z", 0x4b5563, false);

      // 4 surrounding 2-story CQC buildings for high-ground escapes & kiting
      this.buildTwoStoryHouse(-32, -32, 0, mode === "zombie_boss" ? 0xff1e56 : 0x3ef068);
      this.buildTwoStoryHouse(32, -32, 0, 0xff7722);
      this.buildTwoStoryHouse(-32, 32, 0, 0x38e8ff);
      this.buildTwoStoryHouse(32, 32, 0, 0xffd54a);

      // 4 Neon gantry arches on approach lanes
      this.addNeonArch(0, -24, 0, 16, 6.8, "X", 0, mode === "zombie_boss" ? 0xff1e56 : 0x3ef068);
      this.addNeonArch(0, 24, 0, 16, 6.8, "X", 2, 0xffd54a);
      this.addNeonArch(-24, 0, 0, 16, 6.8, "Z", 4, 0x3ef068);
      this.addNeonArch(24, 0, 0, 16, 6.8, "Z", 6, 0xff4fd8);

      // Street cover vans + central low cover blocks (wide sightlines for boss & horde!)
      this.addStreetProp(-16, 12, 0, "X", 0x3b82f6);
      this.addStreetProp(16, 12, 0, "X", 0xe5322c);
      this.addStreetProp(-16, -12, 0, "X", 0x10b981);
      this.addStreetProp(16, -12, 0, "X", 0xf59e0b);

      // 4 Corner Jump Pads for fast vertical escapes!
      this.addJumpPad(-14, 0, 0);
      this.addJumpPad(14, 0, 0);
      this.addJumpPad(0, 0, 14);
      this.addJumpPad(0, 0, -14);

      // Supply bins + generous ammo/heal/shield pickups around plaza
      this.addSupplyBin(-9, 0, 18, 0);
      this.addSupplyBin(9, 0, 18, 0);
      this.addSupplyBin(-18, 0, 0, Math.PI / 2);
      this.addSupplyBin(18, 0, 0, Math.PI / 2);
      this.spawnRandomLootCluster(-6, 0.1, 8);
      this.spawnRandomLootCluster(6, 0.1, 8);
      this.spawnLootItem(-3, 0.1, 16, { kind: "shield", level: 4 });
      this.spawnLootItem(3, 0.1, 16, { kind: "heal", id: "phoenix", count: 1 });

      this.ring.active = false;
      this.ring.radius = 999;
    }

    buildRingMesh() {
      const geo = new THREE.CylinderGeometry(1, 1, 130, 56, 1, true);
      const ringTex = window.Aapex.Textures ? window.Aapex.Textures.get().ringEnergy : null;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff7b2e,
        map: ringTex,
        transparent: true,
        opacity: ringTex ? 0.58 : 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.ringTex = ringTex;
      this.ring.mesh = new THREE.Mesh(geo, mat);
      this.ring.mesh.position.set(this.ring.cx, 55, this.ring.cz);
      this.ring.mesh.scale.set(this.ring.radius, 1, this.ring.radius);
      this.ring.mesh.visible = this.ring.active;
      this.group.add(this.ring.mesh);
    }

    update(dt, time, isSeeker, onBanner, playerPos = null) {
      if (this.ringTex) {
        this.ringTex.offset.y -= dt * 0.35;
        this.ringTex.offset.x += dt * 0.04;
      }
      // Animate supply bins opening
      for (const bin of this.supplyBins) {
        if (bin.opened && bin.openAnim < 1) {
          bin.openAnim = Math.min(1, bin.openAnim + dt * 3.8);
          bin.lidPivot.rotation.x = -bin.openAnim * 2.05;
        }
      }

      // Hover & spin loot items (distance-culled within 48m of player!)
      const maxLootDistSq = 48 * 48;
      for (let i = 0; i < this.lootItems.length; i++) {
        const loot = this.lootItems[i];
        if (playerPos) {
          const dx = loot.x - playerPos.x;
          const dz = loot.z - playerPos.z;
          if (dx * dx + dz * dz > maxLootDistSq) continue;
        }
        loot.mesh.rotation.y += dt * 1.4;
        loot.mesh.position.y = loot.y + 0.28 + Math.sin(time * 2.8 + loot.phase) * 0.07;
      }

      // Portals rotation & lifetime
      for (let i = this.portals.length - 1; i >= 0; i--) {
        const p = this.portals[i];
        p.meshA.rotation.z += dt * 2.2;
        p.meshB.rotation.z -= dt * 2.2;
        p.expireTimer -= dt;
        if (p.expireTimer <= 0) {
          this.group.remove(p.meshA);
          this.group.remove(p.meshB);
          this.portals.splice(i, 1);
        }
      }

      // Gently bob Jump Tower Balloons & spin Respawn Beacon orbs
      for (const jt of this.jumpTowers) {
        jt.balloon.position.y = jt.topY + 8.5 + Math.sin(time * 1.4 + jt.phase) * 0.65;
      }
      for (const rb of this.respawnBeacons) {
        rb.orb.rotation.y += dt * 2.4;
      }
      // Phase 4: Rotate central holographic monument crystal & counter-rotating rings
      for (let i = 0; i < this.animatedLandmarks.length; i++) {
        const lm = this.animatedLandmarks[i];
        lm.crystal.rotation.y += dt * 1.1;
        lm.crystal.position.y = lm.baseY + Math.sin(time * 2.0) * 0.45;
        lm.ringA.rotation.x += dt * 0.7;
        lm.ringA.rotation.y += dt * 0.9;
        lm.ringB.rotation.x -= dt * 0.85;
        lm.ringB.rotation.z += dt * 0.65;
      }
      // Phase 6: Animate planted Spike core & rotating rings
      if (this.spikeObj) {
        this.spikeObj.core.rotation.y += dt * 3.5;
        this.spikeObj.ringA.rotation.z += dt * 2.8;
        this.spikeObj.ringB.rotation.x += dt * 2.2;
        this.spikeObj.ringB.rotation.y += dt * 1.8;
      }

      // Fortnite build placement hologram flash & damage tint update
      for (const bd of this.builds) {
        if (bd.flashTimer > 0) {
          bd.flashTimer -= dt;
          if (bd.flashTimer <= 0 && bd.baseMat) {
            bd.baseMat.emissive.setHex(0x000000);
            bd.baseMat.emissiveIntensity = 0;
          }
        }
        if (bd.hitFlashTimer > 0) {
          bd.hitFlashTimer -= dt;
          if (bd.hitFlashTimer <= 0 && bd.baseMat) {
            bd.baseMat.emissive.setHex(0x000000);
            bd.baseMat.emissiveIntensity = 0;
          }
        }
      }

      // Valorant Smoke Orbs rotation & fade-out
      for (let i = this.smokes.length - 1; i >= 0; i--) {
        const sm = this.smokes[i];
        sm.timer -= dt;
        sm.ring.rotation.z += dt * 1.4;
        sm.ring.rotation.x += dt * 0.4;
        if (sm.timer < 2.0) {
          const f = Math.max(0.01, sm.timer / 2.0);
          sm.dome.material.opacity = 0.80 * f;
          sm.ring.material.opacity = 0.9 * f;
          sm.mesh.scale.setScalar(0.8 + 0.2 * f);
        }
        if (sm.timer <= 0) {
          this.group.remove(sm.mesh);
          sm.dome.material.dispose();
          sm.ring.material.dispose();
          this.smokes.splice(i, 1);
        }
      }

      // Aegis Dome Shields animation & expiry
      for (let i = this.domeShields.length - 1; i >= 0; i--) {
        const dm = this.domeShields[i];
        dm.timer -= dt;
        dm.ring.rotation.z += dt * 1.1;
        dm.topRing.rotation.z -= dt * 1.6;
        if (dm.timer < 2.0) {
          const blink = 0.4 + 0.6 * Math.abs(Math.sin(time * 12));
          dm.dome.material.opacity = 0.24 * (dm.timer / 2.0) * blink;
          dm.ring.material.opacity = 0.9 * (dm.timer / 2.0);
        }
        if (dm.timer <= 0) {
          this.group.remove(dm.mesh);
          dm.dome.material.dispose();
          dm.ring.material.dispose();
          dm.topRing.material.dispose();
          this.domeShields.splice(i, 1);
        }
      }

      // Nova Heal Drones bobbing & expiry
      for (let i = this.healDrones.length - 1; i >= 0; i--) {
        const dr = this.healDrones[i];
        dr.timer -= dt;
        dr.body.position.y = 1.55 + Math.sin(time * 4.2 + dr.phase) * 0.14;
        dr.body.rotation.y += dt * 2.5;
        dr.aura.rotation.z += dt * 1.4;
        if (dr.timer < 1.5) {
          const f = Math.max(0.01, dr.timer / 1.5);
          dr.aura.material.opacity = 0.65 * f;
          dr.halo.material.opacity = 0.9 * f;
        }
        if (dr.timer <= 0) {
          this.group.remove(dr.mesh);
          dr.aura.material.dispose();
          dr.halo.material.dispose();
          this.healDrones.splice(i, 1);
        }
      }

      // Footprints for Seeker passive
      for (let i = this.footprints.length - 1; i >= 0; i--) {
        const fp = this.footprints[i];
        fp.age += dt;
        fp.mesh.visible = isSeeker;
        fp.mesh.material.opacity = Math.max(0, 0.85 * (1 - fp.age / 16));
        if (fp.age >= 16) {
          this.group.remove(fp.mesh);
          this.footprints.splice(i, 1);
        }
      }

      // Ring shrink logic
      if (this.ring.active) {
        const phases = Config.RING_PHASES;
        const phase = phases[Math.min(this.ring.phaseIdx, phases.length - 1)];
        this.ring.timer -= dt * (this.ringSpeedMult || 1.0);

        if (this.ring.state === "waiting" && this.ring.timer <= 0) {
          this.ring.state = "shrinking";
          this.ring.timer = phase.shrinkTime;
          this.ring.startCx = this.ring.cx;
          this.ring.startCz = this.ring.cz;
          this.ring.startRadius = this.ring.radius;
          if (onBanner) onBanner(`⚠ ROUND ${phase.round} リング縮小開始！`);
        } else if (this.ring.state === "shrinking") {
          const t = 1 - Math.max(0, this.ring.timer) / phase.shrinkTime;
          this.ring.cx = this.ring.startCx + (this.ring.nextCx - this.ring.startCx) * t;
          this.ring.cz = this.ring.startCz + (this.ring.nextCz - this.ring.startCz) * t;
          this.ring.radius = Math.max(0.5, this.ring.startRadius + (this.ring.nextRadius - this.ring.startRadius) * t);

          if (this.ring.timer <= 0) {
            if (this.ring.phaseIdx < phases.length - 1) {
              this.ring.phaseIdx++;
              const nextP = phases[this.ring.phaseIdx];
              this.ring.state = "waiting";
              this.ring.timer = nextP.waitTime;
              this.ring.dps = nextP.dps;
              const shift = nextP.targetRadius * 0.35;
              this.ring.nextCx = Math.max(-130, Math.min(130, this.ring.cx + (Math.random() - 0.5) * shift));
              this.ring.nextCz = Math.max(-130, Math.min(130, this.ring.cz + (Math.random() - 0.5) * shift));
              this.ring.nextRadius = nextP.targetRadius;
              if (onBanner) onBanner(`ROUND ${nextP.round} 次のリング位置が確定`);
            } else {
              this.ring.timer = 0;
            }
          }
        }

        if (this.ring.mesh) {
          this.ring.mesh.position.x = this.ring.cx;
          this.ring.mesh.position.z = this.ring.cz;
          this.ring.mesh.scale.set(Math.max(0.5, this.ring.radius), 1, Math.max(0.5, this.ring.radius));
        }
      }
    }

    // ===== Fortnite Destructible Builds (Wall / Ramp snapped to N/E/S/W) =====
    placeFortniteBuild(type, playerPos, playerYaw) {
      // Snap to nearest 90 degrees so visual mesh and AABB colliders match 100%
      const snapYaw = Math.round(playerYaw / (Math.PI / 2)) * (Math.PI / 2);
      const fwdX = -Math.sin(snapYaw);
      const fwdZ = -Math.cos(snapYaw);
      const rotIdx = ((Math.round(playerYaw / (Math.PI / 2)) % 4) + 4) % 4; // 0:N(-Z), 1:W(-X), 2:S(+Z), 3:E(+X)

      const cx = playerPos.x + fwdX * 3.4;
      const cz = playerPos.z + fwdZ * 3.4;
      const terrainY = this.getTerrainHeight(cx, cz);
      const baseY = type === "floor"
        ? Math.max(terrainY, playerPos.y - 0.18)
        : Math.max(terrainY, Math.floor(playerPos.y));

      // Enforce cap of 36 builds (remove oldest)
      while (this.builds.length >= 36) {
        this.removeBuildAt(0);
      }

      const group = new THREE.Group();
      group.position.set(cx, baseY, cz);
      group.rotation.y = snapYaw;

      const baseMat = new THREE.MeshPhongMaterial({
        color: type === "wall" ? 0x9f6e3f : type === "floor" ? 0x7c5a36 : type === "roof" ? 0x705136 : 0x8d6338,
        emissive: 0x38b6ff,
        emissiveIntensity: 0.72});
      const frameMat = new THREE.MeshBasicMaterial({
        color: 0x38d9ff,
        transparent: true,
        opacity: 0.65
      });

      const colliders = [];
      const alongX = rotIdx === 0 || rotIdx === 2;
      const buildObj = {
        type,
        cx,
        cz,
        baseY,
        snapYaw,
        alongX,
        editState: 0,
        hp: 150,
        maxHp: 150,
        mesh: group,
        baseMat,
        frameMat,
        colliders,
        flashTimer: 0.35,
        hitFlashTimer: 0
      };

      if (type === "wall") {
        this._buildWallGeometry(buildObj);
      } else if (type === "floor") {
        const w = 4.6;
        const d = 4.6;
        const t = 0.34;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), baseMat);
        slab.position.y = t / 2;
        const trimX = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, 0.12), frameMat);
        trimX.position.y = t + 0.02;
        const trimZ = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, d + 0.08), frameMat);
        trimZ.position.y = t + 0.02;
        group.add(slab, trimX, trimZ);
        const col = {
          minX: cx - w / 2, maxX: cx + w / 2,
          minY: baseY, maxY: baseY + t,
          minZ: cz - d / 2, maxZ: cz + d / 2,
          isClimbable: true, buildRef: buildObj, mesh: slab
        };
        this.registerCollider(col);
        colliders.push(col);
      } else if (type === "roof") {
        // Fortnite 4-sided Pyramid Roof Cone
        const cone = new THREE.Mesh(new THREE.ConeGeometry(3.25, 2.2, 4), baseMat);
        cone.position.y = 1.1;
        cone.rotation.y = Math.PI / 4;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.12, 4.65), frameMat);
        trim.position.y = 0.06;
        group.add(cone, trim);
        const c1 = {
          minX: cx - 2.3, maxX: cx + 2.3, minY: baseY, maxY: baseY + 0.9,
          minZ: cz - 2.3, maxZ: cz + 2.3, isClimbable: true, buildRef: buildObj, mesh: cone
        };
        const c2 = {
          minX: cx - 1.2, maxX: cx + 1.2, minY: baseY + 0.9, maxY: baseY + 2.0,
          minZ: cz - 1.2, maxZ: cz + 1.2, isClimbable: true, buildRef: buildObj, mesh: cone
        };
        this.registerCollider(c1);
        this.registerCollider(c2);
        colliders.push(c1, c2);
      } else {
        // Walkable Fortnite Ramp: sloped visual + 5 stepped AABB colliders (0.62m step <= Player stepHeight 0.65m!)
        const w = 4.4;
        const d = 4.2;
        const h = 3.1;
        const slopeLen = Math.hypot(d, h);
        const slopeAng = Math.atan2(h, d);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, slopeLen), baseMat);
        slab.position.set(0, h / 2, 0);
        slab.rotation.x = slopeAng;
        slab.receiveShadow = true;
        group.add(slab);

        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, slopeLen), frameMat);
        railL.position.set(-w / 2 + 0.07, h / 2 + 0.12, 0);
        railL.rotation.x = slopeAng;
        const railR = railL.clone();
        railR.position.x = w / 2 - 0.07;
        group.add(railL, railR);

        const steps = 5;
        const stepDepth = d / steps;
        const stepRise = h / steps;
        for (let s = 0; s < steps; s++) {
          const localZ = d / 2 - (s + 0.5) * stepDepth; // near player (low) -> forward (high)
          const stepH = (s + 1) * stepRise;
          const worldX = cx + localZ * Math.sin(snapYaw);
          const worldZ = cz + localZ * Math.cos(snapYaw);
          const colW = alongX ? w : stepDepth;
          const colD = alongX ? stepDepth : w;
          const col = {
            minX: worldX - colW / 2,
            maxX: worldX + colW / 2,
            minY: baseY,
            maxY: baseY + stepH,
            minZ: worldZ - colD / 2,
            maxZ: worldZ + colD / 2,
            isClimbable: true,
            buildRef: buildObj,
            mesh: slab
          };
          this.registerCollider(col);
          colliders.push(col);
        }
      }

      this.group.add(group);
      this.builds.push(buildObj);
      return buildObj;
    }

    _buildWallGeometry(buildObj) {
      const group = buildObj.mesh;
      while (group.children.length > 0) {
        const ch = group.children[0];
        group.remove(ch);
        if (ch.geometry && ch.geometry.dispose) ch.geometry.dispose();
      }
      if (buildObj.colliders.length > 0) {
        const oldSet = new Set(buildObj.colliders);
        for (let i = 0; i < buildObj.colliders.length; i++) {
          this.unindexCollider(buildObj.colliders[i]);
        }
        this.colliders = this.colliders.filter((c) => !oldSet.has(c));
        buildObj.colliders.length = 0;
      }

      const w = 4.6, h = 3.4, t = 0.42;
      const { cx, cz, baseY, snapYaw, alongX, baseMat, frameMat, editState } = buildObj;

      const addWallSeg = (lx, ly, sw, sh) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, t), baseMat);
        m.position.set(lx, ly + sh / 2, 0);
        group.add(m);
        const wx = cx + lx * Math.cos(snapYaw);
        const wz = cz - lx * Math.sin(snapYaw);
        const colW = alongX ? sw : t;
        const colD = alongX ? t : sw;
        const col = {
          minX: wx - colW / 2, maxX: wx + colW / 2,
          minY: baseY + ly, maxY: baseY + ly + sh,
          minZ: wz - colD / 2, maxZ: wz + colD / 2,
          isClimbable: true, buildRef: buildObj, mesh: m
        };
        this.registerCollider(col);
        buildObj.colliders.push(col);
      };

      if (editState === 1) {
        // Window cutout: 4 solid segments around 1.6m x 1.1m center peek window!
        addWallSeg(-1.55, 0, 1.5, h);
        addWallSeg(1.55, 0, 1.5, h);
        addWallSeg(0, 0, 1.6, 1.15);
        addWallSeg(0, 2.25, 1.6, h - 2.25);
      } else if (editState === 2) {
        // Walk-through Doorway arch: 3 solid segments around 1.8m x 2.4m door!
        addWallSeg(-1.6, 0, 1.4, h);
        addWallSeg(1.6, 0, 1.4, h);
        addWallSeg(0, 2.4, 1.8, h - 2.4);
      } else {
        // Solid wall
        addWallSeg(0, 0, w, h);
      }

      const trimTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, t + 0.08), frameMat);
      trimTop.position.y = h;
      group.add(trimTop);
    }

    editFortniteBuild(buildObj) {
      if (!buildObj || buildObj.type !== "wall") return null;
      buildObj.editState = (buildObj.editState + 1) % 3;
      this._buildWallGeometry(buildObj);
      buildObj.baseMat.emissive.setHex(0x38e8ff);
      buildObj.baseMat.emissiveIntensity = 0.85;
      buildObj.flashTimer = 0.25;
      return buildObj.editState === 1 ? "窓付き壁 (WINDOW)" : buildObj.editState === 2 ? "ドア付き壁 (DOOR)" : "通常壁 (SOLID)";
    }

    removeBuildAt(idx) {
      const bd = this.builds[idx];
      if (!bd) return;
      this.group.remove(bd.mesh);
      if (bd.baseMat) bd.baseMat.dispose();
      if (bd.frameMat) bd.frameMat.dispose();
      const set = new Set(bd.colliders);
      for (let i = 0; i < bd.colliders.length; i++) {
        this.unindexCollider(bd.colliders[i]);
      }
      this.colliders = this.colliders.filter((c) => !set.has(c));
      this.builds.splice(idx, 1);
    }

    damageBuild(buildObj, dmg) {
      if (!buildObj) return false;
      buildObj.hp -= dmg;
      if (buildObj.hp <= 0) {
        const idx = this.builds.indexOf(buildObj);
        if (idx >= 0) this.removeBuildAt(idx);
        return true;
      }
      if (buildObj.baseMat) {
        buildObj.baseMat.emissive.setHex(0xff3030);
        buildObj.baseMat.emissiveIntensity = 0.7;
        buildObj.hitFlashTimer = 0.14;
        const pct = Math.max(0.25, buildObj.hp / buildObj.maxHp);
        buildObj.baseMat.color.setHex(pct < 0.4 ? 0x5c3622 : pct < 0.75 ? 0x7b5230 : 0x9f6e3f);
      }
      return false;
    }

    // ===== Valorant Tactical Smoke Orb (Blocks enemy bot LOS!) =====
    addSmokeOrb(pos) {
      const radius = 5.2;
      const g = new THREE.Group();
      g.position.set(pos.x, pos.y + radius * 0.42, pos.z);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 16, 12),
        new THREE.MeshBasicMaterial({
          color: 0x3b2a6e,
          transparent: true,
          opacity: 0.80,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.14, 8, 28),
        new THREE.MeshBasicMaterial({
          color: 0xa864ff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ring.rotation.x = Math.PI / 2;
      g.add(dome, ring);
      this.group.add(g);

      const smokeObj = {
        center: new THREE.Vector3(pos.x, pos.y + radius * 0.42, pos.z),
        radius,
        mesh: g,
        dome,
        ring,
        timer: 12.0
      };
      this.smokes.push(smokeObj);
      return smokeObj;
    }

    isLineBlockedBySmoke(p1, p2) {
      if (!this.smokes || this.smokes.length === 0) return false;
      const segX = p2.x - p1.x;
      const segY = p2.y - p1.y;
      const segZ = p2.z - p1.z;
      const segLenSq = segX * segX + segY * segY + segZ * segZ;
      for (let i = 0; i < this.smokes.length; i++) {
        const sm = this.smokes[i];
        const cx = sm.center.x;
        const cy = sm.center.y;
        const cz = sm.center.z;
        let t = 0;
        if (segLenSq > 1e-6) {
          t = ((cx - p1.x) * segX + (cy - p1.y) * segY + (cz - p1.z) * segZ) / segLenSq;
          t = Math.max(0, Math.min(1, t));
        }
        const dx = p1.x + segX * t - cx;
        const dy = p1.y + segY * t - cy;
        const dz = p1.z + segZ * t - cz;
        if (dx * dx + dy * dy + dz * dz <= sm.radius * sm.radius) {
          return true;
        }
      }
      return false;
    }

    // ===== Aegis Dome Shield (Blocks bullets crossing dome shell!) =====
    addDomeShield(pos) {
      const radius = 6.2;
      const g = new THREE.Group();
      const baseY = this.getTerrainHeight(pos.x, pos.z);
      const y = Math.max(baseY, pos.y);
      g.position.set(pos.x, y, pos.z);

      const domeMat = new THREE.MeshBasicMaterial({
        color: 0xffd54a,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        domeMat
      );
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffe46b,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.14, 8, 32), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;

      const topRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.08, 6, 28), ringMat.clone());
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = radius * 0.68;

      g.add(dome, ring, topRing);
      this.group.add(g);

      const obj = { center: new THREE.Vector3(pos.x, y, pos.z), radius, mesh: g, dome, ring, topRing, timer: 12.0 };
      this.domeShields.push(obj);
      return obj;
    }

    bulletHitsDome(p1, p2) {
      if (!this.domeShields || this.domeShields.length === 0) return null;
      for (let i = 0; i < this.domeShields.length; i++) {
        const dm = this.domeShields[i];
        const r = dm.radius;
        const d1 = p1.distanceTo(dm.center);
        const d2 = p2.distanceTo(dm.center);
        const in1 = d1 < r && p1.y >= dm.center.y - 0.5;
        const in2 = d2 < r && p2.y >= dm.center.y - 0.5;
        if (in1 !== in2) {
          const hit = new THREE.Vector3().lerpVectors(p1, p2, 0.5);
          return { point: hit, dome: dm };
        }
      }
      return null;
    }

    isInsideDome(pos) {
      if (!this.domeShields) return false;
      for (let i = 0; i < this.domeShields.length; i++) {
        const dm = this.domeShields[i];
        if (pos.distanceTo(dm.center) < dm.radius) return true;
      }
      return false;
    }

    // ===== Nova Floating Heal Drone (Auto HP + Shield aura!) =====
    addHealDrone(pos) {
      const baseY = this.getTerrainHeight(pos.x, pos.z);
      const y = Math.max(baseY, pos.y);
      const g = new THREE.Group();
      g.position.set(pos.x, y, pos.z);

      const body = new THREE.Group();
      body.position.y = 1.55;
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 1),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.06, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.9 })
      );
      halo.rotation.x = Math.PI / 2;
      body.add(core, halo);

      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 7.0, 32),
        new THREE.MeshBasicMaterial({
          color: 0xff6ee0,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.08;

      g.add(body, aura);
      this.group.add(g);

      const obj = { center: new THREE.Vector3(pos.x, y, pos.z), radius: 7.0, mesh: g, body, halo, aura, timer: 8.5, phase: Math.random() * 6 };
      this.healDrones.push(obj);
      return obj;
    }

    isOutsideRing(x, z) {
      if (!this.ring.active) return false;
      return Math.hypot(x - this.ring.cx, z - this.ring.cz) > this.ring.radius;
    }

    // Fast segment vs AABB & terrain raycast for bullets and bot line-of-sight
    raycastSolid(origin, dir, maxDist) {
      let bestT = maxDist;
      let hitPoint = null;
      let hitNormal = null;
      let hitCollider = null;

      // Check nearby AABB colliders via 2D Spatial Hash Grid (huge speedup!)
      const endX = origin.x + dir.x * maxDist;
      const endZ = origin.z + dir.z * maxDist;
      const candidates = this.getNearbyColliders(
        Math.min(origin.x, endX) - 0.5,
        Math.max(origin.x, endX) + 0.5,
        Math.min(origin.z, endZ) - 0.5,
        Math.max(origin.z, endZ) + 0.5
      );
      for (let i = 0; i < candidates.length; i++) {
        const b = candidates[i];
        let tmin = 0;
        let tmax = bestT;

        // X
        if (Math.abs(dir.x) < 1e-7) {
          if (origin.x < b.minX || origin.x > b.maxX) continue;
        } else {
          let t1 = (b.minX - origin.x) / dir.x;
          let t2 = (b.maxX - origin.x) / dir.x;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        }
        // Y
        if (Math.abs(dir.y) < 1e-7) {
          if (origin.y < b.minY || origin.y > b.maxY) continue;
        } else {
          let t1 = (b.minY - origin.y) / dir.y;
          let t2 = (b.maxY - origin.y) / dir.y;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        }
        // Z
        if (Math.abs(dir.z) < 1e-7) {
          if (origin.z < b.minZ || origin.z > b.maxZ) continue;
        } else {
          let t1 = (b.minZ - origin.z) / dir.z;
          let t2 = (b.maxZ - origin.z) / dir.z;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) continue;
        }

        if (tmin >= 0 && tmin < bestT) {
          bestT = tmin;
          hitPoint = new THREE.Vector3().copy(origin).addScaledVector(dir, bestT);
          hitNormal = new THREE.Vector3(0, 1, 0);
          hitCollider = b;
        }
      }

      // Fast O(1) plane intersection on flat arenas; binary-refined terrain march elsewhere
      if (this.mode === "zombie_wave" || this.mode === "zombie_boss" || this.mode === "spike") {
        if (dir.y < -1e-6 && origin.y > 0) {
          const tG = -origin.y / dir.y;
          if (tG >= 0 && tG < bestT) {
            bestT = tG;
            hitPoint = new THREE.Vector3(origin.x + dir.x * tG, 0, origin.z + dir.z * tG);
            hitNormal = new THREE.Vector3(0, 1, 0);
            hitCollider = null;
          }
        }
      } else {
        const step = maxDist > 20 ? 1.0 : 0.4;
        let prevD = 0;
        for (let d = 0.2; d <= bestT; d += step) {
          const px = origin.x + dir.x * d;
          const py = origin.y + dir.y * d;
          const pz = origin.z + dir.z * d;
          const th = this.getTerrainHeight(px, pz);
          if (py <= th) {
            let lo = prevD;
            let hi = d;
            for (let k = 0; k < 4; k++) {
              const mid = (lo + hi) * 0.5;
              const mx = origin.x + dir.x * mid;
              const my = origin.y + dir.y * mid;
              const mz = origin.z + dir.z * mid;
              if (my <= this.getTerrainHeight(mx, mz)) {
                hi = mid;
              } else {
                lo = mid;
              }
            }
            const hitD = (lo + hi) * 0.5;
            bestT = hitD;
            const hx = origin.x + dir.x * hitD;
            const hz = origin.z + dir.z * hitD;
            hitPoint = new THREE.Vector3(hx, this.getTerrainHeight(hx, hz), hz);
            hitNormal = new THREE.Vector3(0, 1, 0);
            hitCollider = null;
            break;
          }
          prevD = d;
        }
      }

      if (hitPoint) {
        return { distance: bestT, point: hitPoint, normal: hitNormal, collider: hitCollider };
      }
      return null;
    }
  }

  window.Aapex.GameMap = GameMap;
})();
