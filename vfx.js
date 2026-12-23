window.Aapex = window.Aapex || {};

(function () {
  // Dedicated 3D VFX Engine with shared geometries, single reusable PointLight, and zero-GC scratch vectors!
  class VfxEngine {
    constructor(scene, camera) {
      this.scene = scene;
      this.camera = camera;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.particles = [];
      this.maxParticles = 85;
      this._tmpV = new THREE.Vector3();
      this._tmpV2 = new THREE.Vector3();

      this.geo = {
        spark: new THREE.BoxGeometry(0.055, 0.055, 0.45),
        shard: new THREE.OctahedronGeometry(0.16, 0),
        orb: new THREE.SphereGeometry(0.24, 7, 7),
        ring: new THREE.RingGeometry(0.55, 0.94, 20),
        dome: new THREE.SphereGeometry(1.0, 12, 10),
        pillar: new THREE.CylinderGeometry(0.18, 0.72, 6.5, 8, 1, true),
        bulletCore: new THREE.BoxGeometry(0.075, 0.075, 2.2),
        bulletGlow: new THREE.BoxGeometry(0.21, 0.21, 2.85),
        shell: new THREE.CylinderGeometry(0.014, 0.014, 0.06, 5)
      };

      // Single shared dynamic PointLight (eliminates 3+ extra pixel shader lights & weapon-switch recompiles!)
      this.fxLight = new THREE.PointLight(0xffffff, 0, 32, 1.5);
      this.scene.add(this.fxLight);
      this.lightTimer = 0;
      this.lightDuration = 0.2;
      this.lightPeak = 0;
    }

    setMaxParticles(n) {
      this.maxParticles = Math.max(40, n);
      while (this.particles.length > this.maxParticles) {
        const old = this.particles.shift();
        this.group.remove(old.mesh);
        this.disposeMeshMaterials(old.mesh);
      }
    }

    triggerLight(pos, colorHex, intensity, distance, duration) {
      this.fxLight.position.copy(pos);
      this.fxLight.color.setHex(colorHex);
      this.fxLight.distance = distance;
      this.fxLight.intensity = intensity;
      this.lightPeak = intensity;
      this.lightTimer = duration;
      this.lightDuration = Math.max(0.05, duration);
    }

    disposeMeshMaterials(obj) {
      if (!obj) return;
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          for (let i = 0; i < obj.material.length; i++) {
            const m = obj.material[i];
            if (m && m.dispose) m.dispose();
          }
        } else if (obj.material.dispose) {
          obj.material.dispose();
        }
      }
      if (obj.children && obj.children.length > 0) {
        for (let i = 0; i < obj.children.length; i++) {
          this.disposeMeshMaterials(obj.children[i]);
        }
      }
    }

    pushParticle(p) {
      this.group.add(p.mesh);
      this.particles.push(p);
      while (this.particles.length > this.maxParticles) {
        const old = this.particles.shift();
        this.group.remove(old.mesh);
        this.disposeMeshMaterials(old.mesh);
      }
    }

    clear() {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        this.group.remove(p.mesh);
        this.disposeMeshMaterials(p.mesh);
      }
      this.particles = [];
      this.lightTimer = 0;
      this.fxLight.intensity = 0;
    }

    spawnRingWave(pos, colorHex, startScale, endScale, maxLife, rotX = -Math.PI / 2, rotZ = 0) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.geo.ring, mat);
      mesh.position.copy(pos);
      mesh.rotation.set(rotX, 0, rotZ);
      mesh.scale.setScalar(startScale);
      this.pushParticle({
        mesh,
        kind: "expand",
        life: maxLife,
        maxLife,
        startScale,
        endScale,
        startOpacity: 0.95
      });
    }

    spawnDomePulse(pos, colorHex, startScale, endScale, maxLife, startOpacity = 0.65) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: startOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.geo.dome, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(startScale);
      this.pushParticle({
        mesh,
        kind: "expand",
        life: maxLife,
        maxLife,
        startScale,
        endScale,
        startOpacity
      });
    }

    spawnBeamPillar(pos, colorHex, startScale, endScale, maxLife, heightOffset = 3.25, heightScale = 1.0, startOpacity = 0.85) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: startOpacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.geo.pillar, mat);
      mesh.position.set(pos.x, pos.y + heightOffset, pos.z);
      mesh.scale.set(startScale, heightScale, startScale);
      this.pushParticle({
        mesh,
        kind: "pillar",
        life: maxLife,
        maxLife,
        startScale,
        endScale,
        baseYScale: heightScale,
        startOpacity
      });
    }

    spawnSparkBurst(pos, colorHex, count, speedMin, speedMax, lifeMin, lifeMax, gravity = 14, kind = "spark", scale = 1.0) {
      const geo = kind === "shard" ? this.geo.shard : kind === "ember" ? this.geo.orb : this.geo.spark;
      // Scale burst density gently when particle budget is tight
      const density = this.maxParticles <= 50 ? 0.42 : this.maxParticles <= 90 ? 0.68 : 1.0;
      const actualCount = Math.max(1, Math.round(count * density));
      for (let i = 0; i < actualCount; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 1.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        const s = scale * (0.65 + Math.random() * 0.75);
        mesh.scale.setScalar(s);

        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.35) * Math.PI * 0.85;
        const spd = speedMin + Math.random() * (speedMax - speedMin);
        const vel = new THREE.Vector3(
          Math.cos(theta) * Math.cos(phi) * spd,
          Math.abs(Math.sin(phi)) * spd * 0.85 + (kind === "ember" ? 2.5 : 1.5),
          Math.sin(theta) * Math.cos(phi) * spd
        );
        if (kind === "spark") {
          this._tmpV.copy(pos).add(vel);
          mesh.lookAt(this._tmpV);
        }
        const life = lifeMin + Math.random() * (lifeMax - lifeMin);
        this.pushParticle({ mesh, kind, life, maxLife: life, vel, gravity, startScale: s });
      }
    }

    spawnImpactSpark(pos, colorHex, isHeadshot = false, isWall = false) {
      const orbMat = new THREE.MeshBasicMaterial({
        color: isHeadshot ? 0xfff59e : colorHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const orb = new THREE.Mesh(this.geo.orb, orbMat);
      orb.position.copy(pos);
      const startS = isHeadshot ? 1.05 : isWall ? 0.55 : 0.72;
      orb.scale.setScalar(startS);
      this.pushParticle({
        mesh: orb,
        kind: "expand",
        life: isHeadshot ? 0.28 : 0.18,
        maxLife: isHeadshot ? 0.28 : 0.18,
        startScale: startS,
        endScale: isHeadshot ? 3.2 : 1.9,
        startOpacity: 0.96
      });

      if (isHeadshot) {
        this.spawnSparkBurst(pos, 0xffe44d, 14, 7, 17, 0.22, 0.45, 10, "spark", 1.15);
        this.spawnRingWave(pos, 0xffd54a, 0.3, 2.8, 0.34, 0, Math.random() * Math.PI);
        this.triggerLight(pos, 0xffd54a, 6.0, 14, 0.22);
      } else {
        this.spawnSparkBurst(pos, colorHex, isWall ? 5 : 7, 4.5, 12, 0.14, 0.28, 16, "spark", 0.75);
      }
    }

    spawnShieldBreakBurst(pos, colorHex, player) {
      this._tmpV2.set(pos.x, pos.y + 1.15, pos.z);
      const center = this._tmpV2.clone();
      this.spawnSparkBurst(center, colorHex, 20, 6, 16, 0.32, 0.65, 13, "shard", 1.15);
      this.spawnSparkBurst(center, 0xffffff, 8, 9, 20, 0.20, 0.38, 6, "spark", 1.2);
      this.spawnRingWave(center, colorHex, 0.5, 5.8, 0.42, -Math.PI / 2, 0);
      this.spawnRingWave(center, 0xffffff, 0.4, 4.4, 0.34, -Math.PI / 4, Math.PI / 5);
      this.spawnDomePulse(center, colorHex, 0.4, 2.9, 0.26, 0.62);
      this.triggerLight(center, colorHex, 9.0, 22, 0.34);
      if (player) player.addScreenShake(0.28);
    }

    spawnKillExplosion(pos, isShadow, player, ui) {
      const center = new THREE.Vector3(pos.x, pos.y + 1.0, pos.z);
      const mainCol = isShadow ? 0xff1e42 : 0xffaa2b;
      const subCol = isShadow ? 0xb84aff : 0xff3b2f;

      this.spawnBeamPillar(pos, mainCol, 1.0, 2.35, 0.72, 3.25, 1.0, 0.82);
      this._tmpV2.set(pos.x, pos.y + 0.15, pos.z);
      this.spawnRingWave(this._tmpV2, mainCol, 0.5, 6.2, 0.52);
      this.spawnRingWave(center, subCol, 0.4, 4.2, 0.4, -Math.PI / 3, 0.4);
      this.spawnSparkBurst(center, mainCol, 12, 5, 14, 0.42, 0.9, -4.5, "ember", 0.95);
      this.spawnSparkBurst(center, subCol, 8, 8, 18, 0.25, 0.55, 8, "spark", 1.15);

      this.triggerLight(center, mainCol, 10.0, 26, 0.42);
      if (player) player.addScreenShake(0.32);
      if (ui) ui.triggerKillFlash();
    }

    spawnLightningBolt(nearPos, player) {
      let cx = nearPos.x + (Math.random() - 0.5) * 70;
      let cz = nearPos.z + (Math.random() - 0.5) * 70;
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const y = 96 - i * 12;
        if (i > 0 && i < 8) {
          cx += (Math.random() - 0.5) * 5.5;
          cz += (Math.random() - 0.5) * 5.5;
        }
        pts.push(new THREE.Vector3(cx, y, cz));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: 0xe6f2ff, transparent: true, opacity: 1.0 });
      const line = new THREE.Line(geo, mat);
      this.pushParticle({ mesh: line, kind: "fadeOnly", life: 0.24, maxLife: 0.24 });
      this._tmpV2.set(cx, 12, cz);
      this.triggerLight(this._tmpV2, 0xdbeeff, 14.0, 95, 0.28);
      if (player) player.addScreenShake(0.24);
    }

    // Eject spinning 3D brass or red shotgun shell casing from breech
    spawnShellCasing(pos, rightAxis, upAxis, forwardDir, isShotgun = false) {
      const mat = new THREE.MeshPhongMaterial({
        color: isShotgun ? 0xe5322c : 0xffd166,
        shininess: 85,
        specular: 0xffffff,
        transparent: true,
        opacity: 1.0
      });
      const mesh = new THREE.Mesh(this.geo.shell, mat);
      mesh.position.copy(pos);
      if (rightAxis) mesh.position.addScaledVector(rightAxis, 0.24);
      if (upAxis) mesh.position.addScaledVector(upAxis, -0.06);
      if (forwardDir) mesh.position.addScaledVector(forwardDir, -0.45);
      mesh.scale.setScalar(isShotgun ? 1.35 : 1.0);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.PI / 2);

      const vel = new THREE.Vector3();
      if (rightAxis) vel.addScaledVector(rightAxis, 2.8 + Math.random() * 1.6);
      if (upAxis) vel.addScaledVector(upAxis, 2.1 + Math.random() * 1.2);
      if (forwardDir) vel.addScaledVector(forwardDir, -0.6 + (Math.random() - 0.5) * 0.8);

      this.pushParticle({
        mesh,
        kind: "shell",
        life: 0.65,
        maxLife: 0.65,
        vel,
        gravity: 16
      });
    }

    // Soft rising muzzle smoke puffs
    spawnMuzzleSmoke(pos, forwardDir) {
      const count = this.maxParticles <= 90 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xd8dee6,
          transparent: true,
          opacity: 0.34,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(this.geo.orb, mat);
        mesh.position.copy(pos);
        if (forwardDir) mesh.position.addScaledVector(forwardDir, 0.12 + i * 0.18);
        const startS = 0.26 + Math.random() * 0.18;
        mesh.scale.setScalar(startS);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.8,
          1.2 + Math.random() * 0.7,
          (Math.random() - 0.5) * 0.8
        );
        if (forwardDir) vel.addScaledVector(forwardDir, 1.4);
        this.pushParticle({
          mesh,
          kind: "smoke",
          life: 0.38 + Math.random() * 0.14,
          maxLife: 0.52,
          vel,
          startScale: startS,
          endScale: startS * 3.1,
          startOpacity: 0.34
        });
      }
    }

    update(dt) {
      if (this.lightTimer > 0) {
        this.lightTimer -= dt;
        if (this.lightTimer <= 0) {
          this.lightTimer = 0;
          this.fxLight.intensity = 0;
        } else {
          this.fxLight.intensity = this.lightPeak * (this.lightTimer / this.lightDuration);
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.group.remove(p.mesh);
          this.disposeMeshMaterials(p.mesh);
          this.particles.splice(i, 1);
          continue;
        }
        const ratio = p.life / p.maxLife;
        const progress = 1 - ratio;
        if (p.kind === "expand") {
          const s = p.startScale + (p.endScale - p.startScale) * (1 - ratio * ratio);
          p.mesh.scale.setScalar(Math.max(0.01, s));
          if (p.mesh.material) p.mesh.material.opacity = (p.startOpacity != null ? p.startOpacity : 1) * ratio;
        } else if (p.kind === "pillar") {
          const s = p.startScale + (p.endScale - p.startScale) * progress;
          const baseY = p.baseYScale || 1;
          p.mesh.scale.set(s, baseY + progress * 0.45, s);
          if (p.mesh.material) p.mesh.material.opacity = p.startOpacity * ratio;
        } else if (p.kind === "fadeOnly") {
          if (p.mesh.material) p.mesh.material.opacity = ratio;
        } else if (p.kind === "smoke") {
          p.mesh.position.addScaledVector(p.vel, dt);
          const s = p.startScale + (p.endScale - p.startScale) * progress;
          p.mesh.scale.setScalar(Math.max(0.05, s));
          if (p.mesh.material) p.mesh.material.opacity = (p.startOpacity || 0.32) * ratio;
        } else if (p.kind === "shell") {
          p.vel.y -= (p.gravity != null ? p.gravity : 16) * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.rotation.x += dt * 18;
          p.mesh.rotation.z += dt * 14;
          if (p.mesh.material) p.mesh.material.opacity = Math.min(1, ratio * 2.2);
        } else if (p.vel) {
          p.vel.y -= (p.gravity != null ? p.gravity : 14) * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          if (p.kind === "spark") {
            this._tmpV.copy(p.mesh.position).add(p.vel);
            p.mesh.lookAt(this._tmpV);
          } else {
            p.mesh.rotation.x += dt * 8;
            p.mesh.rotation.y += dt * 6;
          }
          if (p.mesh.material) p.mesh.material.opacity = ratio;
          if (p.kind === "ember" && p.startScale) {
            p.mesh.scale.setScalar(Math.max(0.05, p.startScale * ratio));
          }
        }
      }
    }
  }

  window.Aapex.VfxEngine = VfxEngine;
})();
