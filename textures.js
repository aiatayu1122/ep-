window.Aapex = window.Aapex || {};

(function () {
  function createCanvas(size = 256, scale = 2) {
    const canvas = document.createElement("canvas");
    canvas.width = size * scale;
    canvas.height = size * scale;
    const ctx = canvas.getContext("2d");
    if (scale !== 1) ctx.scale(scale, scale);
    return { canvas, ctx };
  }

  function addNoise(ctx, size, strength = 16) {
    const cw = ctx.canvas.width || size;
    const ch = ctx.canvas.height || size;
    const img = ctx.getImageData(0, 0, cw, ch);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * strength * 2;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  }

  function makeWallPanelTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    // Base brushed metallic wall
    ctx.fillStyle = "#cfd4dc";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 10);

    // Vertical seam panels with crisp bevel highlight/shadow
    ctx.strokeStyle = "rgba(45, 52, 65, 0.62)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath();
    ctx.moveTo(s / 2, 0);
    ctx.lineTo(s / 2, s);
    ctx.moveTo(0, s * 0.32);
    ctx.lineTo(s, s * 0.32);
    ctx.moveTo(0, s * 0.78);
    ctx.lineTo(s, s * 0.78);
    ctx.stroke();

    // Crisp light bevel highlights next to seams
    ctx.strokeStyle = "rgba(255, 255, 255, 0.38)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s / 2 + 3, 0);
    ctx.lineTo(s / 2 + 3, s * 0.78);
    ctx.moveTo(0, s * 0.32 + 3);
    ctx.lineTo(s, s * 0.32 + 3);
    ctx.stroke();

    // Subtle upper tech stripe
    ctx.fillStyle = "rgba(40, 48, 60, 0.16)";
    ctx.fillRect(8, 12, s - 16, s * 0.22);

    // Baked Ambient Occlusion (top eaves shadow + bottom ground contact shadow!)
    const topAo = ctx.createLinearGradient(0, 0, 0, s * 0.18);
    topAo.addColorStop(0, "rgba(18, 24, 34, 0.34)");
    topAo.addColorStop(1, "rgba(18, 24, 34, 0.0)");
    ctx.fillStyle = topAo;
    ctx.fillRect(0, 0, s, s * 0.18);

    const botAo = ctx.createLinearGradient(0, s * 0.62, 0, s * 0.80);
    botAo.addColorStop(0, "rgba(12, 16, 24, 0.0)");
    botAo.addColorStop(1, "rgba(12, 16, 24, 0.30)");
    ctx.fillStyle = botAo;
    ctx.fillRect(0, s * 0.62, s, s * 0.18);

    // Rivets
    ctx.fillStyle = "rgba(60, 68, 82, 0.6)";
    const rivetPts = [
      [14, 14], [116, 14], [140, 14], [242, 14],
      [14, 94], [116, 94], [140, 94], [242, 94],
      [14, 188], [116, 188], [140, 188], [242, 188]
    ];
    rivetPts.forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Bottom hazard warning stripe
    const bandY = Math.floor(s * 0.8);
    const bandH = s - bandY;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, bandY, s, bandH);
    ctx.clip();
    ctx.fillStyle = "#2b3038";
    ctx.fillRect(0, bandY, s, bandH);
    ctx.fillStyle = "rgba(255, 165, 36, 0.72)";
    for (let x = -s; x < s * 2; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, bandY + bandH);
      ctx.lineTo(x + 14, bandY + bandH);
      ctx.lineTo(x + 34, bandY);
      ctx.lineTo(x + 20, bandY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  function makeConcreteFloorTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    ctx.fillStyle = "#c8ced6";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 14);

    // Tactical grid slabs with baked shadow/highlight bevel
    const step = 64;
    for (let i = 0; i <= s; i += step) {
      ctx.strokeStyle = "rgba(20, 26, 36, 0.48)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, s);
      ctx.moveTo(0, i);
      ctx.lineTo(s, i);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(i + 2.5, 0);
      ctx.lineTo(i + 2.5, s);
      ctx.moveTo(0, i + 2.5);
      ctx.lineTo(s, i + 2.5);
      ctx.stroke();
    }

    // Center diamond stencil
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s / 2, 28);
    ctx.lineTo(s - 28, s / 2);
    ctx.lineTo(s / 2, s - 28);
    ctx.lineTo(28, s / 2);
    ctx.closePath();
    ctx.stroke();

    // Inner cross markings
    ctx.fillStyle = "rgba(255, 130, 40, 0.25)";
    ctx.fillRect(s / 2 - 22, s / 2 - 3, 44, 6);
    ctx.fillRect(s / 2 - 3, s / 2 - 22, 6, 44);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  function makeCratePanelTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    ctx.fillStyle = "#d0d5dd";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 12);

    // Ribbed container ridges with baked 3D gradient AO
    for (let x = 18; x < s - 18; x += 24) {
      const rg = ctx.createLinearGradient(x, 0, x + 16, 0);
      rg.addColorStop(0.0, "rgba(0, 0, 0, 0.24)");
      rg.addColorStop(0.45, "rgba(0, 0, 0, 0.04)");
      rg.addColorStop(0.75, "rgba(255, 255, 255, 0.26)");
      rg.addColorStop(1.0, "rgba(0, 0, 0, 0.14)");
      ctx.fillStyle = rg;
      ctx.fillRect(x, 20, 16, s - 40);
    }
    const crateAo = ctx.createLinearGradient(0, s - 36, 0, s);
    crateAo.addColorStop(0, "rgba(0,0,0,0)");
    crateAo.addColorStop(1, "rgba(0,0,0,0.34)");
    ctx.fillStyle = crateAo;
    ctx.fillRect(0, s - 36, s, 36);

    // Heavy frame border
    ctx.strokeStyle = "rgba(28, 34, 42, 0.65)";
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, s - 14, s - 14);

    // Corner diagonal brackets
    ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
    ctx.fillRect(18, 18, 26, 6);
    ctx.fillRect(s - 44, 18, 26, 6);
    ctx.fillRect(18, s - 24, 26, 6);
    ctx.fillRect(s - 44, s - 24, 26, 6);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  function makeTerrainDetailTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    ctx.fillStyle = "#e6e2dc";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 22);

    // Sedimentary rock & sand striations
    for (let i = 0; i < 42; i++) {
      const y = Math.random() * s;
      const h = 2 + Math.random() * 8;
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(95, 75, 55, 0.12)" : "rgba(255, 245, 230, 0.16)";
      ctx.fillRect(0, y, s, h);
    }

    // Subtle pebbles
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(65, 52, 42, 0.18)" : "rgba(255, 255, 255, 0.14)";
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(28, 28);
    tex.anisotropy = 4;
    return tex;
  }

  function makeRingEnergyTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    ctx.clearRect(0, 0, s, s);

    // Base translucent energy glow
    const grad = ctx.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, "rgba(255, 75, 18, 0.15)");
    grad.addColorStop(0.5, "rgba(255, 115, 28, 0.42)");
    grad.addColorStop(1, "rgba(255, 60, 10, 0.65)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);

    // Vertical plasma scan lines
    for (let x = 0; x < s; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? "rgba(255, 210, 120, 0.55)" : "rgba(255, 120, 30, 0.25)";
      ctx.fillRect(x, 0, 2, s);
    }

    // Hex honeycomb grid overlay
    ctx.strokeStyle = "rgba(255, 225, 160, 0.48)";
    ctx.lineWidth = 1.6;
    const r = 18;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    for (let col = -1; col < s / dx + 2; col++) {
      for (let row = -1; row < s / dy + 2; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 4);
    return tex;
  }

  function createSkyDome(scene) {
    const group = new THREE.Group();
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);

    // Cinematic golden-sunset to sapphire-blue atmosphere gradient
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, "#123266");
    g.addColorStop(0.24, "#2865a3");
    g.addColorStop(0.42, "#6fa5cf");
    g.addColorStop(0.51, "#e2c2a2");
    g.addColorStop(0.57, "#f0995b");
    g.addColorStop(0.64, "#e86e38");
    g.addColorStop(0.74, "#8a5239");
    g.addColorStop(1.0, "#38261e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Baked soft layered sunset cirrus clouds (zero extra 3D cloud draw calls!)
    for (let i = 0; i < 42; i++) {
      const cx = (i * 73) % 512;
      const cy = 175 + ((i * 29) % 105);
      const rx = 38 + (i % 5) * 18;
      const ry = 5 + (i % 3) * 4;
      const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      const warm = cy > 235;
      cg.addColorStop(0.0, warm ? "rgba(255, 222, 186, 0.34)" : "rgba(255, 248, 240, 0.28)");
      cg.addColorStop(0.55, warm ? "rgba(255, 168, 112, 0.16)" : "rgba(220, 236, 255, 0.12)");
      cg.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const skyTex = new THREE.CanvasTexture(canvas);
    skyTex.anisotropy = 4;
    const domeGeo = new THREE.SphereGeometry(390, 36, 24);
    const domeMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    group.add(dome);

    // Radiant setting sun disc + soft additive corona halo (fits cleanly inside farDay 460!)
    const sunGroup = new THREE.Group();
    const sunPos = new THREE.Vector3(160, 112, -265);
    sunGroup.position.copy(sunPos);
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(18, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff8df, fog: false })
    );
    const sunHaloMat = new THREE.SpriteMaterial({
      map: makeBloomHaloTexture(),
      color: 0xffb266,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false
    });
    const sunHalo = new THREE.Sprite(sunHaloMat);
    sunHalo.scale.set(145, 145, 1);
    sunGroup.add(sunCore, sunHalo);
    group.add(sunGroup);

    scene.add(group);
    return group;
  }

  function createNightSkyDome(scene) {
    const group = new THREE.Group();
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");

    // Eerie Shadowfall obsidian night sky fading into blood-crimson horizon!
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, "#030208");
    g.addColorStop(0.32, "#0d0816");
    g.addColorStop(0.50, "#2a0b14");
    g.addColorStop(0.60, "#4f1018");
    g.addColorStop(0.70, "#1c0912");
    g.addColorStop(1.0, "#060409");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle cold stars overhead
    ctx.fillStyle = "rgba(255, 220, 220, 0.72)";
    for (let i = 0; i < 120; i++) {
      const sx = Math.random() * 512;
      const sy = Math.random() * 210;
      const sr = Math.random() < 0.15 ? 2 : 1;
      ctx.fillRect(sx, sy, sr, sr);
    }

    const skyTex = new THREE.CanvasTexture(canvas);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(540, 32, 24),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    group.add(dome);

    // Giant terrifying Blood Moon!
    const moonGroup = new THREE.Group();
    moonGroup.position.set(165, 175, -310);
    const moonCore = new THREE.Mesh(
      new THREE.SphereGeometry(34, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f, fog: false })
    );
    const moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(64, 20, 20),
      new THREE.MeshBasicMaterial({
        color: 0xcc1820,
        transparent: true,
        opacity: 0.28,
        fog: false,
        depthWrite: false
      })
    );
    moonGroup.add(moonCore, moonHalo);
    group.add(moonGroup);

    // Dark storm cloud silhouettes
    const stormMat = new THREE.MeshBasicMaterial({
      color: 0x160a14,
      transparent: true,
      opacity: 0.68,
      fog: false
    });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 250 + (i % 3) * 55;
      const cy = 112 + (i % 4) * 14;
      const cluster = new THREE.Group();
      cluster.position.set(Math.cos(ang) * dist, cy, Math.sin(ang) * dist);
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(new THREE.BoxGeometry(34 + j * 12, 6, 16), stormMat);
        puff.position.set((j - 1) * 18, (j % 2) * 2.5, (j - 1) * 5);
        cluster.add(puff);
      }
      cluster.lookAt(0, cy, 0);
      group.add(cluster);
    }

    group.visible = false;
    scene.add(group);
    return group;
  }

  function makeCityAsphaltTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    ctx.fillStyle = "#565d68";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 18);

    // Subtle aggregate speckles
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(18,22,28,0.16)";
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }

    // Fine sidewalk / pavement seam lines
    ctx.strokeStyle = "rgba(30, 35, 44, 0.22)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= s; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, s);
      ctx.moveTo(0, i);
      ctx.lineTo(s, i);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    tex.anisotropy = 4;
    return tex;
  }

  function makeCityWindowTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s);

    ctx.fillStyle = "#202733";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 8);

    // Structural horizontal floor bands
    ctx.fillStyle = "#161c26";
    for (let y = 0; y < s; y += 32) {
      ctx.fillRect(0, y, s, 8);
    }

    // Glowing lit office windows with interior depth gradient & blinds
    const palette = ["#78e6ff", "#ffd27d", "#dbeafe", "#38bdf8", "#fbbf24", "#e0f2fe"];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const wx = col * 32 + 6;
        const wy = row * 32 + 12;
        if (Math.random() < 0.62) {
          const base = palette[Math.floor(Math.random() * palette.length)];
          const wg = ctx.createLinearGradient(wx, wy, wx, wy + 14);
          wg.addColorStop(0.0, "#ffffff");
          wg.addColorStop(0.45, base);
          wg.addColorStop(1.0, "#1e293b");
          ctx.fillStyle = wg;
          ctx.globalAlpha = 0.72 + Math.random() * 0.28;
          ctx.fillRect(wx, wy, 20, 14);
          ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
          ctx.fillRect(wx, wy + 5, 20, 1.5);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = "#263142";
          ctx.fillRect(wx, wy, 20, 14);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 5);
    return tex;
  }

  function makeBloomHaloTexture() {
    const s = 128;
    const { canvas, ctx } = createCanvas(s, 1);
    const g = ctx.createRadialGradient(s / 2, s / 2, 3, s / 2, s / 2, s / 2);
    g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
    g.addColorStop(0.22, "rgba(255, 255, 255, 0.72)");
    g.addColorStop(0.55, "rgba(255, 255, 255, 0.22)");
    g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return new THREE.CanvasTexture(canvas);
  }

  function makeNeonSignTexture(title, subtitle, accentColor, bgColor = "#0a0e18") {
    const w = 256;
    const h = 96;
    const canvas = document.createElement("canvas");
    canvas.width = w * 2;
    canvas.height = h * 2;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal scanlines
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    // Glowing double neon border
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    // Bold title
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 28px 'Segoe UI', system-ui, sans-serif";
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(title, w / 2, 40);

    // Subtitle
    ctx.shadowBlur = 6;
    ctx.font = "700 16px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = accentColor;
    ctx.fillText(subtitle, w / 2, 70);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    return tex;
  }

  function makeWallBumpTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s, 1);
    ctx.fillStyle = "#888888";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 10);
    ctx.strokeStyle = "#202020";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath();
    ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
    ctx.moveTo(0, s * 0.32); ctx.lineTo(s, s * 0.32);
    ctx.moveTo(0, s * 0.78); ctx.lineTo(s, s * 0.78);
    ctx.stroke();
    ctx.fillStyle = "#e0e0e0";
    [[14, 14], [116, 14], [140, 14], [242, 14], [14, 94], [116, 94], [140, 94], [242, 94]].forEach(([rx, ry]) => {
      ctx.beginPath(); ctx.arc(rx, ry, 2.8, 0, Math.PI * 2); ctx.fill();
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    return tex;
  }

  function makeFloorBumpTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s, 1);
    ctx.fillStyle = "#909090";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 16);
    ctx.strokeStyle = "#242424";
    ctx.lineWidth = 3;
    for (let i = 0; i <= s; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s);
      ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    return tex;
  }

  function makeCrateBumpTexture() {
    const s = 256;
    const { canvas, ctx } = createCanvas(s, 1);
    ctx.fillStyle = "#7a7a7a";
    ctx.fillRect(0, 0, s, s);
    for (let x = 18; x < s - 18; x += 24) {
      ctx.fillStyle = "#d8d8d8";
      ctx.fillRect(x, 20, 10, s - 40);
      ctx.fillStyle = "#363636";
      ctx.fillRect(x + 10, 20, 4, s - 40);
    }
    ctx.strokeStyle = "#e8e8e8"; ctx.lineWidth = 12; ctx.strokeRect(6, 6, s - 12, s - 12);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    return tex;
  }

  function makeMetalBumpTexture() {
    const s = 128;
    const { canvas, ctx } = createCanvas(s, 1);
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, s, s);
    addNoise(ctx, s, 8);
    // Very subtle fine horizontal brushed satin streaks (no harsh moiré stripes)
    for (let y = 0; y < s; y += 3) {
      const v = 122 + Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, s, 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    return tex;
  }

  let cache = null;
  function getTextures() {
    if (!cache) {
      cache = {
        wallPanel: makeWallPanelTexture(),
        concreteFloor: makeConcreteFloorTexture(),
        cratePanel: makeCratePanelTexture(),
        terrainDetail: makeTerrainDetailTexture(),
        ringEnergy: makeRingEnergyTexture(),
        cityAsphalt: makeCityAsphaltTexture(),
        cityWindow: makeCityWindowTexture(),
        bloomHalo: makeBloomHaloTexture(),
        wallBump: makeWallBumpTexture(),
        floorBump: makeFloorBumpTexture(),
        crateBump: makeCrateBumpTexture(),
        metalBump: makeMetalBumpTexture(),
        neonSigns: [
          makeNeonSignTexture("APEX LEGENDS", "SEASON 01", "#ff3b2f"),
          makeNeonSignTexture("FRAGMENT 01", "NEO CITY", "#38e8ff"),
          makeNeonSignTexture("ARMORY // 35", "全35武器完備", "#ffd54a"),
          makeNeonSignTexture("PHANTOM VOID", "SECTOR-7", "#b85cff"),
          makeNeonSignTexture("RUSH STIM", "SPEED LAB", "#3ef068"),
          makeNeonSignTexture("NEO MARKET", "24H SUPPLY", "#ff7722"),
          makeNeonSignTexture("MEDICAL BAY", "NOVA CLINIC", "#ff4fd8"),
          makeNeonSignTexture("FIRING RANGE", "射撃訓練場", "#38e8ff")
        ]
      };
    }
    return cache;
  }

  window.Aapex.Textures = {
    get: getTextures,
    createSkyDome,
    createNightSkyDome
  };
})();
