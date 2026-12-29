/**
 * Tama-Neko — Radiant Sanctuary Frontend Controller (v2.1)
 *
 * Connects directly to http://127.0.0.1:8000 for:
 * - Sanctuary health & 3,600-combination realistic lucky pet catalog
 * - Supabase Auth (signup / login / JWT logout / 401 handling)
 * - My Sanctuary Companions CRUD (6-step adopt, customize, care, rename, favorite, release)
 * - Talk to Your Lucky Pet (realistic animal sounds + Rare Lucky Insights up to Level 88)
 * - Memory Vault Facts CRUD + Care Logs + Sanctuary JSON Export
 */

(function initTamaNekoApp() {
  "use strict";

  const API_BASE =
  window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost"
    ? "http://127.0.0.1:8000"
    : "https://tama-neko-2.onrender.com";
  const TOKEN_KEY = "tn2_token";
  const FACT_CATEGORIES = ["Hobby", "Job", "Family", "Habit", "Goal", "Personal"];

  const state = {
    authMode: "login", // "login" | "signup"
    pets: [],
    allOwnedCombos: new Map(), // combo_id -> { id, name }
    collectedCount: 0,
    activePetId: null,
    activePet: null,
    messages: [],
    luckyInsightMessageIds: new Set(),
    facts: [],
    logs: [],
    factCategory: "",
    factSearch: "",
    editingFactId: null,
    activeTab: "facts", // "facts" | "logs"
    notebookOpen: true,
    clearChatArmed: false,
    clearChatTimer: null,
    isSendingChat: false,
    studio: {
      mode: "adopt", // "adopt" | "edit"
      editingPetId: null,
      species: "cat",
      trait_primary: "ivory_cream",
      trait_secondary: "solid",
      trait_tertiary: "gold_bell",
      collar_color: "crimson_red",
    },
  };

  // Cached DOM references (every ID strictly matches frontend/index.html)
  const el = {};

  function cacheDomElements() {
    const ids = [
      // Header
      "header-active-pill",
      "header-active-name",
      "header-active-combo",
      "api-status-badge",
      "api-status-dot",
      "api-status-text",
      "header-auth-actions",
      "btn-open-adopt",
      "btn-export-sanctuary",
      "btn-logout",
      // Auth
      "auth-view",
      "auth-tab-login",
      "auth-tab-signup",
      "auth-form",
      "auth-email",
      "auth-password",
      "btn-toggle-password",
      "auth-feedback",
      "btn-auth-submit",
      "auth-api-note",
      // Main App & My Sanctuary Companions
      "app-view",
      "collection-progress-badge",
      "sanctuary-search",
      "sanctuary-species-filter",
      "sanctuary-sort",
      "sanctuary-error",
      "sanctuary-cards",
      "sanctuary-empty",
      "sanctuary-empty-text",
      "btn-empty-adopt",
      // Active Companion Habitat & Stat Card
      "no-pet-stage",
      "btn-stage-adopt",
      "active-pet-content",
      "pet-species-tier-badge",
      "pet-combo-badge",
      "pet-code-badge",
      "pet-insight-odds",
      "pet-mood-badge",
      "pet-low-bond-note",
      "pet-joy-burst",
      "btn-toggle-favorite",
      "pet-svg-stage",
      "pet-appearance-summary",
      "rename-form",
      "pet-rename-input",
      "btn-rename-pet",
      "pet-affinity-text",
      "pet-affinity-track",
      "pet-affinity-bar",
      "pet-fortune-level",
      "pet-meta-counts",
      "btn-care-feed",
      "btn-care-pet",
      "btn-care-play",
      "btn-care-bless",
      "btn-customize-pet",
      "btn-release-pet",
      "pet-panel-error",
      // Talk to Your Lucky Pet Dialogue Box
      "chat-pet-name",
      "btn-clear-chat",
      "chat-error",
      "chat-messages",
      "chat-typing-indicator",
      "chat-typing-text",
      "chat-form",
      "chat-input",
      "btn-chat-send",
      // Collapsible Sanctuary Notebook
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
      // 6-Step Studio Modal
      "studio-modal",
      "studio-modal-title",
      "studio-modal-subtitle",
      "btn-close-studio",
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
      "studio-lore-origin",
      "studio-lore-story",
      "studio-lore-modern",
      "studio-primary-options",
      "studio-secondary-options",
      "studio-tertiary-options",
      "studio-collar-options",
      "studio-suggested-names",
      "studio-pet-name",
      "studio-active-wrap",
      "studio-set-active",
      "studio-error",
      "btn-cancel-studio",
      "btn-submit-studio",
      // Confirm Release Modal
      "confirm-release-modal",
      "btn-close-release",
      "release-pet-preview",
      "release-pet-message",
      "release-error",
      "btn-cancel-release",
      "btn-confirm-release",
      // Toasts
      "toast-stack",
    ];

    ids.forEach((id) => {
      el[id] = document.getElementById(id);
    });
  }

  // ==========================================================================
  // Utility Helpers (Toasts, Alerts, Mood, Joy Bounce, Formatting)
  // ==========================================================================
  function showToast(message, type = "info", durationMs = 3800) {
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
    const { method = "GET", body = undefined, skipAuth = false } = options;
    const headers = { Accept: "application/json" };

    if (!skipAuth) {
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

    if (response.status === 401 && !skipAuth) {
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
        text.textContent = "Sanctuary Active";
      } else if (health && health.status === "ok") {
        dot.className = "status-dot status-warn";
        text.textContent = "Database Offline";
      } else {
        dot.className = "status-dot status-offline";
        text.textContent = "Sanctuary Degraded";
      }
    } catch (_) {
      dot.className = "status-dot status-offline";
      text.textContent = "Sanctuary Offline";
    }
  }

  async function ensureCatalogLoaded() {
    const result = await window.TamaCatalog.loadCatalog(API_BASE);
    if (!result.ok) {
      showToast(result.error || "Could not load companion catalog from server.", "error");
    }
    populateSuggestedNamesDropdown();
    return result;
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
  // View Switching & Auth Flows
  // ==========================================================================
  function switchToAuthView() {
    el["auth-view"].classList.remove("hidden");
    el["app-view"].classList.add("hidden");
    el["header-auth-actions"].classList.add("hidden");
    el["header-active-pill"].classList.add("hidden");
    closeStudioModal();
    closeReleaseModal();
  }

  function switchToAppView() {
    el["auth-view"].classList.add("hidden");
    el["app-view"].classList.remove("hidden");
    el["header-auth-actions"].classList.remove("hidden");
  }

  function setAuthMode(mode) {
    state.authMode = mode;
    const isLogin = mode === "login";
    el["auth-tab-login"].classList.toggle("active", isLogin);
    el["auth-tab-login"].setAttribute("aria-selected", String(isLogin));
    el["auth-tab-signup"].classList.toggle("active", !isLogin);
    el["auth-tab-signup"].setAttribute("aria-selected", String(!isLogin));
    el["btn-auth-submit"].textContent = isLogin ? "Enter Sanctuary ▶" : "Create Account ★";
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

    const endpoint = state.authMode === "login" ? "/auth/login" : "/auth/signup";
    el["btn-auth-submit"].disabled = true;
    el["btn-auth-submit"].textContent =
      state.authMode === "login" ? "Signing in…" : "Creating account…";

    try {
      const data = await apiFetch(endpoint, {
        method: "POST",
        body: { email, password },
        skipAuth: true,
      });

      if (data && data.access_token) {
        setToken(data.access_token);
        el["auth-password"].value = "";
        showToast("Welcome back to Tama-Neko Radiant Sanctuary!", "success");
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
    showToast("Signed out of your sanctuary.", "info");
  }

  async function enterAuthenticatedApp() {
    switchToAppView();
    await ensureCatalogLoaded();
    await refreshOwnedComboIndex();
    await loadSanctuaryPets({ autoSelectActive: true });
  }

  // ==========================================================================
  // My Sanctuary Companions Strip (Circular Portraits, Search, Filter, Sort)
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
      // Errors surfaced by main loader.
    }
  }

  function updateCollectionBadge() {
    const total = window.TamaCatalog.TOTAL_COMBINATIONS;
    el["collection-progress-badge"].textContent =
      `${state.collectedCount.toLocaleString()} / ${total.toLocaleString()} Collected`;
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
        ? "No sanctuary companions match that search or species filter."
        : "No companions in your sanctuary yet! Open the Adoption Studio to welcome your first lucky pet.";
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

      const svgWrap = document.createElement("div");
      svgWrap.className = "companion-portrait-svg";
      svgWrap.innerHTML = window.renderPetSVG(
        pet.species,
        pet.trait_primary,
        pet.trait_secondary,
        pet.trait_tertiary,
        pet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
        62
      );
      ring.appendChild(svgWrap);

      const lvPill = document.createElement("span");
      lvPill.className = "companion-slot-lv";
      lvPill.textContent = `LV.${getPetLevel(pet)}`;
      ring.appendChild(lvPill);

      if (pet.is_favorite) {
        const fav = document.createElement("span");
        fav.className = "companion-slot-fav";
        fav.textContent = "★";
        fav.title = "Favorite companion";
        ring.appendChild(fav);
      }

      const nameEl = document.createElement("span");
      nameEl.className = "companion-slot-name";
      nameEl.textContent = pet.name;

      const numEl = document.createElement("span");
      numEl.className = "companion-slot-num";
      numEl.textContent = window.TamaCatalog.formatComboId(pet.combo_id);

      slot.appendChild(ring);
      slot.appendChild(nameEl);
      slot.appendChild(numEl);

      slot.addEventListener("click", () => {
        selectPet(pet.id, { persistActive: !pet.is_active });
      });

      container.appendChild(slot);
    });

    // Quick "+" slot to open the 6-Step Adoption Studio
    const addSlot = document.createElement("button");
    addSlot.type = "button";
    addSlot.className = "companion-slot companion-slot-add";
    addSlot.title = "Adopt a new lucky companion";

    const addRing = document.createElement("div");
    addRing.className = "companion-portrait-ring";
    addRing.textContent = "+";

    const addLabel = document.createElement("span");
    addLabel.className = "companion-slot-name";
    addLabel.textContent = "Adopt";

    const addSub = document.createElement("span");
    addSub.className = "companion-slot-num";
    addSub.textContent = "3,600 LOOKS";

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
  // Active Companion Habitat & Stat Card Rendering
  // ==========================================================================
  function renderActivePetEmpty() {
    el["no-pet-stage"].classList.remove("hidden");
    el["active-pet-content"].classList.add("hidden");
    el["header-active-pill"].classList.add("hidden");

    el["chat-pet-name"].textContent = "Select a Companion";
    el["chat-input"].disabled = true;
    el["btn-chat-send"].disabled = true;
    el["btn-clear-chat"].disabled = true;

    el["chat-messages"].textContent = "";
    const emptyChat = document.createElement("div");
    emptyChat.className = "dialogue-empty";
    emptyChat.textContent =
      "Adopt a lucky companion from the Studio to welcome them to the sunlit meadow!";
    el["chat-messages"].appendChild(emptyChat);

    state.facts = [];
    state.logs = [];
    renderFactsList();
    renderCareLogs();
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

    // Header active companion pill
    el["header-active-pill"].classList.remove("hidden");
    el["header-active-name"].textContent = pet.name;
    el["header-active-combo"].textContent = `${window.TamaCatalog.formatComboId(pet.combo_id)} · LV.${level}`;

    // Species & combination badges
    const spInfo = window.TamaCatalog.getSpeciesInfo(pet.species);
    const spLabel = (pet.labels && pet.labels.species) || (spInfo && spInfo.name) || pet.species;
    el["pet-species-tier-badge"].textContent = spLabel;
    el["pet-species-tier-badge"].className = "pixel-badge badge-emerald";

    el["pet-combo-badge"].textContent =
      `${window.TamaCatalog.formatComboId(pet.combo_id)} / ${window.TamaCatalog.TOTAL_COMBINATIONS.toLocaleString()}`;
    el["pet-code-badge"].textContent = pet.appearance_code;

    // Favorite toggle button
    el["btn-toggle-favorite"].textContent = pet.is_favorite ? "★" : "☆";
    el["btn-toggle-favorite"].classList.toggle("is-favorite", Boolean(pet.is_favorite));
    el["btn-toggle-favorite"].setAttribute("aria-pressed", String(Boolean(pet.is_favorite)));

    // Smooth kawaii SVG on sunlit meadow pedestal
    el["pet-svg-stage"].innerHTML = window.renderPetSVG(
      pet.species,
      pet.trait_primary,
      pet.trait_secondary,
      pet.trait_tertiary,
      collar,
      235
    );

    const summary =
      (pet.labels && pet.labels.summary) ||
      `${pet.trait_primary} ${pet.trait_secondary} ${spLabel}`;
    el["pet-appearance-summary"].textContent = summary;

    el["pet-rename-input"].value = pet.name;

    // Level (LV. X / 88) & Lucky Insight Odds (1/88 -> 1/8)
    const computedOdds = window.TamaCatalog.computeInsightOdds(level, affinity);
    const oddsLabel = pet.insight_chance_label || computedOdds.label;
    const lowBond =
      typeof pet.care_penalty_active === "boolean"
        ? pet.care_penalty_active
        : computedOdds.carePenaltyActive;

    el["pet-fortune-level"].textContent = `LV. ${level} / ${window.TamaCatalog.MAX_PET_LEVEL}`;
    el["pet-insight-odds"].textContent = `Insight Odds: ${oddsLabel}`;
    el["pet-mood-badge"].textContent = getMoodLabel(affinity);
    el["pet-low-bond-note"].classList.toggle("hidden", !lowBond);

    // Bond gauge
    el["pet-affinity-text"].textContent = `${affinity} / 100`;
    el["pet-affinity-bar"].style.width = `${affinity}%`;
    el["pet-affinity-track"].setAttribute("aria-valuenow", String(affinity));

    const fCount = Number(pet.fact_count ?? state.facts.length);
    const mCount = Number(pet.message_count ?? state.messages.length);
    el["pet-meta-counts"].textContent =
      `${fCount} ${fCount === 1 ? "memory" : "memories"} · ${mCount} ${mCount === 1 ? "chat" : "chats"}`;

    // Talk to Your Lucky Pet box controls
    el["chat-pet-name"].textContent = `${pet.name} (${spLabel})`;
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
    }
    renderSanctuaryCards();
    renderActivePetPanel();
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
      await loadCareLogs(state.activePet.id);
      const logNote = (data.care_log && data.care_log.note) || `Completed '${action}' care action.`;
      showToast(logNote, "success");
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["pet-panel-error"], err.message || "Care action failed.");
      }
    } finally {
      careButtons.forEach((btn) => {
        btn.disabled = false;
      });
    }
  }

  // ==========================================================================
  // Custom Confirm Release Companion Modal
  // ==========================================================================
  function openReleaseModal() {
    if (!state.activePet) return;
    hideInlineAlert(el["release-error"]);
    el["release-pet-preview"].innerHTML = window.renderPetSVG(
      state.activePet.species,
      state.activePet.trait_primary,
      state.activePet.trait_secondary,
      state.activePet.trait_tertiary,
      state.activePet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR,
      116
    );
    el["release-pet-message"].textContent =
      `Release "${state.activePet.name}" (${window.TamaCatalog.formatComboId(state.activePet.combo_id)} · ${state.activePet.appearance_code})?`;
    el["confirm-release-modal"].classList.remove("hidden");
  }

  function closeReleaseModal() {
    el["confirm-release-modal"].classList.add("hidden");
    hideInlineAlert(el["release-error"]);
  }

  async function handleConfirmRelease() {
    if (!state.activePet) return;
    hideInlineAlert(el["release-error"]);
    el["btn-confirm-release"].disabled = true;

    const targetId = state.activePet.id;
    const targetName = state.activePet.name;

    try {
      const data = await apiFetch(`/pets/${targetId}`, { method: "DELETE" });
      closeReleaseModal();
      showToast(`Released "${targetName}" from your sanctuary.`, "info");

      await refreshOwnedComboIndex();
      state.activePetId = data.promoted_active_pet_id || null;
      await loadSanctuaryPets({ autoSelectActive: true });
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["release-error"], err.message || "Failed to release companion.");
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
        insightHeader.textContent = "✨ Rare Lucky Insight";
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
        insightPill.textContent = "✨ Rare Lucky Insight";
        meta.appendChild(insightPill);
      }

      if (!isUser && msg.used_fallback) {
        const fbBadge = document.createElement("span");
        fbBadge.className = "chat-tag-fallback";
        fbBadge.textContent = "OFFLINE NOTE";
        meta.appendChild(fbBadge);
      }

      if (!isUser && msg.saved_fact_id) {
        const memBadge = document.createElement("span");
        memBadge.className = "chat-tag-memory";
        memBadge.textContent = "MEMORY SAVED";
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

      if (isLucky) {
        triggerPetJoyPop(["✨", "★", "💛", "✨"]);
        showToast(
          `✨ Rare Lucky Insight (${data.insight_chance_label || "rare"})!`,
          "info",
          4800
        );
      } else {
        triggerPetJoyPop(["♪", "♥", "✨"]);
      }

      await loadCareLogs(petId);

      if (data.saved_fact) {
        showToast(
          `Memory Saved [${data.saved_fact.category}]: ${data.saved_fact.detail}`,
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

    // Safe 2-click inline confirmation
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
  // Collapsible Tabbed Sanctuary Notebook (Memory Vault & Care Logs)
  // ==========================================================================
  function setNotebookOpen(isOpen) {
    state.notebookOpen = Boolean(isOpen);
    el["notebook-content"].classList.toggle("hidden", !state.notebookOpen);
    el["btn-toggle-notebook"].setAttribute("aria-expanded", String(state.notebookOpen));
    el["btn-toggle-notebook"].textContent = state.notebookOpen
      ? "Hide Notebook ▴"
      : "Open Notebook ▾";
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
      msg.textContent = "Select a companion above to view its Memory Vault.";
      list.appendChild(msg);
      return;
    }

    if (state.facts.length === 0) {
      const msg = document.createElement("div");
      msg.className = "empty-list-msg";
      msg.textContent =
        state.factCategory || state.factSearch
          ? "No memory notes match your current filter."
          : `No notes saved for ${state.activePet.name} yet. Add one above or share something in chat!`;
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
      showToast(`Recorded [${category}] note in Memory Vault.`, "success");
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
          : actionKey === "chat"
          ? "pixel-badge badge-gold"
          : "pixel-badge badge-sky";
      actionBadge.textContent = actionKey.toUpperCase();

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
  // 6-Step Adoption & Appearance Studio Modal
  // ==========================================================================
  function openStudioModal(mode = "adopt") {
    hideInlineAlert(el["studio-error"]);
    populateSuggestedNamesDropdown();
    state.studio.mode = mode;

    if (mode === "edit" && state.activePet) {
      state.studio.editingPetId = state.activePet.id;
      const validExisting = window.TamaCatalog.resolveAppearance(
        state.activePet.species,
        state.activePet.trait_primary,
        state.activePet.trait_secondary,
        state.activePet.trait_tertiary,
        state.activePet.collar_color || window.TamaCatalog.DEFAULT_COLLAR_COLOR
      );
      const fallbackStart = window.TamaCatalog.resolveByComboId(1);
      const chosen = validExisting || fallbackStart;

      state.studio.species = chosen.species;
      state.studio.trait_primary = chosen.trait_primary;
      state.studio.trait_secondary = chosen.trait_secondary;
      state.studio.trait_tertiary = chosen.trait_tertiary;
      state.studio.collar_color = chosen.collar_color;

      el["studio-modal-title"].textContent = `Customize ${state.activePet.name}`;
      el["studio-modal-subtitle"].textContent =
        "Update species, coat, markings, charm, collar color, or name across 3,600 looks.";
      el["studio-pet-name"].value = state.activePet.name;
      el["studio-suggested-names"].value = "";
      el["studio-active-wrap"].classList.add("hidden");
      el["btn-submit-studio"].textContent = "Save New Look ★";
    } else {
      state.studio.mode = "adopt";
      state.studio.editingPetId = null;

      const ownedIds = new Set(state.allOwnedCombos.keys());
      const starter = ownedIds.has(1)
        ? window.TamaCatalog.randomAppearance({ excludeComboIds: ownedIds })
        : window.TamaCatalog.resolveByComboId(1);

      state.studio.species = starter.species;
      state.studio.trait_primary = starter.trait_primary;
      state.studio.trait_secondary = starter.trait_secondary;
      state.studio.trait_tertiary = starter.trait_tertiary;
      state.studio.collar_color = starter.collar_color;

      el["studio-modal-title"].textContent = "Adopt a Lucky Companion";
      el["studio-modal-subtitle"].textContent =
        "Personalize your companion in 6 simple steps across 8 realistic lucky animals.";
      el["studio-pet-name"].value = "";
      el["studio-suggested-names"].value = "";
      el["studio-set-active"].checked = true;
      el["studio-active-wrap"].classList.remove("hidden");
      el["btn-submit-studio"].textContent = "Adopt into Sanctuary ★";
    }

    renderStudioSpeciesGrid();
    renderStudioTraitPickers();
    updateStudioLivePreview();
    el["studio-modal"].classList.remove("hidden");
  }

  function closeStudioModal() {
    el["studio-modal"].classList.add("hidden");
    hideInlineAlert(el["studio-error"]);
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
        54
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
    el["studio-lore-title"].textContent = sp.name || sp.label;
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

      const dot = document.createElement("span");
      dot.className = "swatch-dot";
      dot.style.backgroundColor = opt.hex || "#fbbf24";

      const text = document.createElement("span");
      text.textContent = opt.label;

      btn.appendChild(dot);
      btn.appendChild(text);

      btn.addEventListener("click", () => onSelect(opt.key));
      container.appendChild(btn);
    });
  }

  function renderStudioTraitPickers() {
    // Step 2: 6 realistic Coat Colors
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

    // Step 3: 3 realistic Patterns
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

    // Step 4: 5 realistic Lucky Accessories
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

    // Step 5: 5 realistic Collar / Band Colors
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

    el["studio-svg-preview"].innerHTML = window.renderPetSVG(
      resolved.species,
      resolved.trait_primary,
      resolved.trait_secondary,
      resolved.trait_tertiary,
      resolved.collar_color,
      220
    );

    updateStudioLoreCard(resolved.species);

    el["studio-combo-id"].textContent =
      `${window.TamaCatalog.formatComboId(resolved.combo_id)} / ${window.TamaCatalog.TOTAL_COMBINATIONS.toLocaleString()}`;
    el["studio-appearance-code"].textContent = resolved.appearance_code;
    el["studio-summary-text"].textContent = resolved.labels.summary;
    el["studio-jump-id"].value = String(resolved.combo_id);

    const existing = state.allOwnedCombos.get(resolved.combo_id);
    const isDuplicate =
      Boolean(existing) &&
      !(state.studio.mode === "edit" && existing.id === state.studio.editingPetId);

    if (isDuplicate) {
      showInlineAlert(
        el["studio-owned-warning"],
        `You already adopted ${window.TamaCatalog.formatComboId(resolved.combo_id)} as "${existing.name}". Change a trait or click Lucky Roll!`,
        "warn"
      );
    } else {
      hideInlineAlert(el["studio-owned-warning"]);
    }
  }

  function handleStudioLuckyRoll() {
    hideInlineAlert(el["studio-error"]);
    const excludeSet = new Set(state.allOwnedCombos.keys());
    const rolled = window.TamaCatalog.randomAppearance({ excludeComboIds: excludeSet });
    if (!rolled) return;

    state.studio.species = rolled.species;
    state.studio.trait_primary = rolled.trait_primary;
    state.studio.trait_secondary = rolled.trait_secondary;
    state.studio.trait_tertiary = rolled.trait_tertiary;
    state.studio.collar_color = rolled.collar_color;

    renderStudioSpeciesGrid();
    renderStudioTraitPickers();
    updateStudioLivePreview();
  }

  function handleStudioJumpToId() {
    hideInlineAlert(el["studio-error"]);
    const maxCombo = window.TamaCatalog.TOTAL_COMBINATIONS;
    const raw = Number(el["studio-jump-id"].value);
    if (!Number.isInteger(raw) || raw < 1 || raw > maxCombo) {
      showInlineAlert(el["studio-error"], `Enter a whole number between 1 and ${maxCombo}.`);
      return;
    }

    const found = window.TamaCatalog.resolveByComboId(raw);
    if (!found) {
      showInlineAlert(el["studio-error"], `Could not resolve combination #${raw}.`);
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
          },
        });
        closeStudioModal();
        showToast(
          `Updated "${data.pet.name}" to ${window.TamaCatalog.formatComboId(data.pet.combo_id)} (${data.pet.appearance_code})!`,
          "success"
        );
        await refreshOwnedComboIndex();
        await loadSanctuaryPets({ autoSelectActive: false });
        await selectPet(data.pet.id, { persistActive: false });
        triggerPetJoyPop(["✨", "★", "♥"]);
      } else {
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
            set_active: setActive,
          },
        });
        closeStudioModal();
        showToast(
          `Welcomed "${data.pet.name}" (${window.TamaCatalog.formatComboId(data.pet.combo_id)} / 3,600)!`,
          "success"
        );
        await refreshOwnedComboIndex();
        state.activePetId = data.pet.id;
        await loadSanctuaryPets({ autoSelectActive: false });
        await selectPet(data.pet.id, { persistActive: false });
        triggerPetJoyPop(["★", "♥", "✨", "♪"]);
      }
    } catch (err) {
      if (!err.handledAuth) {
        showInlineAlert(el["studio-error"], err.message || "Could not save companion.");
      }
    } finally {
      el["btn-submit-studio"].disabled = false;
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
      link.download = "tama-neko-2-sanctuary-export.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      showToast("Sanctuary snapshot downloaded as JSON.", "success");
    } catch (err) {
      showToast(err.message || "Failed to export sanctuary JSON.", "error");
    } finally {
      el["btn-export-sanctuary"].disabled = false;
    }
  }

  // ==========================================================================
  // Event Binding & Boot
  // ==========================================================================
  function bindEvents() {
    // Top bar
    el["api-status-badge"].addEventListener("click", checkApiHealth);
    el["btn-open-adopt"].addEventListener("click", () => openStudioModal("adopt"));
    el["btn-export-sanctuary"].addEventListener("click", handleExportSanctuary);
    el["btn-logout"].addEventListener("click", handleLogout);

    // Auth
    el["auth-tab-login"].addEventListener("click", () => setAuthMode("login"));
    el["auth-tab-signup"].addEventListener("click", () => setAuthMode("signup"));
    el["auth-form"].addEventListener("submit", handleAuthSubmit);
    el["btn-toggle-password"].addEventListener("click", () => {
      const isPassword = el["auth-password"].type === "password";
      el["auth-password"].type = isPassword ? "text" : "password";
      el["btn-toggle-password"].textContent = isPassword ? "Hide" : "Show";
      el["btn-toggle-password"].setAttribute("aria-pressed", String(isPassword));
    });

    // My Sanctuary Companions Filters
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

    // Active Companion Habitat & Stat Card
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

    // Escape closes active modal
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!el["confirm-release-modal"].classList.contains("hidden")) {
        closeReleaseModal();
      } else if (!el["studio-modal"].classList.contains("hidden")) {
        closeStudioModal();
      }
    });
  }

  async function boot() {
    cacheDomElements();
    populateSuggestedNamesDropdown();
    bindEvents();
    checkApiHealth();

    if (getToken()) {
      await enterAuthenticatedApp();
    } else {
      switchToAuthView();
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
