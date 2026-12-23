window.Aapex = window.Aapex || {};

(function () {
  const { Config, Audio } = window.Aapex;

  const ABILITY_SVGS = {
    void: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8" stroke-dasharray="4 3"/><path d="M12 4a8 8 0 0 1 0 16M7 12c2-3 8-3 10 0"/></svg>`,
    portal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="12" rx="6" ry="9"/><ellipse cx="12" cy="12" rx="2.5" ry="5" fill="currentColor" fill-opacity="0.35"/></svg>`,
    stim: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" fill="currentColor" fill-opacity="0.25"/></svg>`,
    pad: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 17l8-6 8 6"/><path d="M7 12l5-4 5 4"/><rect x="5" y="18" width="14" height="3" rx="1" fill="currentColor"/></svg>`,
    scan: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4"/></svg>`,
    beast: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v3M12 19v3"/></svg>`,
    wind: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8h11a3 3 0 1 0-3-3M2 12h16a3 3 0 1 1-3 3M4 16h8a2.5 2.5 0 1 1-2.5 2.5"/></svg>`,
    missile: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L15 10v8l-3 4-3-4v-8z" fill="currentColor" fill-opacity="0.3"/><path d="M4 14l5-2M20 14l-5-2M6 6l2 4M18 6l-2 4"/></svg>`,
    dome: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18a9 9 0 0 1 18 0z" fill="currentColor" fill-opacity="0.25"/><line x1="2" y1="18" x2="22" y2="18"/></svg>`,
    airstrike: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3l2 9M12 2v11M18 3l-2 9"/><circle cx="12" cy="19" r="3" fill="currentColor"/><path d="M5 19h14"/></svg>`,
    drone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.3"/><path d="M4 8h4M16 8h4M12 10v4M10 12h4"/><circle cx="6" cy="15" r="2"/><circle cx="18" cy="15" r="2"/></svg>`,
    resurrect: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.6 6.4L21 11l-6.4 2.6L12 20l-2.6-6.4L3 11l6.4-2.6z" fill="currentColor" fill-opacity="0.35"/><path d="M12 7v10M7 12h10"/></svg>`,
    passive: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 20 7 20 17 12 22 4 17 4 7"/><circle cx="12" cy="12" r="3" fill="currentColor" fill-opacity="0.4"/></svg>`
  };

  class GameUI {
    constructor() {
      this.menuScreen = document.getElementById("menu-screen");
      this.hud = document.getElementById("hud");
      this.resultScreen = document.getElementById("result-screen");
      this.pauseModal = document.getElementById("pause-modal");
      this.lootModal = document.getElementById("loot-modal");
      this.worldMarkers = document.getElementById("world-markers");

      this.chatBox = document.getElementById("chat-box");
      this.chatMessages = document.getElementById("chat-messages");
      this.chatQuickBar = document.getElementById("chat-quick-bar");
      this.chatInputRow = document.getElementById("chat-input-row");
      this.chatInput = document.getElementById("chat-input");
      this.chatOpenBtn = document.getElementById("btn-chat-open");
      this.chatSendBtn = document.getElementById("btn-chat-send");
      this.chatIdleTimer = null;
      this.chatOpen = false;

      this.minimapCanvas = document.getElementById("minimap-canvas");
      this.minimapCtx = this.minimapCanvas.getContext("2d");
      this.minimapBgCanvas = document.createElement("canvas");
      this.minimapBgCanvas.width = 184;
      this.minimapBgCanvas.height = 184;
      this.minimapBgKey = "";
      this.minimapTimer = 0;
      this.overlayTimer = 0;
      this.hudTimer = 0;
      this.allyTagPool = new Map();
      this.liteModeEnabled = true;

      this.hitmarkerTimer = 0;
      this.bannerTimer = 0;
      this.damageFlashTimer = 0;
      this.crackTimer = 0;
      this.knockTimer = 0;
      this.voiceTimer = 0;
      this.dmgDirTimer = 0;
      this.clawTimer = 0;
      this.scareTimer = 0;
      this.lightningTimer = 0;
      this.killFlashTimer = 0;
      this.evoFlashTimer = 0;
      this.healBurstTimer = 0;
      this.scanPulseTimer = 0;
      this.muzzleVigTimer = 0;
      this.valKillTimer = 0;
      this.horrorNightEnabled = true;
      this.pings = [];
      this.damageStacks = new Map(); // botId -> { total, el, timer }
      this.wheelOpen = false;
      this.wheelAngle = -Math.PI / 2;
      this.wheelSelectedIdx = 0;
      this.wheelVecX = 0;
      this.wheelVecY = -40;

      const Career = window.Aapex.Career;
      this.selectedLegendId = Career ? Career.getSelectedLegend() : "phantom";
      this.selectedLoadout = Career ? Career.getLoadout() : ["r301", "peacekeeper"];
      this.wsActiveSlot = 0;
      this.wsCategory = "ALL";
      this.wsFocusWeaponId = this.selectedLoadout[0] || "r301";
      this.wsOnApply = null;
      this.wsOnClose = null;
      this.autoSaveTimer = null;
      this.weaponModal = document.getElementById("weapon-select-modal");
      this.activeDeathBox = null;
      this.lastWeaponImgSrc = "";
      this.lastHealImgSrc = "";
      this.lastOrdImgSrc = "";
      this.lastLegendIdRendered = "";
    }

    showAutoSaveToast(reason = "") {
      const el = document.getElementById("autosave-toast");
      const txt = document.getElementById("autosave-toast-text");
      if (!el) return;
      if (txt) txt.textContent = reason ? `AUTO SAVED · ${reason}` : "AUTO SAVED";
      el.classList.remove("hidden");
      if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer);
      this.autoSaveTimer = setTimeout(() => {
        el.classList.add("hidden");
      }, 1900);
    }

    renderCoinsDisplay() {
      const Career = window.Aapex.Career;
      if (!Career) return;
      const coins = Career.getCoins();
      const formatted = coins.toLocaleString("ja-JP");
      const hVal = document.getElementById("header-coins-val");
      if (hVal) hVal.textContent = formatted;
      const wsVal = document.getElementById("ws-coins-val");
      if (wsVal) wsVal.textContent = formatted;
      const ownedEl = document.getElementById("ws-owned-count");
      if (ownedEl) {
        const shopCount = Object.values(Config.WEAPONS).filter((w) => w.isMythic && !w.isSecretUltimate).length;
        ownedEl.textContent = `最強 ${Career.getOwnedWeapons().length} / ${shopCount}`;
      }
      const dailyBtn = document.getElementById("btn-claim-daily");
      if (dailyBtn) {
        const can = Career.canClaimDailyBonus();
        dailyBtn.disabled = !can;
        dailyBtn.textContent = can ? "🎁 デイリー +500 AC" : "✓ 本日受取済";
      }
    }

    initMenu(onStartMatch, onSensChange) {
      const cardsEl = document.getElementById("legend-cards");
      cardsEl.innerHTML = "";

      Object.values(Config.LEGENDS).forEach((leg) => {
        const card = document.createElement("div");
        card.className = "legend-card" + (leg.id === this.selectedLegendId ? " selected" : "");
        card.dataset.id = leg.id;
        card.style.setProperty("--card-accent", leg.color);
        card.innerHTML = `
          <img src="${leg.portrait}" alt="${leg.name}" />
          <div class="lcard-corner-badge">${leg.enName}</div>
          <div class="lcard-overlay">
            <div class="lcard-name">${leg.name}</div>
            <div class="lcard-role">${leg.role}</div>
          </div>
        `;
        card.addEventListener("click", () => {
          this.selectedLegendId = leg.id;
          if (window.Aapex.Career) window.Aapex.Career.setSelectedLegend(leg.id);
          document.querySelectorAll(".legend-card").forEach((c) => c.classList.remove("selected"));
          card.classList.add("selected");
          this.renderLegendDetail(leg);
        });
        cardsEl.appendChild(card);
      });

      const Career = window.Aapex.Career;
      if (Career) {
        Career.setOnSave((reason) => this.showAutoSaveToast(reason));
      }
      const savedSettings = Career ? Career.getSettings() : { quality: "lite_uhd", sensitivity: 1.0, bgmEnabled: true };

      this.renderLegendDetail(Config.LEGENDS[this.selectedLegendId] || Config.LEGENDS.phantom);
      this.renderArsenalGallery();
      this.renderLoadoutPreview();
      this.bindWeaponSelectEvents();
      this.bindCareerAndRulesEvents();
      this.bindQuestEvents();
      this.renderCareerHeader();
      this.renderCoinsDisplay();
      this.renderQuestBadge();

      // Secret unlock trigger: clicking the game title ("AAPEX アーペックス")
      const titleEl = document.getElementById("lobby-game-title");
      if (titleEl && Career) {
        titleEl.addEventListener("click", () => {
          Audio.init();
          const res = Career.unlockByTitleTouch();
          this.renderArsenalGallery();
          this.renderQuestBadge();
          this.renderCoinsDisplay();
          if (res.unlockedNow) {
            Audio.playPurchase();
            this.showAutoSaveToast("👑 秘密解放！インフィニティ Ω & スコープ版 獲得！");
            this.wsCategory = "MYTHIC";
            this.openWeaponModal(0, Career.SECRET_WEAPON_ID || "aapex_infinity", null, null);
          } else {
            Audio.playHealComplete();
            this.wsCategory = "MYTHIC";
            this.openWeaponModal(0, Career.SECRET_WEAPON_ID || "aapex_infinity", null, null);
          }
        });
      }

      const qualSel = document.getElementById("quality-select");
      if (qualSel) {
        qualSel.value = savedSettings.quality || "lite_uhd";
        qualSel.addEventListener("change", () => {
          if (Career) Career.setSettings({ quality: qualSel.value });
          if (this.onQualityChange) this.onQualityChange(qualSel.value);
        });
      }

      document.getElementById("header-coins-pill")?.addEventListener("click", () => {
        this.wsCategory = "MYTHIC";
        const firstMythic = Object.values(Config.WEAPONS).find((w) => w.isMythic);
        this.openWeaponModal(this.wsActiveSlot, firstMythic ? firstMythic.id : this.selectedLoadout[0], null, null);
      });

      document.getElementById("btn-start-br").addEventListener("click", () => {
        onStartMatch("br", this.selectedLegendId, this.selectedLoadout, true);
      });
      document.getElementById("btn-start-range").addEventListener("click", () => {
        onStartMatch("range", this.selectedLegendId, this.selectedLoadout, true);
      });
      document.getElementById("btn-start-spike")?.addEventListener("click", () => {
        onStartMatch("spike", this.selectedLegendId, this.selectedLoadout, true);
      });
      document.getElementById("btn-start-zwave")?.addEventListener("click", () => {
        onStartMatch("zombie_wave", this.selectedLegendId, this.selectedLoadout, true);
      });
      document.getElementById("btn-start-zboss")?.addEventListener("click", () => {
        onStartMatch("zombie_boss", this.selectedLegendId, this.selectedLoadout, true);
      });
      document.querySelectorAll("#lobby-zombie-warp .zwarp-btn[data-wave]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const w = parseInt(btn.dataset.wave, 10) || 1;
          onStartMatch("zombie_wave", this.selectedLegendId, this.selectedLoadout, true, w);
        });
      });
      const bgmBtn = document.getElementById("btn-toggle-bgm");
      if (bgmBtn) {
        bgmBtn.textContent = savedSettings.bgmEnabled ? "🎵 BGM" : "🔇 OFF";
        bgmBtn.classList.toggle("off", !savedSettings.bgmEnabled);
        bgmBtn.addEventListener("click", () => {
          Audio.init();
          const on = Audio.toggleBgm();
          if (Career) Career.setSettings({ bgmEnabled: on });
          bgmBtn.textContent = on ? "🎵 BGM" : "🔇 OFF";
          bgmBtn.classList.toggle("off", !on);
        });
      }

      const sensSlider = document.getElementById("sens-slider");
      const sensVal = document.getElementById("sens-val");
      sensSlider.value = String(savedSettings.sensitivity || 1.0);
      sensVal.textContent = Number(savedSettings.sensitivity || 1.0).toFixed(1);
      sensSlider.addEventListener("input", () => {
        const v = parseFloat(sensSlider.value);
        sensVal.textContent = v.toFixed(1);
        onSensChange(v);
        if (Career) Career.setSettings({ sensitivity: v });
      });
    }

    renderArsenalGallery() {
      const strip = document.getElementById("arsenal-strip");
      if (!strip) return;
      strip.innerHTML = "";
      const ammoColorMap = {
        light: "#ff9b37",
        shotgun: "#e5322c",
        heavy: "#36e2aa",
        energy: "#22d3ee",
        sniper: "#ffd54a"
      };
      const Career = window.Aapex.Career;
      Object.values(Config.WEAPONS).forEach((w) => {
        const card = document.createElement("div");
        const unlocked = !Career || Career.isWeaponUnlocked(w.id);
        card.className = "arsenal-card" + (w.isSecretUltimate ? " secret" : w.isMythic ? " mythic" : "");
        card.style.setProperty("--ammo-col", w.isSecretUltimate ? "#00ffea" : w.isMythic ? "#ffd54a" : (ammoColorMap[w.ammoType] || "#ff9b37"));
        const tagText = w.isSecretUltimate
          ? (unlocked ? "♾ MAX解放済" : "🔒 秘密条件")
          : w.isMythic
          ? (unlocked ? "✓ MYTHIC" : `🔒 ${w.price} AC`)
          : `${w.category} / ${w.magSize}発`;
        card.innerHTML = `
          <img src="${w.image}" alt="${w.name}" />
          <div class="arsenal-card-name">${w.name}</div>
          <div class="arsenal-card-tag">${tagText}</div>
        `;
        card.addEventListener("click", () => {
          this.openWeaponModal(this.wsActiveSlot, w.id, null, null);
        });
        strip.appendChild(card);
      });
    }

    renderLoadoutPreview() {
      const [id0, id1] = this.selectedLoadout;
      const w0 = Config.WEAPONS[id0] || Config.WEAPONS.r301;
      const w1 = Config.WEAPONS[id1] || Config.WEAPONS.peacekeeper;

      const i0 = document.getElementById("lobby-w0-img");
      const i1 = document.getElementById("lobby-w1-img");
      if (i0) i0.src = w0.image;
      if (i1) i1.src = w1.image;
      const n0 = document.getElementById("lobby-w0-name");
      const n1 = document.getElementById("lobby-w1-name");
      if (n0) n0.textContent = w0.shortName;
      if (n1) n1.textContent = w1.shortName;
      const a0 = document.getElementById("lobby-w0-ammo");
      const a1 = document.getElementById("lobby-w1-ammo");
      if (a0) a0.textContent = `${w0.magSize}発 / 予備${w0.startReserve}`;
      if (a1) a1.textContent = `${w1.magSize}発 / 予備${w1.startReserve}`;
    }

    bindCareerAndRulesEvents() {
      const modal = document.getElementById("career-rules-modal");
      const openModal = () => {
        if (!modal) return;
        this.renderCareerModal();
        modal.classList.remove("hidden");
      };
      const closeModal = () => {
        if (!modal) return;
        modal.classList.add("hidden");
        this.renderCareerHeader();
      };
      document.getElementById("career-header-pill")?.addEventListener("click", openModal);
      document.getElementById("btn-open-career")?.addEventListener("click", openModal);
      document.getElementById("btn-close-career")?.addEventListener("click", closeModal);
      modal?.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });

      const Career = window.Aapex.Career;
      if (!Career) return;

      document.getElementById("btn-reset-rules")?.addEventListener("click", () => {
        Career.resetRules();
        this.renderCareerModal();
      });
      document.getElementById("btn-reset-career")?.addEventListener("click", () => {
        if (window.confirm("通算戦績・レベル・ランクをリセットしますか？")) {
          Career.resetCareer();
          this.renderCareerModal();
          this.renderCareerHeader();
        }
      });

      const bindSelect = (id, key, isNum) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener("change", () => {
          const val = isNum ? parseFloat(el.value) : el.value;
          Career.setRules({ [key]: val });
          this.renderCareerHeader();
        });
      };
      bindSelect("rule-difficulty", "botDifficulty", false);
      bindSelect("rule-ring-speed", "ringSpeed", true);
      bindSelect("rule-start-shield", "startShield", true);
      bindSelect("rule-gravity", "gravityScale", true);
    }

    renderCareerHeader() {
      const Career = window.Aapex.Career;
      if (!Career) return;
      const d = Career.getData();
      const lv = Career.getLevelInfo(d.xp);
      const rk = Career.getRankInfo(d.rp);

      const rkEl = document.getElementById("chp-rank");
      if (rkEl) {
        rkEl.textContent = rk.name;
        rkEl.style.background = rk.color;
      }
      const lvEl = document.getElementById("chp-level");
      if (lvEl) lvEl.textContent = `Lv.${lv.level}`;
      const xpEl = document.getElementById("chp-xp-fill");
      if (xpEl) xpEl.style.width = `${lv.pct}%`;
      const stEl = document.getElementById("chp-stats");
      if (stEl) stEl.textContent = `${rk.rp} RP · ${d.wins}勝 · 🔥${d.winStreak || 0}連勝`;
      this.renderCoinsDisplay();
      this.renderQuestBadge();
    }

    bindQuestEvents() {
      const modal = document.getElementById("quest-modal");
      const openQ = () => {
        if (!modal) return;
        this.renderQuestModal();
        modal.classList.remove("hidden");
      };
      const closeQ = () => {
        if (!modal) return;
        modal.classList.add("hidden");
        this.renderQuestBadge();
      };
      document.getElementById("btn-open-quests")?.addEventListener("click", openQ);
      document.getElementById("btn-close-quests")?.addEventListener("click", closeQ);
      modal?.addEventListener("click", (e) => {
        if (e.target === modal) closeQ();
      });
    }

    renderQuestBadge() {
      const Career = window.Aapex.Career;
      const badge = document.getElementById("quest-badge-count");
      if (!badge || !Career) return;
      const cnt = Career.getClaimableQuestCount();
      badge.textContent = `${cnt}`;
      badge.classList.toggle("hidden", cnt <= 0);
    }

    renderQuestModal() {
      const Career = window.Aapex.Career;
      if (!Career) return;
      const listEl = document.getElementById("qm-quest-list");
      if (listEl) {
        listEl.innerHTML = "";
        Career.getQuestStates().forEach((q) => {
          const row = document.createElement("div");
          row.className = "qm-item" + (q.claimable ? " claimable" : q.claimed ? " claimed" : "");
          row.innerHTML = `
            <div class="qm-info">
              <div class="qm-title">${q.title}</div>
              <div class="qm-desc">${q.desc} (${q.current} / ${q.target})</div>
              <div class="qm-bar"><div class="qm-bar-fill" style="width:${q.pct}%"></div></div>
              <div class="qm-reward">報酬: 🪙 +${q.rewardAc} AC / +${q.rewardXp} XP</div>
            </div>
            ${q.claimable
              ? `<button class="btn-claim-quest" type="button">受取</button>`
              : q.claimed
              ? `<span class="qm-status-tag done">✓ 受取済</span>`
              : `<span class="qm-status-tag">${q.pct}%</span>`}
          `;
          const btn = row.querySelector(".btn-claim-quest");
          if (btn) {
            btn.addEventListener("click", () => {
              Audio.init();
              const res = Career.claimQuest(q.id);
              if (res.ok) {
                Audio.playPurchase();
                this.renderCoinsDisplay();
                this.renderCareerHeader();
                this.renderQuestModal();
                this.renderQuestBadge();
              }
            });
          }
          listEl.appendChild(row);
        });
      }

      const secretStatus = document.getElementById("qm-secret-status");
      const unlocked = Career.isWeaponUnlocked(Career.SECRET_WEAPON_ID || "aapex_infinity");
      if (secretStatus) {
        secretStatus.className = "qm-secret-status" + (unlocked ? " unlocked" : "");
        secretStatus.textContent = unlocked
          ? "✓ 解放済み！武器選択から装備できます"
          : "🔒 未解放（下7つのうち1つ達成で即解放！）";
      }
      const condEl = document.getElementById("qm-secret-list");
      if (condEl) {
        condEl.innerHTML = Career.getSecretWeaponProgress().map((c) => `
          <div class="secret-cond-row${c.done ? " done" : ""}">
            <span>${c.done ? "✅" : "⬜"} ${c.label}</span>
            <strong>${c.current} / ${c.target}</strong>
          </div>
        `).join("");
      }
    }

    renderCareerModal() {
      const Career = window.Aapex.Career;
      if (!Career) return;
      const d = Career.getData();
      const lv = Career.getLevelInfo(d.xp);
      const rk = Career.getRankInfo(d.rp);
      const rules = Career.getRules();

      const badge = document.getElementById("cr-rank-badge");
      if (badge) { badge.textContent = rk.name; badge.style.background = rk.color; }
      const jp = document.getElementById("cr-rank-jp");
      if (jp) { jp.textContent = rk.jpName; jp.style.color = rk.color; }
      const rpText = document.getElementById("cr-rp-text");
      if (rpText) rpText.textContent = rk.nextRp ? `${rk.rp} / ${rk.nextRp} RP` : `${rk.rp} RP (MAX)`;
      const rpFill = document.getElementById("cr-rp-fill");
      if (rpFill) { rpFill.style.width = `${rk.pct}%`; rpFill.style.background = rk.color; }

      const lvText = document.getElementById("cr-level-text");
      if (lvText) lvText.textContent = `Lv.${lv.level}`;
      const xpText = document.getElementById("cr-xp-text");
      if (xpText) xpText.textContent = `${lv.currentXp} / ${lv.nextLevelXp} XP`;
      const xpFill = document.getElementById("cr-xp-fill");
      if (xpFill) xpFill.style.width = `${lv.pct}%`;

      const winRate = d.matches > 0 ? Math.round((d.wins / d.matches) * 100) : 0;
      const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      setT("cr-matches", `${d.matches}`);
      setT("cr-wins", `${d.wins}`);
      setT("cr-winrate", `${winRate}%`);
      setT("cr-streak", `${d.winStreak || 0}連勝`);
      setT("cr-best-streak", `${d.bestWinStreak || 0}連勝`);
      setT("cr-best-wave", `WAVE ${d.bestZombieWave || 0}`);
      setT("cr-kills", `${d.kills}`);
      setT("cr-best-kills", `${d.bestKills}`);
      setT("cr-best-dmg", `${d.bestDamage}`);

      const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
      setV("rule-difficulty", rules.botDifficulty);
      setV("rule-ring-speed", Number(rules.ringSpeed).toFixed(1));
      setV("rule-start-shield", rules.startShield);
      setV("rule-gravity", rules.gravityScale === 1 ? "1.0" : String(rules.gravityScale));

      const asInfo = document.getElementById("cr-autosave-info");
      if (asInfo) {
        const ts = Career.getLastSavedAt();
        const tStr = ts ? new Date(ts).toLocaleTimeString("ja-JP") : "起動時読込済";
        const shopCount = Object.values(Config.WEAPONS).filter((w) => w.isMythic && !w.isSecretUltimate).length;
        asInfo.textContent = `💾 自動セーブ有効（最終: ${tStr}）｜ 🪙 ${Career.getCoins().toLocaleString("ja-JP")} AC ｜ 最強 ${Career.getOwnedWeapons().length}/${shopCount}`;
      }
    }

    bindWeaponSelectEvents() {
      const openBtn = document.getElementById("btn-open-loadout");
      if (openBtn) {
        openBtn.addEventListener("click", () => {
          this.openWeaponModal(0, this.selectedLoadout[0], null, null);
        });
      }
      const s0 = document.getElementById("lobby-slot-0");
      const s1 = document.getElementById("lobby-slot-1");
      if (s0) s0.addEventListener("click", () => this.openWeaponModal(0, this.selectedLoadout[0], null, null));
      if (s1) s1.addEventListener("click", () => this.openWeaponModal(1, this.selectedLoadout[1], null, null));

      const tab0 = document.getElementById("ws-tab-0");
      const tab1 = document.getElementById("ws-tab-1");
      if (tab0) tab0.addEventListener("click", () => { this.wsActiveSlot = 0; this.wsFocusWeaponId = this.selectedLoadout[0]; this.renderWeaponModal(); });
      if (tab1) tab1.addEventListener("click", () => { this.wsActiveSlot = 1; this.wsFocusWeaponId = this.selectedLoadout[1]; this.renderWeaponModal(); });

      const closeBtn = document.getElementById("btn-close-ws");
      if (closeBtn) closeBtn.addEventListener("click", () => this.closeWeaponModal());

      const dailyBtn = document.getElementById("btn-claim-daily");
      if (dailyBtn) {
        dailyBtn.addEventListener("click", () => {
          const Career = window.Aapex.Career;
          if (!Career) return;
          Audio.init();
          const res = Career.claimDailyBonus();
          if (res.ok) {
            Audio.playPurchase();
            this.renderCoinsDisplay();
            this.renderWeaponModal();
          }
        });
      }
    }

    openWeaponModal(initialSlot = 0, focusWeaponId = null, onApply = null, onClose = null) {
      if (!this.weaponModal) return;
      this.wsActiveSlot = initialSlot;
      this.wsFocusWeaponId = focusWeaponId || this.selectedLoadout[initialSlot] || "r301";
      this.wsOnApply = onApply;
      this.wsOnClose = onClose;
      this.weaponModal.classList.remove("hidden");
      this.renderWeaponModal();
    }

    closeWeaponModal() {
      if (!this.weaponModal) return;
      this.weaponModal.classList.add("hidden");
      this.renderLoadoutPreview();
      if (this.wsOnApply) this.wsOnApply(this.selectedLoadout[0], this.selectedLoadout[1]);
      if (this.wsOnClose) this.wsOnClose();
      this.wsOnApply = null;
      this.wsOnClose = null;
    }

    renderWeaponModal() {
      const w0 = Config.WEAPONS[this.selectedLoadout[0]] || Config.WEAPONS.r301;
      const w1 = Config.WEAPONS[this.selectedLoadout[1]] || Config.WEAPONS.peacekeeper;
      document.getElementById("ws-tab-0").classList.toggle("active", this.wsActiveSlot === 0);
      document.getElementById("ws-tab-1").classList.toggle("active", this.wsActiveSlot === 1);
      document.getElementById("ws-tab-0-name").textContent = w0.name;
      document.getElementById("ws-tab-1-name").textContent = w1.name;

      // Category filter buttons
      const catBar = document.getElementById("ws-cat-bar");
      catBar.innerHTML = "";
      Config.WEAPON_CATEGORIES.forEach((cat) => {
        const btn = document.createElement("button");
        btn.className = "ws-cat-btn" + (this.wsCategory === cat.id ? " active" : "");
        btn.textContent = cat.label;
        btn.addEventListener("click", () => {
          this.wsCategory = cat.id;
          this.renderWeaponModal();
        });
        catBar.appendChild(btn);
      });

      // Weapon grid
      const Career = window.Aapex.Career;
      this.renderCoinsDisplay();
      const grid = document.getElementById("ws-grid");
      grid.innerHTML = "";
      const ammoColorMap = { light: "#ff9b37", shotgun: "#e5322c", heavy: "#36e2aa", energy: "#22d3ee", sniper: "#ffd54a" };
      const weapons = Object.values(Config.WEAPONS).filter((w) => {
        if (this.wsCategory === "ALL") return true;
        if (this.wsCategory === "MYTHIC") return !!w.isMythic;
        return w.category === this.wsCategory;
      });
      weapons.forEach((w) => {
        const card = document.createElement("div");
        const isSel = w.id === this.wsFocusWeaponId;
        const unlocked = !Career || Career.isWeaponUnlocked(w.id);
        const eqTag =
          this.selectedLoadout[0] === w.id ? "SLOT 1" :
          this.selectedLoadout[1] === w.id ? "SLOT 2" : "";
        card.className = "ws-card" + (isSel ? " selected" : "") + (w.isSecretUltimate ? " secret" : w.isMythic ? " mythic" : "");
        card.style.setProperty("--ammo-col", w.isSecretUltimate ? "#00ffea" : w.isMythic ? "#ffd54a" : (ammoColorMap[w.ammoType] || "#ff9b37"));
        const mythicBadge = w.isSecretUltimate
          ? `<div class="ws-card-mythic-badge infinity${eqTag ? " shifted" : ""}">♾ MAX</div>`
          : w.isMythic
          ? `<div class="ws-card-mythic-badge${eqTag ? " shifted" : ""}">👑 MYTHIC</div>`
          : "";
        const priceChip = w.isSecretUltimate
          ? (unlocked
            ? `<div class="ws-card-price owned">✓ 解放済</div>`
            : `<div class="ws-card-price">🔒 条件1つ達成</div>`)
          : w.isMythic
          ? (unlocked
            ? `<div class="ws-card-price owned">✓ 所持済</div>`
            : `<div class="ws-card-price">🔒 ${(w.price || 0).toLocaleString("ja-JP")} AC</div>`)
          : "";
        card.innerHTML = `
          ${eqTag ? `<div class="ws-card-eq">${eqTag}</div>` : ""}
          ${mythicBadge}
          <div class="ws-card-cat">${w.category}</div>
          <img src="${w.image}" alt="${w.name}" />
          <div class="ws-card-name">${w.name}</div>
          <div class="ws-card-sub">${w.damage * w.pellets} DMG · ${w.magSize}発</div>
          ${priceChip}
        `;
        card.addEventListener("click", () => {
          this.wsFocusWeaponId = w.id;
          this.renderWeaponModal();
        });
        grid.appendChild(card);
      });

      this.renderWeaponDetail(this.wsFocusWeaponId);
    }

    renderWeaponDetail(weaponId) {
      const Career = window.Aapex.Career;
      const w = Config.WEAPONS[weaponId] || Config.WEAPONS.r301;
      const panel = document.getElementById("ws-detail");
      if (!panel) return;
      const unlocked = !Career || Career.isWeaponUnlocked(w.id);
      const coins = Career ? Career.getCoins() : 0;
      const canAfford = !w.isMythic || coins >= (w.price || 0);
      const totalBodyDmg = w.damage * w.pellets;
      const totalHeadDmg = Math.round(w.damage * w.headMult * w.pellets);
      const dmgPct = Math.min(100, (totalBodyDmg / 300) * 100);
      const rpmPct = Math.min(100, (w.rpm / 1500) * 100);
      const magPct = Math.min(100, (w.magSize / 150) * 100);
      const spdPct = Math.min(100, (w.bulletSpeed / 600) * 100);
      const relPct = Math.min(100, ((3.5 - w.reloadTime) / 2.85) * 100);
      const barCls = w.isSecretUltimate ? " infinity" : w.isMythic ? " mythic" : "";

      const actionHtml = (w.isSecretUltimate && !unlocked)
        ? `
          <div class="wsd-secret-box">
            <div class="wsd-secret-title">🔒 以下の7条件のうち「いずれか1つ」達成で即解放！</div>
            <div class="wsd-secret-conditions">
              ${(Career ? Career.getSecretWeaponProgress() : []).map((c) => `
                <div class="secret-cond-row${c.done ? " done" : ""}">
                  <span>${c.done ? "✅" : "⬜"} ${c.label}</span>
                  <strong>${c.current} / ${c.target}</strong>
                </div>
              `).join("")}
            </div>
          </div>
        `
        : (w.isMythic && !unlocked)
        ? `
          <button id="btn-buy-weapon" class="wsd-buy-btn${canAfford ? "" : " disabled"}" type="button">
            🪙 ${(w.price || 0).toLocaleString("ja-JP")} AC で永久解放して購入
          </button>
          ${canAfford ? "" : `<div class="wsd-buy-note">ACが不足しています（あと ${((w.price || 0) - coins).toLocaleString("ja-JP")} AC）— 試合・キル・デイリー報酬で貯めよう！</div>`}
        `
        : `
          <button id="btn-equip-slot-0" class="wsd-equip-btn ${this.wsActiveSlot === 0 ? "primary" : ""}">スロット1 [メイン] に装備</button>
          <button id="btn-equip-slot-1" class="wsd-equip-btn ${this.wsActiveSlot === 1 ? "primary" : ""}">スロット2 [サブ] に装備</button>
        `;

      panel.innerHTML = `
        ${w.isSecretUltimate
          ? `<div class="wsd-mythic-banner infinity">♾ ULTIMATE BALANCE MAX — ${unlocked ? "永久解放済み" : "全5大性能上限100%"}</div>`
          : w.isMythic
          ? `<div class="wsd-mythic-banner">👑 MYTHIC WEAPON — ${unlocked ? "永久解放済み" : "ショップ限定最強武器"}</div>`
          : ""}
        <div class="wsd-art"><img src="${w.image}" alt="${w.name}" /></div>
        <div class="wsd-title">${w.name}</div>
        <div class="wsd-badges">
          <span class="wsd-badge cat">種類: ${w.categoryLabel}</span>
          <span class="wsd-badge mode">${w.fireMode}</span>
          <span class="wsd-badge">${w.ammoLabel}</span>
        </div>
        ${w.mythicPerk ? `<div class="wsd-perk-box">${w.mythicPerk}</div>` : ""}
        <p class="wsd-desc">${w.description}</p>
        <div class="wsd-ammo-box">
          <div><span>マガジン弾数</span><strong>${w.magSize}発</strong></div>
          <div><span>初期予備弾</span><strong>${w.startReserve}発</strong></div>
          <div><span>${w.pellets > 1 ? "ペレット数" : "総所持弾"}</span><strong>${w.pellets > 1 ? `${w.pellets}粒` : `${w.magSize + w.startReserve}発`}</strong></div>
        </div>
        <div class="wsd-stats">
          <div class="wsd-stat-row">
            <div class="wsd-stat-top"><span>威力（胴体 / ヘッドショット）</span><span>${w.pellets > 1 ? `${w.damage}×${w.pellets} (${totalBodyDmg})` : totalBodyDmg} / HS ${totalHeadDmg}</span></div>
            <div class="wsd-bar"><div class="wsd-bar-fill dmg${barCls}" style="width:${dmgPct}%"></div></div>
          </div>
          <div class="wsd-stat-row">
            <div class="wsd-stat-top"><span>連射速度 (RPM)</span><span>${w.rpm}</span></div>
            <div class="wsd-bar"><div class="wsd-bar-fill${barCls}" style="width:${rpmPct}%"></div></div>
          </div>
          <div class="wsd-stat-row">
            <div class="wsd-stat-top"><span>装弾数（マガジン容量）</span><span>${w.magSize} 発</span></div>
            <div class="wsd-bar"><div class="wsd-bar-fill${barCls}" style="width:${magPct}%"></div></div>
          </div>
          <div class="wsd-stat-row">
            <div class="wsd-stat-top"><span>リロードの速さ</span><span>${w.reloadTime.toFixed(2)} 秒</span></div>
            <div class="wsd-bar"><div class="wsd-bar-fill${barCls}" style="width:${relPct}%"></div></div>
          </div>
          <div class="wsd-stat-row">
            <div class="wsd-stat-top"><span>弾速</span><span>${w.bulletSpeed} m/s</span></div>
            <div class="wsd-bar"><div class="wsd-bar-fill${barCls}" style="width:${spdPct}%"></div></div>
          </div>
        </div>
        <div class="wsd-actions">${actionHtml}</div>
      `;

      const buyBtn = document.getElementById("btn-buy-weapon");
      if (buyBtn) {
        buyBtn.addEventListener("click", () => {
          if (!Career) return;
          Audio.init();
          const res = Career.buyWeapon(w.id);
          if (res.ok) {
            Audio.playPurchase();
            this.renderCoinsDisplay();
            this.renderArsenalGallery();
            this.renderQuestBadge();
            this.renderWeaponModal();
          } else {
            Audio.playError();
            this.showAutoSaveToast(res.reason);
          }
        });
        return;
      }

      const eq0 = document.getElementById("btn-equip-slot-0");
      const eq1 = document.getElementById("btn-equip-slot-1");
      if (!eq0 || !eq1) return;

      eq0.addEventListener("click", () => {
        this.selectedLoadout[0] = w.id;
        this.wsActiveSlot = 0;
        if (Career) Career.setLoadout(this.selectedLoadout[0], this.selectedLoadout[1]);
        Audio.playHealComplete();
        this.renderLoadoutPreview();
        this.renderWeaponModal();
        if (this.wsOnApply) this.wsOnApply(this.selectedLoadout[0], this.selectedLoadout[1]);
      });
      eq1.addEventListener("click", () => {
        this.selectedLoadout[1] = w.id;
        this.wsActiveSlot = 1;
        if (Career) Career.setLoadout(this.selectedLoadout[0], this.selectedLoadout[1]);
        Audio.playHealComplete();
        this.renderLoadoutPreview();
        this.renderWeaponModal();
        if (this.wsOnApply) this.wsOnApply(this.selectedLoadout[0], this.selectedLoadout[1]);
      });
    }

    renderLegendDetail(leg) {
      document.documentElement.style.setProperty("--legend-accent", leg.color);

      const heroImg = document.getElementById("legend-hero-img");
      if (heroImg) heroImg.src = leg.portrait;
      const enEl = document.getElementById("hero-en-name");
      if (enEl) enEl.textContent = leg.enName;
      const tagEl = document.getElementById("hero-tagline");
      if (tagEl) tagEl.textContent = leg.tagline || leg.role;

      const el = document.getElementById("legend-detail");
      el.innerHTML = `
        <div class="ability-row">
          <div class="ab-icon-box">${ABILITY_SVGS.passive}</div>
          <div class="ab-text">
            <strong><span class="ab-key-pill">PASSIVE</span> ${leg.passiveName}</strong>
            <p>${leg.passiveDesc}</p>
          </div>
        </div>
        <div class="ability-row">
          <div class="ab-icon-box tac">${ABILITY_SVGS[leg.tacIcon] || ABILITY_SVGS.scan}</div>
          <div class="ab-text">
            <strong><span class="ab-key-pill">戦術 Q</span> ${leg.tacName} (CT: ${leg.tacCd}s)</strong>
            <p>${leg.tacDesc}</p>
          </div>
        </div>
        <div class="ability-row">
          <div class="ab-icon-box ult">${ABILITY_SVGS[leg.ultIcon] || ABILITY_SVGS.beast}</div>
          <div class="ab-text">
            <strong><span class="ab-key-pill">ULT Z</span> ${leg.ultName}</strong>
            <p>${leg.ultDesc}</p>
          </div>
        </div>
      `;
    }

    showBanner(text) {
      const el = document.getElementById("center-banner");
      el.textContent = text;
      el.classList.remove("hidden");
      this.bannerTimer = 3.2;
    }

    sayVoiceline(legend, key) {
      if (!legend || !legend.voicelines || !legend.voicelines[key]) return;
      const el = document.getElementById("voice-comms");
      if (!el) return;
      document.getElementById("voice-speaker").textContent = legend.enName;
      document.getElementById("voice-text").textContent = legend.voicelines[key];
      el.style.borderLeftColor = legend.color;
      el.classList.remove("hidden");
      this.voiceTimer = 2.9;
    }

    triggerShieldCracked() {
      const el = document.getElementById("crack-badge");
      if (!el) return;
      el.classList.remove("hidden");
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
      this.crackTimer = 1.25;
    }

    triggerKnockBanner(text) {
      const el = document.getElementById("knock-banner");
      if (!el) return;
      el.textContent = text;
      el.classList.remove("hidden");
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
      this.knockTimer = 1.95;
    }

    triggerDamageDirection(relAngleRad, isShield) {
      const el = document.getElementById("damage-direction");
      if (!el) return;
      el.classList.remove("hidden");
      el.classList.toggle("shield-hit", !!isShield);
      el.style.transform = `rotate(${(relAngleRad * 180) / Math.PI}deg)`;
      this.dmgDirTimer = 0.55;
    }

    showSquadIntro(playerLegend, allyLegends) {
      const wrap = document.getElementById("squad-intro");
      const cards = document.getElementById("squad-intro-cards");
      if (!wrap || !cards) return;
      cards.innerHTML = "";
      const list = [
        { leg: playerLegend, tag: "CHAMPION // YOU" },
        ...allyLegends.map((l) => ({ leg: l, tag: "SQUADMATE" }))
      ];
      list.forEach(({ leg, tag }) => {
        const div = document.createElement("div");
        div.className = "squad-banner";
        div.style.setProperty("--banner-accent", leg.color);
        div.innerHTML = `
          <img src="${leg.portrait}" alt="${leg.name}" />
          <div class="squad-banner-tag">${tag}</div>
          <div class="squad-banner-overlay">
            <div class="squad-banner-name">${leg.name}</div>
            <div class="squad-banner-role">${leg.role}</div>
          </div>
        `;
        cards.appendChild(div);
      });
      wrap.classList.remove("hidden");
    }

    hideSquadIntro() {
      const wrap = document.getElementById("squad-intro");
      if (wrap) wrap.classList.add("hidden");
    }

    openHealWheel(player) {
      this.wheelOpen = true;
      this.wheelVecX = 0;
      this.wheelVecY = -45;
      this.wheelSelectedIdx = player.selectedHealIdx;
      const wheel = document.getElementById("heal-wheel");
      const sectors = document.getElementById("wheel-sectors");
      if (!wheel || !sectors) return;
      sectors.innerHTML = "";
      const count = Config.HEAL_ITEMS.length;
      Config.HEAL_ITEMS.forEach((hi, i) => {
        const ang = -Math.PI / 2 + (i / count) * Math.PI * 2;
        const r = 98;
        const x = 140 + Math.cos(ang) * r - 34;
        const y = 140 + Math.sin(ang) * r - 34;
        const el = document.createElement("div");
        el.className = "wheel-sector" + (i === this.wheelSelectedIdx ? " active" : "");
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
        el.innerHTML = `<img src="${hi.image}" alt="${hi.shortName}" /><span>${hi.shortName} x${player.heals[hi.id] || 0}</span>`;
        sectors.appendChild(el);
      });
      document.getElementById("wheel-selected-name").textContent = Config.HEAL_ITEMS[this.wheelSelectedIdx].name;
      wheel.classList.remove("hidden");
    }

    updateHealWheelMouse(dx, dy) {
      if (!this.wheelOpen) return;
      this.wheelVecX = Math.max(-100, Math.min(100, this.wheelVecX + dx));
      this.wheelVecY = Math.max(-100, Math.min(100, this.wheelVecY + dy));
      if (Math.hypot(this.wheelVecX, this.wheelVecY) < 12) return;
      let ang = Math.atan2(this.wheelVecY, this.wheelVecX) + Math.PI / 2;
      if (ang < 0) ang += Math.PI * 2;
      const count = Config.HEAL_ITEMS.length;
      const idx = Math.round((ang / (Math.PI * 2)) * count) % count;
      this.wheelSelectedIdx = idx;
      const sectors = document.querySelectorAll("#wheel-sectors .wheel-sector");
      sectors.forEach((s, i) => s.classList.toggle("active", i === idx));
      document.getElementById("wheel-selected-name").textContent = Config.HEAL_ITEMS[idx].name;
    }

    closeHealWheel() {
      this.wheelOpen = false;
      const wheel = document.getElementById("heal-wheel");
      if (wheel) wheel.classList.add("hidden");
      return this.wheelSelectedIdx;
    }

    addKillFeed(text) {
      const feed = document.getElementById("kill-feed");
      const item = document.createElement("div");
      item.className = "kill-item";
      item.textContent = text;
      feed.prepend(item);
      setTimeout(() => {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 5500);
      while (feed.children.length > 5) {
        feed.removeChild(feed.lastChild);
      }
    }

    triggerHitmarker(isKill = false, isHeadshot = false) {
      const hm = document.getElementById("hitmarker");
      hm.classList.remove("hidden");
      hm.classList.toggle("kill", !!isKill);
      hm.classList.toggle("headshot", !!isHeadshot && !isKill);
      hm.style.animation = "none";
      void hm.offsetWidth;
      hm.style.animation = "";
      this.hitmarkerTimer = isKill ? 0.34 : isHeadshot ? 0.22 : 0.14;
    }

    triggerKillFlash() {
      const el = document.getElementById("fx-kill-flash");
      if (!el) return;
      el.classList.remove("active");
      void el.offsetWidth;
      el.classList.add("active");
      this.killFlashTimer = 0.45;
    }

    triggerEvoFlash(color = "#ffd54a") {
      const el = document.getElementById("fx-evo-flash");
      if (!el) return;
      el.style.setProperty("--evo-color", color);
      el.classList.remove("active");
      void el.offsetWidth;
      el.classList.add("active");
      this.evoFlashTimer = 0.78;
    }

    triggerHealBurst(color = "#38e8ff") {
      const el = document.getElementById("fx-heal-burst");
      if (!el) return;
      el.style.setProperty("--heal-color", color);
      el.classList.remove("active");
      void el.offsetWidth;
      el.classList.add("active");
      this.healBurstTimer = 0.45;
    }

    triggerScanPulse() {
      const el = document.getElementById("fx-scan-pulse");
      if (!el) return;
      el.classList.remove("active");
      void el.offsetWidth;
      el.classList.add("active");
      this.scanPulseTimer = 0.95;
    }

    triggerMuzzleVignette(color = "rgba(255, 190, 74, 0.32)") {
      const el = document.getElementById("fx-muzzle-vignette");
      if (!el) return;
      el.style.setProperty("--mv-color", color);
      el.style.opacity = "1";
      this.muzzleVigTimer = 0.07;
    }

    triggerValorantKill(streak = 1, victimName = "") {
      const el = document.getElementById("valorant-kill-banner");
      if (!el) return;
      const titles = ["1 KILL", "DOUBLE KILL", "TRIPLE KILL", "QUADRA KILL", "★ ACE!! ★"];
      const clamped = Math.max(1, Math.min(5, streak));
      document.getElementById("vk-title").textContent = titles[clamped - 1];
      document.getElementById("vk-stars").textContent = "★".repeat(clamped);
      document.getElementById("vk-sub").textContent = victimName ? `ELIMINATED: ${victimName}` : "";
      el.classList.toggle("ace", clamped >= 5);
      el.classList.remove("hidden");
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
      this.valKillTimer = 2.4;
    }

    spawnVictoryFireworks() {
      const wrap = document.getElementById("result-fireworks");
      if (!wrap) return;
      wrap.innerHTML = "";
      const colors = ["#ffd54a", "#38e8ff", "#ff6b35", "#ff4fd8", "#69ff97", "#ffffff"];
      const origins = [
        [20, 28], [50, 22], [80, 30], [32, 62], [68, 58], [50, 42]
      ];
      for (let i = 0; i < 42; i++) {
        const sp = document.createElement("div");
        sp.className = "fw-spark";
        const [ox, oy] = origins[i % origins.length];
        const ang = Math.random() * Math.PI * 2;
        const dist = 70 + Math.random() * 190;
        const tx = Math.cos(ang) * dist;
        const ty = Math.sin(ang) * dist;
        const col = colors[i % colors.length];
        sp.style.left = `${ox}%`;
        sp.style.top = `${oy}%`;
        sp.style.background = col;
        sp.style.boxShadow = `0 0 10px ${col}, 0 0 22px ${col}`;
        sp.style.setProperty("--dx", `${tx.toFixed(1)}px`);
        sp.style.setProperty("--dy", `${ty.toFixed(1)}px`);
        sp.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
        sp.style.animationDuration = `${(1.1 + Math.random() * 0.9).toFixed(2)}s`;
        wrap.appendChild(sp);
      }
    }

    triggerDamageFlash() {
      const fl = document.getElementById("fx-damage-flash");
      fl.style.opacity = "0.95";
      this.damageFlashTimer = 0.22;
    }

    triggerClawMarks() {
      const el = document.getElementById("fx-claw-marks");
      if (!el) return;
      el.classList.remove("hidden");
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
      this.clawTimer = 0.58;
    }

    triggerLightningFlash() {
      const el = document.getElementById("fx-lightning");
      if (!el) return;
      el.style.opacity = "0.85";
      this.lightningTimer = 0.22;
    }

    triggerJumpscare() {
      const el = document.getElementById("fx-jumpscare");
      if (!el) return;
      el.classList.remove("hidden");
      el.style.animation = "none";
      void el.offsetWidth;
      el.style.animation = "";
      this.scareTimer = 0.38;
    }

    spawnDamagePopup(worldPos, camera, damage, color, isHeadshot, stackKey = null) {
      const proj = worldPos.clone();
      proj.y += 1.95;
      proj.project(camera);
      if (proj.z > 1) return;

      const x = (proj.x * 0.5 + 0.5) * window.innerWidth + (stackKey ? 0 : (Math.random() - 0.5) * 28);
      const y = (-proj.y * 0.5 + 0.5) * window.innerHeight + (stackKey ? -14 : (Math.random() - 0.5) * 18);

      // Apex-style Stacking Damage Numbers!
      if (stackKey && this.damageStacks.has(stackKey)) {
        const entry = this.damageStacks.get(stackKey);
        entry.total += damage;
        entry.timer = 1.05;
        entry.el.textContent = isHeadshot ? `✦${entry.total}` : `${entry.total}`;
        entry.el.style.color = color;
        entry.el.style.left = `${x}px`;
        entry.el.style.top = `${y}px`;
        if (isHeadshot) entry.el.classList.add("headshot");
        entry.el.style.animation = "none";
        void entry.el.offsetWidth;
        entry.el.style.animation = "";
        return;
      }

      const div = document.createElement("div");
      div.className = "dmg-popup" + (isHeadshot ? " headshot" : "") + (stackKey ? " stacking" : "");
      div.style.left = `${x}px`;
      div.style.top = `${y}px`;
      div.style.color = color;
      div.textContent = isHeadshot ? `✦${damage}` : `${damage}`;
      this.worldMarkers.appendChild(div);

      if (stackKey) {
        const entry = { total: damage, el: div, timer: 1.05 };
        this.damageStacks.set(stackKey, entry);
      } else {
        setTimeout(() => {
          if (div.parentNode) div.parentNode.removeChild(div);
        }, 820);
      }
    }

    addPing(pos, label, isEnemy) {
      this.pings.push({ pos: pos.clone(), label, isEnemy, timer: 8.5 });
      Audio.playPing(isEnemy);
    }

    getItemThumb(item) {
      if (item.kind === "weapon" && Config.WEAPONS[item.id]) {
        return Config.WEAPONS[item.id].image;
      }
      if (item.kind === "shield") {
        return Config.SHIELD_ICON;
      }
      if (item.kind === "heal") {
        const hi = Config.HEAL_ITEMS.find((h) => h.id === item.id);
        return hi ? hi.image : "assets/item_battery.png";
      }
      if (item.kind === "ordnance") {
        const ord = Config.ORDNANCE.find((o) => o.id === item.id);
        return ord ? ord.image : "assets/item_arcstar.svg";
      }
      return "assets/item_battery.png";
    }

    openLootModal(deathBox, player, onPickupFromBox) {
      this.activeDeathBox = deathBox;
      this.lootModal.classList.remove("hidden");
      const titleEl = document.getElementById("loot-modal-title");
      const listEl = document.getElementById("loot-items-list");

      const quickBtn = document.getElementById("btn-quick-swap");
      if (deathBox) {
        const shieldIdx = deathBox.items.findIndex((it) => it.kind === "shield");
        if (quickBtn) {
          if (shieldIdx >= 0) {
            const st = deathBox.items[shieldIdx];
            quickBtn.classList.remove("hidden");
            quickBtn.textContent = `⚡ ワンクリック最速アーマースワップ（${st.label}）`;
            quickBtn.onclick = () => {
              onPickupFromBox(deathBox, shieldIdx);
              this.closeLootModal();
              if (this.onAfterQuickSwap) this.onAfterQuickSwap();
            };
          } else {
            quickBtn.classList.add("hidden");
          }
        }
        titleEl.innerHTML = `DEATH BOX: ${deathBox.ownerName} <span>クリックで即座にアーマースワップ・回収</span>`;
        listEl.innerHTML = "";
        if (deathBox.items.length === 0) {
          listEl.innerHTML = `<div style="color:#9aa4b5;padding:8px;">中身は空です</div>`;
        } else {
          deathBox.items.forEach((item, idx) => {
            const btn = document.createElement("button");
            btn.className = "loot-item-btn";
            btn.style.borderLeftColor = item.color || "#fff";
            const thumb = this.getItemThumb(item);
            btn.innerHTML = `
              <div class="loot-item-left">
                ${item.kind !== "ammo" ? `<img class="loot-thumb" src="${thumb}" alt="" />` : ""}
                <strong>${item.label}</strong>
              </div>
              <span>回収</span>
            `;
            btn.addEventListener("click", () => {
              onPickupFromBox(deathBox, idx);
              this.openLootModal(deathBox, player, onPickupFromBox);
            });
            listEl.appendChild(btn);
          });
        }
      } else {
        if (quickBtn) quickBtn.classList.add("hidden");
        titleEl.innerHTML = `INVENTORY <span>装備・回復インベントリ</span>`;
        listEl.innerHTML = `<div style="color:#9aa4b5;padding:8px;">近くのデスボックスに照準を合わせて [E] でアーマースワップ可能です</div>`;
      }

      const invEl = document.getElementById("player-inv-list");
      invEl.innerHTML = "";
      Config.HEAL_ITEMS.forEach((hi, idx) => {
        const cnt = player.heals[hi.id] || 0;
        const btn = document.createElement("button");
        btn.className = "loot-item-btn";
        btn.style.borderLeftColor = hi.color;
        btn.innerHTML = `
          <div class="loot-item-left">
            <img class="loot-thumb" src="${hi.image}" alt="${hi.name}" />
            <strong>${hi.name} (所持: ${cnt})</strong>
          </div>
          <span>${hi.badgeTag || "使用"}</span>
        `;
        btn.addEventListener("click", () => {
          player.selectedHealIdx = idx;
          this.closeLootModal();
          player.startHealing();
        });
        invEl.appendChild(btn);
      });
    }

    closeLootModal() {
      this.activeDeathBox = null;
      this.lootModal.classList.add("hidden");
    }

    showResult(isChampion, rank, totalSquads, player, matchTimeSec, careerReward = null) {
      this.hud.classList.add("hidden");
      this.closeLootModal();
      this.pauseModal.classList.add("hidden");
      this.resultScreen.classList.remove("hidden");

      const resLegImg = document.getElementById("res-legend-img");
      if (resLegImg) resLegImg.src = player.legend.portrait;
      const resCrest = document.getElementById("res-crest-img");
      if (resCrest) resCrest.src = Config.CHAMPION_CREST;

      const badge = document.getElementById("result-badge");
      const title = document.getElementById("result-title");
      const sub = document.getElementById("result-subtitle");

      if (isChampion) {
        badge.textContent = "#1 VICTORY ROYALE // APEX CHAMPION";
        badge.style.background = "#ffd54a";
        badge.style.color = "#111";
        title.textContent = "YOU ARE THE APEX CHAMPIONS";
        sub.textContent = "全敵部隊を制圧し、見事チャンピオンの座を勝ち取りました！";
        this.spawnVictoryFireworks();
        Audio.playChampionFanfare();
      } else {
        badge.textContent = "SQUAD ELIMINATED";
        badge.style.background = "#e5322c";
        badge.style.color = "#fff";
        title.textContent = "部隊全滅 — GAME OVER";
        sub.textContent = "アーマースワップと遮蔽物・アビリティを活用して再挑戦しよう！";
        const fw = document.getElementById("result-fireworks");
        if (fw) fw.innerHTML = "";
      }

      document.getElementById("res-rank").textContent = `#${rank} / ${totalSquads}`;
      document.getElementById("res-kills").textContent = `${player.kills}`;
      document.getElementById("res-damage").textContent = `${Math.round(player.damageDealt)}`;
      const mins = Math.floor(matchTimeSec / 60);
      const secs = Math.floor(matchTimeSec % 60);
      document.getElementById("res-time").textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

      const gainEl = document.getElementById("res-career-gain");
      if (gainEl) {
        if (careerReward) {
          const sign = careerReward.rpDelta >= 0 ? "+" : "";
          const rpCls = careerReward.rpDelta >= 0 ? "pos" : "neg";
          gainEl.innerHTML = `
            <span class="rcg-xp">+${careerReward.xpGained} XP</span>
            <span class="rcg-rp ${rpCls}">${sign}${careerReward.rpDelta} RP</span>
            ${typeof careerReward.coinsGained === "number" ? `<span class="rcg-coins">🪙 +${careerReward.coinsGained} AC</span>` : ""}
            ${typeof careerReward.wins === "number" ? `<span class="rcg-wins">通算 ${careerReward.wins}勝</span>` : ""}
            ${typeof careerReward.winStreak === "number"
              ? (careerReward.winStreak > 0
                ? `<span class="rcg-streak">🔥 ${careerReward.winStreak}連勝中!</span>`
                : `<span class="rcg-streak reset">連勝リセット (0)</span>`)
              : ""}
            <span style="color:${careerReward.newRank.color};">${careerReward.newRank.name} (${careerReward.newRank.rp} RP)</span>
            ${careerReward.leveledUp ? `<span class="rcg-up">LEVEL UP! Lv.${careerReward.newLevel.level}</span>` : ""}
            ${careerReward.rankedUp ? `<span class="rcg-up">RANK UP! ${careerReward.newRank.jpName}</span>` : ""}
            ${careerReward.secretJustUnlocked ? `<span class="rcg-secret">👑 インフィニティ Ω 解放！</span>` : ""}
          `;
          gainEl.classList.remove("hidden");
        } else {
          gainEl.classList.add("hidden");
        }
      }
    }

    update(dt, player, gameMap, botManager, camera, interactLabel) {
      if (this.hitmarkerTimer > 0) {
        this.hitmarkerTimer -= dt;
        if (this.hitmarkerTimer <= 0) document.getElementById("hitmarker").classList.add("hidden");
      }
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) document.getElementById("center-banner").classList.add("hidden");
      }
      if (this.damageFlashTimer > 0) {
        this.damageFlashTimer -= dt;
        if (this.damageFlashTimer <= 0) {
          document.getElementById("fx-damage-flash").style.opacity = "0";
        }
      }
      if (this.crackTimer > 0) {
        this.crackTimer -= dt;
        if (this.crackTimer <= 0) document.getElementById("crack-badge").classList.add("hidden");
      }
      if (this.knockTimer > 0) {
        this.knockTimer -= dt;
        if (this.knockTimer <= 0) document.getElementById("knock-banner").classList.add("hidden");
      }
      if (this.voiceTimer > 0) {
        this.voiceTimer -= dt;
        if (this.voiceTimer <= 0) document.getElementById("voice-comms").classList.add("hidden");
      }
      if (this.dmgDirTimer > 0) {
        this.dmgDirTimer -= dt;
        if (this.dmgDirTimer <= 0) document.getElementById("damage-direction").classList.add("hidden");
      }
      if (this.clawTimer > 0) {
        this.clawTimer -= dt;
        if (this.clawTimer <= 0) document.getElementById("fx-claw-marks").classList.add("hidden");
      }
      if (this.scareTimer > 0) {
        this.scareTimer -= dt;
        if (this.scareTimer <= 0) document.getElementById("fx-jumpscare").classList.add("hidden");
      }
      if (this.lightningTimer > 0) {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) document.getElementById("fx-lightning").style.opacity = "0";
      }
      if (this.killFlashTimer > 0) {
        this.killFlashTimer -= dt;
        if (this.killFlashTimer <= 0) document.getElementById("fx-kill-flash")?.classList.remove("active");
      }
      if (this.evoFlashTimer > 0) {
        this.evoFlashTimer -= dt;
        if (this.evoFlashTimer <= 0) document.getElementById("fx-evo-flash")?.classList.remove("active");
      }
      if (this.healBurstTimer > 0) {
        this.healBurstTimer -= dt;
        if (this.healBurstTimer <= 0) document.getElementById("fx-heal-burst")?.classList.remove("active");
      }
      if (this.scanPulseTimer > 0) {
        this.scanPulseTimer -= dt;
        if (this.scanPulseTimer <= 0) document.getElementById("fx-scan-pulse")?.classList.remove("active");
      }
      if (this.muzzleVigTimer > 0) {
        this.muzzleVigTimer -= dt;
        if (this.muzzleVigTimer <= 0) {
          const mv = document.getElementById("fx-muzzle-vignette");
          if (mv) mv.style.opacity = "0";
        }
      }
      if (this.valKillTimer > 0) {
        this.valKillTimer -= dt;
        if (this.valKillTimer <= 0) document.getElementById("valorant-kill-banner")?.classList.add("hidden");
      }
      // Expire stacking damage numbers
      for (const [key, entry] of this.damageStacks.entries()) {
        entry.timer -= dt;
        if (entry.timer <= 0) {
          if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
          this.damageStacks.delete(key);
        }
      }

      // Skydive Altitude & Speed Gauges
      const diveHud = document.getElementById("skydive-hud");
      if (diveHud) {
        diveHud.classList.toggle("hidden", !player.skydiving);
        if (player.skydiving) {
          const alt = Math.max(0, Math.round(player.pos.y - gameMap.getTerrainHeight(player.pos.x, player.pos.z)));
          const spd = Math.round(player.vel.length() * 3.2);
          document.getElementById("dive-alt-val").textContent = `${alt}m`;
          document.getElementById("dive-alt-fill").style.height = `${Math.min(100, (alt / 100) * 100)}%`;
          document.getElementById("dive-spd-val").textContent = `${spd}`;
          document.getElementById("dive-spd-fill").style.height = `${Math.min(100, (spd / 180) * 100)}%`;
        }
      }

      // Kill Leader Crown
      const kl = botManager.getKillLeader(player.kills);
      const crownEl = document.getElementById("kill-leader-crown");
      if (crownEl) crownEl.classList.toggle("hidden", !(kl && kl.isPlayer));

      // Screen FX toggles
      document.getElementById("fx-void").classList.toggle("active", player.voidTimer > 0);
      document.getElementById("fx-stim").classList.toggle("active", player.stimTimer > 0);
      document.getElementById("fx-beast").classList.toggle("active", player.beastTimer > 0);
      document.getElementById("fx-ring-damage").classList.toggle(
        "active",
        !player.inDropship && gameMap.isOutsideRing(player.pos.x, player.pos.z)
      );
      const fastMove =
        player.skydiving || player.isSliding || player.stimTimer > 0 || Math.hypot(player.vel.x, player.vel.z) > 12.5;
      document.getElementById("fx-speedlines").classList.toggle("active", fastMove);

      const healAura = document.getElementById("fx-heal-aura");
      if (healAura) {
        if (player.activeHeal) {
          const it = player.activeHeal.item;
          const hCol = it.shield > 0 && it.hp > 0 ? "#d977ff" : it.shield > 0 ? "#38e8ff" : "#3ef068";
          healAura.style.setProperty("--heal-color", hCol);
          healAura.classList.add("active");
        } else {
          healAura.classList.remove("active");
        }
      }

      const curW = player.getCurrentWeapon();
      const showScope = !!(curW && curW.spec.sniperScope && player.isAds && !player.reloading && player.voidTimer <= 0);
      document.getElementById("fx-scope-overlay").classList.toggle("hidden", !showScope);
      document.getElementById("crosshair").classList.toggle("hidden", showScope);

      const chokeEl = document.getElementById("choke-ring");
      if (curW && (curW.spec.choke || curW.spec.chargeDamage) && player.isAds) {
        chokeEl.classList.remove("hidden");
        const sz = Math.round(48 - player.chokeFactor * 30);
        chokeEl.style.width = `${sz}px`;
        chokeEl.style.height = `${sz}px`;
      } else {
        chokeEl.classList.add("hidden");
      }

      document.getElementById("skydive-prompt").classList.toggle("hidden", !player.inDropship);
      document
        .getElementById("wraith-warning")
        .classList.toggle("hidden", !(player.legendId === "phantom" && player.aimedAtByEnemy && player.voidTimer <= 0));

      const ip = document.getElementById("interact-prompt");
      if (interactLabel) {
        ip.innerHTML = interactLabel;
        ip.classList.remove("hidden");
      } else {
        ip.classList.add("hidden");
      }

      const ap = document.getElementById("action-progress");
      if (player.activeHeal) {
        ap.classList.remove("hidden");
        document.getElementById("ap-title").textContent = `${player.activeHeal.item.name} 使用中...`;
        document.getElementById("ap-timer").textContent = `${player.activeHeal.timer.toFixed(1)}s`;
        const pct = ((player.activeHeal.duration - player.activeHeal.timer) / player.activeHeal.duration) * 100;
        document.getElementById("ap-bar-fill").style.width = `${Math.min(100, pct)}%`;
      } else if (player.reloading && curW) {
        ap.classList.remove("hidden");
        document.getElementById("ap-title").textContent = `${curW.spec.shortName} リロード中...`;
        document.getElementById("ap-timer").textContent = `${player.reloadTimer.toFixed(1)}s`;
        const pct = ((curW.spec.reloadTime - player.reloadTimer) / curW.spec.reloadTime) * 100;
        document.getElementById("ap-bar-fill").style.width = `${Math.min(100, pct)}%`;
      } else {
        ap.classList.add("hidden");
      }

      // Throttle heavy DOM HUD text/bar updates to ~18Hz while keeping hitmarker/flash crisp every frame
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.055;
      } else {
        this.renderWorldOverlays(dt, player, botManager, camera);
        this.renderMinimap(player, gameMap, botManager, dt);
        return;
      }

      // Compass
      const deg = (((-player.yaw * 180) / Math.PI) % 360 + 360) % 360;
      const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
      const idx = Math.round(deg / 45) % 8;
      document.getElementById("compass-track").textContent = `${dirs[(idx + 7) % 8]}  ·  ${Math.round(deg)}° ${dirs[idx]}  ·  ${dirs[(idx + 1) % 8]}`;

      // Match stats
      const stats = botManager.getAliveStats(player.alive);
      if (gameMap.mode === "horror") {
        const shadowsLeft = botManager.bots.filter((b) => b.isShadow && b.alive).length;
        document.getElementById("stat-squads").textContent = `影${shadowsLeft}`;
        document.getElementById("stat-alive").textContent = `${stats.alive}`;
      } else {
        document.getElementById("stat-squads").textContent = gameMap.mode === "range" ? "訓練" : `${stats.squads}`;
        document.getElementById("stat-alive").textContent = gameMap.mode === "range" ? "∞" : `${stats.alive}`;
      }
      document.getElementById("stat-kills").textContent = `${player.kills}`;
      document.getElementById("stat-damage").textContent = `${Math.round(player.damageDealt)}`;

      // Player Portrait & Ability SVGs (only update DOM when legend changes)
      if (this.lastLegendIdRendered !== player.legendId) {
        this.lastLegendIdRendered = player.legendId;
        document.documentElement.style.setProperty("--legend-accent", player.legend.color);
        const legImg = document.getElementById("hud-legend-img");
        if (legImg) legImg.src = player.legend.portrait;
        const tacSvg = document.getElementById("hud-tac-svg");
        if (tacSvg) tacSvg.innerHTML = ABILITY_SVGS[player.legend.tacIcon] || ABILITY_SVGS.scan;
        const ultSvg = document.getElementById("hud-ult-svg");
        if (ultSvg) ultSvg.innerHTML = ABILITY_SVGS[player.legend.ultIcon] || ABILITY_SVGS.beast;
      }

      document.getElementById("hud-player-name").textContent = `YOU (${player.legend.name})`;

      const tier = Config.SHIELD_TIERS[player.shieldLevel];
      const evoEl = document.getElementById("hud-evo-next");
      if (tier.nextDmg) {
        evoEl.textContent = `進化: ${Math.max(0, Math.ceil(tier.nextDmg - player.evoProgress))}`;
      } else {
        evoEl.textContent = `MAX`;
      }

      const shIcon = document.getElementById("hud-shield-icon");
      if (shIcon) {
        shIcon.style.filter = `drop-shadow(0 0 6px ${tier.color})`;
      }

      const segContainer = document.getElementById("shield-segments");
      if (segContainer.childElementCount !== tier.segments) {
        segContainer.innerHTML = "";
        for (let i = 0; i < tier.segments; i++) {
          const s = document.createElement("div");
          s.className = "shield-seg";
          s.innerHTML = `<div class="shield-seg-fill"></div>`;
          segContainer.appendChild(s);
        }
      }
      for (let i = 0; i < tier.segments; i++) {
        const segMin = i * 25;
        const fillPct = Math.max(0, Math.min(1, (player.shield - segMin) / 25)) * 100;
        const fillEl = segContainer.children[i].firstElementChild;
        fillEl.style.width = `${fillPct}%`;
        fillEl.style.background = tier.color;
      }

      document.getElementById("hp-bar-fill").style.width = `${(player.hp / player.maxHp) * 100}%`;
      document.getElementById("hp-num-text").textContent = `${Math.ceil(player.hp)} + ${Math.ceil(player.shield)}`;

      // Squadmate cards with legend avatars
      const allyList = document.getElementById("ally-list");
      const allies = botManager.bots.filter((b) => b.isAlly);
      if (allyList.childElementCount !== allies.length) {
        allyList.innerHTML = "";
        allies.forEach((a) => {
          const leg = Config.LEGENDS[a.legendId] || Config.LEGENDS.rush;
          const div = document.createElement("div");
          div.className = "ally-card";
          div.innerHTML = `
            <img class="ally-avatar" src="${leg.portrait}" alt="${a.name}" />
            <div class="ally-body">
              <div class="ally-top"><span>${a.name}</span><span class="ally-state">OK</span></div>
              <div class="ally-bars">
                <div class="ally-sh-bar"><div class="ally-sh-fill"></div></div>
                <div class="ally-hp-bar"><div class="ally-hp-fill"></div></div>
              </div>
            </div>
          `;
          allyList.appendChild(div);
        });
      }
      allies.forEach((a, i) => {
        const card = allyList.children[i];
        const st = card.querySelector(".ally-state");
        st.textContent = !a.alive ? "DEAD" : a.downed ? "DOWN!" : "戦闘中";
        st.style.color = !a.alive ? "#888" : a.downed ? "#ff4d42" : "#4bf3ff";
        card.querySelector(".ally-sh-fill").style.width = `${(a.shield / Math.max(1, a.maxShield)) * 100}%`;
        card.querySelector(".ally-hp-fill").style.width = `${(a.hp / a.maxHp) * 100}%`;
      });

      // Crossover Mini-Bar live update
      const matsEl = document.getElementById("hud-mats");
      if (matsEl) matsEl.textContent = `${Math.floor(player.mats || 0)}`;
      const smokeEl = document.getElementById("hud-smoke");
      if (smokeEl) smokeEl.textContent = `${player.smokeCharges || 0}`;
      const grapEl = document.getElementById("hud-grapple");
      if (grapEl) grapEl.textContent = player.grappleCd > 0 ? `${Math.ceil(player.grappleCd)}s` : "READY";
      const tuEl = document.getElementById("hud-teamup");
      if (tuEl) tuEl.classList.toggle("hidden", !player.teamUpActive);
      const dfEl = document.getElementById("hud-deflect");
      if (dfEl) dfEl.classList.toggle("hidden", !player.katanaDeflecting);
      const pvEl = document.getElementById("hud-passive-pill");
      if (pvEl) {
        if (player.legendId === "valkyria") {
          pvEl.textContent = `🚀 JET ${Math.round((player.jetpackFuel || 0) * 100)}%`;
          pvEl.style.borderColor = "#38e8ff";
          pvEl.style.color = "#38e8ff";
          pvEl.classList.remove("hidden");
        } else if (player.legendId === "aegis") {
          pvEl.textContent = `🛡 GUN ${Math.ceil(player.gunShieldHp || 0)}`;
          pvEl.style.borderColor = "#ffd54a";
          pvEl.style.color = "#ffd54a";
          pvEl.classList.remove("hidden");
        } else if (player.legendId === "nova") {
          pvEl.textContent = `💖 MEDIC +25%`;
          pvEl.style.borderColor = "#ff4fd8";
          pvEl.style.color = "#ff4fd8";
          pvEl.classList.remove("hidden");
        } else {
          pvEl.classList.add("hidden");
        }
      }

      // Ability & Heal bar + animated charge fill bars
      const selHeal = Config.HEAL_ITEMS[player.selectedHealIdx];
      if (this.lastHealImgSrc !== selHeal.image) {
        this.lastHealImgSrc = selHeal.image;
        document.getElementById("hud-heal-img").src = selHeal.image;
      }
      document.getElementById("hud-heal-name").textContent = selHeal.shortName;
      document.getElementById("hud-heal-count").textContent = `x${player.heals[selHeal.id] || 0}`;

      // Ordnance slot [G]
      const selOrd = Config.ORDNANCE[player.selectedOrdIdx];
      if (selOrd) {
        if (this.lastOrdImgSrc !== selOrd.image) {
          this.lastOrdImgSrc = selOrd.image;
          document.getElementById("hud-ord-img").src = selOrd.image;
        }
        document.getElementById("hud-ord-name").textContent = selOrd.shortName;
        document.getElementById("hud-ord-count").textContent = `x${player.ordnance[selOrd.id] || 0}`;
      }

      document.getElementById("hud-tac-name").textContent = player.legend.tacShort || player.legend.tacName;
      const tacSlot = document.getElementById("slot-tac");
      const tacFill = document.getElementById("tac-fill-bar");
      if (player.tacCooldown > 0) {
        document.getElementById("hud-tac-cd").textContent = `${Math.ceil(player.tacCooldown)}s`;
        tacSlot.classList.add("on-cd");
        const pct = Math.max(0, Math.min(100, (1 - player.tacCooldown / player.legend.tacCd) * 100));
        if (tacFill) tacFill.style.height = `${pct}%`;
      } else {
        document.getElementById("hud-tac-cd").textContent = "READY";
        tacSlot.classList.remove("on-cd");
        if (tacFill) tacFill.style.height = "100%";
      }

      document.getElementById("hud-ult-name").textContent = player.legend.ultShort || player.legend.ultName;
      const ultSlot = document.getElementById("slot-ult");
      const ultFill = document.getElementById("ult-fill-bar");
      if (player.portalPlacingStart) {
        document.getElementById("hud-ult-cd").textContent = "出口設置[Z]";
        ultSlot.classList.remove("on-cd");
        if (ultFill) ultFill.style.height = "100%";
      } else if (player.ultCharge < 100) {
        document.getElementById("hud-ult-cd").textContent = `${Math.floor(player.ultCharge)}%`;
        ultSlot.classList.add("on-cd");
        if (ultFill) ultFill.style.height = `${player.ultCharge}%`;
      } else {
        document.getElementById("hud-ult-cd").textContent = "READY";
        ultSlot.classList.remove("on-cd");
        if (ultFill) ultFill.style.height = "100%";
      }

      // Weapon panel + dynamic weapon illustration
      const w0 = player.weapons[0];
      const w1 = player.weapons[1];
      const t0 = document.getElementById("wtab-0");
      const t1 = document.getElementById("wtab-1");
      t0.textContent = `[1] ${w0 ? w0.spec.shortName : "空"}`;
      t1.textContent = `[2] ${w1 ? w1.spec.shortName : "空"}`;
      t0.classList.toggle("active", player.activeSlot === 0);
      t1.classList.toggle("active", player.activeSlot === 1);

      const artWrap = document.getElementById("weapon-art-wrap");
      const wImg = document.getElementById("hud-weapon-img");
      if (curW) {
        artWrap.style.visibility = "visible";
        if (this.lastWeaponImgSrc !== curW.spec.image) {
          this.lastWeaponImgSrc = curW.spec.image;
          wImg.src = curW.spec.image;
        }
        document.getElementById("hud-weapon-name").textContent = curW.spec.name;
        const ab = document.getElementById("hud-ammo-type");
        ab.textContent = curW.spec.ammoLabel;
        ab.className = `ammo-badge ${curW.spec.ammoType}`;
        document.getElementById("hud-mag-ammo").textContent = `${curW.mag}`;
        document.getElementById("hud-reserve-ammo").textContent = `${player.ammo[curW.spec.ammoType] || 0}`;
      } else {
        artWrap.style.visibility = "hidden";
        document.getElementById("hud-weapon-name").textContent = "素手（高速移動）";
        document.getElementById("hud-ammo-type").textContent = "MELEE / RUN";
        document.getElementById("hud-mag-ammo").textContent = "-";
        document.getElementById("hud-reserve-ammo").textContent = "-";
      }

      // Ring info bar with distance to next safe zone
      if (gameMap.ring.active) {
        const roundNum = gameMap.ring.phaseIdx + 1;
        const distToNext = Math.max(0, Math.round(Math.hypot(player.pos.x - gameMap.ring.nextCx, player.pos.z - gameMap.ring.nextCz) - gameMap.ring.nextRadius));
        document.getElementById("ring-round-label").textContent =
          distToNext > 0 ? `安置まで ${distToNext}m` : (gameMap.ring.state === "shrinking" ? `R${roundNum} 縮小中!` : `ROUND ${roundNum}`);
        const t = Math.max(0, Math.ceil(gameMap.ring.timer));
        document.getElementById("ring-timer-label").textContent =
          `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
      } else if (gameMap.mode === "spike") {
        document.getElementById("ring-round-label").textContent = "SPIKE RUSH";
        document.getElementById("ring-timer-label").textContent = "BO5";
      } else if (gameMap.mode === "zombie_wave") {
        document.getElementById("ring-round-label").textContent = "ZOMBIE";
        document.getElementById("ring-timer-label").textContent = "SURVIVAL";
      } else if (gameMap.mode === "zombie_boss") {
        document.getElementById("ring-round-label").textContent = "BOSS RAID";
        document.getElementById("ring-timer-label").textContent = "NECRON";
      } else {
        document.getElementById("ring-round-label").textContent = "FIRING RANGE";
        document.getElementById("ring-timer-label").textContent = "FREE";
      }

      this.renderWorldOverlays(dt, player, botManager, camera);
      this.renderMinimap(player, gameMap, botManager, dt);
    }

    renderWorldOverlays(dt, player, botManager, camera) {
      // Decay ping timers every frame even when throttled
      for (let i = this.pings.length - 1; i >= 0; i--) {
        this.pings[i].timer -= dt;
        if (this.pings[i].timer <= 0) this.pings.splice(i, 1);
      }

      // Throttle DOM overlay updates to ~25Hz to eliminate GC spikes!
      this.overlayTimer -= dt;
      if (this.overlayTimer > 0) return;
      this.overlayTimer = 0.04;

      // Clean only transient scan/ping markers
      const toRemove = this.worldMarkers.querySelectorAll(".scan-marker, .ping-marker");
      for (let i = 0; i < toRemove.length; i++) toRemove[i].remove();

      if (player.scanTimer > 0) {
        for (const b of botManager.bots) {
          if (!b.alive || b.isAlly) continue;
          const dist = b.pos.distanceTo(player.pos);
          if (dist > 82) continue;
          const p = b.pos.clone();
          p.y += 1.05;
          p.project(camera);
          if (p.z > 1) continue;
          const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;
          const el = document.createElement("div");
          el.className = "scan-marker";
          el.style.left = `${sx}px`;
          el.style.top = `${sy}px`;
          el.dataset.label = `${Math.round(dist)}m | HP:${Math.ceil(b.hp + b.shield)}`;
          this.worldMarkers.appendChild(el);
        }
      }

      // Reuse DOM nodes for Ally Tags via Map pool
      const seenAllies = new Set();
      for (const a of botManager.bots) {
        if (!a.isAlly || !a.alive || !a.deployed) continue;
        seenAllies.add(a.id);
        let el = this.allyTagPool.get(a.id);
        if (!el) {
          el = document.createElement("div");
          el.className = "ally-tag";
          el.textContent = `▲ ${a.name}`;
          this.worldMarkers.appendChild(el);
          this.allyTagPool.set(a.id, el);
        }
        const p = a.pos.clone();
        p.y += 2.15;
        p.project(camera);
        if (p.z > 1) {
          el.style.display = "none";
          continue;
        }
        el.style.display = "";
        el.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
        el.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
      }
      for (const [id, el] of this.allyTagPool.entries()) {
        if (!seenAllies.has(id)) {
          if (el.parentNode) el.parentNode.removeChild(el);
          this.allyTagPool.delete(id);
        }
      }

      for (let i = 0; i < this.pings.length; i++) {
        const pg = this.pings[i];
        const dist = Math.round(pg.pos.distanceTo(player.pos));
        const p = pg.pos.clone();
        p.y += 1.2;
        p.project(camera);
        if (p.z > 1) continue;
        const sx = Math.max(40, Math.min(window.innerWidth - 40, (p.x * 0.5 + 0.5) * window.innerWidth));
        const sy = Math.max(35, Math.min(window.innerHeight - 35, (-p.y * 0.5 + 0.5) * window.innerHeight));
        const el = document.createElement("div");
        el.className = "ping-marker" + (pg.isEnemy ? "" : " move");
        el.style.left = `${sx}px`;
        el.style.top = `${sy}px`;
        el.textContent = `${pg.label} (${dist}m)`;
        this.worldMarkers.appendChild(el);
      }
    }

    updateSpikeHud(spikeState) {
      const el = document.getElementById("spike-hud");
      if (!el) return;
      if (!spikeState || !spikeState.active) {
        el.classList.add("hidden");
        return;
      }
      el.classList.remove("hidden");
      document.getElementById("spike-score-atk").textContent = `${spikeState.atkWins}`;
      document.getElementById("spike-score-def").textContent = `${spikeState.defWins}`;
      document.getElementById("spike-round-label").textContent = `ROUND ${spikeState.round} (先取3勝)`;
      const st = document.getElementById("spike-status-label");
      if (spikeState.roundResetTimer > 0) {
        st.textContent = spikeState.roundBanner || "NEXT ROUND...";
        st.classList.remove("planted");
      } else if (spikeState.planted) {
        st.textContent = `💣 ${spikeState.fuseTimer.toFixed(1)}s 爆発まで防衛！`;
        st.classList.add("planted");
      } else {
        st.textContent = "SITE A / B で [E]長押し設置";
        st.classList.remove("planted");
      }
    }

    updateZombieHud(mode, zombieState, botManager) {
      const bossEl = document.getElementById("boss-hud");
      const spikeEl = document.getElementById("spike-hud");
      if (mode === "zombie_boss") {
        if (spikeEl) spikeEl.classList.add("hidden");
        const boss = botManager.bots.find((b) => b.isBoss && b.alive);
        if (bossEl) {
          bossEl.classList.toggle("hidden", !boss);
          if (boss) {
            const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
            document.getElementById("boss-hp-fill").style.width = `${pct}%`;
            document.getElementById("boss-hp-text").textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp} HP`;
            const phEl = document.getElementById("boss-hud-phase");
            phEl.textContent = `PHASE ${boss.bossPhase || 1}`;
            phEl.style.background = boss.bossPhase >= 3 ? "#b85cff" : boss.bossPhase === 2 ? "#ff6a1a" : "#ff1e56";
          }
        }
      } else if (mode === "zombie_wave") {
        if (bossEl) bossEl.classList.add("hidden");
        if (spikeEl && zombieState) {
          const aliveZ = botManager.bots.filter((b) => b.isZombie && b.alive).length;
          const pendingZ = (botManager.zombieWaveQueue && botManager.zombieWaveQueue.remaining) || 0;
          const totalRem = aliveZ + pendingZ;
          spikeEl.classList.remove("hidden");
          document.getElementById("spike-score-atk").textContent = `${zombieState.wave}`;
          document.getElementById("spike-score-def").textContent = `${totalRem}`;
          document.getElementById("spike-round-label").textContent = `WAVE ${zombieState.wave} / ${zombieState.maxWaves}`;
          const st = document.getElementById("spike-status-label");
          st.textContent = zombieState.waveDelayTimer > 0
            ? `次ウェーブまで ${zombieState.waveDelayTimer.toFixed(1)}s（補給中）`
            : pendingZ > 0
              ? `ゾンビ残存: ${totalRem} 体（出現中 ${aliveZ} / 増援 ${pendingZ}）`
              : `ゾンビ残存: ${totalRem} 体`;
          st.classList.remove("planted");
        }
      } else {
        if (bossEl) bossEl.classList.add("hidden");
      }
    }

    renderMinimap(player, gameMap, botManager, dt = 0.016) {
      // Throttle minimap redraw to ~20Hz!
      this.minimapTimer -= dt;
      if (this.minimapTimer > 0) return;
      this.minimapTimer = 0.05;

      const ctx = this.minimapCtx;
      const w = this.minimapCanvas.width;
      const h = this.minimapCanvas.height;
      const scale = w / (Config.MAP_HALF * 2.15);
      const toMapX = (wx) => w / 2 + wx * scale;
      const toMapY = (wz) => h / 2 + wz * scale;

      // Rebuild cached static city background only when map changes!
      const bgKey = `${gameMap.mode}_${gameMap.buildingRects.length}_${gameMap.roadRects ? gameMap.roadRects.length : 0}`;
      if (this.minimapBgKey !== bgKey) {
        this.minimapBgKey = bgKey;
        const bctx = this.minimapBgCanvas.getContext("2d");
        bctx.fillStyle = "#101622";
        bctx.fillRect(0, 0, w, h);

        bctx.strokeStyle = "rgba(255,255,255,0.06)";
        bctx.lineWidth = 1;
        for (let g = 0; g < w; g += 31) {
          bctx.beginPath();
          bctx.moveTo(g, 0);
          bctx.lineTo(g, h);
          bctx.stroke();
          bctx.beginPath();
          bctx.moveTo(0, g);
          bctx.lineTo(w, g);
          bctx.stroke();
        }

        if (gameMap.roadRects) {
          bctx.fillStyle = "rgba(52, 62, 78, 0.92)";
          for (const rd of gameMap.roadRects) {
            bctx.fillRect(
              toMapX(rd.x - rd.w / 2),
              toMapY(rd.z - rd.d / 2),
              Math.max(1.5, rd.w * scale),
              Math.max(1.5, rd.d * scale)
            );
          }
        }

        bctx.fillStyle = "rgba(255,255,255,0.12)";
        for (const poi of gameMap.pois) {
          bctx.fillRect(toMapX(poi.x) - 6, toMapY(poi.z) - 5, 12, 10);
        }
        if (gameMap.buildingRects) {
          for (const br of gameMap.buildingRects) {
            const rx = toMapX(br.x - br.w / 2);
            const ry = toMapY(br.z - br.d / 2);
            const rw = Math.max(1.5, br.w * scale);
            const rd = Math.max(1.5, br.d * scale);
            if (br.kind === "house") {
              bctx.fillStyle = "rgba(218, 226, 238, 0.42)";
              bctx.fillRect(rx, ry, rw, rd);
              bctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
              bctx.lineWidth = 0.7;
              bctx.strokeRect(rx, ry, rw, rd);
            } else {
              bctx.fillStyle = "rgba(180, 195, 212, 0.7)";
              bctx.fillRect(rx, ry, rw, rd);
            }
          }
        }
      }

      // Single fast blit of cached static map!
      ctx.drawImage(this.minimapBgCanvas, 0, 0);

      if (gameMap.ring.active) {
        ctx.strokeStyle = "rgba(255,255,255,0.78)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(toMapX(gameMap.ring.nextCx), toMapY(gameMap.ring.nextCz), Math.max(1, gameMap.ring.nextRadius * scale), 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "#ff6a1a";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(toMapX(gameMap.ring.cx), toMapY(gameMap.ring.cz), Math.max(1, gameMap.ring.radius * scale), 0, Math.PI * 2);
        ctx.stroke();

        // Apex white dashed guide line to nearest edge of next safe ring!
        const dx = gameMap.ring.nextCx - player.pos.x;
        const dz = gameMap.ring.nextCz - player.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > gameMap.ring.nextRadius + 2) {
          const edgeX = gameMap.ring.nextCx - (dx / dist) * gameMap.ring.nextRadius;
          const edgeZ = gameMap.ring.nextCz - (dz / dist) * gameMap.ring.nextRadius;
          ctx.save();
          ctx.strokeStyle = "rgba(255,255,255,0.88)";
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(toMapX(player.pos.x), toMapY(player.pos.z));
          ctx.lineTo(toMapX(edgeX), toMapY(edgeZ));
          ctx.stroke();
          ctx.restore();
        }
      }

      // Jump Towers (Red balloon icons) & Respawn Beacons (Green dots)
      for (const jt of gameMap.jumpTowers) {
        ctx.fillStyle = "#ff3b2f";
        ctx.beginPath();
        ctx.arc(toMapX(jt.x), toMapY(jt.z), 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      for (const rb of gameMap.respawnBeacons) {
        if (rb.used) continue;
        ctx.fillStyle = "#3ef068";
        ctx.fillRect(toMapX(rb.x) - 2.5, toMapY(rb.z) - 2.5, 5, 5);
      }

      for (const a of botManager.bots) {
        if (!a.isAlly || !a.alive || !a.deployed) continue;
        ctx.fillStyle = "#38e8ff";
        ctx.beginPath();
        ctx.arc(toMapX(a.pos.x), toMapY(a.pos.z), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Phase 6 Spike Rush sites A/B & planted Spike marker on minimap
      if (gameMap.mode === "spike" && gameMap.spikeSites) {
        for (const st of gameMap.spikeSites) {
          const sx = toMapX(st.x);
          const sy = toMapY(st.z);
          ctx.strokeStyle = st.id === "A" ? "#ff4655" : "#38e8ff";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(5, st.radius * scale), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#fff";
          ctx.font = "bold 9px sans-serif";
          ctx.fillText(st.id, sx - 3, sy + 3);
        }
        if (gameMap.spikeObj) {
          ctx.fillStyle = "#ffd54a";
          ctx.beginPath();
          ctx.arc(toMapX(gameMap.spikeObj.pos.x), toMapY(gameMap.spikeObj.pos.z), 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Zombie Survival & Boss Raid markers on minimap!
      if (gameMap.mode === "zombie_wave" || gameMap.mode === "zombie_boss") {
        for (const b of botManager.bots) {
          if (!b.alive || !b.isZombie) continue;
          const zx = toMapX(b.pos.x);
          const zy = toMapY(b.pos.z);
          if (b.isBoss) {
            ctx.fillStyle = "#ff1e56";
            ctx.beginPath();
            ctx.arc(zx, zy, 5.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ffd54a";
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else {
            ctx.fillStyle = b.zombieVariant === "brute" ? "#ff9d2e" : "#84ff3b";
            ctx.beginPath();
            ctx.arc(zx, zy, b.zombieVariant === "brute" ? 3.8 : 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Shadow enemies on minimap (horror mode / range horror)
      if (gameMap.horrorActive) {
        ctx.fillStyle = "#ff1e38";
        for (const b of botManager.bots) {
          if (!b.alive || !b.isShadow) continue;
          if (b.pos.distanceTo(player.pos) < 52 || player.scanTimer > 0) {
            ctx.beginPath();
            ctx.arc(toMapX(b.pos.x), toMapY(b.pos.z), 3.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (player.scanTimer > 0) {
        ctx.fillStyle = "#ff3b2f";
        for (const b of botManager.bots) {
          if (!b.alive || b.isAlly) continue;
          if (b.pos.distanceTo(player.pos) < 85) {
            ctx.beginPath();
            ctx.arc(toMapX(b.pos.x), toMapY(b.pos.z), 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      const px = toMapX(player.pos.x);
      const py = toMapY(player.pos.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-player.yaw);
      ctx.fillStyle = "#ffd54a";
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    resetChat() {
      if (this.chatIdleTimer) {
        clearTimeout(this.chatIdleTimer);
        this.chatIdleTimer = null;
      }
      if (this.chatMessages) this.chatMessages.innerHTML = "";
      this.setChatOpen(false);
    }

    setChatOpen(open) {
      this.chatOpen = !!open;
      if (!this.chatBox) return;
      if (this.chatIdleTimer) {
        clearTimeout(this.chatIdleTimer);
        this.chatIdleTimer = null;
      }
      this.chatBox.classList.toggle("open", this.chatOpen);
      if (this.chatQuickBar) this.chatQuickBar.classList.toggle("hidden", !this.chatOpen);
      if (this.chatInputRow) this.chatInputRow.classList.toggle("hidden", !this.chatOpen);
      if (this.chatOpenBtn) this.chatOpenBtn.classList.toggle("hidden", this.chatOpen);
      if (this.chatOpen) {
        this.chatBox.classList.remove("idle");
        if (this.chatInput) {
          this.chatInput.value = "";
          this.chatInput.focus();
        }
        if (this.chatMessages) this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
      } else {
        if (this.chatInput) this.chatInput.blur();
        this.chatIdleTimer = setTimeout(() => {
          if (this.chatBox && !this.chatOpen) this.chatBox.classList.add("idle");
        }, 8000);
      }
    }

    addChatMessage(sender, text, kind = "system") {
      if (!this.chatMessages) return;
      const safeKind = (kind === "player" || kind === "ally" || kind === "system") ? kind : "system";
      const row = document.createElement("div");
      row.className = `chat-msg ${safeKind}`;
      const senderEl = document.createElement("span");
      senderEl.className = "chat-sender";
      senderEl.textContent = `${sender}:`;
      const textEl = document.createElement("span");
      textEl.className = "chat-text";
      textEl.textContent = String(text || "");
      row.appendChild(senderEl);
      row.appendChild(textEl);
      this.chatMessages.appendChild(row);
      while (this.chatMessages.childElementCount > 30) {
        this.chatMessages.removeChild(this.chatMessages.firstChild);
      }
      this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
      if (this.chatBox && !this.chatOpen) {
        this.chatBox.classList.remove("idle");
        if (this.chatIdleTimer) clearTimeout(this.chatIdleTimer);
        this.chatIdleTimer = setTimeout(() => {
          if (this.chatBox && !this.chatOpen) this.chatBox.classList.add("idle");
        }, 8000);
      }
    }
  }

  window.Aapex.GameUI = GameUI;
})();
