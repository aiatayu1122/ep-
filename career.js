window.Aapex = window.Aapex || {};

(function () {
  // Persistent Career Stats, Level/XP, Ranked Ladder, Currency Shop,
  // Separate Wins vs Win Streak tracking, 7-Condition Secret Ultimate Weapon,
  // Quests, Owned Weapons, Loadout, Legend, Settings & Full Auto-Save System.
  const STORAGE_KEY = "aapex_career_v1";

  const RANKS = [
    { id: "bronze", name: "BRONZE", jpName: "ブロンズ", minRp: 0, color: "#cd7f32" },
    { id: "silver", name: "SILVER", jpName: "シルバー", minRp: 400, color: "#cbd5e1" },
    { id: "gold", name: "GOLD", jpName: "ゴールド", minRp: 900, color: "#ffd54a" },
    { id: "platinum", name: "PLATINUM", jpName: "プラチナ", minRp: 1500, color: "#38e8ff" },
    { id: "diamond", name: "DIAMOND", jpName: "ダイヤ", minRp: 2300, color: "#60a5fa" },
    { id: "master", name: "MASTER", jpName: "マスター", minRp: 3300, color: "#c084fc" },
    { id: "predator", name: "PREDATOR", jpName: "プレデター", minRp: 4500, color: "#ff2e44" }
  ];

  const QUESTS = [
    { id: "q_kills_5",    title: "ファーストハント",       desc: "敵またはゾンビを合計5体撃破する",     target: 5,    rewardAc: 250,  rewardXp: 150, metric: "kills" },
    { id: "q_kills_30",   title: "バウンティハンター",     desc: "敵またはゾンビを合計30体撃破する",    target: 30,   rewardAc: 600,  rewardXp: 350, metric: "kills" },
    { id: "q_dmg_3000",   title: "ヘビーヒッター",         desc: "累計 3,000 ダメージを与える",         target: 3000, rewardAc: 400,  rewardXp: 250, metric: "damage" },
    { id: "q_win_1",      title: "初チャンピオン",         desc: "1回勝利（1位）を獲得する",            target: 1,    rewardAc: 500,  rewardXp: 300, metric: "wins" },
    { id: "q_streak_3",   title: "3連勝の覇者",            desc: "負けずに3連勝を達成する",             target: 3,    rewardAc: 750,  rewardXp: 450, metric: "bestWinStreak" },
    { id: "q_streak_10",  title: "無敗の伝説",             desc: "負けずに10連勝を達成する",            target: 10,   rewardAc: 1500, rewardXp: 800, metric: "bestWinStreak" },
    { id: "q_zwave_5",    title: "ゾンビ防衛兵",           desc: "ゾンビモード WAVE 5 に到達する",      target: 5,    rewardAc: 400,  rewardXp: 250, metric: "bestZombieWave" },
    { id: "q_zwave_25",   title: "感染地帯の守護者",       desc: "ゾンビモード WAVE 25 に到達する",     target: 25,   rewardAc: 1200, rewardXp: 600, metric: "bestZombieWave" },
    { id: "q_shop_3",     title: "プレミアムコレクター",   desc: "最強ショップ武器を3種購入する",       target: 3,    rewardAc: 650,  rewardXp: 350, metric: "ownedShop" },
    { id: "q_weapons_10", title: "ウェポンマスター",       desc: "10種類以上の武器を使用する",          target: 10,   rewardAc: 500,  rewardXp: 300, metric: "usedWeapons" }
  ];

  const DEFAULT_RULES = {
    botDifficulty: "normal",
    ringSpeed: 1.0,
    shadowCount: 0,
    startShield: 1,
    gravityScale: 1.0
  };

  const DEFAULT_SETTINGS = {
    quality: "lite_uhd",
    sensitivity: 1.0,
    bgmEnabled: true
  };

  const DAILY_BONUS_AMOUNT = 500;
  const SECRET_WEAPON_ID = "aapex_infinity";

  function getShopWeaponIds() {
    const Config = window.Aapex.Config;
    if (!Config || !Config.WEAPONS) return [];
    return Object.values(Config.WEAPONS)
      .filter((w) => w.isMythic && !w.isSecretUltimate)
      .map((w) => w.id);
  }

  function getAllTrackableWeaponIds() {
    const Config = window.Aapex.Config;
    if (!Config || !Config.WEAPONS) return [];
    return Object.values(Config.WEAPONS)
      .filter((w) => !w.isSecretUltimate)
      .map((w) => w.id);
  }

  function makeDefaultData() {
    return {
      xp: 0,
      rp: 0,
      matches: 0,
      wins: 0,              // 通算勝利記録（負けたら減らない）
      winStreak: 0,         // 現在の連勝記録（1位で+1、負けたら0）
      bestWinStreak: 0,     // 最高連勝記録
      kills: 0,
      damage: 0,
      bestKills: 0,
      bestDamage: 0,
      bestZombieWave: 0,
      coins: 1000,
      totalCoinsEarned: 1000,
      ownedWeapons: [],
      usedWeapons: [],
      secretTitleTouched: false,
      secretUnlocked: false,
      claimedQuests: [],
      loadout: ["r301", "peacekeeper"],
      selectedLegend: "phantom",
      settings: { ...DEFAULT_SETTINGS },
      hdDefaultApplied: true,
      liteUhdApplied: true,
      lastDailyClaimDate: "",
      lastSavedAt: 0,
      rules: { ...DEFAULT_RULES }
    };
  }

  let data = makeDefaultData();
  let onSaveCallback = null;

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function isWeaponUnlocked(weaponId) {
    const Config = window.Aapex.Config;
    const w = Config && Config.WEAPONS ? Config.WEAPONS[weaponId] : null;
    if (!w) return false;
    if (w.isSecretUltimate) return !!data.secretUnlocked;
    if (!w.isMythic) return true;
    return Array.isArray(data.ownedWeapons) && data.ownedWeapons.includes(weaponId);
  }

  function getSecretWeaponProgress() {
    const shopIds = getShopWeaponIds();
    const allIds = getAllTrackableWeaponIds();
    const ownedSet = new Set(Array.isArray(data.ownedWeapons) ? data.ownedWeapons : []);
    const usedSet = new Set(Array.isArray(data.usedWeapons) ? data.usedWeapons : []);
    const ownedShopCount = shopIds.filter((id) => ownedSet.has(id)).length;
    const usedCount = allIds.filter((id) => usedSet.has(id)).length;
    const shopTarget = Math.max(1, shopIds.length || 10);
    const allTarget = Math.max(1, allIds.length || 34);

    return [
      { id: "plays_1000",   label: "① 1,000回プレイする",                     current: Math.min(1000, data.matches || 0),      target: 1000,      done: (data.matches || 0) >= 1000 },
      { id: "wins_500",     label: "② 500回勝つ（通算勝利）",                 current: Math.min(500, data.wins || 0),          target: 500,       done: (data.wins || 0) >= 500 },
      { id: "streak_50",    label: "③ 50回連勝する",                          current: Math.min(50, data.bestWinStreak || 0),  target: 50,        done: (data.bestWinStreak || 0) >= 50 },
      { id: "buy_all",      label: "④ 課金銃を全購入する",                    current: ownedShopCount,                         target: shopTarget, done: ownedShopCount >= shopTarget },
      { id: "use_all",      label: "⑤ すべての銃を使う（課金銃も含む）",      current: usedCount,                              target: allTarget,  done: usedCount >= allTarget },
      { id: "zwave_500",    label: "⑥ ゾンビのウェーブ500に到達する",         current: Math.min(500, data.bestZombieWave || 0), target: 500,       done: (data.bestZombieWave || 0) >= 500 },
      { id: "touch_title",  label: "⑦ エーペックスレジェンズの名前の所を触る", current: data.secretTitleTouched ? 1 : 0,        target: 1,          done: !!data.secretTitleTouched }
    ];
  }

  function checkSecretWeaponUnlock() {
    if (data.secretUnlocked) return false;
    const conds = getSecretWeaponProgress();
    if (conds.some((c) => c.done)) {
      data.secretUnlocked = true;
      return true;
    }
    return false;
  }

  function sanitizeLoadedData() {
    const Config = window.Aapex.Config;
    const weaponsMap = (Config && Config.WEAPONS) || null;
    const legendsMap = (Config && Config.LEGENDS) || null;

    if (!Array.isArray(data.ownedWeapons)) data.ownedWeapons = [];
    if (weaponsMap) {
      const seen = new Set();
      data.ownedWeapons = data.ownedWeapons.filter((id) => {
        const w = weaponsMap[id];
        if (!w || !w.isMythic || w.isSecretUltimate || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    }

    if (!Array.isArray(data.usedWeapons)) data.usedWeapons = [];
    if (weaponsMap) {
      const seenU = new Set();
      data.usedWeapons = data.usedWeapons.filter((id) => {
        const w = weaponsMap[id];
        if (!w || w.isSecretUltimate || seenU.has(id)) return false;
        seenU.add(id);
        return true;
      });
    }

    if (!Array.isArray(data.claimedQuests)) data.claimedQuests = [];
    data.wins = Math.max(0, Math.floor(Number(data.wins) || 0));
    data.winStreak = Math.max(0, Math.floor(Number(data.winStreak) || 0));
    data.bestWinStreak = Math.max(data.winStreak, Math.floor(Number(data.bestWinStreak) || 0));
    data.bestZombieWave = Math.max(0, Math.floor(Number(data.bestZombieWave) || 0));
    data.secretTitleTouched = !!data.secretTitleTouched;
    data.secretUnlocked = !!data.secretUnlocked;
    checkSecretWeaponUnlock();

    if (!Array.isArray(data.loadout) || data.loadout.length < 2) {
      data.loadout = ["r301", "peacekeeper"];
    } else {
      const s0 = isWeaponUnlocked(data.loadout[0]) ? data.loadout[0] : "r301";
      const s1 = isWeaponUnlocked(data.loadout[1]) ? data.loadout[1] : "peacekeeper";
      data.loadout = [s0, s1];
    }

    if (!legendsMap || !legendsMap[data.selectedLegend]) {
      data.selectedLegend = "phantom";
    }

    data.coins = Math.max(0, Math.floor(Number(data.coins) || 0));
    data.totalCoinsEarned = Math.max(data.coins, Math.floor(Number(data.totalCoinsEarned) || data.coins));

    const st = data.settings || {};
    data.settings = {
      quality: typeof st.quality === "string" ? st.quality : DEFAULT_SETTINGS.quality,
      sensitivity: Math.max(0.3, Math.min(2.5, Number(st.sensitivity) || DEFAULT_SETTINGS.sensitivity)),
      bgmEnabled: typeof st.bgmEnabled === "boolean" ? st.bgmEnabled : DEFAULT_SETTINGS.bgmEnabled
    };
    if (!data.hdDefaultApplied) {
      data.settings.quality = "high";
      data.hdDefaultApplied = true;
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
    }
    if (!data.liteUhdApplied) {
      data.settings.quality = "lite_uhd";
      data.liteUhdApplied = true;
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
    }

    data.rules = { ...DEFAULT_RULES, ...(data.rules || {}) };
    if (typeof data.lastDailyClaimDate !== "string") data.lastDailyClaimDate = "";
    data.lastSavedAt = Number(data.lastSavedAt) || 0;
  }

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const def = makeDefaultData();
          const hasCoinsField = typeof parsed.coins === "number" && Number.isFinite(parsed.coins);
          const hasHdFlag = parsed.hdDefaultApplied === true;
          const hasLiteUhdFlag = parsed.liteUhdApplied === true;
          data = {
            ...def,
            ...parsed,
            hdDefaultApplied: hasHdFlag,
            liteUhdApplied: hasLiteUhdFlag,
            rules: { ...DEFAULT_RULES, ...(parsed.rules || {}) },
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) }
          };
          if (!hasCoinsField) {
            const migrated = 1000
              + (Math.max(0, Math.floor(parsed.matches || 0)) * 150)
              + (Math.max(0, Math.floor(parsed.wins || 0)) * 300)
              + (Math.max(0, Math.floor(parsed.kills || 0)) * 25);
            data.coins = migrated;
            data.totalCoinsEarned = migrated;
          }
        }
      }
    } catch (_) {}
    sanitizeLoadedData();
    return data;
  }

  function save(silent = false, reason = "") {
    data.lastSavedAt = Date.now();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
    if (!silent && typeof onSaveCallback === "function") {
      try {
        onSaveCallback(reason, data.lastSavedAt);
      } catch (_) {}
    }
  }

  function setOnSave(fn) {
    onSaveCallback = typeof fn === "function" ? fn : null;
  }

  function getData() { return data; }
  function getCoins() { return data.coins; }

  function addCoins(amount, reason = "") {
    const val = Math.floor(Number(amount) || 0);
    if (val === 0) return data.coins;
    data.coins = Math.max(0, data.coins + val);
    if (val > 0) data.totalCoinsEarned += val;
    save(false, reason || (val > 0 ? `+${val} AC 獲得` : `${val} AC`));
    return data.coins;
  }

  function getOwnedWeapons() {
    return [...(data.ownedWeapons || [])];
  }

  function recordWeaponUsed(weaponId) {
    const Config = window.Aapex.Config;
    const w = Config && Config.WEAPONS ? Config.WEAPONS[weaponId] : null;
    if (!w || w.isSecretUltimate) return false;
    if (!Array.isArray(data.usedWeapons)) data.usedWeapons = [];
    if (data.usedWeapons.includes(weaponId)) return false;
    data.usedWeapons.push(weaponId);
    const unlockedNow = checkSecretWeaponUnlock();
    save(false, unlockedNow ? "👑 インフィニティ Ω 解放！" : "");
    return unlockedNow;
  }

  function recordZombieWave(waveNum) {
    const w = Math.max(0, Math.floor(Number(waveNum) || 0));
    if (w <= (data.bestZombieWave || 0)) return false;
    data.bestZombieWave = w;
    const unlockedNow = checkSecretWeaponUnlock();
    save(false, unlockedNow ? "👑 インフィニティ Ω 解放！" : `ゾンビ最高記録 WAVE ${w}`);
    return unlockedNow;
  }

  function unlockByTitleTouch() {
    const alreadyUnlocked = !!data.secretUnlocked;
    data.secretTitleTouched = true;
    const unlockedNow = checkSecretWeaponUnlock();
    save(false, unlockedNow ? "👑 秘密解放！インフィニティ Ω 獲得！" : "");
    return { unlockedNow, alreadyUnlocked };
  }

  function buyWeapon(weaponId) {
    const Config = window.Aapex.Config;
    const w = Config && Config.WEAPONS ? Config.WEAPONS[weaponId] : null;
    if (!w) return { ok: false, reason: "武器が見つかりません", coins: data.coins, weapon: null, secretJustUnlocked: false };
    if (w.isSecretUltimate) return { ok: false, reason: "解放条件を達成して入手してください", coins: data.coins, weapon: w, secretJustUnlocked: false };
    if (!w.isMythic) return { ok: false, reason: "この武器は最初から解放済みです", coins: data.coins, weapon: w, secretJustUnlocked: false };
    if (isWeaponUnlocked(weaponId)) return { ok: false, reason: "すでに所持しています", coins: data.coins, weapon: w, secretJustUnlocked: false };
    const price = Math.max(0, Math.floor(w.price || 0));
    if (data.coins < price) {
      return { ok: false, reason: `ACが不足しています（あと ${price - data.coins} AC）`, coins: data.coins, weapon: w, secretJustUnlocked: false };
    }
    data.coins -= price;
    data.ownedWeapons.push(weaponId);
    const secretJustUnlocked = checkSecretWeaponUnlock();
    save(false, secretJustUnlocked ? "👑 インフィニティ Ω 解放！" : `${w.shortName} 購入・解放`);
    return { ok: true, reason: `${w.name} を解放しました！`, coins: data.coins, weapon: w, secretJustUnlocked };
  }

  function getMetricValue(metric) {
    if (metric === "ownedShop") {
      const shopIds = getShopWeaponIds();
      return shopIds.filter((id) => (data.ownedWeapons || []).includes(id)).length;
    }
    if (metric === "usedWeapons") {
      return (data.usedWeapons || []).length;
    }
    return Math.max(0, Number(data[metric]) || 0);
  }

  function getQuestStates() {
    const claimed = new Set(Array.isArray(data.claimedQuests) ? data.claimedQuests : []);
    return QUESTS.map((q) => {
      const current = getMetricValue(q.metric);
      const isClaimed = claimed.has(q.id);
      const isDone = current >= q.target;
      return {
        ...q,
        current: Math.min(q.target, current),
        rawCurrent: current,
        done: isDone,
        claimed: isClaimed,
        claimable: isDone && !isClaimed,
        pct: Math.max(0, Math.min(100, Math.round((Math.min(q.target, current) / q.target) * 100)))
      };
    });
  }

  function getClaimableQuestCount() {
    return getQuestStates().filter((q) => q.claimable).length;
  }

  function claimQuest(questId) {
    const states = getQuestStates();
    const q = states.find((x) => x.id === questId);
    if (!q || !q.claimable) return { ok: false, reason: "まだ達成していないか受取済みです" };
    if (!Array.isArray(data.claimedQuests)) data.claimedQuests = [];
    data.claimedQuests.push(questId);
    data.coins += q.rewardAc;
    data.totalCoinsEarned += q.rewardAc;
    data.xp += q.rewardXp;
    save(false, `クエスト報酬 +${q.rewardAc} AC`);
    return { ok: true, quest: q, coins: data.coins, xp: data.xp };
  }

  function getLoadout() {
    const s0 = isWeaponUnlocked(data.loadout && data.loadout[0]) ? data.loadout[0] : "r301";
    const s1 = isWeaponUnlocked(data.loadout && data.loadout[1]) ? data.loadout[1] : "peacekeeper";
    return [s0, s1];
  }

  function setLoadout(slot0, slot1) {
    const s0 = isWeaponUnlocked(slot0) ? slot0 : getLoadout()[0];
    const s1 = isWeaponUnlocked(slot1) ? slot1 : getLoadout()[1];
    data.loadout = [s0, s1];
    save(false, "武器ロードアウトを保存");
    return getLoadout();
  }

  function getSelectedLegend() {
    const Config = window.Aapex.Config;
    if (Config && Config.LEGENDS && Config.LEGENDS[data.selectedLegend]) {
      return data.selectedLegend;
    }
    return "phantom";
  }

  function setSelectedLegend(legendId) {
    const Config = window.Aapex.Config;
    if (Config && Config.LEGENDS && !Config.LEGENDS[legendId]) {
      return getSelectedLegend();
    }
    data.selectedLegend = legendId;
    save(false, "選択レジェンドを保存");
    return data.selectedLegend;
  }

  function getSettings() { return { ...DEFAULT_SETTINGS, ...(data.settings || {}) }; }
  function setSettings(patch) {
    data.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}), ...(patch || {}) };
    save(false, "設定を保存");
    return getSettings();
  }

  function canClaimDailyBonus() { return data.lastDailyClaimDate !== getTodayKey(); }
  function claimDailyBonus() {
    if (!canClaimDailyBonus()) return { ok: false, amount: 0, coins: data.coins };
    data.lastDailyClaimDate = getTodayKey();
    data.coins += DAILY_BONUS_AMOUNT;
    data.totalCoinsEarned += DAILY_BONUS_AMOUNT;
    save(false, `デイリー +${DAILY_BONUS_AMOUNT} AC 獲得`);
    return { ok: true, amount: DAILY_BONUS_AMOUNT, coins: data.coins };
  }

  function getLastSavedAt() { return data.lastSavedAt || 0; }
  function getRules() { return { ...DEFAULT_RULES, ...(data.rules || {}) }; }
  function setRules(patch) {
    data.rules = { ...DEFAULT_RULES, ...(data.rules || {}), ...(patch || {}) };
    save(false, "カスタムルールを保存");
    return getRules();
  }
  function resetRules() {
    data.rules = { ...DEFAULT_RULES };
    save(false, "標準ルールにリセット");
    return getRules();
  }

  function resetCareer() {
    const keepRules = getRules();
    const keepCoins = data.coins;
    const keepTotalCoins = data.totalCoinsEarned;
    const keepOwned = [...(data.ownedWeapons || [])];
    const keepUsed = [...(data.usedWeapons || [])];
    const keepSecretTouched = !!data.secretTitleTouched;
    const keepSecretUnlocked = !!data.secretUnlocked;
    const keepClaimedQuests = [...(data.claimedQuests || [])];
    const keepBestWave = data.bestZombieWave || 0;
    const keepBestStreak = data.bestWinStreak || 0;
    const keepLoadout = getLoadout();
    const keepLegend = getSelectedLegend();
    const keepSettings = getSettings();
    const keepDaily = data.lastDailyClaimDate || "";
    data = makeDefaultData();
    data.rules = keepRules;
    data.coins = keepCoins;
    data.totalCoinsEarned = keepTotalCoins;
    data.ownedWeapons = keepOwned;
    data.usedWeapons = keepUsed;
    data.secretTitleTouched = keepSecretTouched;
    data.secretUnlocked = keepSecretUnlocked;
    data.claimedQuests = keepClaimedQuests;
    data.bestZombieWave = keepBestWave;
    data.bestWinStreak = keepBestStreak;
    data.loadout = keepLoadout;
    data.selectedLegend = keepLegend;
    data.settings = keepSettings;
    data.lastDailyClaimDate = keepDaily;
    save(false, "戦績のみリセット");
    return data;
  }

  function getLevelInfo(xp = data.xp) {
    let rem = Math.max(0, Math.floor(xp || 0));
    let level = 1;
    let need = 300;
    while (rem >= need) {
      rem -= need;
      level++;
      need = 300 + (level - 1) * 120;
    }
    return {
      level,
      currentXp: rem,
      nextLevelXp: need,
      pct: Math.max(0, Math.min(100, Math.round((rem / need) * 100)))
    };
  }

  function getRankInfo(rp = data.rp) {
    const val = Math.max(0, Math.floor(rp || 0));
    let idx = 0;
    for (let i = 0; i < RANKS.length; i++) {
      if (val >= RANKS[i].minRp) idx = i;
    }
    const cur = RANKS[idx];
    const next = RANKS[idx + 1] || null;
    const span = next ? next.minRp - cur.minRp : 1;
    const prog = next ? Math.max(0, Math.min(100, Math.round(((val - cur.minRp) / span) * 100))) : 100;
    return {
      id: cur.id,
      name: cur.name,
      jpName: cur.jpName,
      color: cur.color,
      rp: val,
      nextRp: next ? next.minRp : null,
      pct: prog
    };
  }

  function recordMatchResult({ isChampion, rank, totalSquads = 8, kills = 0, damage = 0, survivalSec = 0 }) {
    const oldLevel = getLevelInfo(data.xp);
    const oldRank = getRankInfo(data.rp);
    const prevWinStreak = data.winStreak || 0;

    const safeKills = Math.max(0, Math.floor(kills || 0));
    const safeDmg = Math.max(0, Math.round(damage || 0));
    const safeSurv = Math.max(0, Math.floor(survivalSec || 0));

    const placementXp = isChampion ? 380 : Math.max(60, (totalSquads - Math.max(1, rank) + 1) * 38);
    const xpGained = Math.round(placementXp + safeKills * 95 + safeDmg * 0.16 + Math.min(240, safeSurv * 0.9));

    const placementRp = isChampion ? 185 : rank === 2 ? 110 : rank === 3 ? 65 : rank <= 5 ? 25 : -20;
    const entryCost = Math.min(45, Math.floor(data.rp / 180) * 5);
    const rawRp = placementRp + safeKills * 35 + Math.min(60, Math.floor(safeDmg / 150) * 10) - entryCost;
    const rpDelta = Math.max(-45, Math.round(rawRp));

    data.matches++;
    // Separate Win Count vs Win Streak tracking!
    if (isChampion) {
      data.wins++;
      data.winStreak = prevWinStreak + 1;
      data.bestWinStreak = Math.max(data.bestWinStreak || 0, data.winStreak);
    } else {
      data.winStreak = 0;
    }

    data.kills += safeKills;
    data.damage += safeDmg;
    data.bestKills = Math.max(data.bestKills, safeKills);
    data.bestDamage = Math.max(data.bestDamage, safeDmg);
    data.xp = Math.max(0, data.xp + xpGained);
    data.rp = Math.max(0, data.rp + rpDelta);

    const newLevel = getLevelInfo(data.xp);
    const newRank = getRankInfo(data.rp);
    const leveledUp = newLevel.level > oldLevel.level;
    const rankedUp = newRank.id !== oldRank.id && newRank.rp > oldRank.rp;

    const placementCoins = isChampion ? 450 : rank === 2 ? 240 : rank === 3 ? 180 : 100;
    const coinsGained = Math.round(
      placementCoins +
      safeKills * 45 +
      Math.floor(safeDmg / 20) +
      (leveledUp ? 250 : 0) +
      (rankedUp ? 400 : 0)
    );
    data.coins += coinsGained;
    data.totalCoinsEarned += coinsGained;
    const secretJustUnlocked = checkSecretWeaponUnlock();
    save(false, secretJustUnlocked ? "👑 インフィニティ Ω 解放！" : `試合結果・報酬 +${coinsGained} AC 保存`);

    return {
      xpGained,
      rpDelta,
      coinsGained,
      coins: data.coins,
      wins: data.wins,
      winStreak: data.winStreak,
      bestWinStreak: data.bestWinStreak,
      prevWinStreak,
      secretJustUnlocked,
      leveledUp,
      rankedUp,
      oldLevel,
      newLevel,
      oldRank,
      newRank,
      data
    };
  }

  load();

  window.addEventListener("beforeunload", () => save(true));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save(true);
  });

  window.Aapex.Career = {
    RANKS,
    QUESTS,
    DEFAULT_RULES,
    DEFAULT_SETTINGS,
    DAILY_BONUS_AMOUNT,
    SECRET_WEAPON_ID,
    load,
    save,
    setOnSave,
    getData,
    getCoins,
    addCoins,
    isWeaponUnlocked,
    getOwnedWeapons,
    recordWeaponUsed,
    recordZombieWave,
    unlockByTitleTouch,
    getSecretWeaponProgress,
    checkSecretWeaponUnlock,
    getQuestStates,
    getClaimableQuestCount,
    claimQuest,
    buyWeapon,
    getLoadout,
    setLoadout,
    getSelectedLegend,
    setSelectedLegend,
    getSettings,
    setSettings,
    canClaimDailyBonus,
    claimDailyBonus,
    getLastSavedAt,
    getRules,
    setRules,
    resetRules,
    resetCareer,
    getLevelInfo,
    getRankInfo,
    recordMatchResult
  };
})();
