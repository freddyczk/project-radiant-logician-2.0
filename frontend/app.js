/**
 * Tama-Neko 2: Kounkaie — Frontend Controller (v2.2)
 *
 * Connects to the backend API for:
 * - Sanctuary health, 3,600-combo realistic lucky pet catalog & GMT+8 Day/Night affinity
 * - Supabase Auth (Sign-Up with Terms & Privacy consent, Login,
 *   Forgot Password via resetPasswordForEmail, PASSWORD_RECOVERY modal)
 * - Lucky Coins economy (`GET /profile`, `POST /profile/checkin`, `DELETE /profile/account`)
 * - Server-validated Care Cooldowns & 80-bond Level-Up Golden Fortune Insights
 * - Live GMT+8 Clock, Fortune Day/Night Theme + Preview Toggle, and Soothing YouTube BGM
 */

(function initLuckyTailsApp() {
  "use strict";

  const API_BASE =
  window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
    ? "http://127.0.0.1:8001"
    : "https://tama-neko-2.onrender.com";
  const TOKEN_KEY = "tn2_token";
  const BGM_VIDEO_ID = "Q6k9KFbv6jM";
  const BGM_DEFAULT_VOLUME = 12;
  const CONSENT_VERSION = "v2.2-global";
  const FACT_CATEGORIES = ["Hobby", "Job", "Family", "Habit", "Goal", "Personal"];

  const state = {
    authMode: "login", // "login" | "signup"
    activeDashboard: "sanctuary", // "sanctuary" | "world" | "profile"
    selectedWorldCountry: "titiwangsa_range",
    worldPlazasMeta: new Map(),
    regionAvailability: new Map(),
    adoptionEligibility: null,
    activePlazaId: null,
    plazaChannel: null,
    plazaVisitors: [],
    plazaMessages: [],
    activeBoardType: "wishing", // "wishing" | "fortune"
    boardPosts: [],
    boardDailyRemaining: 3,
    inspectingVisitorUserId: null,
    inspectingVisitorPetId: null,
    inspectingVisitorDisplayName: "",
    blessingPostId: null,
    reportingPostId: null,
    gifts: {
      incoming: [],
      outgoing: [],
      pendingIncomingCount: 0,
      pendingOutgoingCount: 0,
      activeTab: "incoming",
      sendingPet: null,
      giftMode: "free", // "free" | "coins"
      selectedRecipientId: "",
      selectedRecipientName: "",
    },
    guestCarouselIndex: 0,
    guestCarouselTimer: null,
    levelupSnapshot: null,
    supabaseClient: null,
    recoveryAccessToken: null,
    profile: null,
    checkedInToday: false,
    nextCheckinReward: 8,
    avatarDraft: {
      gender: "female",
      skinTone: "warm_peach",
      hairstyle: "airy_long",
      hairColor: "cocoa_black",
      attire: "academy_cardigan",
      attireColor: "blossom_pink",
      eyewear: "none",
      headgear: "none",
    },
    avatarMemoryByGender: {
      female: null,
      male: null,
    },
    pets: [],
    allOwnedCombos: new Map(),
    collectedCount: 0,
    activePetId: null,
    activePet: null,
    cooldownsSyncedAtMs: 0,
    messages: [],
    luckyInsightMessageIds: new Set(),
    facts: [],
    logs: [],
    factCategory: "",
    factSearch: "",
    editingFactId: null,
    activeTab: "facts",
    notebookOpen: true,
    clearChatArmed: false,
    clearChatTimer: null,
    isSendingChat: false,
    realGmt8Period: "day",
    themePreview: null, // null (auto GMT+8) | "day" | "night"
    bgm: {
      player: null,
      ready: false,
      userInteracted: false,
      muted: false,
      playing: false,
      volume: BGM_DEFAULT_VOLUME,
    },
    studio: {
      mode: "adopt",
      editingPetId: null,
      species: "cat",
      trait_primary: "ivory_cream",
      trait_secondary: "solid",
      trait_tertiary: "gold_bell",
      collar_color: "crimson_red",
      gender: "female",
      primary_trait: "Prosperous",
      coin_offering: 33,
    },
  };

  const el = {};

  function cacheDomElements() {
    const ids = [
      // Top Bar & 3-Dashboard Navigation
      "header-active-pill",
      "header-active-name",
      "header-active-gender",
      "header-active-combo",
      "btn-preview-day-night",
      "preview-daynight-icon",
      "preview-daynight-text",
      "api-status-badge",
      "api-status-dot",
      "api-status-text",
      "header-auth-actions",
      "btn-header-region",
      "header-region-text",
      "header-coins-pill",
      "header-coins-count",
      "btn-daily-checkin",
      "btn-open-gifts",
      "gifts-unread-badge",
      "btn-open-adopt",
      "btn-export-sanctuary",
      "btn-open-account-modal",
      "btn-logout",
      "main-nav-bar",
      "nav-btn-sanctuary",
      "nav-btn-world",
      "nav-btn-profile",
      "nav-avatar-thumb",
      "dashboard-sanctuary",
      "dashboard-world",
      "dashboard-profile",
      // Auth, Guest Preview Carousel & Terms Consent
      "auth-view",
      "auth-card",
      "guest-preview-card",
      "guest-carousel-counter",
      "btn-guest-prev",
      "btn-guest-next",
      "guest-carousel-svg",
      "guest-carousel-name",
      "guest-carousel-region",
      "guest-carousel-period",
      "guest-carousel-meaning",
      "guest-carousel-dots",
      "btn-guest-cta-signup",
      "auth-tab-login",
      "auth-tab-signup",
      "auth-form",
      "auth-email",
      "auth-password",
      "btn-forgot-password",
      "btn-toggle-password",
      "signup-home-region-wrap",
      "auth-home-region-hint",
      "auth-home-region",
      "signup-consent-wrap",
      "auth-consent-checkbox",
      "btn-open-legal-modal",
      "btn-footer-legal-modal",
      "auth-feedback",
      "btn-auth-submit",
      // Main App & Companions Strip
      "app-view",
      "collection-progress-badge",
      "adoption-gate-pill",
      "header-streak-badge",
      "sanctuary-search",
      "sanctuary-species-filter",
      "sanctuary-sort",
      "sanctuary-error",
      "sanctuary-cards",
      "sanctuary-empty",
      "sanctuary-empty-text",
      "btn-empty-adopt",
      // Active Companion Habitat, Aging, Gender, Love Meter & 8 Traits
      "no-pet-stage",
      "btn-stage-adopt",
      "active-pet-content",
      "pet-main-badge",
      "pet-species-tier-badge",
      "pet-age-badge",
      "pet-combo-badge",
      "pet-native-region-badge",
      "pet-code-badge",
      "pet-insight-odds",
      "pet-mood-badge",
      "pet-daynight-badge",
      "pet-low-bond-note",
      "pet-joy-burst",
      "pet-gender-badge",
      "btn-toggle-favorite",
      "pet-svg-stage",
      "pet-appearance-summary",
      "pet-pending-gift-badge",
      "rename-form",
      "pet-rename-input",
      "btn-rename-pet",
      "pet-affinity-text",
      "pet-affinity-track",
      "pet-affinity-bar",
      "pet-fortune-level",
      "pet-level-xp-text",
      "pet-meta-counts",
      "pet-love-xp-badge",
      "pet-love-text",
      "pet-love-hearts-row",
      "btn-care-feed",
      "care-feed-sub",
      "btn-care-pet",
      "care-pet-sub",
      "btn-care-play",
      "care-play-sub",
      "btn-care-bless",
      "care-focus-sub",
      "btn-set-main-pet",
      "btn-customize-pet",
      "btn-gift-pet",
      "btn-release-pet",
      "pet-panel-error",
      "pet-traits-panel",
      "pet-primary-trait-badge",
      "pet-traits-grid",
      // Talk to Your Lucky Pet
      "chat-pet-name",
      "chat-pet-gender",
      "btn-clear-chat",
      "chat-error",
      "chat-messages",
      "chat-typing-indicator",
      "chat-typing-text",
      "chat-form",
      "chat-input",
      "btn-chat-send",
      // Collapsible Notebook
      "tab-btn-facts",
      "facts-count-badge",
      "tab-btn-logs",
      "logs-count-badge",
      "btn-toggle-notebook",
      "notebook-content",
      "tab-panel-facts",
      "fact-category-pills",
      "fact-search-input",
      "add-fact-form",
      "fact-category-select",
      "fact-detail-input",
      "btn-add-fact",
      "facts-error",
      "facts-list",
      "tab-panel-logs",
      "btn-refresh-logs",
      "logs-error",
      "logs-list",
      // Fortune World Dashboard (13-Country Map + Live Plaza Room + Dual Boards)
      "world-map-view",
      "world-current-location-pill",
      "world-current-location-text",
      "world-net-status-banner",
      "world-net-status-text",
      "btn-world-goto-profile",
      "world-map-svg-layer",
      "world-map-pins",
      "world-selected-region",
      "world-region-status-badge",
      "world-region-home-badge",
      "world-region-name",
      "world-region-hub",
      "world-region-ambience",
      "world-region-pool",
      "world-region-stats",
      "world-travel-fare-box",
      "world-travel-fare-text",
      "btn-travel-region",
      "btn-enter-plaza",
      "world-plaza-quick-list",
      "world-plaza-view",
      "btn-exit-plaza",
      "plaza-room-title",
      "plaza-room-ambience",
      "plaza-online-count",
      "plaza-realtime-badge",
      "plaza-visitors-grid",
      "plaza-chat-error",
      "plaza-chat-messages",
      "plaza-chat-form",
      "plaza-chat-input",
      "btn-plaza-chat-send",
      "btn-board-tab-wishing",
      "btn-board-tab-fortune",
      "board-daily-quota",
      "board-safety-note",
      "board-post-form",
      "board-category-select",
      "board-char-count",
      "board-content-input",
      "board-error",
      "btn-board-submit",
      "board-posts-list",
      // Phase 4 Modals (Visitor Card, Wishing Blessing, Post Report)
      "visitor-modal",
      "btn-close-visitor",
      "visitor-avatar-svg",
      "visitor-display-name",
      "visitor-pet-svg",
      "visitor-pet-name",
      "visitor-pet-gender",
      "visitor-pet-meta",
      "visitor-networking-box",
      "visitor-match-result",
      "visitor-error",
      "btn-pet-friend-match",
      "btn-visitor-gift-companion",
      "btn-ok-visitor",
      "bless-post-modal",
      "btn-close-bless",
      "bless-wish-quote",
      "bless-quick-chips",
      "bless-form",
      "bless-message-input",
      "bless-error",
      "btn-cancel-bless",
      "btn-submit-bless",
      "report-post-modal",
      "btn-close-report",
      "report-form",
      "report-reason-select",
      "report-error",
      "btn-cancel-report",
      "btn-submit-report",
      // My Profile Dashboard (My Avatar + Player Card + Privacy)
      "profile-coins-summary",
      "profile-avatar-preview",
      "profile-display-name",
      "avatar-gender-options",
      "avatar-skin-options",
      "avatar-hair-options",
      "avatar-hair-color-options",
      "avatar-attire-options",
      "avatar-attire-color-options",
      "avatar-eyewear-options",
      "avatar-headgear-options",
      "profile-avatar-feedback",
      "btn-save-avatar",
      "net-show-toggle",
      "networking-form",
      "net-job-role",
      "net-industry",
      "net-area-city",
      "net-goal",
      "net-bio",
      "net-bio-count",
      "net-preview-card",
      "net-preview-avatar",
      "net-preview-name",
      "net-preview-goal",
      "net-preview-meta",
      "net-preview-bio",
      "profile-net-feedback",
      "btn-save-networking",
      "profile-origin-card",
      "btn-profile-open-world",
      "profile-home-region-text",
      "profile-current-region-text",
      "profile-set-home-wrap",
      "profile-home-region-select",
      "btn-set-home-region",
      "profile-origin-feedback",
      "profile-consent-meta",
      "btn-profile-view-legal",
      "btn-profile-export",
      "btn-profile-open-delete",
      // Wishing Bowl Adoption & Studio Modal
      "studio-modal",
      "studio-mode-badge",
      "studio-modal-title",
      "studio-modal-subtitle",
      "btn-close-studio",
      "studio-location-banner",
      "studio-location-title",
      "studio-location-pool",
      "btn-studio-open-world",
      "studio-eligibility-banner",
      "studio-svg-preview",
      "studio-combo-id",
      "studio-appearance-code",
      "studio-summary-text",
      "studio-owned-warning",
      "btn-studio-random",
      "studio-jump-id",
      "btn-studio-jump",
      "studio-species-grid",
      "studio-lore-card",
      "studio-lore-title",
      "studio-lore-period",
      "studio-lore-origin",
      "studio-lore-story",
      "studio-lore-modern",
      "studio-primary-options",
      "studio-secondary-options",
      "studio-tertiary-options",
      "studio-collar-options",
      "studio-gender-options",
      "studio-trait-options",
      "studio-suggested-names",
      "studio-pet-name",
      "studio-active-wrap",
      "studio-set-active",
      "wishing-bowl-offering-section",
      "studio-coins-balance",
      "wishing-offering-chips",
      "studio-coin-slider",
      "studio-coin-offering",
      "studio-wish-resonance",
      "studio-error",
      "btn-cancel-studio",
      "btn-submit-studio",
      // Wishing Bowl Reveal Modal
      "wish-reveal-modal",
      "wish-reveal-title",
      "btn-close-wish-reveal",
      "wish-reveal-svg",
      "wish-reveal-name",
      "wish-reveal-gender",
      "wish-reveal-tally",
      "wish-reveal-coins",
      "wish-reveal-list",
      "btn-ok-wish-reveal",
      // Full-Screen Golden Level-Up Overlay
      "levelup-modal",
      "levelup-modal-title",
      "btn-close-levelup",
      "levelup-pet-preview",
      "levelup-gender-badge",
      "levelup-level-badge",
      "levelup-species-badge",
      "levelup-age-badge",
      "levelup-insight-text",
      "btn-save-fortune-card",
      "btn-ok-levelup",
      // Entrust to Sanctuary Confirmation Modal
      "confirm-release-modal",
      "release-modal-title",
      "btn-close-release",
      "release-pet-preview",
      "release-pet-message",
      "release-gratis-banner",
      "release-error",
      "btn-cancel-release",
      "btn-confirm-release",
      // Gift Companion & Gifts Inbox Modals
      "gift-send-modal",
      "btn-close-gift-send",
      "gift-send-form",
      "gift-send-pet-preview",
      "gift-send-pet-label",
      "gift-send-pet-serial",
      "gift-recipient-input",
      "gift-recipient-results",
      "gift-selected-recipient-pill",
      "gift-mode-free",
      "gift-mode-coins",
      "gift-coin-wrap",
      "gift-coin-input",
      "gift-note-input",
      "gift-send-error",
      "btn-cancel-gift-send",
      "btn-submit-gift-send",
      "gifts-inbox-modal",
      "btn-close-gifts-inbox",
      "btn-gifts-tab-incoming",
      "gifts-tab-in-count",
      "btn-gifts-tab-outgoing",
      "gifts-tab-out-count",
      "gifts-eligibility-note",
      "gifts-inbox-error",
      "gifts-inbox-list",
      "btn-ok-gifts-inbox",
      // Recovery Modal
      "recovery-modal",
      "btn-close-recovery",
      "recovery-form",
      "recovery-new-password",
      "recovery-confirm-password",
      "recovery-feedback",
      "btn-cancel-recovery",
      "btn-submit-recovery",
      // Privacy & Account Deletion Modal
      "account-modal",
      "btn-close-account",
      "account-consent-status",
      "btn-account-view-legal",
      "delete-account-confirm-input",
      "account-delete-error",
      "btn-confirm-delete-account",
      // Terms & Privacy Modal
      "legal-modal",
      "btn-close-legal",
      "btn-ok-legal",
      // Floating Clock & BGM Controls + Toasts
      "gmt8-clock-widget",
      "gmt8-clock-period",
      "gmt8-clock-time",
      "gmt8-clock-date",
      "bgm-widget",
      "btn-bgm-toggle",
      "bgm-volume-slider",
      "bgm-volume-label",
      "toast-stack",
    ];

    ids.forEach((id) => {
      el[id] = document.getElementById(id);
    });
  }

  // ==========================================================================
  // Utility Helpers
  // ==========================================================================
  function showToast(message, type = "info", durationMs = 4000) {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    el["toast-stack"].appendChild(toast);

    window.setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      window.setTimeout(() => toast.remove(), 260);
    }, durationMs);
  }

  function showInlineAlert(targetEl, message, variant = "error") {
    if (!targetEl) return;
    targetEl.className = `inline-alert alert-${variant}`;
    targetEl.textContent = message;
    targetEl.classList.remove("hidden");
  }

  function hideInlineAlert(targetEl) {
    if (!targetEl) return;
    targetEl.textContent = "";
    targetEl.classList.add("hidden");
  }

  function debounce(fn, delayMs) {
    let timer = null;
    return function debounced(...args) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fn.apply(this, args), delayMs);
    };
  }

  function formatTimestamp(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatShortCountdown(seconds) {
    const s = Math.max(0, Math.ceil(Number(seconds || 0)));
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${m}m ${String(rem).padStart(2, "0")}s`;
    }
    return `${s}s`;
  }

  function getPetLevel(pet) {
    return Number((pet && (pet.level ?? pet.fortune_level)) || 1);
  }

  function getMoodLabel(affinity) {
    const val = Number(affinity || 0);
    if (val >= 90) return "Mood: Radiant ★";
    if (val >= 70) return "Mood: Overjoyed ♥";
    if (val >= 45) return "Mood: Cheerful ♪";
    if (val >= 35) return "Mood: Calm ☁";
    return "Mood: Needs Care ☾";
  }

  function triggerPetJoyPop(symbols = ["♥", "★", "✨", "♪"]) {
    const stage = el["pet-svg-stage"];
    const burst = el["pet-joy-burst"];
    if (!stage || !burst) return;

    stage.classList.remove("pet-joy-bounce");
    void stage.offsetWidth;
    stage.classList.add("pet-joy-bounce");

    const colors = ["#F6A8A6", "#F59E0B", "#10B981", "#5CB3B8", "#D97706"];
    for (let i = 0; i < 6; i += 1) {
      const particle = document.createElement("span");
      particle.className = "joy-particle";
      particle.textContent = symbols[i % symbols.length];
      particle.style.left = `${30 + Math.round(Math.random() * 40)}%`;
      particle.style.top = `${28 + Math.round(Math.random() * 26)}%`;
      particle.style.color = colors[i % colors.length];
      particle.style.setProperty("--dx", `${Math.round((Math.random() - 0.5) * 90)}px`);
      particle.style.animationDelay = `${i * 45}ms`;
      burst.appendChild(particle);

      window.setTimeout(() => particle.remove(), 1050);
    }
  }

  function extractErrorMessage(payload, fallback) {
    if (!payload) return fallback;
    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return payload.detail.trim();
    }
    if (Array.isArray(payload.detail) && payload.detail.length > 0) {
      return payload.detail
        .map((item) => {
          const loc = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : "";
          const msg = item.msg || "Invalid value";
          return loc ? `${loc}: ${msg}` : msg;
        })
        .join("; ");
    }
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message.trim();
    }
    return fallback;
  }

  // ==========================================================================
  // Live GMT+8 Clock + Automatic Fortune Day/Night + Sun/Moon Preview Toggle
  // ==========================================================================
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function getGmt8ClockParts() {
    const gmt8 = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const hours24 = gmt8.getUTCHours();
    const mins = gmt8.getUTCMinutes();
    const secs = gmt8.getUTCSeconds();
    const minsOfDay = hours24 * 60 + mins;
    // Day: 06:30 (390) to 18:59 (1139); Night: 19:00 to 06:29
    const period = minsOfDay >= 390 && minsOfDay < 1140 ? "day" : "night";

    const ampm = hours24 >= 12 ? "PM" : "AM";
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    const timeStr = `${String(hours12).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} ${ampm} GMT+8`;
    const dateStr = `${WEEKDAYS[gmt8.getUTCDay()]}, ${gmt8.getUTCDate()} ${MONTHS[gmt8.getUTCMonth()]} ${gmt8.getUTCFullYear()}`;

    return { period, timeStr, dateStr };
  }

  function applyDayNightTheme() {
    const effective = state.themePreview || state.realGmt8Period;
    const isNight = effective === "night";
    document.body.classList.toggle("theme-night", isNight);

    // Update top-bar Preview Day/Night button
    const isPreviewing = state.themePreview !== null;
    el["btn-preview-day-night"].classList.toggle("preview-active", isPreviewing);
    if (isPreviewing) {
      el["preview-daynight-icon"].textContent = isNight ? "🌙" : "☀";
      el["preview-daynight-text"].textContent = isNight ? "Night Preview · Reset" : "Day Preview · Reset";
    } else {
      el["preview-daynight-icon"].textContent = isNight ? "☀" : "🌙";
      el["preview-daynight-text"].textContent = isNight ? "Preview Day" : "Preview Night";
    }

    // Update bottom-left clock period pill
    const pill = el["gmt8-clock-period"];
    pill.classList.toggle("is-night", state.realGmt8Period === "night");
    pill.textContent = state.realGmt8Period === "night" ? "🌙 Night" : "☀ Day";

    // Refresh illustrated 13-country overworld map Day/Night tint when visible
    if (state.activeDashboard === "world" && !state.activePlazaId && el["world-map-svg-layer"]) {
      renderFortuneWorldMap();
    }
  }

  function toggleDayNightPreview() {
    if (state.themePreview !== null) {
      state.themePreview = null;
      showToast("Returned to live GMT+8 Fortune Day/Night theme.", "info", 2400);
    } else {
      state.themePreview = state.realGmt8Period === "day" ? "night" : "day";
      showToast(
        `Previewing Fortune ${state.themePreview === "night" ? "Night" : "Day"} (visual only — odds use real GMT+8).`,
        "info",
        3000
      );
    }
    applyDayNightTheme();
  }

  function updateClockAndCooldownsTick() {
    const parts = getGmt8ClockParts();
    const periodChanged = parts.period !== state.realGmt8Period;
    state.realGmt8Period = parts.period;

    el["gmt8-clock-time"].textContent = parts.timeStr;
    el["gmt8-clock-date"].textContent = parts.dateStr;

    if (periodChanged) {
      applyDayNightTheme();
      if (state.activePet) renderActivePetPanel();
    } else {
      const pill = el["gmt8-clock-period"];
      pill.classList.toggle("is-night", state.realGmt8Period === "night");
      pill.textContent = state.realGmt8Period === "night" ? "🌙 Night" : "☀ Day";
    }

    if (state.activePet && state.activePet.care_status) {
      renderCareButtonLabels();
    }
  }

  function startGmt8Clock() {
    updateClockAndCooldownsTick();
    applyDayNightTheme();
    window.setInterval(updateClockAndCooldownsTick, 1000);
  }

  // ==========================================================================
  // Soothing BGM via YouTube IFrame Player API (Q6k9KFbv6jM @ 12% Volume)
  // ==========================================================================
  function updateBgmUi() {
    const { muted, playing, volume } = state.bgm;
    el["bgm-volume-slider"].value = String(volume);
    el["bgm-volume-label"].textContent = `${volume}%`;
    if (muted || volume === 0) {
      el["btn-bgm-toggle"].textContent = "🔇 Muted";
    } else if (playing) {
      el["btn-bgm-toggle"].textContent = "🔊 BGM";
    } else {
      el["btn-bgm-toggle"].textContent = "🎵 BGM";
    }
  }

  function tryStartBgmPlayback() {
    const { player, ready, muted, volume } = state.bgm;
    if (!ready || !player) return;
    try {
      player.setVolume(volume);
      if (muted || volume === 0) {
        player.mute();
      } else {
        player.unMute();
        player.playVideo();
        state.bgm.playing = true;
      }
      updateBgmUi();
    } catch (_) {
      // Browser autoplay gate will allow on next user click.
    }
  }

  function initYouTubeBgm() {
    updateBgmUi();

    const onFirstGesture = () => {
      if (state.bgm.userInteracted) return;
      state.bgm.userInteracted = true;
      tryStartBgmPlayback();
    };
    document.addEventListener("pointerdown", onFirstGesture, { once: true });
    document.addEventListener("keydown", onFirstGesture, { once: true });

    window.onYouTubeIframeAPIReady = () => {
      if (!window.YT || !window.YT.Player) return;
      state.bgm.player = new window.YT.Player("bgm-yt-player", {
        height: "1",
        width: "1",
        videoId: BGM_VIDEO_ID,
        playerVars: {
          autoplay: 0,
          loop: 1,
          playlist: BGM_VIDEO_ID,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            state.bgm.ready = true;
            try {
              event.target.setVolume(state.bgm.volume);
            } catch (_) {
              // Ignore player volume error.
            }
            if (state.bgm.userInteracted && !state.bgm.muted) {
              tryStartBgmPlayback();
            }
          },
          onStateChange: (event) => {
            if (!window.YT || !window.YT.PlayerState) return;
            if (event.data === window.YT.PlayerState.ENDED && !state.bgm.muted) {
              try {
                event.target.playVideo();
              } catch (_) {
                // Ignore replay error.
              }
            }
            state.bgm.playing = event.data === window.YT.PlayerState.PLAYING;
            updateBgmUi();
          },
        },
      });
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  }

  function handleBgmMuteToggle() {
    state.bgm.userInteracted = true;
    state.bgm.muted = !state.bgm.muted;
    if (state.bgm.ready && state.bgm.player) {
      try {
        if (state.bgm.muted) {
          state.bgm.player.mute();
          state.bgm.playing = false;
        } else {
          if (state.bgm.volume === 0) state.bgm.volume = BGM_DEFAULT_VOLUME;
          state.bgm.player.setVolume(state.bgm.volume);
          state.bgm.player.unMute();
          state.bgm.player.playVideo();
          state.bgm.playing = true;
        }
      } catch (_) {
        // Ignore player errors.
      }
    }
    updateBgmUi();
  }

  function handleBgmVolumeChange() {
    const vol = Math.max(0, Math.min(100, Number(el["bgm-volume-slider"].value || 0)));
    state.bgm.userInteracted = true;
    state.bgm.volume = vol;
    state.bgm.muted = vol === 0;
    if (state.bgm.ready && state.bgm.player) {
      try {
        state.bgm.player.setVolume(vol);
        if (vol === 0) {
          state.bgm.player.mute();
          state.bgm.playing = false;
        } else {
          state.bgm.player.unMute();
          state.bgm.player.playVideo();
          state.bgm.playing = true;
        }
      } catch (_) {
        // Ignore player errors.
      }
    }
    updateBgmUi();
  }

  // ==========================================================================
  // API Fetch Layer (Bearer Token + Graceful 401 Redirect)
  // ==========================================================================
  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  async function apiFetch(path, options = {}) {
    const { method = "GET", body = undefined, skipAuth = false, overrideToken = null } = options;
    const headers = { Accept: "application/json" };

    if (overrideToken) {
      headers.Authorization = `Bearer ${overrideToken}`;
    } else if (!skipAuth) {
      const token = getToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    const fetchOptions = { method, headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      fetchOptions.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, fetchOptions);
    } catch (_) {
      const netErr = new Error(
        `Cannot reach sanctuary server at ${API_BASE}. Make sure the backend is running.`
      );
      netErr.status = 0;
      throw netErr;
    }

    let data = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch (_) {
        data = null;
      }
    }

    if (response.status === 401 && !skipAuth && !overrideToken) {
      handleUnauthorizedSession();
      const authErr = new Error(
        extractErrorMessage(data, "Session expired. Please log in again.")
      );
      authErr.status = 401;
      authErr.handledAuth = true;
      throw authErr;
    }

    if (!response.ok) {
      const err = new Error(
        extractErrorMessage(data, `Request failed with HTTP ${response.status}.`)
      );
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  function handleUnauthorizedSession() {
    setToken("");
    resetAppState();
    switchToAuthView();
    showToast("Session expired or unauthorized. Please log in again.", "error");
  }

  function resetAppState() {
    state.profile = null;
    state.checkedInToday = false;
    state.avatarDraft = window.TamaCatalog.getDefaultAvatarConfig("female");
    state.avatarMemoryByGender = { female: null, male: null };
    state.pets = [];
    state.allOwnedCombos = new Map();
    state.collectedCount = 0;
    state.activePetId = null;
    state.activePet = null;
    state.messages = [];
    state.luckyInsightMessageIds.clear();
    state.facts = [];
    state.logs = [];
    state.editingFactId = null;
    disarmClearChat();
  }

  // ==========================================================================
  // Supabase Browser Client Setup (Forgot Password & PASSWORD_RECOVERY)
  // ==========================================================================
  async function initSupabaseBrowserClient() {
    // Check hash immediately for Supabase recovery redirect fallback
    checkHashForPasswordRecovery();

    try {
      const cfg = await apiFetch("/auth/public-config", { skipAuth: true });
      if (
        cfg &&
        cfg.supabase_url &&
        cfg.supabase_publishable_key &&
        window.supabase &&
        typeof window.supabase.createClient === "function"
      ) {
        state.supabaseClient = window.supabase.createClient(
          cfg.supabase_url,
          cfg.supabase_publishable_key
        );

        state.supabaseClient.auth.onAuthStateChange((event, session) => {
          if (event === "PASSWORD_RECOVERY") {
            state.recoveryAccessToken = (session && session.access_token) || null;
            openRecoveryModal();
          }
        });
      }
    } catch (_) {
      // Backend /auth/forgot-password and /auth/update-password provide clean fallback.
    }
  }

  function checkHashForPasswordRecovery() {
    const hash = window.location.hash || "";
    if (!hash.includes("type=recovery")) return;
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    const accessToken = params.get("access_token");
    if (accessToken) {
      state.recoveryAccessToken = accessToken;
      openRecoveryModal();
    }
  }

  async function handleForgotPasswordClick() {
    hideInlineAlert(el["auth-feedback"]);
    const email = el["auth-email"].value.trim().toLowerCase();
    if (!email || !email.includes("@") || !email.includes(".")) {
      showInlineAlert(
        el["auth-feedback"],
        "Enter your email address in the box above first, then click Forgot Password?."
      );
      el["auth-email"].focus();
      return;
    }

    el["btn-forgot-password"].disabled = true;
    const redirectTo = `${window.location.origin}${window.location.pathname}`;

    try {
      if (state.supabaseClient && state.supabaseClient.auth) {
        const { error } = await state.supabaseClient.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (error) throw new Error(error.message || "Could not send password reset email.");
      } else {
        await apiFetch("/auth/forgot-password", {
          method: "POST",
          body: { email, redirect_to: redirectTo },
          skipAuth: true,
        });
      }

      showInlineAlert(
        el["auth-feedback"],
        `Recovery link sent to ${email}. Open the email link to set a new password right here.`,
        "success"
      );
      showToast("Password recovery email sent!", "success");
    } catch (err) {
      showInlineAlert(el["auth-feedback"], err.message || "Password reset request failed.");
    } finally {
      el["btn-forgot-password"].disabled = false;
    }
  }

  function openRecoveryModal() {
    hideInlineAlert(el["recovery-feedback"]);
    el["recovery-new-password"].value = "";
    el["recovery-confirm-password"].value = "";
    el["recovery-modal"].classList.remove("hidden");
    el["recovery-new-password"].focus();
  }

  function closeRecoveryModal() {
    el["recovery-modal"].classList.add("hidden");
    hideInlineAlert(el["recovery-feedback"]);
  }

  async function handleRecoverySubmit(event) {
    event.preventDefault();
    hideInlineAlert(el["recovery-feedback"]);

    const pw = el["recovery-new-password"].value;
    const confirmPw = el["recovery-confirm-password"].value;
    if (pw.length < 6) {
      showInlineAlert(el["recovery-feedback"], "New password must be at least 6 characters.");
      return;
    }
    if (pw !== confirmPw) {
      showInlineAlert(el["recovery-feedback"], "Passwords do not match.");
      return;
    }

    el["btn-submit-recovery"].disabled = true;
    try {
      if (state.supabaseClient && state.supabaseClient.auth) {
        const { data, error } = await state.supabaseClient.auth.updateUser({ password: pw });
        if (error) throw new Error(error.message || "Could not update password.");
        if (data && data.user && state.recoveryAccessToken) {
          setToken(state.recoveryAccessToken);
        }
      } else if (state.recoveryAccessToken) {
        await apiFetch("/auth/update-password", {
          method: "POST",
          body: { new_password: pw },
          overrideToken: state.recoveryAccessToken,
        });
      } else {
        throw new Error("Recovery session expired. Request a new password reset link.");
      }

      // Clean recovery hash from address bar
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      state.recoveryAccessToken = null;
      closeRecoveryModal();
      showToast("Password updated! You can now log in with your new password.", "success", 5000);
    } catch (err) {
      showInlineAlert(el["recovery-feedback"], err.message || "Could not save new password.");
    } finally {
      el["btn-submit-recovery"].disabled = false;
    }
  }

  // ==========================================================================
  // Health Check & 3,600-Combo Catalog Boot
  // ==========================================================================
  async function checkApiHealth() {
    const dot = el["api-status-dot"];
    const text = el["api-status-text"];
    dot.className = "status-dot status-checking";
    text.textContent = "Connecting…";

    try {
      const health = await apiFetch("/health", { skipAuth: true });
      if (health && health.status === "ok" && health.db_connected) {
        dot.className = "status-dot status-online";
        text.textContent = "Online";
      } else if (health && health.status === "ok") {
        dot.className = "status-dot status-warn";
        text.textContent = "Reconnecting…";
      } else {
        dot.className = "status-dot status-offline";
        text.textContent = "Reconnecting…";
      }
    } catch (_) {
      dot.className = "status-dot status-offline";
      text.textContent = "Offline";
    }
  }

  async function ensureCatalogLoaded() {
    await window.TamaCatalog.loadCatalog(API_BASE);
    populateSuggestedNamesDropdown();
    populateHomeRegionDropdowns();
    return window.TamaCatalog.getCatalog();
  }

  function populateHomeRegionDropdowns() {
    const countries = window.TamaCatalog.getFortuneWorldCountries();
    const suggested = window.TamaCatalog.suggestRegionFromBrowserLocale();
    const suggestedInfo = window.TamaCatalog.getPlazaById(suggested);

    ["auth-home-region", "profile-home-region-select"].forEach((selectId) => {
      const select = el[selectId];
      if (!select) return;
      const prevVal = select.value;
      select.textContent = "";
      countries.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c.id;
        opt.textContent = `${c.icon || c.flag} ${c.name} — ${c.sanctuary_name || c.hub}`;
        select.appendChild(opt);
      });
      if (prevVal && countries.some((c) => c.id === prevVal)) {
        select.value = prevVal;
      } else {
        select.value = suggested;
      }
    });

    if (el["auth-home-region-hint"] && suggestedInfo) {
      el["auth-home-region-hint"].textContent = `Suggested: ${suggestedInfo.icon || suggestedInfo.flag} ${suggestedInfo.name}`;
    }
  }

  function getCurrentRegionId() {
    const prof = state.profile;
    return (
      (prof && (prof.current_region || prof.home_region)) ||
      window.TamaCatalog.DEFAULT_REGION_ID
    );
  }

  function getHomeRegionId() {
    const prof = state.profile;
    return (prof && prof.home_region) || null;
  }

  async function loadWorldRegions() {
    try {
      const data = await apiFetch("/world/regions");
      if (data && Array.isArray(data.regions)) {
        const nextMap = new Map();
        data.regions.forEach((r) => nextMap.set(r.id, r));
        state.regionAvailability = nextMap;
      }
      if (data && data.profile) {
        state.profile = data.profile;
        renderProfileBar();
      }
      if (data && data.adoption_eligibility) {
        state.adoptionEligibility = data.adoption_eligibility;
        updateCollectionBadge();
      }
      if (state.activeDashboard === "world" && !state.activePlazaId) {
        renderFortuneWorldMap();
      }
      if (el["studio-modal"] && !el["studio-modal"].classList.contains("hidden")) {
        updateStudioLocationBanner();
        renderStudioEligibilityBanner();
      }
    } catch (_) {
      // Static region fallback still renders cleanly.
    }
  }

  function populateSuggestedNamesDropdown() {
    const select = el["studio-suggested-names"];
    if (!select) return;
    select.textContent = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "✨ Pick a suggested lucky name (optional)…";
    select.appendChild(placeholder);

    window.TamaCatalog.getSuggestedNames().forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.name;
      opt.textContent = `${item.name} — ${item.meaning}`;
      select.appendChild(opt);
    });
  }

  // ==========================================================================
  // Profile Economy, Daily Check-In & Account Deletion
  // ==========================================================================
  async function loadProfile() {
    try {
      const data = await apiFetch("/profile");
      state.profile = data.profile || null;
      state.checkedInToday = Boolean(data.checked_in_today);
      state.nextCheckinReward = Number(data.next_checkin_reward || 8);
      if (data.adoption_eligibility) {
        state.adoptionEligibility = data.adoption_eligibility;
      }
      renderProfileBar();
      updateCollectionBadge();
    } catch (err) {
      if (!err.handledAuth) {
        showToast(err.message || "Could not load profile economy.", "error");
      }
    }
  }

  function renderProfileBar() {
    const prof = state.profile;
    const coins = prof ? Number(prof.lucky_coins ?? 88) : 88;
    const streak = prof ? Number(prof.checkin_streak ?? 0) : 0;

    el["header-coins-count"].textContent = coins.toLocaleString();
    el["header-streak-badge"].textContent = `Streak: ${streak}d`;

    const btn = el["btn-daily-checkin"];
    if (state.checkedInToday) {
      btn.disabled = true;
      btn.textContent = `✓ Checked In (${streak}d)`;
      btn.className = "rpg-btn rpg-btn-soft rpg-btn-sm";
    } else {
      btn.disabled = false;
      btn.textContent =
        state.nextCheckinReward > 8
          ? `🎁 Day 7 Bonus (+${state.nextCheckinReward})`
          : `🎁 Check In (+${state.nextCheckinReward})`;
      btn.className = "rpg-btn rpg-btn-emerald rpg-btn-sm";
    }

    if (prof) {
      const curRegId = getCurrentRegionId();
      const curReg = window.TamaCatalog.getPlazaById(curRegId);
      if (el["header-region-text"] && curReg) {
        el["header-region-text"].textContent = `${curReg.icon || curReg.flag} ${curReg.name}`;
      }
      if (el["world-current-location-text"] && curReg) {
        el["world-current-location-text"].textContent =
          `${curReg.icon || curReg.flag} ${curReg.name} · ${curReg.sanctuary_name || curReg.hub}`;
      }

      const consentStr = prof.consent_accepted_at
        ? `Terms accepted · ${formatTimestamp(prof.consent_accepted_at)}`
        : "Export your save data or manage your account anytime.";
      el["account-consent-status"].textContent = consentStr;
      el["profile-consent-meta"].textContent = consentStr;

      const normalizedAvatar = window.normalizeAvatarConfig(
        prof.avatar_config && typeof prof.avatar_config === "object"
          ? prof.avatar_config
          : state.avatarDraft
      );
      state.avatarDraft = { ...normalizedAvatar };
      state.avatarMemoryByGender[normalizedAvatar.gender] = { ...normalizedAvatar };
      el["profile-coins-summary"].textContent = `🪙 ${coins.toLocaleString()} Coins`;
      el["nav-avatar-thumb"].innerHTML = window.renderAvatarSVG(state.avatarDraft, 26);
      syncProfileDashboardFromState();
      renderWorldNetworkingStatus();
    }
  }

  // ==========================================================================
  // Multi-Page Navigation (Pets Sanctuary | Fortune World | My Profile)
  // ==========================================================================
  function setActiveDashboard(pageName) {
    const target = ["sanctuary", "world", "profile"].includes(pageName) ? pageName : "sanctuary";
    state.activeDashboard = target;

    const map = [
      ["sanctuary", el["nav-btn-sanctuary"], el["dashboard-sanctuary"]],
      ["world", el["nav-btn-world"], el["dashboard-world"]],
      ["profile", el["nav-btn-profile"], el["dashboard-profile"]],
    ];

    map.forEach(([key, navBtn, pane]) => {
      const active = key === target;
      navBtn.classList.toggle("active", active);
      if (active) {
        navBtn.setAttribute("aria-current", "page");
      } else {
        navBtn.removeAttribute("aria-current");
      }
      pane.classList.toggle("hidden", !active);
    });

    if (target === "world") {
      renderWorldNetworkingStatus();
      if (state.activePlazaId) {
        el["world-map-view"].classList.add("hidden");
        el["world-plaza-view"].classList.remove("hidden");
      } else {
        el["world-map-view"].classList.remove("hidden");
        el["world-plaza-view"].classList.add("hidden");
        renderFortuneWorldMap();
        loadPlazasOverview();
      }
    } else if (target === "profile") {
      syncProfileDashboardFromState();
    }
  }

  // ==========================================================================
  // Dashboard 2: Fortune World 13-Country Illustrated Map & Live Plaza Rooms
  // ==========================================================================
  async function loadPlazasOverview() {
    try {
      const data = await apiFetch("/plazas");
      if (data && Array.isArray(data.plazas)) {
        const nextMap = new Map();
        const nextAvail = new Map();
        data.plazas.forEach((p) => {
          nextMap.set(p.id, p);
          if (typeof p.available_count === "number") {
            nextAvail.set(p.id, p);
          }
        });
        state.worldPlazasMeta = nextMap;
        if (nextAvail.size) state.regionAvailability = nextAvail;
        renderFortuneWorldMap();
      }
    } catch (_) {
      // Static catalog fallback still renders cleanly.
    }
  }

  function renderFortuneWorldMap() {
    const container = el["world-map-pins"];
    const svgLayer = el["world-map-svg-layer"];
    const quickList = el["world-plaza-quick-list"];
    if (!container) return;

    const countries = window.TamaCatalog.getFortuneWorldCountries();
    const isNight = document.body.classList.contains("theme-night");
    const currentRegId = getCurrentRegionId();
    const homeRegId = getHomeRegionId();
    const currentRegInfo = window.TamaCatalog.getPlazaById(currentRegId);

    if (el["world-current-location-text"] && currentRegInfo) {
      el["world-current-location-text"].textContent =
        `${currentRegInfo.icon || currentRegInfo.flag} ${currentRegInfo.name} · ${currentRegInfo.sanctuary_name || currentRegInfo.hub}`;
    }

    if (svgLayer && window.FortuneWorldMap) {
      svgLayer.innerHTML = window.FortuneWorldMap.renderFortuneWorldMapSVG(countries, isNight);
    }

    container.textContent = "";
    if (quickList) quickList.textContent = "";

    const selectedObj =
      countries.find(
        (c) => c.id === state.selectedWorldCountry || c.code === state.selectedWorldCountry
      ) || countries[0];
    state.selectedWorldCountry = selectedObj.id;

    countries.forEach((country) => {
      const isSelected = country.id === selectedObj.id;
      const isCurrent = country.id === currentRegId;
      const isHome = Boolean(homeRegId && country.id === homeRegId);
      const icon = country.icon || country.flag || "📍";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "world-map-pin";
      if (isSelected) btn.classList.add("selected");
      if (isCurrent) btn.classList.add("is-current");
      if (isHome) btn.classList.add("is-home");
      btn.style.left = `${country.x}%`;
      btn.style.top = `${country.y}%`;
      btn.title = `${country.name} — ${country.sanctuary_name || country.hub}${isCurrent ? " (You are here)" : ""}`;
      btn.textContent = `${isCurrent ? "📍 " : ""}${icon} ${country.name}`;
      btn.addEventListener("click", () => {
        state.selectedWorldCountry = country.id;
        renderFortuneWorldMap();
      });
      container.appendChild(btn);

      if (quickList) {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "world-quick-pill";
        if (isSelected) pill.classList.add("active");
        pill.textContent = `${isCurrent ? "📍 " : ""}${icon} ${country.name} · ${country.sanctuary_name || country.hub}`;
        pill.addEventListener("click", () => {
          state.selectedWorldCountry = country.id;
          renderFortuneWorldMap();
        });
        quickList.appendChild(pill);
      }
    });

    if (selectedObj) {
      const meta = state.worldPlazasMeta.get(selectedObj.id) || state.regionAvailability.get(selectedObj.id) || {};
      const totalPool = Number(
        meta.total_companions ?? selectedObj.total_companions ?? window.TamaCatalog.getRegionQuota(selectedObj.id)
      );
      const availPool = Number(meta.available_count ?? totalPool);
      const isHere = selectedObj.id === currentRegId;
      const isHome = Boolean(homeRegId && selectedObj.id === homeRegId);
      const sanctuaryName = selectedObj.sanctuary_name || selectedObj.hub || "Local Sanctuary";
      const icon = selectedObj.icon || selectedObj.flag || "📍";
      const prof = state.profile || {};
      const quote =
        meta.travel_quote ||
        window.TamaCatalog.computeTravelQuote(currentRegId, selectedObj.id, homeRegId, {
          homeReturnCount: prof.home_return_count || 0,
          homeReturnWindowStart: prof.home_return_window_start || null,
        });

      el["world-region-status-badge"].textContent = isHere ? "📍 YOU ARE HERE" : "SELECTED LANDMARK";
      el["world-region-status-badge"].className = isHere
        ? "pixel-badge badge-emerald"
        : "pixel-badge badge-gold";
      el["world-region-home-badge"].classList.toggle("hidden", !isHome);

      el["world-region-name"].textContent = `${icon} ${selectedObj.name}`;
      el["world-region-hub"].textContent = `🏛️ ${sanctuaryName}`;
      el["world-region-ambience"].textContent = selectedObj.ambience || selectedObj.vibe || "";

      if (availPool <= 0) {
        el["world-region-pool"].textContent =
          `All companions at ${sanctuaryName} have found homes! Travel to a nearby landmark or check back for the next +88 Bonus Drop.`;
      } else {
        el["world-region-pool"].textContent =
          `🐾 ${availPool.toLocaleString()} / ${totalPool.toLocaleString()} waiting at ${sanctuaryName}`;
      }

      el["world-region-stats"].textContent =
        `💬 ${meta.message_count || 0} Chats · 🏮 ${meta.wishing_count || 0} Wishes · 💼 ${meta.fortune_count || 0} Posts`;

      if (isHere) {
        el["world-travel-fare-text"].textContent =
          `📍 You're at ${selectedObj.name}! Visit the Wishing Bowl to meet locals waiting at ${sanctuaryName}.`;
        el["btn-travel-region"].classList.add("hidden");
        el["btn-enter-plaza"].textContent = `🚪 Enter ${sanctuaryName} Plaza ▶`;
      } else {
        const fareNum = Number(quote.fare ?? quote.base_fare ?? 0);
        const homeTag = quote.is_homecoming && quote.return_home_tier_label
          ? ` (🏠 ${quote.return_home_tier_label})`
          : "";
        const fareDisplay = fareNum === 0 ? "FREE (0 Coins)" : `${fareNum} Golden Coins`;
        el["world-travel-fare-text"].textContent =
          `✈️ ${Number(quote.distance_km || 0).toLocaleString()} km from ${currentRegInfo.name} · Fare: ${fareDisplay}${homeTag}`;
        el["btn-travel-region"].classList.remove("hidden");
        el["btn-travel-region"].textContent =
          fareNum === 0 ? "✈️ Return Home (FREE)" : `✈️ Travel Here (${fareNum} Coins)`;
        el["btn-enter-plaza"].textContent = `🚪 Visit ${sanctuaryName} Plaza ▶`;
      }
    }
  }

  async function handleTravelToSelectedRegion() {
    const destId = state.selectedWorldCountry;
    if (!destId || destId === getCurrentRegionId()) return;

    const btn = el["btn-travel-region"];
    btn.disabled = true;
    const origText = btn.textContent;
    btn.textContent = "✈️ Traveling…";

    try {
      const data = await apiFetch("/world/travel", {
        method: "POST",
        body: { destination_region: destId },
      });
      if (data.profile) {
        state.profile = data.profile;
        renderProfileBar();
      }
      if (Array.isArray(data.regions)) {
        const nextAvail = new Map();
        data.regions.forEach((r) => nextAvail.set(r.id, r));
        state.regionAvailability = nextAvail;
      }
      renderFortuneWorldMap();
      loadPlazasOverview();
      showToast(data.message || "Arrived at your new Fortune Place!", "success", 4800);
    } catch (err) {
      if (!err.handledAuth) {
        showToast(err.message || "Could not complete travel.", "error", 5000);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
      renderFortuneWorldMap();
    }
  }

  function renderWorldNetworkingStatus() {
    const net = (state.profile && state.profile.networking_profile) || {};
    const isShown = Boolean(net.show_on_fortune_world);
    el["world-net-status-text"].textContent = isShown
      ? "Player Card: Visible in Fortune World"
      : "Player Card: Private";
  }

  function buildSelfPresencePayload() {
    const prof = state.profile || {};
    const myPet = state.activePet;
    const net = prof.networking_profile || {};
    return {
      user_id: String(prof.user_id || "self"),
      display_name: (prof.display_name || "").trim() || "Sanctuary Keeper",
      avatar_config: window.normalizeAvatarConfig(prof.avatar_config || state.avatarDraft),
      active_pet: myPet
        ? {
            id: myPet.id,
            name: myPet.name,
            species: myPet.species,
            trait_primary: myPet.trait_primary,
            trait_secondary: myPet.trait_secondary,
            trait_tertiary: myPet.trait_tertiary,
            collar_color: myPet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
            gender: getGenderMeta(myPet).key,
            primary_trait: myPet.primary_trait || "Prosperous",
            level: getPetLevel(myPet),
            age_stage: getPetAgeInfo(myPet).stage_key,
          }
        : null,
      networking_profile: net.show_on_fortune_world ? net : null,
    };
  }

  function leavePlazaRealtime() {
    if (state.plazaChannel && state.supabaseClient) {
      try {
        state.supabaseClient.removeChannel(state.plazaChannel);
      } catch (_) {
        // Ignore cleanup error.
      }
    }
    state.plazaChannel = null;
  }

  function exitPlazaRoom() {
    leavePlazaRealtime();
    state.activePlazaId = null;
    state.plazaVisitors = [];
    state.plazaMessages = [];
    state.boardPosts = [];
    el["world-plaza-view"].classList.add("hidden");
    el["world-map-view"].classList.remove("hidden");
    renderFortuneWorldMap();
    loadPlazasOverview();
  }

  async function enterPlazaRoom(plazaId) {
    const plaza = window.TamaCatalog.getPlazaById(plazaId);
    if (!plaza) return;

    leavePlazaRealtime();
    state.activePlazaId = plaza.id;
    state.selectedWorldCountry = plaza.id;
    state.plazaMessages = [];
    state.boardPosts = [];
    state.plazaVisitors = [buildSelfPresencePayload()];

    el["world-map-view"].classList.add("hidden");
    el["world-plaza-view"].classList.remove("hidden");
    el["plaza-room-title"].textContent = `${plaza.icon || plaza.flag} ${plaza.name} · ${plaza.sanctuary_name || plaza.hub}`;
    el["plaza-room-ambience"].textContent = plaza.ambience || plaza.vibe || "";
    el["plaza-realtime-badge"].textContent = "Connecting…";
    hideInlineAlert(el["plaza-chat-error"]);
    hideInlineAlert(el["board-error"]);

    renderPlazaVisitors();
    setActiveBoardTab(state.activeBoardType || "wishing", { reload: false });

    await Promise.all([loadPlazaMessages(plaza.id), loadBoardPosts()]);
    subscribePlazaRealtime(plaza.id);
  }

  function subscribePlazaRealtime(plazaId) {
    if (!state.supabaseClient) {
      el["plaza-realtime-badge"].textContent = "Live Sync (REST)";
      return;
    }

    const token = getToken();
    try {
      if (token && state.supabaseClient.realtime && typeof state.supabaseClient.realtime.setAuth === "function") {
        state.supabaseClient.realtime.setAuth(token);
      }
    } catch (_) {
      // Non-fatal if browser client manages session differently.
    }

    const selfPayload = buildSelfPresencePayload();
    const presenceKey = selfPayload.user_id || `guest-${Date.now()}`;
    const debouncedBoardReload = debounce(() => {
      if (state.activePlazaId === plazaId) loadBoardPosts();
    }, 350);

    const channel = state.supabaseClient.channel(`fortune-plaza:${plazaId}`, {
      config: { presence: { key: presenceKey } },
    });

    channel.on("presence", { event: "sync" }, () => {
      const presenceState = channel.presenceState();
      const visitorsByUid = new Map();
      Object.values(presenceState || {}).forEach((entries) => {
        if (!Array.isArray(entries) || !entries.length) return;
        const latest = entries[entries.length - 1];
        if (latest && latest.user_id) {
          visitorsByUid.set(String(latest.user_id), latest);
        }
      });
      if (!visitorsByUid.has(selfPayload.user_id)) {
        visitorsByUid.set(selfPayload.user_id, buildSelfPresencePayload());
      }
      state.plazaVisitors = Array.from(visitorsByUid.values());
      renderPlazaVisitors();
    });

    channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "v2_plaza_messages",
        filter: `plaza_id=eq.${plazaId}`,
      },
      (payload) => {
        const row = payload && payload.new;
        if (!row) return;
        const exists = state.plazaMessages.some((m) => Number(m.id) === Number(row.id));
        if (!exists) {
          const myUid = String((state.profile && state.profile.user_id) || "");
          state.plazaMessages.push({
            ...row,
            user_id: String(row.user_id || ""),
            is_own_message: String(row.user_id || "") === myUid,
          });
          renderPlazaMessages();
        }
      }
    );

    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "v2_board_posts",
        filter: `plaza_id=eq.${plazaId}`,
      },
      () => {
        debouncedBoardReload();
      }
    );

    channel.subscribe(async (subStatus) => {
      if (subStatus === "SUBSCRIBED") {
        el["plaza-realtime-badge"].textContent = "⚡ Realtime Connected";
        try {
          await channel.track(buildSelfPresencePayload());
        } catch (_) {
          // Non-fatal.
        }
      } else if (subStatus === "CHANNEL_ERROR" || subStatus === "TIMED_OUT") {
        el["plaza-realtime-badge"].textContent = "Live Sync (REST)";
      }
    });

    state.plazaChannel = channel;
  }

  function renderPlazaVisitors() {
    const grid = el["plaza-visitors-grid"];
    if (!grid) return;
    grid.textContent = "";

    const myUid = String((state.profile && state.profile.user_id) || "");
    const list = state.plazaVisitors.length ? state.plazaVisitors : [buildSelfPresencePayload()];
    el["plaza-online-count"].textContent = `● ${list.length} Online`;

    list.forEach((v) => {
      const isSelf = String(v.user_id) === myUid;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "plaza-visitor-chip";
      if (isSelf) chip.classList.add("is-self");

      const svgs = document.createElement("div");
      svgs.className = "plaza-visitor-svgs";

      const avDiv = document.createElement("div");
      avDiv.innerHTML = window.renderAvatarSVG(v.avatar_config || {}, 54);
      svgs.appendChild(avDiv);

      if (v.active_pet && v.active_pet.species) {
        const petDiv = document.createElement("div");
        petDiv.innerHTML = window.renderPetSVG(
          v.active_pet.species,
          v.active_pet.trait_primary,
          v.active_pet.trait_secondary,
          v.active_pet.trait_tertiary,
          v.active_pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
          48,
          { gender: v.active_pet.gender || "female", stage: v.active_pet.age_stage || "mature" }
        );
        svgs.appendChild(petDiv);
      }

      const nameSpan = document.createElement("span");
      nameSpan.className = "plaza-visitor-name";
      nameSpan.textContent = isSelf ? `${v.display_name || "You"} (You)` : (v.display_name || "Keeper");

      const petLabel = document.createElement("span");
      petLabel.className = "plaza-visitor-pet-label";
      if (v.active_pet && v.active_pet.name) {
        const gSym = v.active_pet.gender === "male" ? "♂" : "♀";
        petLabel.textContent = `${v.active_pet.name} ${gSym} · LV.${v.active_pet.level || 1}`;
      } else {
        petLabel.textContent = "Visiting Plaza";
      }

      chip.appendChild(svgs);
      chip.appendChild(nameSpan);
      chip.appendChild(petLabel);
      chip.addEventListener("click", () => {
        if (v.user_id && v.user_id !== "self") {
          openVisitorModal(v.user_id, v.active_pet ? v.active_pet.id : null);
        }
      });
      grid.appendChild(chip);
    });
  }

  async function loadPlazaMessages(plazaId) {
    hideInlineAlert(el["plaza-chat-error"]);
    try {
      const data = await apiFetch(`/plazas/${plazaId}/messages?limit=50`);
      state.plazaMessages = (data && data.messages) || [];
      renderPlazaMessages();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(
          el["plaza-chat-error"],
          "Plaza chat is taking a quick breather. Try again in a moment."
        );
      }
    }
  }

  function renderPlazaMessages() {
    const box = el["plaza-chat-messages"];
    if (!box) return;
    box.textContent = "";

    if (!state.plazaMessages.length) {
      const empty = document.createElement("div");
      empty.className = "dialogue-empty";
      empty.textContent = "Say hi to kick off the chat!";
      box.appendChild(empty);
      return;
    }

    state.plazaMessages.forEach((msg) => {
      const row = document.createElement("div");
      row.className = `plaza-msg-row${msg.is_own_message ? " own" : ""}`;

      const avBtn = document.createElement("button");
      avBtn.type = "button";
      avBtn.className = "plaza-msg-avatar-btn";
      avBtn.title = "View keeper & Pet-Friend Match";
      avBtn.innerHTML = window.renderAvatarSVG(msg.avatar_config || {}, 40);
      avBtn.addEventListener("click", () => {
        if (msg.user_id) {
          openVisitorModal(msg.user_id, msg.pet_snapshot ? msg.pet_snapshot.id : null);
        }
      });

      const body = document.createElement("div");
      body.className = "plaza-msg-body";

      const meta = document.createElement("div");
      meta.className = "plaza-msg-meta";

      const senderBtn = document.createElement("button");
      senderBtn.type = "button";
      senderBtn.className = "plaza-msg-sender";
      senderBtn.textContent = msg.display_name || "Sanctuary Keeper";
      senderBtn.addEventListener("click", () => {
        if (msg.user_id) {
          openVisitorModal(msg.user_id, msg.pet_snapshot ? msg.pet_snapshot.id : null);
        }
      });
      meta.appendChild(senderBtn);

      if (msg.pet_snapshot && msg.pet_snapshot.name) {
        const petTag = document.createElement("span");
        petTag.className = "pixel-chip";
        const gSym = msg.pet_snapshot.gender === "male" ? "♂" : "♀";
        petTag.textContent = `${msg.pet_snapshot.name} ${gSym}`;
        meta.appendChild(petTag);
      }

      if (msg.created_at) {
        const timeSpan = document.createElement("span");
        timeSpan.textContent = formatTimestamp(msg.created_at);
        meta.appendChild(timeSpan);
      }

      const textP = document.createElement("p");
      textP.className = "plaza-msg-text";
      textP.textContent = msg.content;

      body.appendChild(meta);
      body.appendChild(textP);
      row.appendChild(avBtn);
      row.appendChild(body);
      box.appendChild(row);
    });

    box.scrollTop = box.scrollHeight;
  }

  async function handlePlazaChatSubmit(event) {
    event.preventDefault();
    if (!state.activePlazaId) return;
    hideInlineAlert(el["plaza-chat-error"]);

    const content = el["plaza-chat-input"].value.trim();
    if (!content) return;

    el["btn-plaza-chat-send"].disabled = true;
    try {
      const data = await apiFetch(`/plazas/${state.activePlazaId}/messages`, {
        method: "POST",
        body: { content },
      });
      el["plaza-chat-input"].value = "";
      if (data && data.message) {
        const exists = state.plazaMessages.some((m) => Number(m.id) === Number(data.message.id));
        if (!exists) {
          state.plazaMessages.push(data.message);
          renderPlazaMessages();
        }
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["plaza-chat-error"], err.message || "Message could not be sent.");
      }
    } finally {
      el["btn-plaza-chat-send"].disabled = false;
      el["plaza-chat-input"].focus();
    }
  }

  // ==========================================================================
  // Visitor Player Card Inspector & Pet-Friend Match!
  // ==========================================================================
  async function openVisitorModal(targetUserId, targetPetId = null) {
    hideInlineAlert(el["visitor-error"]);
    el["visitor-match-result"].classList.add("hidden");
    el["visitor-match-result"].textContent = "";
    state.inspectingVisitorUserId = targetUserId;
    state.inspectingVisitorPetId = targetPetId;

    el["visitor-modal"].classList.remove("hidden");
    el["btn-pet-friend-match"].disabled = true;
    el["visitor-networking-box"].textContent = "Loading player profile…";

    try {
      const data = await apiFetch(`/social/visitor/${encodeURIComponent(targetUserId)}`);
      const v = data && data.visitor;
      if (!v) throw new Error("Visitor not found.");

      el["visitor-display-name"].textContent = v.is_self
        ? `${v.display_name} (You)`
        : v.display_name;
      state.inspectingVisitorDisplayName = v.display_name || "Player";
      el["btn-visitor-gift-companion"].classList.toggle("hidden", Boolean(v.is_self) || !state.activePet);
      el["visitor-avatar-svg"].innerHTML = window.renderAvatarSVG(v.avatar_config || {}, 90);

      const pet = v.active_pet || {};
      if (pet.species) {
        const gKey = pet.gender === "male" ? "male" : "female";
        el["visitor-pet-svg"].innerHTML = window.renderPetSVG(
          pet.species,
          pet.trait_primary,
          pet.trait_secondary,
          pet.trait_tertiary,
          pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
          92,
          { gender: gKey, stage: pet.age_stage || "mature" }
        );
        el["visitor-pet-name"].textContent = pet.name || "Companion";
        el["visitor-pet-gender"].textContent = gKey === "male" ? "♂" : "♀";
        el["visitor-pet-gender"].className = `gender-sym ${gKey === "male" ? "gender-male" : "gender-female"}`;
        el["visitor-pet-meta"].textContent =
          `LV.${pet.level || 1} · ${pet.primary_trait || "Prosperous"} · ${pet.age_display || ""}`;
        state.inspectingVisitorPetId = pet.id || targetPetId;
      } else {
        el["visitor-pet-svg"].textContent = "🐾";
        el["visitor-pet-name"].textContent = "No active pet yet";
        el["visitor-pet-meta"].textContent = "";
      }

      const netBox = el["visitor-networking-box"];
      netBox.textContent = "";
      if (v.networking_profile) {
        const net = v.networking_profile;
        const head = document.createElement("div");
        head.textContent = `💼 Player Card · ${net.networking_goal || "Good Vibes Only"}`;
        netBox.appendChild(head);

        const metaParts = [net.job_role, net.industry, net.area_city].filter(Boolean);
        if (metaParts.length) {
          const mDiv = document.createElement("div");
          mDiv.textContent = metaParts.join(" · ");
          netBox.appendChild(mDiv);
        }
        if (net.bio) {
          const bioDiv = document.createElement("div");
          bioDiv.textContent = net.bio;
          netBox.appendChild(bioDiv);
        }
      } else {
        netBox.textContent = "🔒 This player's Player Card is private.";
      }

      if (v.is_self) {
        el["btn-pet-friend-match"].disabled = true;
        el["btn-pet-friend-match"].textContent = "Your Profile";
      } else if (!pet.species) {
        el["btn-pet-friend-match"].disabled = true;
        el["btn-pet-friend-match"].textContent = "No Pet to Match";
      } else if (v.matched_today) {
        el["btn-pet-friend-match"].disabled = true;
        el["btn-pet-friend-match"].textContent = `✓ Matched Today (${v.total_matches || 1} total)`;
      } else {
        el["btn-pet-friend-match"].disabled = false;
        el["btn-pet-friend-match"].textContent = "🤝 Pet-Friend Match!";
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["visitor-error"], err.message || "Could not load visitor card.");
      }
    }
  }

  function closeVisitorModal() {
    el["visitor-modal"].classList.add("hidden");
    hideInlineAlert(el["visitor-error"]);
  }

  async function handlePetFriendMatchClick() {
    if (!state.inspectingVisitorUserId) return;
    hideInlineAlert(el["visitor-error"]);
    el["btn-pet-friend-match"].disabled = true;
    el["btn-pet-friend-match"].textContent = "✨ Matching…";

    try {
      const data = await apiFetch("/social/pet-friend", {
        method: "POST",
        body: {
          target_user_id: state.inspectingVisitorUserId,
          target_pet_id: state.inspectingVisitorPetId || undefined,
        },
      });

      const gainsTxt = Object.entries(data.trait_gains || {})
        .map(([k, v]) => `+${v} ${k}`)
        .join(", ");
      const reasonsTxt = (data.reasons || []).join(" · ");

      el["visitor-match-result"].textContent =
        `✨ ${data.match_tier}! Earned +${data.bond_awarded} Bond (${gainsTxt}). ${reasonsTxt}`;
      el["visitor-match-result"].classList.remove("hidden");
      el["btn-pet-friend-match"].textContent = `✓ Matched Today (${data.total_matches || 1} total)`;

      if (data.pet) {
        syncPetIntoSanctuaryList(data.pet);
      }
      showToast(
        `🤝 Pet-Friend Match: ${data.match_tier} (+${data.bond_awarded} bond)!`,
        "success",
        4800
      );

      if (data.leveled_up && data.golden_fortune_insight && data.pet) {
        closeVisitorModal();
        openLevelupModal(data.pet, data.golden_fortune_insight);
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["visitor-error"], err.message || "Pet-Friend Match failed.");
        el["btn-pet-friend-match"].disabled = err.status === 429;
        el["btn-pet-friend-match"].textContent =
          err.status === 429 ? "✓ Already Matched Today" : "🤝 Pet-Friend Match!";
      }
    }
  }

  // ==========================================================================
  // Dual Boards: Anonymous Wishing Board & Fortune Opportunities Board
  // ==========================================================================
  function populateBoardCategories() {
    const sel = el["board-category-select"];
    if (!sel) return;
    sel.textContent = "";
    const cats =
      state.activeBoardType === "wishing"
        ? window.TamaCatalog.getWishingBoardCategories()
        : window.TamaCatalog.getFortuneBoardCategories();
    cats.forEach((cat) => {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      sel.appendChild(opt);
    });
  }

  function setActiveBoardTab(boardType, options = {}) {
    const { reload = true } = options;
    state.activeBoardType = boardType === "fortune" ? "fortune" : "wishing";
    const isWishing = state.activeBoardType === "wishing";

    el["btn-board-tab-wishing"].classList.toggle("active", isWishing);
    el["btn-board-tab-wishing"].setAttribute("aria-selected", String(isWishing));
    el["btn-board-tab-fortune"].classList.toggle("active", !isWishing);
    el["btn-board-tab-fortune"].setAttribute("aria-selected", String(!isWishing));

    populateBoardCategories();
    hideInlineAlert(el["board-error"]);

    if (isWishing) {
      el["board-content-input"].placeholder =
        "Make an anonymous wish (plain text only)…";
      el["btn-board-submit"].textContent = "🏮 Post Wish";
    } else {
      el["board-content-input"].placeholder =
        "Share a tip, opportunity, or good news (plain text only)…";
      el["btn-board-submit"].textContent = "💼 Post to Board";
    }

    if (reload && state.activePlazaId) {
      loadBoardPosts();
    }
  }

  async function loadBoardPosts() {
    if (!state.activePlazaId) return;
    hideInlineAlert(el["board-error"]);
    try {
      const data = await apiFetch(
        `/boards/posts?plaza_id=${encodeURIComponent(state.activePlazaId)}&board_type=${state.activeBoardType}`
      );
      state.boardPosts = (data && data.posts) || [];
      state.boardDailyRemaining = Number(data && data.daily_posts_remaining != null ? data.daily_posts_remaining : 3);
      el["board-daily-quota"].textContent =
        `${state.boardDailyRemaining} / ${Number((data && data.daily_posts_limit) || 3)} posts left today`;
      renderBoardPosts();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(
          el["board-error"],
          "Boards are taking a quick breather. Try again in a moment."
        );
      }
    }
  }

  function renderBoardPosts() {
    const list = el["board-posts-list"];
    if (!list) return;
    list.textContent = "";

    if (!state.boardPosts.length) {
      const empty = document.createElement("div");
      empty.className = "empty-list-msg";
      empty.textContent =
        state.activeBoardType === "wishing"
          ? "No wishes here yet—make the first one!"
          : "No posts here yet—share something bright!";
      list.appendChild(empty);
      return;
    }

    state.boardPosts.forEach((post) => {
      const card = document.createElement("article");
      card.className = `board-post-card ${post.board_type === "wishing" ? "board-wishing" : "board-fortune"}`;

      const head = document.createElement("div");
      head.className = "board-post-head";

      const authorWrap = document.createElement("div");
      authorWrap.className = "board-author-wrap";

      if (post.is_anonymous || post.board_type === "wishing") {
        const anonBadge = document.createElement("span");
        anonBadge.className = "pixel-badge badge-gold";
        anonBadge.textContent = "🏮 Anonymous Keeper";
        authorWrap.appendChild(anonBadge);
      } else {
        const avSpan = document.createElement("span");
        avSpan.innerHTML = window.renderAvatarSVG(post.avatar_config || {}, 32);
        authorWrap.appendChild(avSpan);

        const nameBtn = document.createElement("button");
        nameBtn.type = "button";
        nameBtn.className = "board-author-btn";
        nameBtn.textContent = post.display_name || "Sanctuary Keeper";
        nameBtn.addEventListener("click", () => {
          if (post.user_id) openVisitorModal(post.user_id);
        });
        authorWrap.appendChild(nameBtn);
      }

      const catBadge = document.createElement("span");
      catBadge.className = "pixel-badge badge-sky";
      catBadge.textContent = post.category || "General";

      const timeSpan = document.createElement("span");
      timeSpan.className = "studio-hint";
      timeSpan.textContent = formatTimestamp(post.created_at);

      head.appendChild(authorWrap);
      head.appendChild(catBadge);
      head.appendChild(timeSpan);
      card.appendChild(head);

      const contentP = document.createElement("p");
      contentP.className = "board-post-content";
      contentP.textContent = post.content;
      card.appendChild(contentP);

      // On Fortune Board, show linked optional Player Card summary if author opted in
      if (!post.is_anonymous && post.networking_snapshot) {
        const ns = post.networking_snapshot;
        const parts = [ns.job_role, ns.industry, ns.area_city, ns.networking_goal].filter(Boolean);
        if (parts.length) {
          const netLine = document.createElement("div");
          netLine.className = "board-net-pill";
          netLine.textContent = `💼 ${parts.join(" · ")}`;
          card.appendChild(netLine);
        }
      }

      // On Wishing Board, show safe moderated blessings without exposing wisher identity
      if (post.board_type === "wishing" && Array.isArray(post.blessings) && post.blessings.length) {
        const bBox = document.createElement("div");
        bBox.className = "board-blessings-box";
        post.blessings.forEach((b) => {
          const line = document.createElement("div");
          line.textContent = `✨ ${b.sender_display_name}: “${b.message}”`;
          bBox.appendChild(line);
        });
        card.appendChild(bBox);
      }

      const actions = document.createElement("div");
      actions.className = "board-post-actions";

      if (post.board_type === "wishing") {
        const blessBtn = document.createElement("button");
        blessBtn.type = "button";
        blessBtn.className = post.has_blessed
          ? "rpg-btn rpg-btn-soft rpg-btn-xs"
          : "rpg-btn rpg-btn-gold rpg-btn-xs";
        blessBtn.disabled = Boolean(post.has_blessed);
        const cnt = Number(post.fulfilled_by_count || 0);
        blessBtn.textContent = post.has_blessed
          ? `✓ Blessed (${cnt})`
          : `✨ Send Blessing (${cnt})`;
        blessBtn.addEventListener("click", () => openBlessModal(post));
        actions.appendChild(blessBtn);
      } else {
        const viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "rpg-btn rpg-btn-cream rpg-btn-xs";
        viewBtn.textContent = "🤝 View Player & Match";
        viewBtn.addEventListener("click", () => {
          if (post.user_id) openVisitorModal(post.user_id);
        });
        actions.appendChild(viewBtn);
      }

      const reportBtn = document.createElement("button");
      reportBtn.type = "button";
      reportBtn.className = "rpg-btn rpg-btn-coral-outline rpg-btn-xs";
      reportBtn.disabled = Boolean(post.has_reported);
      reportBtn.textContent = post.has_reported ? "Reported" : "⚑ Report";
      reportBtn.addEventListener("click", () => openReportModal(post.id));
      actions.appendChild(reportBtn);

      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  async function handleBoardPostSubmit(event) {
    event.preventDefault();
    if (!state.activePlazaId) return;
    hideInlineAlert(el["board-error"]);

    const content = el["board-content-input"].value.trim();
    if (content.length < 3) {
      showInlineAlert(el["board-error"], "Please write at least 3 characters.");
      return;
    }

    el["btn-board-submit"].disabled = true;
    const origText = el["btn-board-submit"].textContent;
    el["btn-board-submit"].textContent = "✨ Posting…";

    try {
      const data = await apiFetch("/boards/posts", {
        method: "POST",
        body: {
          plaza_id: state.activePlazaId,
          board_type: state.activeBoardType,
          category: el["board-category-select"].value || "Good Vibes",
          content,
          is_anonymous: state.activeBoardType === "wishing",
        },
      });
      el["board-content-input"].value = "";
      el["board-char-count"].textContent = "0 / 400";
      showToast(
        state.activeBoardType === "wishing"
          ? "🏮 Wish posted!"
          : "💼 Posted to Fortune Board!",
        "success"
      );
      if (data && data.post) {
        state.boardPosts = [data.post, ...state.boardPosts.filter((p) => p.id !== data.post.id)];
        state.boardDailyRemaining = Number(data.daily_posts_remaining ?? Math.max(0, state.boardDailyRemaining - 1));
        el["board-daily-quota"].textContent =
          `${state.boardDailyRemaining} / ${Number(data.daily_posts_limit || 3)} posts left today`;
        renderBoardPosts();
      } else {
        await loadBoardPosts();
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["board-error"], err.message || "Post could not be published.");
      }
    } finally {
      el["btn-board-submit"].disabled = false;
      el["btn-board-submit"].textContent = origText;
    }
  }

  function openBlessModal(post) {
    state.blessingPostId = post.id;
    hideInlineAlert(el["bless-error"]);
    el["bless-wish-quote"].textContent = `“${post.content}”`;
    el["bless-message-input"].value = "Sending warm wishes and good luck your way!";
    el["bless-post-modal"].classList.remove("hidden");
  }

  function closeBlessModal() {
    el["bless-post-modal"].classList.add("hidden");
    state.blessingPostId = null;
  }

  async function handleBlessSubmit(event) {
    event.preventDefault();
    if (!state.blessingPostId) return;
    hideInlineAlert(el["bless-error"]);

    const msg = el["bless-message-input"].value.trim();
    if (msg.length < 2) {
      showInlineAlert(el["bless-error"], "Please write a short encouraging blessing.");
      return;
    }

    el["btn-submit-bless"].disabled = true;
    try {
      const data = await apiFetch(`/boards/posts/${state.blessingPostId}/bless`, {
        method: "POST",
        body: { message: msg },
      });
      closeBlessModal();
      showToast(data.message || "✨ Blessing sent safely!", "success");
      await loadBoardPosts();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["bless-error"], err.message || "Could not send blessing.");
      }
    } finally {
      el["btn-submit-bless"].disabled = false;
    }
  }

  function openReportModal(postId) {
    state.reportingPostId = postId;
    hideInlineAlert(el["report-error"]);
    el["report-post-modal"].classList.remove("hidden");
  }

  function closeReportModal() {
    el["report-post-modal"].classList.add("hidden");
    state.reportingPostId = null;
  }

  async function handleReportSubmit(event) {
    event.preventDefault();
    if (!state.reportingPostId) return;
    hideInlineAlert(el["report-error"]);

    el["btn-submit-report"].disabled = true;
    try {
      const data = await apiFetch(`/boards/posts/${state.reportingPostId}/report`, {
        method: "POST",
        body: { reason: el["report-reason-select"].value },
      });
      closeReportModal();
      showToast(data.message || "Report submitted.", data.is_hidden ? "info" : "success", 4800);
      await loadBoardPosts();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["report-error"], err.message || "Could not submit report.");
      }
    } finally {
      el["btn-submit-report"].disabled = false;
    }
  }

  // ==========================================================================
  // Dashboard 3: My Profile — Custom SVG Avatar & Player Card
  // ==========================================================================
  function renderAvatarChipRow(container, options, selectedKey, onSelect) {
    if (!container) return;
    container.textContent = "";
    (options || []).forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "avatar-chip";
      const isSelected = opt.key === selectedKey;
      if (isSelected) btn.classList.add("selected");
      btn.setAttribute("aria-pressed", String(isSelected));
      if (opt.hex) {
        const dot = document.createElement("span");
        dot.className = "swatch-dot";
        if (opt.accent_hex) {
          dot.style.background = `linear-gradient(135deg, ${opt.hex} 60%, ${opt.accent_hex} 60%)`;
        } else {
          dot.style.backgroundColor = opt.hex;
        }
        btn.appendChild(dot);
      }
      const txt = document.createElement("span");
      txt.textContent = opt.label;
      btn.appendChild(txt);
      btn.addEventListener("click", () => onSelect(opt.key));
      container.appendChild(btn);
    });
  }

  function handleAvatarGenderChange(nextGender) {
    const targetGender = nextGender === "male" ? "male" : "female";
    const current = window.normalizeAvatarConfig(state.avatarDraft);
    if (current.gender === targetGender) return;

    // Remember the current gender's picks during this session
    state.avatarMemoryByGender[current.gender] = { ...current };

    // Restore saved picks for the target gender or fall back to its valid preset #1
    const base =
      state.avatarMemoryByGender[targetGender] ||
      window.TamaCatalog.getDefaultAvatarConfig(targetGender);

    state.avatarDraft = window.normalizeAvatarConfig({
      ...base,
      gender: targetGender,
      skinTone: current.skinTone,
      eyewear: current.eyewear,
    });
    state.avatarMemoryByGender[targetGender] = { ...state.avatarDraft };

    renderAvatarBuilderControls();
    renderAvatarPreviews();
  }

  function updateAvatarDraftField(field, value) {
    state.avatarDraft = window.normalizeAvatarConfig({
      ...state.avatarDraft,
      [field]: value,
    });
    state.avatarMemoryByGender[state.avatarDraft.gender] = { ...state.avatarDraft };
    renderAvatarBuilderControls();
    renderAvatarPreviews();
  }

  function renderAvatarBuilderControls() {
    state.avatarDraft = window.normalizeAvatarConfig(state.avatarDraft);
    const opts = window.TamaCatalog.getAvatarOptionsForGender(state.avatarDraft.gender);

    renderAvatarChipRow(
      el["avatar-gender-options"],
      opts.gender,
      state.avatarDraft.gender,
      handleAvatarGenderChange
    );
    renderAvatarChipRow(
      el["avatar-skin-options"],
      opts.skinTone,
      state.avatarDraft.skinTone,
      (k) => updateAvatarDraftField("skinTone", k)
    );
    renderAvatarChipRow(
      el["avatar-hair-options"],
      opts.hairstyle,
      state.avatarDraft.hairstyle,
      (k) => updateAvatarDraftField("hairstyle", k)
    );
    renderAvatarChipRow(
      el["avatar-hair-color-options"],
      opts.hairColor,
      state.avatarDraft.hairColor,
      (k) => updateAvatarDraftField("hairColor", k)
    );
    renderAvatarChipRow(
      el["avatar-attire-options"],
      opts.attire,
      state.avatarDraft.attire,
      (k) => updateAvatarDraftField("attire", k)
    );
    renderAvatarChipRow(
      el["avatar-attire-color-options"],
      opts.attireColor,
      state.avatarDraft.attireColor,
      (k) => updateAvatarDraftField("attireColor", k)
    );
    renderAvatarChipRow(
      el["avatar-eyewear-options"],
      opts.eyewear,
      state.avatarDraft.eyewear,
      (k) => updateAvatarDraftField("eyewear", k)
    );
    renderAvatarChipRow(
      el["avatar-headgear-options"],
      opts.headgear,
      state.avatarDraft.headgear,
      (k) => updateAvatarDraftField("headgear", k)
    );
  }

  function renderAvatarPreviews() {
    const normalized = window.normalizeAvatarConfig(state.avatarDraft);
    el["profile-avatar-preview"].innerHTML = window.renderAvatarSVG(normalized, 172);
    el["nav-avatar-thumb"].innerHTML = window.renderAvatarSVG(normalized, 26);
    el["net-preview-avatar"].innerHTML = window.renderAvatarSVG(normalized, 72);
  }

  function updateNetworkingCardPreview() {
    const name = el["profile-display-name"].value.trim() || "Player";
    const role = el["net-job-role"].value.trim();
    const industry = el["net-industry"].value.trim();
    const city = el["net-area-city"].value.trim();
    const goal = el["net-goal"].value || "Good Vibes Only";
    const bio = el["net-bio"].value.trim();

    el["net-bio-count"].textContent = `${bio.length} / 240`;
    el["net-preview-name"].textContent = name;
    el["net-preview-goal"].textContent = goal;

    const parts = [role, industry, city].filter(Boolean);
    el["net-preview-meta"].textContent = parts.length
      ? parts.join(" · ")
      : "Optional details appear here";
    el["net-preview-bio"].textContent =
      bio || (el["net-show-toggle"].checked ? "Visible in Fortune World!" : "Private — toggle on above to share.");
  }

  function syncProfileDashboardFromState() {
    const prof = state.profile || {};
    const net = prof.networking_profile || {};
    el["profile-display-name"].value = prof.display_name || "";
    el["net-show-toggle"].checked = Boolean(net.show_on_fortune_world);
    el["net-job-role"].value = net.job_role || "";
    el["net-industry"].value = net.industry || "";
    el["net-area-city"].value = net.area_city || "";
    el["net-goal"].value = net.networking_goal || "Good Vibes Only";
    el["net-bio"].value = net.bio || "";

    // Home Origin & Current Location display
    const homeId = getHomeRegionId();
    const curId = getCurrentRegionId();
    const homeInfo = homeId ? window.TamaCatalog.getPlazaById(homeId) : null;
    const curInfo = window.TamaCatalog.getPlazaById(curId);
    const homeLocked = Boolean(prof.home_region_locked && homeId);

    if (el["profile-home-region-text"]) {
      el["profile-home-region-text"].textContent = homeInfo
        ? `${homeInfo.icon || homeInfo.flag} ${homeInfo.name} · ${homeInfo.sanctuary_name || homeInfo.hub}`
        : "Not set yet";
    }
    if (el["profile-current-region-text"] && curInfo) {
      el["profile-current-region-text"].textContent =
        `${curInfo.icon || curInfo.flag} ${curInfo.name} · ${curInfo.sanctuary_name || curInfo.hub}`;
    }
    if (el["profile-set-home-wrap"]) {
      el["profile-set-home-wrap"].classList.toggle("hidden", homeLocked);
    }

    renderAvatarBuilderControls();
    renderAvatarPreviews();
    updateNetworkingCardPreview();
  }

  async function handleSetHomeRegion() {
    hideInlineAlert(el["profile-origin-feedback"]);
    const chosen = el["profile-home-region-select"].value;
    if (!chosen) return;
    el["btn-set-home-region"].disabled = true;
    try {
      const data = await apiFetch("/profile/home-region", {
        method: "POST",
        body: { home_region: chosen },
      });
      if (data.profile) {
        state.profile = data.profile;
        renderProfileBar();
      }
      await loadWorldRegions();
      showInlineAlert(
        el["profile-origin-feedback"],
        data.message || "Home Origin saved!",
        "success"
      );
      showToast(data.message || "Home Origin confirmed!", "success");
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["profile-origin-feedback"], err.message || "Could not set Home Origin.");
      }
    } finally {
      el["btn-set-home-region"].disabled = false;
    }
  }

  async function handleSaveAvatarProfile() {
    hideInlineAlert(el["profile-avatar-feedback"]);
    el["btn-save-avatar"].disabled = true;
    try {
      const normalized = window.normalizeAvatarConfig(state.avatarDraft);
      const data = await apiFetch("/profile", {
        method: "PATCH",
        body: {
          display_name: el["profile-display-name"].value.trim(),
          avatar_config: normalized,
        },
      });
      state.profile = data.profile || state.profile;
      renderProfileBar();
      if (state.plazaChannel && typeof state.plazaChannel.track === "function") {
        try {
          await state.plazaChannel.track(buildSelfPresencePayload());
        } catch (_) {
          // Non-fatal if realtime presence is offline.
        }
      }
      showInlineAlert(el["profile-avatar-feedback"], "Avatar saved!", "success");
      showToast("Saved your new avatar!", "success");
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["profile-avatar-feedback"], err.message || "Could not save avatar.");
      }
    } finally {
      el["btn-save-avatar"].disabled = false;
    }
  }

  async function handleSaveNetworkingProfile(event) {
    event.preventDefault();
    hideInlineAlert(el["profile-net-feedback"]);
    el["btn-save-networking"].disabled = true;
    try {
      const data = await apiFetch("/profile", {
        method: "PATCH",
        body: {
          networking_profile: {
            show_on_fortune_world: Boolean(el["net-show-toggle"].checked),
            job_role: el["net-job-role"].value.trim(),
            industry: el["net-industry"].value.trim(),
            area_city: el["net-area-city"].value.trim(),
            networking_goal: el["net-goal"].value,
            bio: el["net-bio"].value.trim(),
          },
        },
      });
      state.profile = data.profile || state.profile;
      renderProfileBar();
      const statusMsg = el["net-show-toggle"].checked
        ? "Player Card saved (Visible in Fortune World)."
        : "Player Card saved (Private).";
      showInlineAlert(el["profile-net-feedback"], statusMsg, "success");
      showToast(statusMsg, "success");
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["profile-net-feedback"], err.message || "Could not save Player Card.");
      }
    } finally {
      el["btn-save-networking"].disabled = false;
    }
  }

  async function handleDailyCheckin() {
    el["btn-daily-checkin"].disabled = true;
    try {
      const data = await apiFetch("/profile/checkin", { method: "POST" });
      state.profile = data.profile || state.profile;
      state.checkedInToday = true;
      state.nextCheckinReward = Number(data.next_checkin_reward || 8);
      renderProfileBar();
      showToast(data.message || `Claimed +${data.coins_earned} Golden Coins!`, "success", 4800);
      if (data.love_boosted_count > 0) {
        await loadSanctuaryPets({ autoSelectActive: false });
        if (state.activePetId) {
          await selectPet(state.activePetId, { persistActive: false });
        }
      }
    } catch (err) {
      if (!err.handledAuth) {
        showToast(err.message || "Daily check-in unavailable right now.", "info");
        await loadProfile();
      }
    }
  }

  function openAccountModal() {
    hideInlineAlert(el["account-delete-error"]);
    el["delete-account-confirm-input"].value = "";
    el["account-modal"].classList.remove("hidden");
  }

  function closeAccountModal() {
    el["account-modal"].classList.add("hidden");
    hideInlineAlert(el["account-delete-error"]);
  }

  async function handleDeleteAccountConfirm() {
    hideInlineAlert(el["account-delete-error"]);
    const typed = el["delete-account-confirm-input"].value.trim();
    if (typed !== "DELETE") {
      showInlineAlert(
        el["account-delete-error"],
        'Type "DELETE" in capital letters to permanently delete your account.'
      );
      return;
    }

    el["btn-confirm-delete-account"].disabled = true;
    try {
      const data = await apiFetch("/profile/account", { method: "DELETE" });
      closeAccountModal();
      setToken("");
      resetAppState();
      switchToAuthView();
      showToast(
        data.message || "Your account and save data have been deleted.",
        "info",
        6000
      );
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(
          el["account-delete-error"],
          err.message || "Could not delete account data."
        );
      }
    } finally {
      el["btn-confirm-delete-account"].disabled = false;
    }
  }

  function openLegalModal() {
    el["legal-modal"].classList.remove("hidden");
  }

  function closeLegalModal() {
    el["legal-modal"].classList.add("hidden");
  }

  // ==========================================================================
  // View Switching & Auth Flows
  // ==========================================================================
  // ==========================================================================
  // Guest Preview Hook (12 Landmark Lucky Species Carousel on Auth Screen)
  // ==========================================================================
  function renderGuestCarousel() {
    const speciesList = window.TamaCatalog.getSpeciesList();
    if (!speciesList.length || !el["guest-carousel-svg"]) return;

    const total = speciesList.length;
    state.guestCarouselIndex = ((state.guestCarouselIndex % total) + total) % total;
    const sp = speciesList[state.guestCarouselIndex];
    const spId = sp.id || sp.key;
    const defaults = window.TamaCatalog.getDefaultTraitsForSpecies(spId);

    el["guest-carousel-counter"].textContent = `${state.guestCarouselIndex + 1} / ${total}`;
    el["guest-carousel-svg"].innerHTML = window.renderPetSVG(
      spId,
      defaults.trait_primary,
      defaults.trait_secondary,
      defaults.trait_tertiary,
      defaults.collar_color,
      204,
      { gender: state.guestCarouselIndex % 2 === 0 ? "female" : "male", stage: "mature" }
    );
    el["guest-carousel-name"].textContent = sp.name || sp.label;
    el["guest-carousel-region"].textContent = sp.region || "Kounkaie";

    if (sp.active_period === "balanced") {
      el["guest-carousel-period"].textContent = "☯ All-Day Charm";
    } else if (sp.active_period === "night") {
      el["guest-carousel-period"].textContent = "🌙 Night Charm (+25%)";
    } else {
      el["guest-carousel-period"].textContent = "☀ Day Charm (+25%)";
    }

    el["guest-carousel-meaning"].textContent = sp.modern_meaning || sp.lucky_story || "";

    const dotsWrap = el["guest-carousel-dots"];
    dotsWrap.textContent = "";
    speciesList.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "guest-dot-btn";
      if (idx === state.guestCarouselIndex) btn.classList.add("active");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(idx === state.guestCarouselIndex));
      btn.title = item.name || item.label;
      // Short crisp display name inside compact 12-species strip
      const shortName = String(item.name || item.label)
        .replace('Orange Tabby "Oyen"', "Oyen")
        .replace("Calico Maneki Cat", "Maneki")
        .replace("Koi / Ryukin Goldfish", "Koi Fish")
        .replace("Pembroke Corgi", "Corgi")
        .replace("Scottish Fold", "Fold Cat")
        .replace("Golden Arowana", "Arowana")
        .replace("Sugar Glider", "Glider")
        .replace("Pygmy Hedgehog", "Hedgehog")
        .replace("Star Tortoise", "Tortoise")
        .replace("Lop Rabbit", "Rabbit")
        .replace("Shiba Inu", "Shiba")
        .replace("Pomeranian", "Pom");
      btn.textContent = shortName;
      btn.addEventListener("click", () => {
        state.guestCarouselIndex = idx;
        renderGuestCarousel();
        restartGuestCarouselAuto();
      });
      dotsWrap.appendChild(btn);
    });
  }

  function stepGuestCarousel(delta) {
    state.guestCarouselIndex += delta;
    renderGuestCarousel();
    restartGuestCarouselAuto();
  }

  function stopGuestCarouselAuto() {
    if (state.guestCarouselTimer) {
      window.clearInterval(state.guestCarouselTimer);
      state.guestCarouselTimer = null;
    }
  }

  function restartGuestCarouselAuto() {
    stopGuestCarouselAuto();
    if (!el["auth-view"] || el["auth-view"].classList.contains("hidden")) return;
    state.guestCarouselTimer = window.setInterval(() => {
      if (!el["auth-view"].classList.contains("hidden")) {
        state.guestCarouselIndex += 1;
        renderGuestCarousel();
      }
    }, 5500);
  }

  function handleGuestCtaSignup() {
    setAuthMode("signup");
    if (el["auth-card"]) {
      el["auth-card"].classList.remove("auth-card-pulse");
      void el["auth-card"].offsetWidth;
      el["auth-card"].classList.add("auth-card-pulse");
      el["auth-card"].scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (el["auth-email"]) {
      el["auth-email"].focus();
    }
  }

  function switchToAuthView() {
    leavePlazaRealtime();
    state.activePlazaId = null;
    el["auth-view"].classList.remove("hidden");
    el["app-view"].classList.add("hidden");
    el["header-auth-actions"].classList.add("hidden");
    el["header-active-pill"].classList.add("hidden");
    el["main-nav-bar"].classList.add("hidden");
    closeStudioModal();
    closeWishRevealModal();
    closeReleaseModal();
    closeAccountModal();
    closeLevelupModal();
    closeVisitorModal();
    closeBlessModal();
    closeReportModal();
    closeGiftSendModal();
    closeGiftsInboxModal();
    renderGuestCarousel();
    restartGuestCarouselAuto();
  }

  function switchToAppView() {
    stopGuestCarouselAuto();
    el["auth-view"].classList.add("hidden");
    el["app-view"].classList.remove("hidden");
    el["header-auth-actions"].classList.remove("hidden");
    el["main-nav-bar"].classList.remove("hidden");
    setActiveDashboard(state.activeDashboard || "sanctuary");
  }

  function setAuthMode(mode) {
    state.authMode = mode;
    const isLogin = mode === "login";
    el["auth-tab-login"].classList.toggle("active", isLogin);
    el["auth-tab-login"].setAttribute("aria-selected", String(isLogin));
    el["auth-tab-signup"].classList.toggle("active", !isLogin);
    el["auth-tab-signup"].setAttribute("aria-selected", String(!isLogin));

    el["signup-home-region-wrap"].classList.toggle("hidden", isLogin);
    el["signup-consent-wrap"].classList.toggle("hidden", isLogin);
    el["btn-forgot-password"].classList.toggle("hidden", !isLogin);
    // Keep mandatory consent checkbox strictly UNCHECKED by default on Sign-Up!
    el["auth-consent-checkbox"].checked = false;

    el["btn-auth-submit"].textContent = isLogin
      ? "Enter Kounkaie ▶"
      : "Create Account ★";
    el["auth-password"].setAttribute(
      "autocomplete",
      isLogin ? "current-password" : "new-password"
    );
    hideInlineAlert(el["auth-feedback"]);
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    hideInlineAlert(el["auth-feedback"]);

    const email = el["auth-email"].value.trim().toLowerCase();
    const password = el["auth-password"].value;

    if (!email || !email.includes("@") || !email.includes(".")) {
      showInlineAlert(el["auth-feedback"], "Please enter a valid email address.");
      el["auth-email"].focus();
      return;
    }
    if (password.length < 6) {
      showInlineAlert(el["auth-feedback"], "Password must be at least 6 characters long.");
      el["auth-password"].focus();
      return;
    }

    if (state.authMode === "signup" && !el["auth-consent-checkbox"].checked) {
      showInlineAlert(
        el["auth-feedback"],
        "Please agree to our Terms of Service & Privacy Policy to sign up."
      );
      el["auth-consent-checkbox"].focus();
      return;
    }

    const endpoint = state.authMode === "login" ? "/auth/login" : "/auth/signup";
    const selectedHome =
      (el["auth-home-region"] && el["auth-home-region"].value) ||
      window.TamaCatalog.suggestRegionFromBrowserLocale();
    const payload =
      state.authMode === "signup"
        ? {
            email,
            password,
            consent_accepted: true,
            consent_version: CONSENT_VERSION,
            home_region: selectedHome,
          }
        : { email, password };

    el["btn-auth-submit"].disabled = true;
    el["btn-auth-submit"].textContent =
      state.authMode === "login" ? "Signing in…" : "Creating account…";

    try {
      const data = await apiFetch(endpoint, {
        method: "POST",
        body: payload,
        skipAuth: true,
      });

      if (data && data.access_token) {
        setToken(data.access_token);
        el["auth-password"].value = "";
        showToast("Welcome to Tama-Neko 2: Kounkaie!", "success");
        await enterAuthenticatedApp();
      } else if (data && data.needs_email_confirmation) {
        showInlineAlert(
          el["auth-feedback"],
          data.message || "Account created! Confirm your email, then log in.",
          "success"
        );
        setAuthMode("login");
      } else {
        showInlineAlert(el["auth-feedback"], "Authentication succeeded without a session token.");
      }
    } catch (err) {
      showInlineAlert(el["auth-feedback"], err.message || "Authentication failed.");
    } finally {
      el["btn-auth-submit"].disabled = false;
      setAuthMode(state.authMode);
    }
  }

  function handleLogout() {
    setToken("");
    resetAppState();
    switchToAuthView();
    showToast("Signed out of Tama-Neko 2.", "info");
  }

  async function enterAuthenticatedApp() {
    switchToAppView();
    await Promise.all([ensureCatalogLoaded(), loadProfile()]);
    await Promise.all([refreshOwnedComboIndex(), loadWorldRegions(), loadGifts()]);
    await loadSanctuaryPets({ autoSelectActive: true });
  }

  // ==========================================================================
  // My Sanctuary Companions Strip
  // ==========================================================================
  async function refreshOwnedComboIndex() {
    try {
      const data = await apiFetch("/pets?sort=combo_id");
      const map = new Map();
      (data.pets || []).forEach((pet) => {
        map.set(Number(pet.combo_id), { id: pet.id, name: pet.name });
      });
      state.allOwnedCombos = map;
      state.collectedCount = Number(data.collected_unique_combos ?? map.size);
      updateCollectionBadge();
    } catch (_) {
      // Main loader handles errors.
    }
  }

  function getGenderMeta(pet) {
    const isMale = pet && String(pet.gender || "female").toLowerCase() === "male";
    return {
      key: isMale ? "male" : "female",
      symbol: isMale ? "♂" : "♀",
      cls: isMale ? "gender-male" : "gender-female",
      label: isMale ? "Male" : "Female",
    };
  }

  function getPetAgeInfo(pet) {
    if (pet && pet.age_info && pet.age_info.stage_key) {
      return pet.age_info;
    }
    return window.TamaCatalog.computePetAgeInfo(
      (pet && (pet.adopted_at || pet.created_at)) || null
    );
  }

  function updateCollectionBadge() {
    const maxPets = window.TamaCatalog.MAX_OWNED_PETS || 8;
    const owned = state.adoptionEligibility
      ? Number(state.adoptionEligibility.owned_count ?? state.collectedCount)
      : state.collectedCount;
    el["collection-progress-badge"].textContent = `${owned} / ${maxPets} Companions`;

    const gatePill = el["adoption-gate-pill"];
    if (!gatePill) return;
    const elig = state.adoptionEligibility;
    if (!elig) {
      gatePill.textContent = "Ready to Adopt";
      gatePill.className = "pixel-badge badge-emerald";
      return;
    }
    if (elig.at_cap) {
      gatePill.textContent = `Sanctuary Full (${owned}/${maxPets})`;
      gatePill.className = "pixel-badge badge-gold";
    } else if (elig.can_adopt) {
      gatePill.textContent =
        owned === 0 ? "1st Companion Open!" : `Slot #${elig.next_slot} Ready!`;
      gatePill.className = "pixel-badge badge-emerald";
    } else if (!elig.cooldown_ready) {
      gatePill.textContent = `Next Adopt: ${elig.cooldown_remaining_label}`;
      gatePill.className = "pixel-badge badge-sky";
    } else if (!elig.love_ready) {
      gatePill.textContent = `Need ${elig.required_love_hearts} ❤️ on Main Pet`;
      gatePill.className = "pixel-badge badge-gold";
    }
  }

  async function loadSanctuaryPets(options = {}) {
    const { autoSelectActive = false } = options;
    hideInlineAlert(el["sanctuary-error"]);

    const params = new URLSearchParams();
    const q = el["sanctuary-search"].value.trim();
    const species = el["sanctuary-species-filter"].value;
    const sort = el["sanctuary-sort"].value || "newest";

    if (q) params.set("q", q);
    if (species) params.set("species", species);
    params.set("sort", sort);

    try {
      const data = await apiFetch(`/pets?${params.toString()}`);
      state.pets = Array.isArray(data.pets) ? data.pets : [];
      state.collectedCount = Number(data.collected_unique_combos ?? state.pets.length);
      if (data.adoption_eligibility) {
        state.adoptionEligibility = data.adoption_eligibility;
      }
      updateCollectionBadge();

      if (!q && !species) {
        const map = new Map();
        state.pets.forEach((pet) => map.set(Number(pet.combo_id), { id: pet.id, name: pet.name }));
        state.allOwnedCombos = map;
      }

      if (autoSelectActive) {
        const currentMatch = state.pets.find((p) => p.id === state.activePetId);
        const activeFlagged = state.pets.find((p) => p.is_active);
        const chosen = currentMatch || activeFlagged || state.pets[0] || null;
        if (chosen) {
          await selectPet(chosen.id, { persistActive: false });
        } else {
          state.activePetId = null;
          state.activePet = null;
          renderActivePetEmpty();
        }
      }

      renderSanctuaryCards();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["sanctuary-error"], err.message || "Failed to load sanctuary companions.");
      }
    }
  }

  function renderSanctuaryCards() {
    const container = el["sanctuary-cards"];
    container.textContent = "";

    const hasFilters = Boolean(
      el["sanctuary-search"].value.trim() || el["sanctuary-species-filter"].value
    );

    if (state.pets.length === 0) {
      el["sanctuary-empty"].classList.remove("hidden");
      el["sanctuary-empty-text"].textContent = hasFilters
        ? "No companions match that search or filter."
        : "No companions yet—visit the Wishing Bowl to meet your first friend!";
      el["btn-empty-adopt"].classList.toggle("hidden", hasFilters);
      return;
    }

    el["sanctuary-empty"].classList.add("hidden");

    state.pets.forEach((pet) => {
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "companion-slot";
      if (pet.id === state.activePetId) slot.classList.add("active");
      slot.title = `${pet.name} (${window.TamaCatalog.formatComboId(pet.combo_id)} · ${pet.appearance_code})`;

      const ring = document.createElement("div");
      ring.className = "companion-portrait-ring";

      if (pet.id === state.activePetId) {
        const pin = document.createElement("span");
        pin.className = "companion-slot-active-pin";
        pin.setAttribute("aria-hidden", "true");
        ring.appendChild(pin);
      }

      const gMeta = getGenderMeta(pet);
      const ageInfo = getPetAgeInfo(pet);

      const svgWrap = document.createElement("div");
      svgWrap.className = "companion-portrait-svg";
      svgWrap.innerHTML = window.renderPetSVG(
        pet.species,
        pet.trait_primary,
        pet.trait_secondary,
        pet.trait_tertiary,
        pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
        62,
        { gender: gMeta.key, stage: ageInfo.stage_key }
      );
      ring.appendChild(svgWrap);

      const lvPill = document.createElement("span");
      lvPill.className = "companion-slot-lv";
      lvPill.textContent = `LV.${getPetLevel(pet)}`;
      ring.appendChild(lvPill);

      if (pet.is_main_pet) {
        const mainPin = document.createElement("span");
        mainPin.className = "companion-slot-main";
        mainPin.textContent = "👑";
        mainPin.title = "Main Pet";
        ring.appendChild(mainPin);
      }

      if (pet.is_favorite) {
        const fav = document.createElement("span");
        fav.className = "companion-slot-fav";
        fav.textContent = "★";
        fav.title = "Favorite companion";
        ring.appendChild(fav);
      }

      const nameRow = document.createElement("span");
      nameRow.className = "companion-slot-name-row";

      const nameEl = document.createElement("span");
      nameEl.className = "companion-slot-name";
      nameEl.textContent = pet.name;

      const genderEl = document.createElement("span");
      genderEl.className = `companion-slot-gender ${gMeta.cls}`;
      genderEl.textContent = gMeta.symbol;
      genderEl.title = gMeta.label;

      nameRow.appendChild(nameEl);
      nameRow.appendChild(genderEl);

      const numEl = document.createElement("span");
      numEl.className = "companion-slot-num";
      numEl.textContent = ageInfo.stage_label;

      slot.appendChild(ring);
      slot.appendChild(nameRow);
      slot.appendChild(numEl);

      slot.addEventListener("click", () => {
        selectPet(pet.id, { persistActive: !pet.is_active });
      });

      container.appendChild(slot);
    });

    const addSlot = document.createElement("button");
    addSlot.type = "button";
    addSlot.className = "companion-slot companion-slot-add";
    addSlot.title = "Open Wishing Bowl Adoption";

    const addRing = document.createElement("div");
    addRing.className = "companion-portrait-ring";
    addRing.textContent = "🪙";

    const addLabel = document.createElement("span");
    addLabel.className = "companion-slot-name";
    addLabel.textContent = "Wish";

    const addSub = document.createElement("span");
    addSub.className = "companion-slot-num";
    addSub.textContent = "12 SPECIES";

    addSlot.appendChild(addRing);
    addSlot.appendChild(addLabel);
    addSlot.appendChild(addSub);
    addSlot.addEventListener("click", () => openStudioModal("adopt"));
    container.appendChild(addSlot);
  }

  async function selectPet(petId, options = {}) {
    const { persistActive = true } = options;
    state.activePetId = petId;
    state.editingFactId = null;
    disarmClearChat();
    hideInlineAlert(el["pet-panel-error"]);
    hideInlineAlert(el["chat-error"]);

    try {
      if (persistActive) {
        const patchData = await apiFetch(`/pets/${petId}`, {
          method: "PATCH",
          body: { is_active: true },
        });
        if (patchData && patchData.pet) {
          state.pets = state.pets.map((p) =>
            p.id === petId ? patchData.pet : { ...p, is_active: false }
          );
        }
      }

      const [detail, msgData, factData, logData] = await Promise.all([
        apiFetch(`/pets/${petId}`),
        apiFetch(`/pets/${petId}/messages?limit=50`),
        fetchFactsForActivePet(petId),
        apiFetch(`/pets/${petId}/logs`),
      ]);

      state.activePet = detail;
      state.cooldownsSyncedAtMs = Date.now();
      state.messages = ((msgData && msgData.messages) || []).map((msg) => ({
        ...msg,
        is_lucky_insight:
          Boolean(msg.is_lucky_insight) || state.luckyInsightMessageIds.has(msg.id),
      }));
      state.facts = (factData && factData.facts) || [];
      state.logs = (logData && logData.logs) || [];

      renderSanctuaryCards();
      renderActivePetPanel();
      renderChatMessages();
      renderFactsList();
      renderCareLogs();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["pet-panel-error"], err.message || "Failed to load companion details.");
      }
    }
  }

  // ==========================================================================
  // Active Companion Habitat, Cooldown Labels & Golden Level-Up Modal
  // ==========================================================================
  function renderActivePetEmpty() {
    el["no-pet-stage"].classList.remove("hidden");
    el["active-pet-content"].classList.add("hidden");
    el["pet-traits-panel"].classList.add("hidden");
    el["header-active-pill"].classList.add("hidden");

    el["chat-pet-name"].textContent = "Select a Companion";
    el["chat-pet-gender"].classList.add("hidden");
    el["chat-input"].disabled = true;
    el["btn-chat-send"].disabled = true;
    el["btn-clear-chat"].disabled = true;

    el["chat-messages"].textContent = "";
    const emptyChat = document.createElement("div");
    emptyChat.className = "dialogue-empty";
    emptyChat.textContent =
      "Visit the Wishing Bowl to meet your first companion!";
    el["chat-messages"].appendChild(emptyChat);

    state.facts = [];
    state.logs = [];
    renderFactsList();
    renderCareLogs();
  }

  function renderPetTraitsPanel(pet) {
    if (!pet) {
      el["pet-traits-panel"].classList.add("hidden");
      return;
    }
    el["pet-traits-panel"].classList.remove("hidden");
    const primaryName = pet.primary_trait || "Prosperous";
    el["pet-primary-trait-badge"].textContent = `★ Primary: ${primaryName}`;

    const grid = el["pet-traits-grid"];
    grid.textContent = "";

    const traitList =
      Array.isArray(pet.trait_progress) && pet.trait_progress.length
        ? pet.trait_progress
        : window.TamaCatalog.getLuckyTraitsList().map((meta) => ({
            name: meta.key,
            label: meta.label,
            icon: meta.icon,
            color: meta.color,
            level: Number((pet.traits_json && pet.traits_json[meta.key]) || 1),
            max_level: window.TamaCatalog.MAX_TRAIT_LEVEL,
            xp: Number((pet.trait_xp_json && pet.trait_xp_json[meta.key]) || 0),
            xp_per_level: window.TamaCatalog.TRAIT_XP_PER_LEVEL,
            is_primary: meta.key === primaryName,
          }));

    traitList.forEach((tr) => {
      const card = document.createElement("div");
      card.className = "trait-card";
      if (tr.is_primary) card.classList.add("trait-card-primary");

      const top = document.createElement("div");
      top.className = "trait-card-top";

      const nameEl = document.createElement("span");
      nameEl.className = "trait-name";
      nameEl.textContent = `${tr.icon || "✨"} ${tr.label || tr.name}${tr.is_primary ? " ★" : ""}`;

      const lvEl = document.createElement("span");
      lvEl.className = "trait-level-tag";
      lvEl.textContent = `LV.${tr.level}/${tr.max_level || 30}`;

      top.appendChild(nameEl);
      top.appendChild(lvEl);

      const track = document.createElement("div");
      track.className = "trait-bar-track";
      const fill = document.createElement("div");
      fill.className = "trait-bar-fill";
      const pct =
        tr.level >= (tr.max_level || 30)
          ? 100
          : Math.min(100, Math.round((Number(tr.xp || 0) / Number(tr.xp_per_level || 30)) * 100));
      fill.style.width = `${pct}%`;
      fill.style.backgroundColor = tr.color || "#f59e0b";
      track.appendChild(fill);

      const foot = document.createElement("div");
      foot.className = "trait-card-foot";
      const xpTxt = document.createElement("span");
      xpTxt.textContent =
        tr.level >= (tr.max_level || 30)
          ? "MAX"
          : `${tr.xp || 0} / ${tr.xp_per_level || 30} XP`;
      const tagTxt = document.createElement("span");
      tagTxt.textContent = tr.is_primary ? "Primary (+Bonus)" : "Lucky Trait";
      foot.appendChild(xpTxt);
      foot.appendChild(tagTxt);

      card.appendChild(top);
      card.appendChild(track);
      card.appendChild(foot);
      grid.appendChild(card);
    });
  }

  function renderCareButtonLabels() {
    const pet = state.activePet;
    if (!pet) return;
    const cs = pet.care_status || {};
    const elapsedSec = Math.floor((Date.now() - state.cooldownsSyncedAtMs) / 1000);

    const feedsLeft = Number(cs.feeds_remaining ?? 8);
    const feedMax = Number(cs.daily_feed_max ?? 8);
    el["care-feed-sub"].textContent =
      feedsLeft > 0 ? `+13 · ${feedsLeft}/${feedMax} left` : `Full (0/${feedMax} today)`;

    const playRest = Math.max(0, Number(cs.play_rest_remaining_seconds || 0) - elapsedSec);
    const playBurst = Number(cs.play_burst_count || 0);
    el["care-play-sub"].textContent =
      playRest > 0 ? `Rest ${formatShortCountdown(playRest)}` : `+8 · ${playBurst}/3 play`;

    const focusCd = Math.max(0, Number(cs.focus_cooldown_remaining_seconds || 0) - elapsedSec);
    el["care-focus-sub"].textContent =
      focusCd > 0 ? `Wait ${formatShortCountdown(focusCd)}` : "+6 · Ready";

    const petCd = Math.max(0, Number(cs.pet_cooldown_remaining_seconds || 0) - elapsedSec);
    el["care-pet-sub"].textContent =
      petCd > 0 ? `Pat OK (${petCd}s)` : "+3 · Ready";
  }

  function renderActivePetPanel() {
    const pet = state.activePet;
    if (!pet) {
      renderActivePetEmpty();
      return;
    }

    el["no-pet-stage"].classList.add("hidden");
    el["active-pet-content"].classList.remove("hidden");

    const level = getPetLevel(pet);
    const affinity = Math.max(0, Math.min(100, Number(pet.affinity ?? 50)));
    const collar = pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR;
    const gMeta = getGenderMeta(pet);
    const ageInfo = getPetAgeInfo(pet);
    const naturalStage = ageInfo.stage_key;
    const serialNum = Number(pet.catalog_serial || pet.combo_id || 1);
    const nativeRegId = pet.native_region || window.TamaCatalog.getNativeRegionForSerial(serialNum);
    const nativeRegInfo =
      pet.native_region_info || window.TamaCatalog.getPlazaById(nativeRegId);
    const nativeIcon = nativeRegInfo.icon || nativeRegInfo.flag || "📍";
    const sanctuaryName = nativeRegInfo.sanctuary_name || nativeRegInfo.hub || "Local Sanctuary";
    const hasPendingGift = Boolean(pet.has_pending_gift);
    const isMainPet = Boolean(pet.is_main_pet);

    el["header-active-pill"].classList.remove("hidden");
    el["header-active-name"].textContent = pet.name;
    el["header-active-gender"].textContent = gMeta.symbol;
    el["header-active-gender"].className = `gender-sym ${gMeta.cls}`;
    el["header-active-combo"].textContent = `${window.TamaCatalog.formatComboId(serialNum)} · LV.${level}`;

    el["pet-gender-badge"].textContent = gMeta.symbol;
    el["pet-gender-badge"].className = `gender-pill ${gMeta.cls}`;
    el["pet-gender-badge"].title = `${gMeta.label} companion`;

    if (el["pet-main-badge"]) {
      el["pet-main-badge"].classList.toggle("hidden", !isMainPet);
    }

    const spInfo = window.TamaCatalog.getSpeciesInfo(pet.species);
    const spLabel = (pet.labels && pet.labels.species) || (spInfo && spInfo.name) || pet.species;
    el["pet-species-tier-badge"].textContent = spLabel;
    el["pet-species-tier-badge"].className = "pixel-badge badge-emerald";

    el["pet-age-badge"].textContent = ageInfo.display_label;

    el["pet-combo-badge"].textContent =
      `${window.TamaCatalog.formatComboId(serialNum)} / ${window.TamaCatalog.TOTAL_COMBINATIONS.toLocaleString()}`;
    if (el["pet-native-region-badge"] && nativeRegInfo) {
      el["pet-native-region-badge"].textContent = `${nativeIcon} ${nativeRegInfo.name}`;
      el["pet-native-region-badge"].title = `Native to ${nativeRegInfo.name} · ${sanctuaryName}`;
    }
    el["pet-code-badge"].textContent = pet.appearance_code;

    el["btn-toggle-favorite"].textContent = pet.is_favorite ? "★" : "☆";
    el["btn-toggle-favorite"].classList.toggle("is-favorite", Boolean(pet.is_favorite));
    el["btn-toggle-favorite"].setAttribute("aria-pressed", String(Boolean(pet.is_favorite)));

    el["pet-svg-stage"].innerHTML = window.renderPetSVG(
      pet.species,
      pet.trait_primary,
      pet.trait_secondary,
      pet.trait_tertiary,
      collar,
      235,
      { gender: gMeta.key, stage: naturalStage }
    );

    const summary =
      (pet.labels && pet.labels.summary) ||
      `${pet.trait_primary} ${pet.trait_secondary} ${spLabel}`;
    el["pet-appearance-summary"].textContent = summary;

    // Render Love Meter (0.0 - 8.0 Hearts) & XP Speed Boost (+5% per whole heart)
    const loveScore =
      typeof pet.love_score === "number"
        ? pet.love_score
        : window.TamaCatalog.computeEffectiveLoveScore(pet.love_score, pet.last_interaction_at);
    const wholeHearts = Math.max(0, Math.min(8, Math.floor(loveScore)));
    const xpBonusPct =
      typeof pet.love_xp_bonus_pct === "number" ? pet.love_xp_bonus_pct : wholeHearts * 5;
    if (el["pet-love-text"]) {
      el["pet-love-text"].textContent = `${loveScore.toFixed(1)} / 8.0 ❤️`;
    }
    if (el["pet-love-xp-badge"]) {
      el["pet-love-xp-badge"].textContent =
        xpBonusPct > 0 ? `+${xpBonusPct}% XP Speed` : "0% XP Boost";
    }
    if (el["pet-love-hearts-row"]) {
      const row = el["pet-love-hearts-row"];
      row.textContent = "";
      for (let i = 1; i <= 8; i += 1) {
        const span = document.createElement("span");
        span.className = "love-heart-icon";
        if (loveScore >= i) {
          span.classList.add("heart-full");
          span.textContent = "❤️";
        } else if (loveScore >= i - 0.5) {
          span.classList.add("heart-half");
          span.textContent = "🩷";
        } else {
          span.classList.add("heart-empty");
          span.textContent = "🤍";
        }
        row.appendChild(span);
      }
    }

    if (el["btn-set-main-pet"]) {
      el["btn-set-main-pet"].disabled = isMainPet;
      el["btn-set-main-pet"].textContent = isMainPet ? "👑 Main Pet" : "★ Make Main Pet";
    }

    if (el["pet-pending-gift-badge"]) {
      el["pet-pending-gift-badge"].classList.toggle("hidden", !hasPendingGift);
    }
    if (el["btn-gift-pet"]) {
      const onlyOnePet = state.pets.length <= 1;
      el["btn-gift-pet"].disabled = hasPendingGift || onlyOnePet;
      el["btn-gift-pet"].textContent = hasPendingGift ? "💌 Gift Pending" : "🎁 Gift";
      el["btn-gift-pet"].title = onlyOnePet
        ? "Welcome a second companion before passing one on."
        : hasPendingGift
          ? "Gift offer already pending (up to 48h)."
          : "Pass on this companion as a Free Gift or with a Coin Thank-You";
    }
    if (el["btn-release-pet"]) {
      el["btn-release-pet"].disabled = hasPendingGift;
      el["btn-release-pet"].textContent = "🏛️ Entrust";
      el["btn-release-pet"].title = hasPendingGift
        ? "Cancel the pending gift in Gifts Inbox before entrusting to the Sanctuary."
        : `Entrust to ${sanctuaryName} for Gratis Golden Coins`;
    }

    el["pet-rename-input"].value = pet.name;

    // Level (LV. X / 88), Odds & GMT+8 Balanced/Day/Night Affinity
    const computedOdds = window.TamaCatalog.computeInsightOdds(level, affinity, pet.species);
    const oddsLabel = pet.insight_chance_label || computedOdds.label;
    const lowBond =
      typeof pet.care_penalty_active === "boolean"
        ? pet.care_penalty_active
        : computedOdds.carePenaltyActive;
    const speciesPeriod = pet.species_active_period || computedOdds.speciesPeriod || "day";
    const dayNightBonus =
      typeof pet.day_night_bonus_active === "boolean"
        ? pet.day_night_bonus_active
        : computedOdds.dayNightBonus;

    el["pet-fortune-level"].textContent = `LV. ${level} / ${window.TamaCatalog.MAX_PET_LEVEL}`;
    el["pet-insight-odds"].textContent = `Fortune Odds: ${oddsLabel}`;
    el["pet-mood-badge"].textContent = getMoodLabel(affinity);

    const dnBadge = el["pet-daynight-badge"];
    dnBadge.classList.toggle("bonus-active", Boolean(dayNightBonus));
    if (speciesPeriod === "balanced") {
      dnBadge.textContent = "☯ All-Day Charm";
    } else if (speciesPeriod === "night") {
      dnBadge.textContent = dayNightBonus
        ? "🌙 Night Boost (+25%!)"
        : "🌙 Night Friend";
    } else {
      dnBadge.textContent = dayNightBonus
        ? "☀ Day Boost (+25%!)"
        : "☀ Day Friend";
    }

    el["pet-low-bond-note"].classList.toggle("hidden", !lowBond);

    // Bond & 80-bond Level Progress
    el["pet-affinity-text"].textContent = `${affinity} / 100`;
    el["pet-affinity-bar"].style.width = `${affinity}%`;
    el["pet-affinity-track"].setAttribute("aria-valuenow", String(affinity));

    const cs = pet.care_status || {};
    const bondProg = Number(cs.bond_progress || 0);
    const bondMax = Number(cs.bond_per_level || 80);
    el["pet-level-xp-text"].textContent =
      level >= window.TamaCatalog.MAX_PET_LEVEL
        ? "Max Level Reached ★"
        : `Next LV: ${bondProg} / ${bondMax} bond`;

    const fCount = Number(pet.fact_count ?? state.facts.length);
    const mCount = Number(pet.message_count ?? state.messages.length);
    el["pet-meta-counts"].textContent =
      `${fCount} ${fCount === 1 ? "note" : "notes"} · ${mCount} ${mCount === 1 ? "chat" : "chats"}`;

    renderCareButtonLabels();
    renderPetTraitsPanel(pet);

    el["chat-pet-name"].textContent = `${pet.name} (${spLabel})`;
    el["chat-pet-gender"].textContent = gMeta.symbol;
    el["chat-pet-gender"].className = `gender-sym ${gMeta.cls}`;
    el["chat-typing-text"].textContent = `${pet.name} is listening closely…`;
    el["chat-input"].disabled = state.isSendingChat;
    el["btn-chat-send"].disabled = state.isSendingChat;
    el["btn-clear-chat"].disabled = false;
  }

  function syncPetIntoSanctuaryList(updatedPet) {
    if (!updatedPet) return;
    state.pets = state.pets.map((p) => (p.id === updatedPet.id ? { ...p, ...updatedPet } : p));
    state.allOwnedCombos.set(Number(updatedPet.combo_id), {
      id: updatedPet.id,
      name: updatedPet.name,
    });
    if (state.activePet && state.activePet.id === updatedPet.id) {
      state.activePet = { ...state.activePet, ...updatedPet };
      state.cooldownsSyncedAtMs = Date.now();
    }
    renderSanctuaryCards();
    renderActivePetPanel();
  }

  function playGoldenChime() {
    if (state.bgm && state.bgm.muted) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime + 0.03;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5]; // Soft Cmaj9 pentatonic chime

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.095;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.085, start + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.15);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 1.2);
      });

      window.setTimeout(() => {
        try {
          ctx.close();
        } catch (_) {
          // Ignore close error.
        }
      }, 2200);
    } catch (_) {
      // Gracefully ignore if browser blocks autoplay AudioContext.
    }
  }

  function openLevelupModal(pet, goldenInsight) {
    if (!pet || !goldenInsight) return;
    const gMeta = getGenderMeta(pet);
    const ageInfo = getPetAgeInfo(pet);
    const level = getPetLevel(pet);
    const spInfo = window.TamaCatalog.getSpeciesInfo(pet.species);
    const speciesLabel =
      (pet.labels && pet.labels.species) || (spInfo && spInfo.name) || pet.species;
    const collar = pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR;

    state.levelupSnapshot = {
      pet,
      petName: pet.name,
      level,
      maxLevel: window.TamaCatalog.MAX_PET_LEVEL,
      speciesLabel,
      ageDisplay: ageInfo.display_label,
      stageKey: ageInfo.stage_key,
      genderKey: gMeta.key,
      genderSymbol: gMeta.symbol,
      collarColor: collar,
      insight: goldenInsight,
    };

    el["levelup-modal-title"].textContent = `${pet.name} Reached LV. ${level}!`;
    el["levelup-gender-badge"].textContent = gMeta.symbol;
    el["levelup-gender-badge"].className = `gender-pill ${gMeta.cls}`;
    el["levelup-level-badge"].textContent = `LV. ${level} / ${window.TamaCatalog.MAX_PET_LEVEL}`;
    el["levelup-species-badge"].textContent = speciesLabel;
    el["levelup-age-badge"].textContent = ageInfo.display_label;

    // Exact SVG matching real-time age stage, gender, coat, pattern, collar, accessory
    el["levelup-pet-preview"].innerHTML = window.renderPetSVG(
      pet.species,
      pet.trait_primary,
      pet.trait_secondary,
      pet.trait_tertiary,
      collar,
      236,
      { gender: gMeta.key, stage: ageInfo.stage_key }
    );
    el["levelup-insight-text"].textContent = goldenInsight;
    el["levelup-modal"].classList.remove("hidden");
    playGoldenChime();
  }

  function closeLevelupModal() {
    el["levelup-modal"].classList.add("hidden");
  }

  async function handleSaveFortuneCard() {
    const snap = state.levelupSnapshot;
    if (!snap || !window.FortuneCardExporter) return;

    el["btn-save-fortune-card"].disabled = true;
    el["btn-save-fortune-card"].textContent = "🎨 Creating PNG…";
    try {
      const svgMarkup = window.renderPetSVG(
        snap.pet.species,
        snap.pet.trait_primary,
        snap.pet.trait_secondary,
        snap.pet.trait_tertiary,
        snap.collarColor,
        420,
        { gender: snap.genderKey, stage: snap.stageKey }
      );
      const fileName = await window.FortuneCardExporter.downloadFortuneCardPNG({
        petName: snap.petName,
        level: snap.level,
        maxLevel: snap.maxLevel,
        speciesLabel: snap.speciesLabel,
        ageDisplay: snap.ageDisplay,
        genderKey: snap.genderKey,
        insight: snap.insight,
        svgMarkup,
      });
      showToast(`Saved ${fileName} — ready for WhatsApp & Instagram!`, "success", 4800);
    } catch (err) {
      showToast(err.message || "Could not export Fortune Card PNG.", "error");
    } finally {
      el["btn-save-fortune-card"].disabled = false;
      el["btn-save-fortune-card"].textContent = "📸 Save Fortune Card";
    }
  }

  async function handleRenameSubmit(event) {
    event.preventDefault();
    if (!state.activePet) return;
    hideInlineAlert(el["pet-panel-error"]);

    const newName = el["pet-rename-input"].value.trim();
    if (!newName || newName.length > 40) {
      showInlineAlert(el["pet-panel-error"], "Name must be between 1 and 40 characters.");
      return;
    }

    el["btn-rename-pet"].disabled = true;
    try {
      const data = await apiFetch(`/pets/${state.activePet.id}`, {
        method: "PATCH",
        body: { name: newName },
      });
      syncPetIntoSanctuaryList(data.pet);
      triggerPetJoyPop(["★", "✨", "♪"]);
      showToast(`Renamed companion to "${data.pet.name}"!`, "success");
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["pet-panel-error"], err.message || "Could not rename companion.");
      }
    } finally {
      el["btn-rename-pet"].disabled = false;
    }
  }

  async function handleToggleFavorite() {
    if (!state.activePet) return;
    hideInlineAlert(el["pet-panel-error"]);
    const nextFav = !state.activePet.is_favorite;

    try {
      const data = await apiFetch(`/pets/${state.activePet.id}`, {
        method: "PATCH",
        body: { is_favorite: nextFav },
      });
      syncPetIntoSanctuaryList(data.pet);
      if (nextFav) triggerPetJoyPop(["♥", "★", "♥"]);
      showToast(
        nextFav ? `Starred ${data.pet.name} as a favorite!` : `Removed ${data.pet.name} from favorites.`,
        "info"
      );
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["pet-panel-error"], err.message || "Could not update favorite status.");
      }
    }
  }

  async function handleCareAction(action) {
    if (!state.activePet) return;
    hideInlineAlert(el["pet-panel-error"]);

    const careButtons = [
      el["btn-care-feed"],
      el["btn-care-pet"],
      el["btn-care-play"],
      el["btn-care-bless"],
    ];
    careButtons.forEach((btn) => {
      btn.disabled = true;
    });

    const joyMap = {
      feed: ["🍎", "♥", "✨", "★"],
      play: ["🪁", "♪", "★", "✨"],
      bless: ["🌿", "★", "✨", "♥"],
      pet: ["💛", "♥", "♪", "✨"],
    };

    try {
      const data = await apiFetch(`/pets/${state.activePet.id}`, {
        method: "PATCH",
        body: { action },
      });
      syncPetIntoSanctuaryList(data.pet);
      triggerPetJoyPop(joyMap[action] || ["♥", "★", "✨"]);

      if (data.bond_on_cooldown) {
        showToast(
          `Happy purrs! Petting bond ready again in ${data.cooldown_remaining_seconds || 5}s.`,
          "info",
          2200
        );
      } else {
        await loadCareLogs(state.activePet.id);
        const logNote = (data.care_log && data.care_log.note) || `Completed '${action}' care action.`;
        showToast(logNote, "success");
      }

      if (data.leveled_up && data.golden_fortune_insight) {
        triggerPetJoyPop(["★", "✨", "💛", "★"]);
        openLevelupModal(data.pet, data.golden_fortune_insight);
        // Refresh chat messages so the golden milestone insight appears in history too
        const msgData = await apiFetch(`/pets/${state.activePet.id}/messages?limit=50`);
        state.messages = (msgData && msgData.messages) || state.messages;
        if (state.messages.length > 0) {
          const newest = state.messages[state.messages.length - 1];
          if (newest && newest.role === "pet") {
            state.luckyInsightMessageIds.add(newest.id);
            newest.is_lucky_insight = true;
          }
        }
        renderChatMessages();
      }
    } catch (err) {
      if (!err.handledAuth) {
        if (err.status === 429) {
          showToast(err.message || "Action is resting right now.", "info", 4200);
          showInlineAlert(el["pet-panel-error"], err.message, "warn");
          // Sync latest cooldown timers from server
          try {
            const refreshed = await apiFetch(`/pets/${state.activePet.id}`);
            syncPetIntoSanctuaryList(refreshed);
          } catch (_) {
            // Keep current state.
          }
        } else {
          showInlineAlert(el["pet-panel-error"], err.message || "Care action failed.");
        }
      }
    } finally {
      careButtons.forEach((btn) => {
        btn.disabled = false;
      });
    }
  }

  // ==========================================================================
  // Main Pet Switching & Entrust to Local Sanctuary Confirmation Modal
  // ==========================================================================
  let _entrustTargetPet = null;

  async function handleSetMainPet() {
    if (!state.activePet || state.activePet.is_main_pet) return;
    el["btn-set-main-pet"].disabled = true;
    try {
      const data = await apiFetch(`/pets/${state.activePet.id}/set-main`, { method: "POST" });
      if (data.adoption_eligibility) {
        state.adoptionEligibility = data.adoption_eligibility;
        updateCollectionBadge();
      }
      if (data.pet) {
        state.activePet = { ...state.activePet, ...data.pet };
        state.pets = state.pets.map((p) =>
          p.id === data.pet.id ? { ...p, ...data.pet, is_main_pet: true } : { ...p, is_main_pet: false }
        );
      }
      renderSanctuaryCards();
      renderActivePetPanel();
      showToast(data.message || `👑 ${state.activePet.name} is now your Main Pet!`, "success");
    } catch (err) {
      if (!err.handledAuth) {
        showToast(err.message || "Could not switch Main Pet.", "error");
        renderActivePetPanel();
      }
    }
  }

  function openReleaseModal(explicitPet = null) {
    const pet = explicitPet || state.activePet;
    if (!pet) return;
    if (pet.has_pending_gift) {
      showToast("Cancel the pending gift in Gifts Inbox before entrusting this companion.", "info", 4200);
      return;
    }
    _entrustTargetPet = pet;
    hideInlineAlert(el["release-error"]);
    const gMeta = getGenderMeta(pet);
    const ageInfo = getPetAgeInfo(pet);
    const serialNum = Number(pet.catalog_serial || pet.combo_id || 1);
    const nativeId = pet.native_region || window.TamaCatalog.getNativeRegionForSerial(serialNum);
    const nativeInfo = pet.native_region_info || window.TamaCatalog.getPlazaById(nativeId);
    const sanctuaryName = nativeInfo.sanctuary_name || nativeInfo.hub || "Local Sanctuary";
    const nativeIcon = nativeInfo.icon || nativeInfo.flag || "🏛️";
    const gratisCoins = Number(
      pet.release_gratis_coins ??
        window.TamaCatalog.computeReleaseGratisCoins(
          getPetLevel(pet),
          pet.affinity
        )
    );

    el["release-modal-title"].textContent = `Entrust to ${sanctuaryName}?`;
    el["btn-confirm-release"].textContent = `🏛️ Entrust to ${sanctuaryName}`;
    el["release-pet-preview"].innerHTML = window.renderPetSVG(
      pet.species,
      pet.trait_primary,
      pet.trait_secondary,
      pet.trait_tertiary,
      pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
      116,
      { gender: gMeta.key, stage: ageInfo.stage_key }
    );
    el["release-pet-message"].textContent =
      `Entrust "${pet.name}" ${gMeta.symbol} (${window.TamaCatalog.formatComboId(serialNum)} / 8,888 · ${pet.appearance_code || ""}) to ${sanctuaryName}?`;
    if (el["release-gratis-banner"]) {
      el["release-gratis-banner"].textContent =
        `🪙 Thank-You Bonus: You'll receive +${gratisCoins} Gratis Golden Coins, free 1 sanctuary slot, and ${window.TamaCatalog.formatComboId(serialNum)} will wait happily at ${nativeIcon} ${sanctuaryName} (${nativeInfo.name}) for another player to adopt.`;
    }
    el["confirm-release-modal"].classList.remove("hidden");
  }

  function closeReleaseModal() {
    el["confirm-release-modal"].classList.add("hidden");
    hideInlineAlert(el["release-error"]);
    _entrustTargetPet = null;
  }

  async function handleConfirmRelease() {
    const pet = _entrustTargetPet || state.activePet;
    if (!pet) return;
    hideInlineAlert(el["release-error"]);
    el["btn-confirm-release"].disabled = true;

    const targetId = pet.id;
    const targetName = pet.name;

    try {
      const data = await apiFetch(`/pets/${targetId}`, { method: "DELETE" });
      closeReleaseModal();
      if (data.profile) {
        state.profile = data.profile;
        renderProfileBar();
      }
      if (data.adoption_eligibility) {
        state.adoptionEligibility = data.adoption_eligibility;
        updateCollectionBadge();
      }
      showToast(
        data.message ||
          `Entrusted "${targetName}" to their local Sanctuary (+${data.gratis_coins_earned || 20} Gratis Golden Coins)!`,
        "success",
        5200
      );

      await Promise.all([refreshOwnedComboIndex(), loadWorldRegions(), loadGifts()]);
      state.activePetId = data.promoted_active_pet_id || null;
      await loadSanctuaryPets({ autoSelectActive: true });
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["release-error"], err.message || "Could not entrust companion to Sanctuary.");
      }
    } finally {
      el["btn-confirm-release"].disabled = false;
    }
  }

  // ==========================================================================
  // Talk to Your Lucky Pet (Cozy Animal Sounds + Rare Lucky Insight Bubbles)
  // ==========================================================================
  function renderChatMessages() {
    const container = el["chat-messages"];
    container.textContent = "";

    if (!state.activePet) {
      renderActivePetEmpty();
      return;
    }

    if (state.messages.length === 0) {
      const empty = document.createElement("div");
      empty.className = "dialogue-empty";
      empty.textContent = `${state.activePet.name} is relaxing in the meadow! Say hello or share your day.`;
      container.appendChild(empty);
      return;
    }

    state.messages.forEach((msg) => {
      const isUser = msg.role === "user";
      const isLucky = !isUser && Boolean(msg.is_lucky_insight);

      const row = document.createElement("div");
      row.className = `chat-row ${isUser ? "role-user" : "role-pet"}`;

      const bubble = document.createElement("div");
      bubble.className = isLucky ? "chat-bubble chat-bubble-insight" : "chat-bubble";

      if (isLucky) {
        const insightHeader = document.createElement("div");
        insightHeader.className = "chat-insight-banner";
        insightHeader.textContent = "✨ Daily Fortune";
        bubble.appendChild(insightHeader);

        const bodyDiv = document.createElement("div");
        bodyDiv.textContent = msg.content;
        bubble.appendChild(bodyDiv);
      } else {
        bubble.textContent = msg.content;
      }

      row.appendChild(bubble);

      const meta = document.createElement("div");
      meta.className = "chat-meta";

      const sender = document.createElement("span");
      sender.textContent = isUser ? "You" : state.activePet.name;
      meta.appendChild(sender);

      if (msg.created_at) {
        const time = document.createElement("span");
        time.textContent = formatTimestamp(msg.created_at);
        meta.appendChild(time);
      }

      if (isLucky) {
        const insightPill = document.createElement("span");
        insightPill.className = "chat-tag-insight";
        insightPill.textContent = "✨ Daily Fortune";
        meta.appendChild(insightPill);
      }

      if (!isUser && msg.used_fallback) {
        const fbBadge = document.createElement("span");
        fbBadge.className = "chat-tag-fallback";
        fbBadge.textContent = "OFFLINE";
        meta.appendChild(fbBadge);
      }

      if (!isUser && msg.saved_fact_id) {
        const memBadge = document.createElement("span");
        memBadge.className = "chat-tag-memory";
        memBadge.textContent = "NOTE SAVED";
        meta.appendChild(memBadge);
      }

      row.appendChild(meta);
      container.appendChild(row);
    });

    container.scrollTop = container.scrollHeight;
  }

  async function handleChatSubmit(event) {
    event.preventDefault();
    if (!state.activePet || state.isSendingChat) return;
    hideInlineAlert(el["chat-error"]);

    const message = el["chat-input"].value.trim();
    if (!message) return;

    const petId = state.activePet.id;
    state.isSendingChat = true;
    el["chat-input"].value = "";
    el["chat-input"].disabled = true;
    el["btn-chat-send"].disabled = true;
    el["chat-typing-indicator"].classList.remove("hidden");

    const tempId = `temp-${Date.now()}`;
    state.messages.push({
      id: tempId,
      role: "user",
      content: message,
      created_at: new Date().toISOString(),
    });
    renderChatMessages();

    try {
      const data = await apiFetch(`/pets/${petId}/chat`, {
        method: "POST",
        body: { message },
      });

      const tempIdx = state.messages.findIndex((m) => m.id === tempId);
      if (tempIdx >= 0) {
        state.messages[tempIdx].id = data.user_message_id;
      }

      const isLucky = Boolean(data.is_lucky_insight);
      if (isLucky && data.pet_message_id) {
        state.luckyInsightMessageIds.add(data.pet_message_id);
      }

      state.messages.push({
        id: data.pet_message_id,
        role: "pet",
        content: data.reply,
        used_fallback: Boolean(data.used_fallback),
        is_lucky_insight: isLucky,
        saved_fact_id: data.saved_fact ? data.saved_fact.id : null,
        created_at: new Date().toISOString(),
      });

      if (data.leveled_up && data.golden_fortune_insight) {
        const milestoneTempId = `milestone-${Date.now()}`;
        state.luckyInsightMessageIds.add(milestoneTempId);
        state.messages.push({
          id: milestoneTempId,
          role: "pet",
          content: data.golden_fortune_insight,
          is_lucky_insight: true,
          created_at: new Date().toISOString(),
        });
      }

      if (data.pet) {
        const updatedPet = {
          ...data.pet,
          message_count: state.messages.length,
          fact_count:
            Number(state.activePet.fact_count ?? state.facts.length) +
            (data.saved_fact ? 1 : 0),
        };
        syncPetIntoSanctuaryList(updatedPet);
      }

      renderChatMessages();

      if (data.leveled_up && data.golden_fortune_insight && data.pet) {
        triggerPetJoyPop(["★", "✨", "💛", "★"]);
        openLevelupModal(data.pet, data.golden_fortune_insight);
      } else if (isLucky) {
        triggerPetJoyPop(["✨", "★", "💛", "✨"]);
        showToast(
          `✨ Daily Fortune (${data.insight_chance_label || "rare"})!`,
          "info",
          4800
        );
      } else {
        triggerPetJoyPop(["♪", "♥", "✨"]);
      }

      await loadCareLogs(petId);

      if (data.saved_fact) {
        showToast(
          `Saved to Memory Box [${data.saved_fact.category}]: ${data.saved_fact.detail}`,
          "success",
          4800
        );
        await loadFacts(petId);
      }
    } catch (err) {
      state.messages = state.messages.filter((m) => m.id !== tempId);
      el["chat-input"].value = message;
      renderChatMessages();
      if (!err.handledAuth) {
        showInlineAlert(el["chat-error"], err.message || "Message could not be sent.");
      }
    } finally {
      state.isSendingChat = false;
      el["chat-typing-indicator"].classList.add("hidden");
      if (state.activePet) {
        el["chat-input"].disabled = false;
        el["btn-chat-send"].disabled = false;
        el["chat-input"].focus();
      }
    }
  }

  function disarmClearChat() {
    state.clearChatArmed = false;
    window.clearTimeout(state.clearChatTimer);
    if (el["btn-clear-chat"]) {
      el["btn-clear-chat"].textContent = "Clear Chat";
      el["btn-clear-chat"].className = "rpg-btn rpg-btn-soft rpg-btn-xs";
    }
  }

  async function handleClearChatClick() {
    if (!state.activePet) return;
    hideInlineAlert(el["chat-error"]);

    if (!state.clearChatArmed) {
      state.clearChatArmed = true;
      el["btn-clear-chat"].textContent = "Confirm Clear?";
      el["btn-clear-chat"].className = "rpg-btn rpg-btn-coral-outline rpg-btn-xs";
      state.clearChatTimer = window.setTimeout(disarmClearChat, 4000);
      return;
    }

    disarmClearChat();
    el["btn-clear-chat"].disabled = true;
    try {
      const data = await apiFetch(`/pets/${state.activePet.id}/messages`, {
        method: "DELETE",
      });
      state.messages = [];
      state.luckyInsightMessageIds.clear();
      if (state.activePet) {
        state.activePet.message_count = 0;
        renderActivePetPanel();
      }
      renderChatMessages();
      showToast(`Cleared ${data.deleted_count || 0} message(s).`, "info");
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["chat-error"], err.message || "Could not clear chat history.");
      }
    } finally {
      el["btn-clear-chat"].disabled = !state.activePet;
    }
  }

  // ==========================================================================
  // Collapsible Journal (Memory Box & Activity Log)
  // ==========================================================================
  function setNotebookOpen(isOpen) {
    state.notebookOpen = Boolean(isOpen);
    el["notebook-content"].classList.toggle("hidden", !state.notebookOpen);
    el["btn-toggle-notebook"].setAttribute("aria-expanded", String(state.notebookOpen));
    el["btn-toggle-notebook"].textContent = state.notebookOpen
      ? "Hide Journal ▴"
      : "Open Journal ▾";
  }

  function setActiveWorkspaceTab(tabName) {
    state.activeTab = tabName;
    if (!state.notebookOpen) {
      setNotebookOpen(true);
    }
    const isFacts = tabName === "facts";
    el["tab-btn-facts"].classList.toggle("active", isFacts);
    el["tab-btn-facts"].setAttribute("aria-selected", String(isFacts));
    el["tab-btn-logs"].classList.toggle("active", !isFacts);
    el["tab-btn-logs"].setAttribute("aria-selected", String(!isFacts));
    el["tab-panel-facts"].classList.toggle("hidden", !isFacts);
    el["tab-panel-logs"].classList.toggle("hidden", isFacts);
  }

  async function fetchFactsForActivePet(petId) {
    const params = new URLSearchParams();
    if (state.factCategory) params.set("category", state.factCategory);
    if (state.factSearch) params.set("q", state.factSearch);
    const query = params.toString();
    return apiFetch(`/pets/${petId}/facts${query ? `?${query}` : ""}`);
  }

  async function loadFacts(petId) {
    if (!petId) return;
    hideInlineAlert(el["facts-error"]);
    try {
      const data = await fetchFactsForActivePet(petId);
      state.facts = (data && data.facts) || [];
      if (state.activePet && !state.factCategory && !state.factSearch) {
        state.activePet.fact_count = state.facts.length;
        renderActivePetPanel();
      }
      renderFactsList();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["facts-error"], err.message || "Could not load memory notes.");
      }
    }
  }

  function renderFactsList() {
    const list = el["facts-list"];
    list.textContent = "";
    el["facts-count-badge"].textContent = String(state.facts.length);

    if (!state.activePet) {
      const msg = document.createElement("div");
      msg.className = "empty-list-msg";
      msg.textContent = "Pick a companion above to open their Memory Box.";
      list.appendChild(msg);
      return;
    }

    if (state.facts.length === 0) {
      const msg = document.createElement("div");
      msg.className = "empty-list-msg";
      msg.textContent =
        state.factCategory || state.factSearch
          ? "No notes match that filter."
          : `No notes for ${state.activePet.name} yet—add one above or share something in chat!`;
      list.appendChild(msg);
      return;
    }

    state.facts.forEach((fact) => {
      const row = document.createElement("div");
      row.className = "fact-row";

      if (state.editingFactId === fact.id) {
        const editForm = document.createElement("form");
        editForm.className = "fact-edit-form";

        const select = document.createElement("select");
        select.setAttribute("aria-label", "Edit memory category");
        FACT_CATEGORIES.forEach((cat) => {
          const opt = document.createElement("option");
          opt.value = cat;
          opt.textContent = cat;
          if (cat === fact.category) opt.selected = true;
          select.appendChild(opt);
        });

        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 240;
        input.value = fact.detail;
        input.required = true;
        input.setAttribute("aria-label", "Edit memory detail");

        const saveBtn = document.createElement("button");
        saveBtn.type = "submit";
        saveBtn.className = "rpg-btn rpg-btn-emerald rpg-btn-xs";
        saveBtn.textContent = "Save";

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "rpg-btn rpg-btn-soft rpg-btn-xs";
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", () => {
          state.editingFactId = null;
          renderFactsList();
        });

        editForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          await handleUpdateFact(fact.id, select.value, input.value.trim(), saveBtn);
        });

        editForm.appendChild(select);
        editForm.appendChild(input);
        editForm.appendChild(saveBtn);
        editForm.appendChild(cancelBtn);
        row.appendChild(editForm);
        list.appendChild(row);
        return;
      }

      const main = document.createElement("div");
      main.className = "fact-main";

      const catBadge = document.createElement("span");
      catBadge.className = "pixel-badge badge-gold";
      catBadge.textContent = fact.category;

      const srcBadge = document.createElement("span");
      const fromChat = fact.source === "chat_ai";
      srcBadge.className = fromChat ? "pixel-badge badge-emerald" : "pixel-badge badge-slate";
      srcBadge.textContent = fromChat ? "REMEMBERED" : "MANUAL";

      const detailSpan = document.createElement("span");
      detailSpan.className = "fact-detail-text";
      detailSpan.textContent = fact.detail;

      main.appendChild(catBadge);
      main.appendChild(srcBadge);
      main.appendChild(detailSpan);

      const actions = document.createElement("div");
      actions.className = "fact-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "rpg-btn rpg-btn-cream rpg-btn-xs";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        state.editingFactId = fact.id;
        renderFactsList();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "rpg-btn rpg-btn-coral-outline rpg-btn-xs";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => handleDeleteFact(fact.id, delBtn));

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  async function handleAddFactSubmit(event) {
    event.preventDefault();
    if (!state.activePet) return;
    hideInlineAlert(el["facts-error"]);

    const category = el["fact-category-select"].value;
    const detail = el["fact-detail-input"].value.trim();
    if (!detail) return;

    el["btn-add-fact"].disabled = true;
    try {
      await apiFetch(`/pets/${state.activePet.id}/facts`, {
        method: "POST",
        body: { category, detail },
      });
      el["fact-detail-input"].value = "";
      showToast(`Saved [${category}] note to Memory Box.`, "success");
      await loadFacts(state.activePet.id);
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["facts-error"], err.message || "Failed to add memory note.");
      }
    } finally {
      el["btn-add-fact"].disabled = false;
    }
  }

  async function handleUpdateFact(factId, category, detail, buttonEl) {
    if (!detail) {
      showInlineAlert(el["facts-error"], "Memory detail cannot be empty.");
      return;
    }
    hideInlineAlert(el["facts-error"]);
    buttonEl.disabled = true;

    try {
      await apiFetch(`/facts/${factId}`, {
        method: "PATCH",
        body: { category, detail },
      });
      state.editingFactId = null;
      showToast("Memory note updated.", "success");
      await loadFacts(state.activePet.id);
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["facts-error"], err.message || "Failed to update memory.");
      }
    } finally {
      buttonEl.disabled = false;
    }
  }

  async function handleDeleteFact(factId, buttonEl) {
    hideInlineAlert(el["facts-error"]);
    buttonEl.disabled = true;

    try {
      await apiFetch(`/facts/${factId}`, { method: "DELETE" });
      showToast("Memory note removed.", "info");
      await loadFacts(state.activePet.id);
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["facts-error"], err.message || "Failed to delete memory.");
      }
      buttonEl.disabled = false;
    }
  }

  async function loadCareLogs(petId) {
    if (!petId) return;
    hideInlineAlert(el["logs-error"]);
    try {
      const data = await apiFetch(`/pets/${petId}/logs`);
      state.logs = (data && data.logs) || [];
      renderCareLogs();
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["logs-error"], err.message || "Could not load care logs.");
      }
    }
  }

  function renderCareLogs() {
    const list = el["logs-list"];
    list.textContent = "";
    el["logs-count-badge"].textContent = String(state.logs.length);

    if (!state.activePet) {
      const msg = document.createElement("div");
      msg.className = "empty-list-msg";
      msg.textContent = "Select a companion to view its care timeline.";
      list.appendChild(msg);
      return;
    }

    if (state.logs.length === 0) {
      const msg = document.createElement("div");
      msg.className = "empty-list-msg";
      msg.textContent = "No care logs recorded yet.";
      list.appendChild(msg);
      return;
    }

    state.logs.forEach((log) => {
      const row = document.createElement("div");
      row.className = "log-row";

      const actionBadge = document.createElement("span");
      const actionKey = String(log.action || "event").toLowerCase();
      actionBadge.className =
        actionKey === "adopt" || actionKey === "bless"
          ? "pixel-badge badge-emerald"
          : actionKey === "chat" || actionKey === "level_up"
          ? "pixel-badge badge-gold"
          : "pixel-badge badge-sky";
      actionBadge.textContent = actionKey.replace("_", " ").toUpperCase();

      const delta = document.createElement("span");
      const deltaNum = Number(log.delta_affinity || 0);
      delta.className = deltaNum > 0 ? "log-delta" : "log-delta zero";
      delta.textContent = deltaNum > 0 ? `+${deltaNum}` : "—";

      const note = document.createElement("span");
      note.className = "log-note";
      note.textContent = log.note || `${actionKey} recorded`;

      const time = document.createElement("span");
      time.className = "log-time";
      time.textContent = formatTimestamp(log.created_at);

      row.appendChild(actionBadge);
      row.appendChild(delta);
      row.appendChild(note);
      row.appendChild(time);
      list.appendChild(row);
    });
  }

  // ==========================================================================
  // Wishing Bowl ("Wish to Have") Adoption & Customize Studio Modal
  // ==========================================================================
  function getWishResonanceLabel(coins) {
    if (coins >= 120) return "🌟 Radiant Resonance (Very Strong Wishes)";
    if (coins >= 80) return "✨ Bright Fortune (Strong Wishes)";
    if (coins >= 50) return "💛 Warm Blessing (Boosted Wishes)";
    return "🪙 Gentle Wish (Minimum Offering)";
  }

  function syncWishingBowlOfferingUI() {
    const minCoins = window.TamaCatalog.MIN_WISHING_BOWL_COINS;
    const avail = state.profile ? Number(state.profile.lucky_coins ?? 88) : 88;
    const offering = Math.max(minCoins, Number(state.studio.coin_offering || minCoins));
    state.studio.coin_offering = offering;

    el["studio-coins-balance"].textContent = `🪙 ${avail.toLocaleString()} Available`;
    el["studio-coin-offering"].value = String(offering);
    const sliderMax = Math.max(200, avail, offering);
    el["studio-coin-slider"].max = String(sliderMax);
    el["studio-coin-slider"].value = String(Math.min(sliderMax, offering));
    el["studio-wish-resonance"].textContent = getWishResonanceLabel(offering);

    el["wishing-offering-chips"].querySelectorAll(".offering-chip").forEach((chip) => {
      const val = Number(chip.getAttribute("data-coins"));
      chip.classList.toggle("active", val === offering);
    });

    if (state.studio.mode === "adopt") {
      el["btn-submit-studio"].textContent = `🪙 Toss ${offering} Coins & Adopt ★`;
    }
  }

  function updateStudioLocationBanner() {
    const regId = getCurrentRegionId();
    const regInfo = window.TamaCatalog.getPlazaById(regId);
    const liveStat = state.regionAvailability.get(regId);
    const sanctuaryName = (regInfo && regInfo.sanctuary_name) || "Local Sanctuary";
    const icon = (regInfo && (regInfo.icon || regInfo.flag)) || "📍";
    const totalPool = Number(
      (liveStat && liveStat.total_companions) ?? window.TamaCatalog.getRegionQuota(regId)
    );
    const availPool = Number((liveStat && liveStat.available_count) ?? totalPool);

    if (el["studio-location-title"] && regInfo) {
      el["studio-location-title"].textContent =
        `📍 Wishing at: ${icon} ${sanctuaryName} · ${regInfo.name}`;
    }
    if (el["studio-location-pool"]) {
      if (availPool <= 0) {
        el["studio-location-pool"].textContent = `0 / ${totalPool.toLocaleString()} waiting`;
      } else {
        const spAvail =
          liveStat &&
          liveStat.available_by_species &&
          liveStat.available_by_species[state.studio.species];
        if (spAvail) {
          el["studio-location-pool"].textContent =
            `${availPool.toLocaleString()} / ${totalPool.toLocaleString()} waiting at ${sanctuaryName} · ${spAvail.available}/${spAvail.total} of this species`;
        } else {
          el["studio-location-pool"].textContent =
            `${availPool.toLocaleString()} / ${totalPool.toLocaleString()} waiting at ${sanctuaryName}`;
        }
      }
    }
  }

  function renderStudioEligibilityBanner() {
    const banner = el["studio-eligibility-banner"];
    if (!banner) return;
    if (state.studio.mode !== "adopt") {
      banner.classList.add("hidden");
      el["btn-submit-studio"].disabled = false;
      return;
    }

    const regId = getCurrentRegionId();
    const regInfo = window.TamaCatalog.getPlazaById(regId);
    const liveStat = state.regionAvailability.get(regId);
    const sanctuaryName = (regInfo && regInfo.sanctuary_name) || "this Sanctuary";
    const availPool = liveStat ? Number(liveStat.available_count ?? 1) : 1;

    if (availPool <= 0) {
      banner.className = "studio-eligibility-banner is-blocked";
      banner.textContent =
        `All companions at ${sanctuaryName} have found homes! Travel to a nearby landmark or check back for the next +88 Bonus Drop.`;
      banner.classList.remove("hidden");
      el["btn-submit-studio"].disabled = true;
      return;
    }

    const elig = state.adoptionEligibility;
    if (elig && !elig.can_adopt) {
      banner.className = "studio-eligibility-banner is-blocked";
      banner.textContent = `🔒 ${(elig.blocking_reasons || []).join(" · ")}`;
      banner.classList.remove("hidden");
      el["btn-submit-studio"].disabled = true;
      return;
    }

    if (elig) {
      const slotMsg =
        elig.owned_count === 0
          ? `✨ Welcome your 1st companion (Slots: 0 / ${elig.max_pets}) — no cooldown or Love gate!`
          : `✨ Slot #${elig.next_slot} / ${elig.max_pets} unlocked! (8-day cooldown ready · Main Pet ${Number(elig.main_pet_love || 0).toFixed(1)} ❤️ ≥ ${elig.required_love_hearts} ❤️)`;
      banner.className = "studio-eligibility-banner";
      banner.textContent = slotMsg;
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
    el["btn-submit-studio"].disabled = false;
  }

  function openStudioModal(mode = "adopt") {
    hideInlineAlert(el["studio-error"]);
    populateSuggestedNamesDropdown();
    state.studio.mode = mode;
    loadWorldRegions();

    if (mode === "edit" && state.activePet) {
      state.studio.editingPetId = state.activePet.id;
      const validExisting = window.TamaCatalog.resolveAppearance(
        state.activePet.species,
        state.activePet.trait_primary,
        state.activePet.trait_secondary,
        state.activePet.trait_tertiary,
        state.activePet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR
      );
      const chosen = validExisting || window.TamaCatalog.resolveByComboId(1);

      state.studio.species = chosen.species;
      state.studio.trait_primary = chosen.trait_primary;
      state.studio.trait_secondary = chosen.trait_secondary;
      state.studio.trait_tertiary = chosen.trait_tertiary;
      state.studio.collar_color = chosen.collar_color;
      state.studio.gender = getGenderMeta(state.activePet).key;
      state.studio.primary_trait = state.activePet.primary_trait || "Prosperous";

      el["studio-mode-badge"].textContent = "✨ CUSTOMIZE COMPANION";
      el["studio-modal-title"].textContent = `Customize ${state.activePet.name}`;
      el["studio-modal-subtitle"].textContent =
        "Update your companion's name, gender, or trait anytime.";
      el["studio-pet-name"].value = state.activePet.name;
      el["studio-suggested-names"].value = "";
      el["studio-active-wrap"].classList.add("hidden");
      el["wishing-bowl-offering-section"].classList.add("hidden");
      el["btn-submit-studio"].textContent = "Save Changes ★";
    } else {
      state.studio.mode = "adopt";
      state.studio.editingPetId = null;

      const curRegion = getCurrentRegionId();
      const localSerials = window.TamaCatalog.getRegionSerials(curRegion, "cat");
      const starter = window.TamaCatalog.resolveByComboId(localSerials[0] || 1);
      state.studio.species = starter.species;
      state.studio.trait_primary = starter.trait_primary;
      state.studio.trait_secondary = starter.trait_secondary;
      state.studio.trait_tertiary = starter.trait_tertiary;
      state.studio.collar_color = starter.collar_color;
      state.studio.gender = "female";
      state.studio.primary_trait = "Prosperous";
      state.studio.coin_offering = window.TamaCatalog.MIN_WISHING_BOWL_COINS;

      el["studio-mode-badge"].textContent = "🪙 WISHING BOWL · 1-OF-1";
      el["studio-modal-title"].textContent = "Wishing Bowl";
      el["studio-modal-subtitle"].textContent =
        "Only native 1-of-1 companions from your current region answer the bowl! Your Species is guaranteed.";
      el["studio-pet-name"].value = "";
      el["studio-suggested-names"].value = "";
      el["studio-set-active"].checked = true;
      el["studio-active-wrap"].classList.remove("hidden");
      el["wishing-bowl-offering-section"].classList.remove("hidden");
      syncWishingBowlOfferingUI();
    }

    updateStudioLocationBanner();
    renderStudioEligibilityBanner();
    renderStudioSpeciesGrid();
    renderStudioTraitPickers();
    updateStudioLivePreview();
    el["studio-modal"].classList.remove("hidden");
  }

  function closeStudioModal() {
    el["studio-modal"].classList.add("hidden");
    hideInlineAlert(el["studio-error"]);
  }

  function openWishRevealModal(pet, wishingResult) {
    if (!pet || !wishingResult) return;
    const gMeta = getGenderMeta(pet);
    el["wish-reveal-title"].textContent = `Welcomed ${pet.name}!`;
    el["wish-reveal-svg"].innerHTML = window.renderPetSVG(
      pet.species,
      pet.trait_primary,
      pet.trait_secondary,
      pet.trait_tertiary,
      pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
      148,
      { gender: gMeta.key, stage: "infant" }
    );
    el["wish-reveal-name"].textContent = pet.name;
    el["wish-reveal-gender"].textContent = gMeta.symbol;
    el["wish-reveal-gender"].className = `gender-pill ${gMeta.cls}`;
    el["wish-reveal-tally"].textContent =
      `✨ ${wishingResult.wishes_granted_count} of ${wishingResult.total_wishes} Wishes Came True!`;
    el["wish-reveal-coins"].textContent =
      `Offered ${wishingResult.coin_offering} Lucky Coins · ${wishingResult.remaining_coins} Coins remaining`;

    const list = el["wish-reveal-list"];
    list.textContent = "";
    (wishingResult.outcomes || []).forEach((item, idx) => {
      const chip = document.createElement("div");
      chip.className = `wish-outcome-chip ${item.fulfilled ? "wish-fulfilled" : "wish-surprise"}`;
      chip.style.animationDelay = `${idx * 75}ms`;

      const head = document.createElement("div");
      head.className = "wish-outcome-head";
      const fieldSpan = document.createElement("span");
      fieldSpan.textContent = item.label;
      const statusSpan = document.createElement("span");
      statusSpan.textContent = item.fulfilled ? "✨ Wish Granted!" : "🌿 Surprise Twist";
      head.appendChild(fieldSpan);
      head.appendChild(statusSpan);

      const detail = document.createElement("div");
      detail.className = "wish-outcome-detail";
      detail.textContent = item.fulfilled
        ? `Arrived: ${item.rolled_label}`
        : `Wished ${item.wished_label} → Arrived ${item.rolled_label}`;

      chip.appendChild(head);
      chip.appendChild(detail);
      list.appendChild(chip);
    });

    el["wish-reveal-modal"].classList.remove("hidden");
  }

  function closeWishRevealModal() {
    el["wish-reveal-modal"].classList.add("hidden");
  }

  function renderStudioSpeciesGrid() {
    const grid = el["studio-species-grid"];
    grid.textContent = "";

    window.TamaCatalog.getSpeciesList().forEach((sp) => {
      const spId = sp.id || sp.key;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "species-card-btn";
      if (spId === state.studio.species) btn.classList.add("selected");

      const iconWrap = document.createElement("div");
      iconWrap.innerHTML = window.renderPetSVG(
        spId,
        state.studio.trait_primary,
        state.studio.trait_secondary,
        state.studio.trait_tertiary,
        state.studio.collar_color,
        54,
        { gender: state.studio.gender, stage: "mature" }
      );

      const label = document.createElement("span");
      label.className = "species-card-label";
      label.textContent = sp.name || sp.label;

      btn.appendChild(iconWrap);
      btn.appendChild(label);

      btn.addEventListener("click", () => handleStudioSpeciesChange(spId));
      grid.appendChild(btn);
    });
  }

  function handleStudioSpeciesChange(newSpecies) {
    const nextInfo = window.TamaCatalog.getSpeciesInfo(newSpecies);
    if (!nextInfo) return;

    state.studio.species = nextInfo.id || nextInfo.key;
    hideInlineAlert(el["studio-error"]);
    renderStudioSpeciesGrid();
    updateStudioLivePreview();
  }

  function updateStudioLoreCard(speciesId) {
    const sp = window.TamaCatalog.getSpeciesInfo(speciesId);
    if (!sp) return;
    el["studio-lore-title"].textContent = `${sp.name || sp.label}${sp.region ? ` · ${sp.region}` : ""}`;
    if (sp.active_period === "balanced") {
      el["studio-lore-period"].textContent = "☯ All-Day Charm";
    } else if (sp.active_period === "night") {
      el["studio-lore-period"].textContent = "🌙 Night Charm (+25%)";
    } else {
      el["studio-lore-period"].textContent = "☀ Day Charm (+25%)";
    }
    el["studio-lore-origin"].textContent = sp.origin || "";
    el["studio-lore-story"].textContent = sp.lucky_story || "";
    el["studio-lore-modern"].textContent = sp.modern_meaning || "";
  }

  function renderSwatchGroup(container, options, selectedKey, onSelect) {
    container.textContent = "";

    options.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch-btn";
      if (opt.key === selectedKey) btn.classList.add("selected");

      if (opt.hex || opt.color) {
        const dot = document.createElement("span");
        dot.className = "swatch-dot";
        dot.style.backgroundColor = opt.hex || opt.color;
        btn.appendChild(dot);
      }

      const text = document.createElement("span");
      text.textContent = opt.icon ? `${opt.icon} ${opt.label}` : opt.label;

      btn.appendChild(text);

      btn.addEventListener("click", () => onSelect(opt.key));
      container.appendChild(btn);
    });
  }

  function renderStudioTraitPickers() {
    renderSwatchGroup(
      el["studio-primary-options"],
      window.TamaCatalog.getColorsList(),
      state.studio.trait_primary,
      (key) => {
        state.studio.trait_primary = key;
        hideInlineAlert(el["studio-error"]);
        renderStudioSpeciesGrid();
        renderStudioTraitPickers();
        updateStudioLivePreview();
      }
    );

    renderSwatchGroup(
      el["studio-secondary-options"],
      window.TamaCatalog.getPatternsList(),
      state.studio.trait_secondary,
      (key) => {
        state.studio.trait_secondary = key;
        hideInlineAlert(el["studio-error"]);
        renderStudioTraitPickers();
        updateStudioLivePreview();
      }
    );

    renderSwatchGroup(
      el["studio-tertiary-options"],
      window.TamaCatalog.getAccessoriesList(),
      state.studio.trait_tertiary,
      (key) => {
        state.studio.trait_tertiary = key;
        hideInlineAlert(el["studio-error"]);
        renderStudioTraitPickers();
        updateStudioLivePreview();
      }
    );

    renderSwatchGroup(
      el["studio-collar-options"],
      window.TamaCatalog.getCollarColorsList(),
      state.studio.collar_color,
      (key) => {
        state.studio.collar_color = key;
        hideInlineAlert(el["studio-error"]);
        renderStudioTraitPickers();
        updateStudioLivePreview();
      }
    );

    renderSwatchGroup(
      el["studio-gender-options"],
      [
        { key: "female", label: "Female ♀ (Eyelashes)", color: "#EC4899" },
        { key: "male", label: "Male ♂", color: "#2563EB" },
      ],
      state.studio.gender,
      (key) => {
        state.studio.gender = key;
        hideInlineAlert(el["studio-error"]);
        renderStudioSpeciesGrid();
        renderStudioTraitPickers();
        updateStudioLivePreview();
      }
    );

    renderSwatchGroup(
      el["studio-trait-options"],
      window.TamaCatalog.getLuckyTraitsList(),
      state.studio.primary_trait,
      (key) => {
        state.studio.primary_trait = key;
        hideInlineAlert(el["studio-error"]);
        renderStudioTraitPickers();
        updateStudioLivePreview();
      }
    );
  }

  function updateStudioLivePreview() {
    const resolved = window.TamaCatalog.resolveAppearance(
      state.studio.species,
      state.studio.trait_primary,
      state.studio.trait_secondary,
      state.studio.trait_tertiary,
      state.studio.collar_color
    );
    if (!resolved) return;

    updateStudioLocationBanner();

    el["studio-svg-preview"].innerHTML = window.renderPetSVG(
      resolved.species,
      resolved.trait_primary,
      resolved.trait_secondary,
      resolved.trait_tertiary,
      resolved.collar_color,
      220,
      { gender: state.studio.gender, stage: state.studio.mode === "adopt" ? "infant" : "mature" }
    );

    updateStudioLoreCard(resolved.species);

    const serialNum = Number(resolved.catalog_serial || resolved.combo_id);
    const nativeId = resolved.native_region || window.TamaCatalog.getNativeRegionForSerial(serialNum);
    const nativeInfo = window.TamaCatalog.getPlazaById(nativeId);
    const nativeIcon = nativeInfo.icon || nativeInfo.flag || "📍";
    const nativeSanctuary = nativeInfo.sanctuary_name || nativeInfo.hub || "Local Sanctuary";
    const curRegId = getCurrentRegionId();

    el["studio-combo-id"].textContent =
      `${window.TamaCatalog.formatComboId(serialNum)} / ${window.TamaCatalog.TOTAL_COMBINATIONS.toLocaleString()}`;
    el["studio-appearance-code"].textContent = resolved.appearance_code;
    const gSym = state.studio.gender === "male" ? "♂" : "♀";
    el["studio-summary-text"].textContent =
      `${resolved.labels.summary} · ${gSym} · Native to ${nativeIcon} ${nativeInfo.name} (${nativeSanctuary})`;
    el["studio-jump-id"].value = String(serialNum);

    if (nativeId !== curRegId) {
      showInlineAlert(
        el["studio-owned-warning"],
        `Previewed #${String(serialNum).padStart(4, "0")} waits at ${nativeIcon} ${nativeSanctuary} (${nativeInfo.name}). Wishing here rolls an unowned companion at your current Landmark Sanctuary — or travel to ${nativeInfo.name} in Fortune World!`,
        "warn"
      );
    } else {
      hideInlineAlert(el["studio-owned-warning"]);
    }
    renderStudioEligibilityBanner();
  }

  function handleStudioLuckyRoll() {
    hideInlineAlert(el["studio-error"]);
    const rolled = window.TamaCatalog.randomAppearance({ regionId: getCurrentRegionId() });
    if (!rolled) return;

    const traits = window.TamaCatalog.getLuckyTraitsList();
    state.studio.species = rolled.species;
    state.studio.trait_primary = rolled.trait_primary;
    state.studio.trait_secondary = rolled.trait_secondary;
    state.studio.trait_tertiary = rolled.trait_tertiary;
    state.studio.collar_color = rolled.collar_color;
    state.studio.gender = Math.random() < 0.5 ? "female" : "male";
    state.studio.primary_trait = traits[Math.floor(Math.random() * traits.length)].key;

    renderStudioSpeciesGrid();
    renderStudioTraitPickers();
    updateStudioLivePreview();
  }

  function handleStudioJumpToId() {
    hideInlineAlert(el["studio-error"]);
    const maxCombo = window.TamaCatalog.TOTAL_COMBINATIONS;
    const raw = Number(el["studio-jump-id"].value);
    if (!Number.isInteger(raw) || raw < 1 || raw > maxCombo) {
      showInlineAlert(el["studio-error"], `Enter a whole number between 1 and ${maxCombo.toLocaleString()}.`);
      return;
    }

    const found = window.TamaCatalog.resolveByComboId(raw);
    if (!found) {
      showInlineAlert(el["studio-error"], `Could not resolve companion #${raw}.`);
      return;
    }

    state.studio.species = found.species;
    state.studio.trait_primary = found.trait_primary;
    state.studio.trait_secondary = found.trait_secondary;
    state.studio.trait_tertiary = found.trait_tertiary;
    state.studio.collar_color = found.collar_color;

    renderStudioSpeciesGrid();
    renderStudioTraitPickers();
    updateStudioLivePreview();

    const curRegId = getCurrentRegionId();
    if (found.native_region && found.native_region !== curRegId) {
      const nativeInfo = window.TamaCatalog.getPlazaById(found.native_region);
      showToast(
        `Travel to ${nativeInfo.icon || nativeInfo.flag} ${nativeInfo.name} (${nativeInfo.sanctuary_name}) to meet #${String(raw).padStart(4, "0")}!`,
        "info",
        4200
      );
    }
  }

  async function handleStudioSubmit() {
    hideInlineAlert(el["studio-error"]);
    const petName = el["studio-pet-name"].value.trim();

    if (!petName || petName.length > 40) {
      showInlineAlert(el["studio-error"], "Please enter a companion name (1–40 characters).");
      el["studio-pet-name"].focus();
      return;
    }

    el["btn-submit-studio"].disabled = true;

    try {
      if (state.studio.mode === "edit" && state.studio.editingPetId) {
        const data = await apiFetch(`/pets/${state.studio.editingPetId}`, {
          method: "PATCH",
          body: {
            name: petName,
            species: state.studio.species,
            trait_primary: state.studio.trait_primary,
            trait_secondary: state.studio.trait_secondary,
            trait_tertiary: state.studio.trait_tertiary,
            collar_color: state.studio.collar_color,
            gender: state.studio.gender,
            primary_trait: state.studio.primary_trait,
          },
        });
        closeStudioModal();
        showToast(
          `Updated "${data.pet.name}" (${data.pet.appearance_code})!`,
          "success"
        );
        await refreshOwnedComboIndex();
        await loadSanctuaryPets({ autoSelectActive: false });
        await selectPet(data.pet.id, { persistActive: false });
        triggerPetJoyPop(["✨", "★", "♥"]);
      } else {
        const offering = Math.max(
          window.TamaCatalog.MIN_WISHING_BOWL_COINS,
          Number(el["studio-coin-offering"].value || window.TamaCatalog.MIN_WISHING_BOWL_COINS)
        );
        const availCoins = state.profile ? Number(state.profile.lucky_coins ?? 0) : 0;
        if (availCoins < offering) {
          showInlineAlert(
            el["studio-error"],
            `Not enough Lucky Coins! You have ${availCoins} coins, but offered ${offering}. Claim your Daily Check-In or lower your offering (min 33).`
          );
          return;
        }

        const setActive = Boolean(el["studio-set-active"].checked);
        const data = await apiFetch("/pets", {
          method: "POST",
          body: {
            name: petName,
            species: state.studio.species,
            trait_primary: state.studio.trait_primary,
            trait_secondary: state.studio.trait_secondary,
            trait_tertiary: state.studio.trait_tertiary,
            collar_color: state.studio.collar_color,
            gender: state.studio.gender,
            primary_trait: state.studio.primary_trait,
            coin_offering: offering,
            wishing_bowl: true,
            set_active: setActive,
            target_region: getCurrentRegionId(),
          },
        });
        if (data.profile) {
          state.profile = data.profile;
          renderProfileBar();
        }
        if (data.adoption_eligibility) {
          state.adoptionEligibility = data.adoption_eligibility;
          updateCollectionBadge();
        }
        closeStudioModal();
        await Promise.all([refreshOwnedComboIndex(), loadWorldRegions()]);
        state.activePetId = data.pet.id;
        setActiveDashboard("sanctuary");
        await loadSanctuaryPets({ autoSelectActive: false });
        await selectPet(data.pet.id, { persistActive: false });
        triggerPetJoyPop(["🪙", "★", "♥", "✨"]);
        if (data.wishing_result) {
          openWishRevealModal(data.pet, data.wishing_result);
        }
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["studio-error"], err.message || "Could not complete adoption.");
      }
    } finally {
      el["btn-submit-studio"].disabled = false;
    }
  }

  // ==========================================================================
  // Cozy Companion Gifting ("Gift Companion" / "Pass On") & Gifts Inbox
  // ==========================================================================
  async function loadGifts() {
    try {
      const data = await apiFetch("/gifts");
      state.gifts.incoming = Array.isArray(data.incoming) ? data.incoming : [];
      state.gifts.outgoing = Array.isArray(data.outgoing) ? data.outgoing : [];
      state.gifts.pendingIncomingCount = Number(data.pending_incoming_count || 0);
      state.gifts.pendingOutgoingCount = Number(data.pending_outgoing_count || 0);
      if (data.adoption_eligibility) {
        state.adoptionEligibility = data.adoption_eligibility;
        updateCollectionBadge();
      }
      renderGiftsBadge();
      if (el["gifts-inbox-modal"] && !el["gifts-inbox-modal"].classList.contains("hidden")) {
        renderGiftsInboxList();
      }
    } catch (_) {
      // Non-fatal if migration hasn't run yet.
    }
  }

  function renderGiftsBadge() {
    const cnt = state.gifts.pendingIncomingCount;
    if (el["gifts-unread-badge"]) {
      el["gifts-unread-badge"].textContent = String(cnt);
      el["gifts-unread-badge"].classList.toggle("hidden", cnt <= 0);
    }
    if (el["gifts-tab-in-count"]) {
      el["gifts-tab-in-count"].textContent = String(state.gifts.pendingIncomingCount);
    }
    if (el["gifts-tab-out-count"]) {
      el["gifts-tab-out-count"].textContent = String(state.gifts.pendingOutgoingCount);
    }
  }

  function openGiftsInboxModal(defaultTab = "incoming") {
    hideInlineAlert(el["gifts-inbox-error"]);
    state.gifts.activeTab = defaultTab === "outgoing" ? "outgoing" : "incoming";
    updateGiftsTabButtons();
    el["gifts-inbox-modal"].classList.remove("hidden");
    loadGifts();
    renderGiftsInboxList();
  }

  function closeGiftsInboxModal() {
    el["gifts-inbox-modal"].classList.add("hidden");
    hideInlineAlert(el["gifts-inbox-error"]);
  }

  function updateGiftsTabButtons() {
    const isIn = state.gifts.activeTab === "incoming";
    el["btn-gifts-tab-incoming"].classList.toggle("active", isIn);
    el["btn-gifts-tab-incoming"].setAttribute("aria-selected", String(isIn));
    el["btn-gifts-tab-outgoing"].classList.toggle("active", !isIn);
    el["btn-gifts-tab-outgoing"].setAttribute("aria-selected", String(!isIn));
  }

  function renderGiftsInboxList() {
    const listEl = el["gifts-inbox-list"];
    if (!listEl) return;
    listEl.textContent = "";
    renderGiftsBadge();

    const isIn = state.gifts.activeTab === "incoming";
    const items = isIn ? state.gifts.incoming : state.gifts.outgoing;
    const elig = state.adoptionEligibility;

    if (el["gifts-eligibility-note"]) {
      if (isIn && elig && !elig.can_adopt) {
        el["gifts-eligibility-note"].textContent =
          `🔒 To accept an incoming gift, you must pass your next slot gates: ${(elig.blocking_reasons || []).join(" · ")}`;
        el["gifts-eligibility-note"].classList.remove("hidden");
      } else {
        el["gifts-eligibility-note"].classList.add("hidden");
      }
    }

    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "empty-list-msg";
      empty.textContent = isIn
        ? "No incoming companion gifts yet."
        : "You haven't passed on any companions yet.";
      listEl.appendChild(empty);
      return;
    }

    items.forEach((gift) => {
      const card = document.createElement("article");
      card.className = `gift-card${gift.status === "pending" ? " gift-pending" : gift.status === "expired" ? " gift-expired" : ""}`;

      const top = document.createElement("div");
      top.className = "gift-card-top";

      const petBox = document.createElement("div");
      petBox.className = "gift-pet-svg";
      if (gift.pet && gift.pet.species) {
        petBox.innerHTML = window.renderPetSVG(
          gift.pet.species,
          gift.pet.trait_primary,
          gift.pet.trait_secondary,
          gift.pet.trait_tertiary,
          gift.pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
          72,
          { gender: gift.pet.gender || "female", stage: gift.pet.age_stage || "infant" }
        );
      } else {
        petBox.textContent = "🐾";
      }

      const info = document.createElement("div");
      info.className = "gift-card-info";

      const title = document.createElement("strong");
      const serialTxt = window.TamaCatalog.formatComboId(gift.catalog_serial);
      const petName = (gift.pet && gift.pet.name) || "Companion";
      title.textContent = `${petName} (${serialTxt} / 8,888)`;

      const other = isIn ? gift.sender : gift.recipient;
      const peerLine = document.createElement("span");
      peerLine.className = "profile-helper-text";
      peerLine.textContent = isIn
        ? `From: ${other.display_name}`
        : `To: ${other.display_name}`;

      const coinLine = document.createElement("span");
      coinLine.className = "pixel-badge badge-gold";
      coinLine.textContent =
        Number(gift.coin_thank_you || 0) > 0
          ? `🪙 ${gift.coin_thank_you} Coin Thank-You`
          : "🎁 Free Gift";

      const statusBadge = document.createElement("span");
      statusBadge.className =
        gift.status === "pending"
          ? "pixel-badge badge-emerald"
          : "pixel-badge badge-slate";
      statusBadge.textContent =
        gift.status === "expired"
          ? "EXPIRED · RETURNED"
          : String(gift.status || "pending").toUpperCase();

      const badgeRow = document.createElement("div");
      badgeRow.className = "gift-mode-row";
      badgeRow.appendChild(coinLine);
      badgeRow.appendChild(statusBadge);

      if (gift.status === "pending" && gift.expires_in_label) {
        const expBadge = document.createElement("span");
        expBadge.className = "pixel-badge badge-sky";
        expBadge.textContent = `⏳ ${gift.expires_in_label} left`;
        badgeRow.appendChild(expBadge);
      }

      info.appendChild(title);
      info.appendChild(peerLine);
      info.appendChild(badgeRow);

      top.appendChild(petBox);
      top.appendChild(info);
      card.appendChild(top);

      if (gift.note) {
        const noteP = document.createElement("p");
        noteP.className = "gift-card-note";
        noteP.textContent = `“${gift.note}”`;
        card.appendChild(noteP);
      }

      if (gift.status === "pending") {
        const actions = document.createElement("div");
        actions.className = "gift-card-actions";
        if (isIn) {
          const acceptBtn = document.createElement("button");
          acceptBtn.type = "button";
          acceptBtn.className = "rpg-btn rpg-btn-emerald rpg-btn-xs";
          acceptBtn.textContent =
            Number(gift.coin_thank_you || 0) > 0
              ? `✓ Accept (${gift.coin_thank_you} Coins)`
              : "✓ Accept Free Gift";
          if (elig && !elig.can_adopt) {
            acceptBtn.disabled = true;
            acceptBtn.title = (elig.blocking_reasons || []).join(" ");
          }
          acceptBtn.addEventListener("click", () => handleGiftAction(gift.id, "accept", acceptBtn));

          const declineBtn = document.createElement("button");
          declineBtn.type = "button";
          declineBtn.className = "rpg-btn rpg-btn-coral-outline rpg-btn-xs";
          declineBtn.textContent = "Decline";
          declineBtn.addEventListener("click", () => handleGiftAction(gift.id, "decline", declineBtn));

          actions.appendChild(declineBtn);
          actions.appendChild(acceptBtn);
        } else {
          const cancelBtn = document.createElement("button");
          cancelBtn.type = "button";
          cancelBtn.className = "rpg-btn rpg-btn-coral-outline rpg-btn-xs";
          cancelBtn.textContent = "Cancel Offer";
          cancelBtn.addEventListener("click", () => handleGiftAction(gift.id, "cancel", cancelBtn));
          actions.appendChild(cancelBtn);
        }
        card.appendChild(actions);
      } else if (!isIn && gift.status === "expired" && gift.pet) {
        // 48h expired offer returned to sender: let sender Keep or Entrust to local Sanctuary
        const ownedPet = state.pets.find((p) => Number(p.id) === Number(gift.pet.id));
        if (ownedPet && !ownedPet.has_pending_gift) {
          const sanctName =
            (gift.native_region_info && gift.native_region_info.sanctuary_name) ||
            (gift.pet && gift.pet.sanctuary_name) ||
            "Sanctuary";
          const actions = document.createElement("div");
          actions.className = "gift-card-actions";
          const keepTag = document.createElement("span");
          keepTag.className = "profile-helper-text";
          keepTag.textContent = "Returned safely to your Sanctuary:";
          const entrustBtn = document.createElement("button");
          entrustBtn.type = "button";
          entrustBtn.className = "rpg-btn rpg-btn-coral-outline rpg-btn-xs";
          entrustBtn.textContent = `🏛️ Entrust to ${sanctName}`;
          entrustBtn.addEventListener("click", () => {
            closeGiftsInboxModal();
            openReleaseModal(ownedPet);
          });
          actions.appendChild(keepTag);
          actions.appendChild(entrustBtn);
          card.appendChild(actions);
        }
      }

      listEl.appendChild(card);
    });
  }

  async function handleGiftAction(giftId, actionName, btnEl) {
    hideInlineAlert(el["gifts-inbox-error"]);
    if (btnEl) btnEl.disabled = true;
    try {
      const data = await apiFetch(`/gifts/${giftId}/${actionName}`, { method: "POST" });
      if (data.profile) {
        state.profile = data.profile;
        renderProfileBar();
      }
      showToast(data.message || `Gift ${actionName}ed!`, "success", 4800);
      await Promise.all([loadGifts(), loadSanctuaryPets({ autoSelectActive: true })]);
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["gifts-inbox-error"], err.message || `Could not ${actionName} gift.`);
      }
      if (btnEl) btnEl.disabled = false;
    }
  }

  function openGiftSendModal(pet, prefillRecipient = null) {
    const targetPet = pet || state.activePet;
    if (!targetPet) {
      showToast("Adopt a companion first to pass one on!", "info");
      return;
    }
    if (targetPet.has_pending_gift) {
      showToast("This companion already has a pending gift offer.", "info");
      return;
    }

    state.gifts.sendingPet = targetPet;
    state.gifts.giftMode = "free";
    state.gifts.selectedRecipientId = "";
    state.gifts.selectedRecipientName = "";
    hideInlineAlert(el["gift-send-error"]);

    const gMeta = getGenderMeta(targetPet);
    const ageInfo = getPetAgeInfo(targetPet);
    const serialNum = Number(targetPet.catalog_serial || targetPet.combo_id || 1);

    el["gift-send-pet-preview"].innerHTML = window.renderPetSVG(
      targetPet.species,
      targetPet.trait_primary,
      targetPet.trait_secondary,
      targetPet.trait_tertiary,
      targetPet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
      74,
      { gender: gMeta.key, stage: ageInfo.stage_key }
    );
    el["gift-send-pet-label"].textContent = `${targetPet.name} ${gMeta.symbol} · LV.${getPetLevel(targetPet)}`;
    el["gift-send-pet-serial"].textContent =
      `${window.TamaCatalog.formatComboId(serialNum)} / ${window.TamaCatalog.TOTAL_COMBINATIONS.toLocaleString()}`;

    el["gift-recipient-input"].value = "";
    el["gift-recipient-results"].textContent = "";
    el["gift-recipient-results"].classList.add("hidden");
    el["gift-selected-recipient-pill"].classList.add("hidden");
    el["gift-coin-input"].value = "25";
    el["gift-note-input"].value = "";
    setGiftMode("free");

    if (prefillRecipient && prefillRecipient.user_id) {
      state.gifts.selectedRecipientId = prefillRecipient.user_id;
      state.gifts.selectedRecipientName = prefillRecipient.display_name || "Player";
      el["gift-recipient-input"].value = state.gifts.selectedRecipientName;
      el["gift-selected-recipient-pill"].textContent =
        `✓ Recipient: ${state.gifts.selectedRecipientName}`;
      el["gift-selected-recipient-pill"].classList.remove("hidden");
    }

    el["gift-send-modal"].classList.remove("hidden");
    el["gift-recipient-input"].focus();
  }

  function closeGiftSendModal() {
    el["gift-send-modal"].classList.add("hidden");
    hideInlineAlert(el["gift-send-error"]);
    state.gifts.sendingPet = null;
  }

  function setGiftMode(mode) {
    state.gifts.giftMode = mode === "coins" ? "coins" : "free";
    const isCoins = state.gifts.giftMode === "coins";
    el["gift-mode-free"].classList.toggle("active", !isCoins);
    el["gift-mode-coins"].classList.toggle("active", isCoins);
    el["gift-coin-wrap"].classList.toggle("hidden", !isCoins);
  }

  async function searchPlayersForGift(query) {
    const resultsEl = el["gift-recipient-results"];
    const cleaned = String(query || "").trim();
    if (cleaned.length < 2) {
      resultsEl.textContent = "";
      resultsEl.classList.add("hidden");
      return;
    }

    try {
      const data = await apiFetch(`/players/search?q=${encodeURIComponent(cleaned)}`);
      const players = (data && data.players) || [];
      resultsEl.textContent = "";
      if (!players.length) {
        resultsEl.classList.add("hidden");
        return;
      }

      players.forEach((pl) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "gift-search-item";

        const av = document.createElement("span");
        av.innerHTML = window.renderAvatarSVG(pl.avatar_config || {}, 28);

        const label = document.createElement("span");
        label.textContent = `${pl.display_name} (${pl.current_region_label || ""})`;

        item.appendChild(av);
        item.appendChild(label);
        item.addEventListener("click", () => {
          state.gifts.selectedRecipientId = pl.user_id;
          state.gifts.selectedRecipientName = pl.display_name;
          el["gift-recipient-input"].value = pl.display_name;
          el["gift-selected-recipient-pill"].textContent =
            `✓ Recipient: ${pl.display_name} (${pl.current_region_label || ""})`;
          el["gift-selected-recipient-pill"].classList.remove("hidden");
          resultsEl.classList.add("hidden");
        });
        resultsEl.appendChild(item);
      });
      resultsEl.classList.remove("hidden");
    } catch (_) {
      resultsEl.classList.add("hidden");
    }
  }

  async function handleGiftSendSubmit(event) {
    event.preventDefault();
    if (!state.gifts.sendingPet) return;
    hideInlineAlert(el["gift-send-error"]);

    const recipientQuery =
      state.gifts.selectedRecipientId || el["gift-recipient-input"].value.trim();
    if (!recipientQuery) {
      showInlineAlert(el["gift-send-error"], "Enter a player's display name or Player ID.");
      el["gift-recipient-input"].focus();
      return;
    }

    const coinThankYou =
      state.gifts.giftMode === "coins"
        ? Math.max(1, Math.trunc(Number(el["gift-coin-input"].value || 1)))
        : 0;
    const note = el["gift-note-input"].value.trim();

    el["btn-submit-gift-send"].disabled = true;
    try {
      const data = await apiFetch("/gifts", {
        method: "POST",
        body: {
          pet_id: state.gifts.sendingPet.id,
          recipient_query: recipientQuery,
          coin_thank_you: coinThankYou,
          note,
        },
      });
      closeGiftSendModal();
      showToast(data.message || "Gift offer sent!", "success", 4800);
      await Promise.all([loadGifts(), loadSanctuaryPets({ autoSelectActive: false })]);
      if (state.activePet) {
        await selectPet(state.activePet.id, { persistActive: false });
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["gift-send-error"], err.message || "Could not send gift offer.");
      }
    } finally {
      el["btn-submit-gift-send"].disabled = false;
    }
  }

  // ==========================================================================
  // Sanctuary JSON Download Export
  // ==========================================================================
  async function handleExportSanctuary() {
    const token = getToken();
    if (!token) return;

    el["btn-export-sanctuary"].disabled = true;
    try {
      const response = await fetch(`${API_BASE}/export/sanctuary`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      if (response.status === 401) {
        handleUnauthorizedSession();
        return;
      }

      if (!response.ok) {
        let msg = `Export failed (HTTP ${response.status}).`;
        try {
          const errData = await response.json();
          msg = extractErrorMessage(errData, msg);
        } catch (_) {
          // Keep default status message.
        }
        throw new Error(msg);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "tama-neko-2-kounkaie-save.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      showToast("Save data downloaded!", "success");
    } catch (err) {
      showToast(err.message || "Could not export save data.", "error");
    } finally {
      el["btn-export-sanctuary"].disabled = false;
    }
  }

  // ==========================================================================
  // Event Binding & Boot
  // ==========================================================================
  function bindEvents() {
    // Top bar & 3-Dashboard Navigation
    el["btn-preview-day-night"].addEventListener("click", toggleDayNightPreview);
    el["api-status-badge"].addEventListener("click", checkApiHealth);
    el["btn-header-region"].addEventListener("click", () => {
      state.selectedWorldCountry = getCurrentRegionId();
      setActiveDashboard("world");
    });
    el["btn-open-gifts"].addEventListener("click", () => openGiftsInboxModal("incoming"));
    el["btn-daily-checkin"].addEventListener("click", handleDailyCheckin);
    el["btn-open-adopt"].addEventListener("click", () => openStudioModal("adopt"));
    el["btn-export-sanctuary"].addEventListener("click", handleExportSanctuary);
    el["btn-open-account-modal"].addEventListener("click", openAccountModal);
    el["btn-logout"].addEventListener("click", handleLogout);

    el["nav-btn-sanctuary"].addEventListener("click", () => setActiveDashboard("sanctuary"));
    el["nav-btn-world"].addEventListener("click", () => setActiveDashboard("world"));
    el["nav-btn-profile"].addEventListener("click", () => setActiveDashboard("profile"));
    el["btn-world-goto-profile"].addEventListener("click", () => setActiveDashboard("profile"));

    // Fortune World Overworld Map, Travel, Plaza Rooms, Pet-Friend Match & Dual Boards
    el["btn-travel-region"].addEventListener("click", handleTravelToSelectedRegion);
    el["btn-enter-plaza"].addEventListener("click", () => enterPlazaRoom(state.selectedWorldCountry));
    el["btn-exit-plaza"].addEventListener("click", exitPlazaRoom);
    el["plaza-chat-form"].addEventListener("submit", handlePlazaChatSubmit);
    el["btn-board-tab-wishing"].addEventListener("click", () => setActiveBoardTab("wishing"));
    el["btn-board-tab-fortune"].addEventListener("click", () => setActiveBoardTab("fortune"));
    el["board-content-input"].addEventListener("input", () => {
      el["board-char-count"].textContent = `${el["board-content-input"].value.length} / 400`;
    });
    el["board-post-form"].addEventListener("submit", handleBoardPostSubmit);

    // Visitor Card, Blessing & Report Modals
    el["btn-close-visitor"].addEventListener("click", closeVisitorModal);
    el["btn-ok-visitor"].addEventListener("click", closeVisitorModal);
    el["btn-pet-friend-match"].addEventListener("click", handlePetFriendMatchClick);
    el["btn-visitor-gift-companion"].addEventListener("click", () => {
      const uid = state.inspectingVisitorUserId;
      const dname = state.inspectingVisitorDisplayName;
      closeVisitorModal();
      openGiftSendModal(state.activePet, { user_id: uid, display_name: dname });
    });
    el["visitor-modal"].addEventListener("click", (event) => {
      if (event.target === el["visitor-modal"]) closeVisitorModal();
    });

    el["btn-close-bless"].addEventListener("click", closeBlessModal);
    el["btn-cancel-bless"].addEventListener("click", closeBlessModal);
    el["bless-quick-chips"].addEventListener("click", (event) => {
      const chip = event.target.closest("button[data-msg]");
      if (chip) el["bless-message-input"].value = chip.getAttribute("data-msg") || "";
    });
    el["bless-form"].addEventListener("submit", handleBlessSubmit);
    el["bless-post-modal"].addEventListener("click", (event) => {
      if (event.target === el["bless-post-modal"]) closeBlessModal();
    });

    el["btn-close-report"].addEventListener("click", closeReportModal);
    el["btn-cancel-report"].addEventListener("click", closeReportModal);
    el["report-form"].addEventListener("submit", handleReportSubmit);
    el["report-post-modal"].addEventListener("click", (event) => {
      if (event.target === el["report-post-modal"]) closeReportModal();
    });

    // My Profile: Home Origin, My Avatar, Player Card & Privacy Buttons
    el["btn-profile-open-world"].addEventListener("click", () => {
      state.selectedWorldCountry = getCurrentRegionId();
      setActiveDashboard("world");
    });
    el["btn-set-home-region"].addEventListener("click", handleSetHomeRegion);

    // Gift Companion, Main Pet & Gifts Inbox Modals
    el["btn-set-main-pet"].addEventListener("click", handleSetMainPet);
    el["btn-gift-pet"].addEventListener("click", () => openGiftSendModal(state.activePet));
    el["btn-close-gift-send"].addEventListener("click", closeGiftSendModal);
    el["btn-cancel-gift-send"].addEventListener("click", closeGiftSendModal);
    el["gift-mode-free"].addEventListener("click", () => setGiftMode("free"));
    el["gift-mode-coins"].addEventListener("click", () => setGiftMode("coins"));
    const debouncedPlayerSearch = debounce(() => {
      state.gifts.selectedRecipientId = "";
      state.gifts.selectedRecipientName = "";
      el["gift-selected-recipient-pill"].classList.add("hidden");
      searchPlayersForGift(el["gift-recipient-input"].value);
    }, 240);
    el["gift-recipient-input"].addEventListener("input", debouncedPlayerSearch);
    el["gift-send-form"].addEventListener("submit", handleGiftSendSubmit);
    el["gift-send-modal"].addEventListener("click", (event) => {
      if (event.target === el["gift-send-modal"]) closeGiftSendModal();
    });

    el["btn-close-gifts-inbox"].addEventListener("click", closeGiftsInboxModal);
    el["btn-ok-gifts-inbox"].addEventListener("click", closeGiftsInboxModal);
    el["btn-gifts-tab-incoming"].addEventListener("click", () => {
      state.gifts.activeTab = "incoming";
      updateGiftsTabButtons();
      renderGiftsInboxList();
    });
    el["btn-gifts-tab-outgoing"].addEventListener("click", () => {
      state.gifts.activeTab = "outgoing";
      updateGiftsTabButtons();
      renderGiftsInboxList();
    });
    el["gifts-inbox-modal"].addEventListener("click", (event) => {
      if (event.target === el["gifts-inbox-modal"]) closeGiftsInboxModal();
    });

    el["btn-studio-open-world"].addEventListener("click", () => {
      closeStudioModal();
      state.selectedWorldCountry = getCurrentRegionId();
      setActiveDashboard("world");
    });

    // My Profile: My Avatar, Player Card & Privacy Buttons
    el["btn-save-avatar"].addEventListener("click", handleSaveAvatarProfile);
    el["networking-form"].addEventListener("submit", handleSaveNetworkingProfile);
    ["profile-display-name", "net-job-role", "net-industry", "net-area-city", "net-bio"].forEach((id) => {
      el[id].addEventListener("input", updateNetworkingCardPreview);
    });
    el["net-goal"].addEventListener("change", updateNetworkingCardPreview);
    el["net-show-toggle"].addEventListener("change", updateNetworkingCardPreview);
    el["btn-profile-view-legal"].addEventListener("click", openLegalModal);
    el["btn-profile-export"].addEventListener("click", handleExportSanctuary);
    el["btn-profile-open-delete"].addEventListener("click", openAccountModal);

    // Wishing Bowl Offering Controls
    el["wishing-offering-chips"].addEventListener("click", (event) => {
      const chip = event.target.closest("button[data-coins]");
      if (!chip) return;
      state.studio.coin_offering = Number(chip.getAttribute("data-coins")) || 33;
      syncWishingBowlOfferingUI();
    });
    el["studio-coin-slider"].addEventListener("input", () => {
      state.studio.coin_offering = Math.max(
        window.TamaCatalog.MIN_WISHING_BOWL_COINS,
        Number(el["studio-coin-slider"].value || 33)
      );
      syncWishingBowlOfferingUI();
    });
    el["studio-coin-offering"].addEventListener("input", () => {
      const val = Number(el["studio-coin-offering"].value || 33);
      if (Number.isFinite(val) && val >= window.TamaCatalog.MIN_WISHING_BOWL_COINS) {
        state.studio.coin_offering = Math.trunc(val);
        syncWishingBowlOfferingUI();
      }
    });

    // Wishing Bowl Reveal Modal
    el["btn-close-wish-reveal"].addEventListener("click", closeWishRevealModal);
    el["btn-ok-wish-reveal"].addEventListener("click", closeWishRevealModal);
    el["wish-reveal-modal"].addEventListener("click", (event) => {
      if (event.target === el["wish-reveal-modal"]) closeWishRevealModal();
    });

    // BGM Controls
    el["btn-bgm-toggle"].addEventListener("click", handleBgmMuteToggle);
    el["bgm-volume-slider"].addEventListener("input", handleBgmVolumeChange);

    // Guest Preview Carousel (12 Landmark Lucky Species)
    el["btn-guest-prev"].addEventListener("click", () => stepGuestCarousel(-1));
    el["btn-guest-next"].addEventListener("click", () => stepGuestCarousel(1));
    el["btn-guest-cta-signup"].addEventListener("click", handleGuestCtaSignup);

    // Auth, Forgot Password & Legal Notice
    el["auth-tab-login"].addEventListener("click", () => setAuthMode("login"));
    el["auth-tab-signup"].addEventListener("click", () => setAuthMode("signup"));
    el["auth-form"].addEventListener("submit", handleAuthSubmit);
    el["btn-forgot-password"].addEventListener("click", handleForgotPasswordClick);
    el["btn-toggle-password"].addEventListener("click", () => {
      const isPassword = el["auth-password"].type === "password";
      el["auth-password"].type = isPassword ? "text" : "password";
      el["btn-toggle-password"].textContent = isPassword ? "Hide" : "Show";
      el["btn-toggle-password"].setAttribute("aria-pressed", String(isPassword));
    });
    el["btn-open-legal-modal"].addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openLegalModal();
    });
    el["btn-footer-legal-modal"].addEventListener("click", openLegalModal);

    // Recovery Modal
    el["btn-close-recovery"].addEventListener("click", closeRecoveryModal);
    el["btn-cancel-recovery"].addEventListener("click", closeRecoveryModal);
    el["recovery-form"].addEventListener("submit", handleRecoverySubmit);

    // Privacy & Account Deletion Modal
    el["btn-close-account"].addEventListener("click", closeAccountModal);
    el["btn-account-view-legal"].addEventListener("click", openLegalModal);
    el["btn-confirm-delete-account"].addEventListener("click", handleDeleteAccountConfirm);
    el["account-modal"].addEventListener("click", (event) => {
      if (event.target === el["account-modal"]) closeAccountModal();
    });

    // Legal Modal
    el["btn-close-legal"].addEventListener("click", closeLegalModal);
    el["btn-ok-legal"].addEventListener("click", closeLegalModal);
    el["legal-modal"].addEventListener("click", (event) => {
      if (event.target === el["legal-modal"]) closeLegalModal();
    });

    // Full-Screen Golden Level-Up Overlay + Save Fortune Card PNG
    el["btn-close-levelup"].addEventListener("click", closeLevelupModal);
    el["btn-ok-levelup"].addEventListener("click", closeLevelupModal);
    el["btn-save-fortune-card"].addEventListener("click", handleSaveFortuneCard);
    el["levelup-modal"].addEventListener("click", (event) => {
      if (event.target === el["levelup-modal"]) closeLevelupModal();
    });

    // Companions Strip Filters
    const debouncedSanctuarySearch = debounce(() => loadSanctuaryPets({ autoSelectActive: false }), 240);
    el["sanctuary-search"].addEventListener("input", debouncedSanctuarySearch);
    el["sanctuary-species-filter"].addEventListener("change", () =>
      loadSanctuaryPets({ autoSelectActive: false })
    );
    el["sanctuary-sort"].addEventListener("change", () =>
      loadSanctuaryPets({ autoSelectActive: false })
    );
    el["btn-empty-adopt"].addEventListener("click", () => openStudioModal("adopt"));
    el["btn-stage-adopt"].addEventListener("click", () => openStudioModal("adopt"));

    // Active Companion Habitat & Care
    el["pet-svg-stage"].addEventListener("click", () => {
      if (state.activePet) {
        triggerPetJoyPop(["♥", "★", "✨", "♪"]);
      }
    });
    el["rename-form"].addEventListener("submit", handleRenameSubmit);
    el["btn-toggle-favorite"].addEventListener("click", handleToggleFavorite);
    el["btn-care-feed"].addEventListener("click", () => handleCareAction("feed"));
    el["btn-care-pet"].addEventListener("click", () => handleCareAction("pet"));
    el["btn-care-play"].addEventListener("click", () => handleCareAction("play"));
    el["btn-care-bless"].addEventListener("click", () => handleCareAction("bless"));
    el["btn-customize-pet"].addEventListener("click", () => openStudioModal("edit"));
    el["btn-release-pet"].addEventListener("click", openReleaseModal);

    // Talk to Your Lucky Pet
    el["chat-form"].addEventListener("submit", handleChatSubmit);
    el["btn-clear-chat"].addEventListener("click", handleClearChatClick);

    // Collapsible Notebook & Tabs
    el["tab-btn-facts"].addEventListener("click", () => setActiveWorkspaceTab("facts"));
    el["tab-btn-logs"].addEventListener("click", () => setActiveWorkspaceTab("logs"));
    el["btn-toggle-notebook"].addEventListener("click", () => setNotebookOpen(!state.notebookOpen));

    // Facts CRUD & Filters
    el["fact-category-pills"].addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-category]");
      if (!btn) return;
      state.factCategory = btn.getAttribute("data-category") || "";
      el["fact-category-pills"].querySelectorAll(".filter-pill").forEach((pill) => {
        pill.classList.toggle("active", pill === btn);
      });
      if (state.activePet) {
        loadFacts(state.activePet.id);
      }
    });

    const debouncedFactSearch = debounce(() => {
      state.factSearch = el["fact-search-input"].value.trim();
      if (state.activePet) {
        loadFacts(state.activePet.id);
      }
    }, 240);
    el["fact-search-input"].addEventListener("input", debouncedFactSearch);
    el["add-fact-form"].addEventListener("submit", handleAddFactSubmit);

    // Care Logs
    el["btn-refresh-logs"].addEventListener("click", () => {
      if (state.activePet) loadCareLogs(state.activePet.id);
    });

    // 6-Step Studio Modal
    el["btn-close-studio"].addEventListener("click", closeStudioModal);
    el["btn-cancel-studio"].addEventListener("click", closeStudioModal);
    el["btn-studio-random"].addEventListener("click", handleStudioLuckyRoll);
    el["btn-studio-jump"].addEventListener("click", handleStudioJumpToId);
    el["studio-jump-id"].addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        handleStudioJumpToId();
      }
    });
    el["studio-suggested-names"].addEventListener("change", () => {
      const picked = el["studio-suggested-names"].value.trim();
      if (picked) {
        el["studio-pet-name"].value = picked;
      }
    });
    el["btn-submit-studio"].addEventListener("click", handleStudioSubmit);
    el["studio-modal"].addEventListener("click", (event) => {
      if (event.target === el["studio-modal"]) closeStudioModal();
    });

    // Confirm Release Modal
    el["btn-close-release"].addEventListener("click", closeReleaseModal);
    el["btn-cancel-release"].addEventListener("click", closeReleaseModal);
    el["btn-confirm-release"].addEventListener("click", handleConfirmRelease);
    el["confirm-release-modal"].addEventListener("click", (event) => {
      if (event.target === el["confirm-release-modal"]) closeReleaseModal();
    });

    // Escape closes topmost active modal
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!el["legal-modal"].classList.contains("hidden")) closeLegalModal();
      else if (!el["recovery-modal"].classList.contains("hidden")) closeRecoveryModal();
      else if (!el["report-post-modal"].classList.contains("hidden")) closeReportModal();
      else if (!el["bless-post-modal"].classList.contains("hidden")) closeBlessModal();
      else if (!el["visitor-modal"].classList.contains("hidden")) closeVisitorModal();
      else if (!el["account-modal"].classList.contains("hidden")) closeAccountModal();
      else if (!el["wish-reveal-modal"].classList.contains("hidden")) closeWishRevealModal();
      else if (!el["levelup-modal"].classList.contains("hidden")) closeLevelupModal();
      else if (!el["gift-send-modal"].classList.contains("hidden")) closeGiftSendModal();
      else if (!el["gifts-inbox-modal"].classList.contains("hidden")) closeGiftsInboxModal();
      else if (!el["confirm-release-modal"].classList.contains("hidden")) closeReleaseModal();
      else if (!el["studio-modal"].classList.contains("hidden")) closeStudioModal();
    });
  }

  async function boot() {
    cacheDomElements();
    populateSuggestedNamesDropdown();
    populateHomeRegionDropdowns();
    bindEvents();
    startGmt8Clock();
    initYouTubeBgm();
    checkApiHealth();
    await initSupabaseBrowserClient();

    if (getToken()) {
      await enterAuthenticatedApp();
    } else {
      setAuthMode("login");
      switchToAuthView();
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
