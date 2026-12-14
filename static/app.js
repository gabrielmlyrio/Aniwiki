const state = {
  entries: [],
  savedEntries: [],
  catalogEntries: [],
  nextNumber: 1,
  options: {
    genres: [],
    studios: [],
    audio: [],
    languages: [],
    subtitles: [],
    classifications: [],
    ratings: [],
    opinion_ratings: [],
  },
  activeTab: "create",
  webhookConnected: false,
  deliveryMode: "webhook",
  botEnabled: false,
  isAdmin: false,
  adminUsername: "admin",
  isSending: false,
  isPasteProcessing: false,
};

const animeList = document.getElementById("animeList");
const animeListBatch = document.getElementById("animeListBatch");
const savedAnimeList = document.getElementById("savedAnimeList");
const publicationServersBoard = document.getElementById("publicationServersBoard");
const animeCardTemplate = document.getElementById("animeCardTemplate");
const savedCardTemplate = document.getElementById("savedCardTemplate");
const deliveryModeSelect = document.getElementById("deliveryMode");
const webhookFields = document.getElementById("webhookFields");
const webhookUrlInput = document.getElementById("webhookUrl");
const botFields = document.getElementById("botFields");
const botTokenInput = document.getElementById("botToken");
const botGuildIdInput = document.getElementById("botGuildId");
const botChannelIdInput = document.getElementById("botChannelId");
const botPowerBtn = document.getElementById("botPowerBtn");
const botManageChannelIdInput = document.getElementById("botManageChannelIdInput");
const botManageUseConfigChannelBtn = document.getElementById("botManageUseConfigChannelBtn");
const botManageTestChannelBtn = document.getElementById("botManageTestChannelBtn");
const botManageClearChannelBtn = document.getElementById("botManageClearChannelBtn");
const botManageClearDatabaseBtn = document.getElementById("botManageClearDatabaseBtn");
const cloneSourceGuildIdInput = document.getElementById("cloneSourceGuildIdInput");
const cloneTargetGuildIdInput = document.getElementById("cloneTargetGuildIdInput");
const cloneUseConfigGuildBtn = document.getElementById("cloneUseConfigGuildBtn");
const cloneInviteBotBtn = document.getElementById("cloneInviteBotBtn");
const cloneChannelsBtn = document.getElementById("cloneChannelsBtn");
const botPresenceStartBtn = document.getElementById("botPresenceStartBtn");
const botPresenceStopBtn = document.getElementById("botPresenceStopBtn");
const botPresenceStatus = document.getElementById("botPresenceStatus");
const statusText = document.getElementById("statusText");
const webhookControl = document.getElementById("webhookControl");
const webhookToggleBtn = document.getElementById("webhookToggleBtn");
const webhookToggleText = document.getElementById("webhookToggleText");
const studioDatalist = document.getElementById("studioOptions");
const delayImageToText1Input = document.getElementById("delayImageToText1Seconds");
const delayText1ToText2Input = document.getElementById("delayText1ToText2Seconds");
const delayText2ToSeparatorInput = document.getElementById("delayText2ToSeparatorSeconds");
const sendProgress = document.getElementById("sendProgress");
const sendProgressLabel = document.getElementById("sendProgressLabel");
const sendProgressFill = document.getElementById("sendProgressFill");
const scheduleRunAtInput = document.getElementById("scheduleRunAtInput");
const toastStack = document.getElementById("toastStack");
const loadingIndicator = document.getElementById("loadingIndicator");
const loadingText = document.getElementById("loadingText");
const chainedTitlesInput = document.getElementById("chainedTitlesInput");
const readyTextInput = document.getElementById("readyTextInput");
const importChannelIdInput = document.getElementById("importChannelIdInput");
const importChannelTextBtn = document.getElementById("importChannelTextBtn");
const parseReadyTextBtn = document.getElementById("parseReadyTextBtn");
const adminStatusText = document.getElementById("adminStatusText");
const adminLoginBtn = document.getElementById("adminLoginBtn");
const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const adminLoginPanel = document.getElementById("adminLoginPanel");
const adminUsernameInput = document.getElementById("adminUsernameInput");
const adminPasswordInput = document.getElementById("adminPasswordInput");
const adminSubmitBtn = document.getElementById("adminSubmitBtn");
const catalogGenreFilter = document.getElementById("catalogGenreFilter");
const catalogHeartsFilter = document.getElementById("catalogHeartsFilter");
const reloadCatalogBtn = document.getElementById("reloadCatalogBtn");
const catalogList = document.getElementById("catalogList");
const CLIENT_LOG_ENDPOINT = "/api/client-log";

let loadingCount = 0;

function sendClientLog(level, message, extra = {}) {
  try {
    const payload = {
      level,
      message: String(message || "Erro sem mensagem"),
      extra: {
        ...extra,
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
      },
    };
    const body = JSON.stringify(payload);

    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(CLIENT_LOG_ENDPOINT, blob);
      return;
    }

    fetch(CLIENT_LOG_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch (_error) {
    // no-op: logging should never break the UI
  }
}

window.addEventListener("error", (event) => {
  sendClientLog("error", event.message || "Erro JavaScript", {
    source: event.filename || "desconhecido",
    line: event.lineno || 0,
    column: event.colno || 0,
    stack: event.error && event.error.stack ? String(event.error.stack) : "",
  });
});

window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  let serializedReason = "";
  if (typeof reason === "string") {
    serializedReason = reason;
  } else {
    try {
      serializedReason = JSON.stringify(reason, null, 2);
    } catch (_error) {
      serializedReason = String(reason);
    }
  }

  sendClientLog("error", "Promise rejeitada sem tratamento", {
    reason: serializedReason,
  });
});

function beginLoading(text = "Carregando...") {
  loadingCount += 1;
  if (loadingText) {
    loadingText.textContent = text;
  }
  if (loadingIndicator) {
    loadingIndicator.classList.remove("hidden");
  }
}

function setLoadingText(text = "Carregando...") {
  if (loadingText) {
    loadingText.textContent = text;
  }
}

function endLoading() {
  loadingCount = Math.max(0, loadingCount - 1);
  if (loadingCount === 0 && loadingIndicator) {
    loadingIndicator.classList.add("hidden");
  }
}

function setStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle("is-error", isError);
  statusText.classList.toggle("is-success", !isError && Boolean(message));
}

function dismissToast(toast) {
  if (!toast || !toast.isConnected) return;
  toast.classList.remove("is-visible");
  window.setTimeout(() => {
    if (toast.isConnected) {
      toast.remove();
    }
  }, 180);
}

function showToast(message, isError = false) {
  if (!toastStack || !message) return;

  const toast = document.createElement("article");
  toast.className = `discord-toast ${isError ? "is-error" : "is-success"}`;

  const body = document.createElement("div");
  body.className = "discord-toast-body";

  const title = document.createElement("strong");
  title.className = "discord-toast-title";
  title.textContent = isError ? "Erro" : "Discord";

  const text = document.createElement("p");
  text.className = "discord-toast-text";
  text.textContent = message;

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "discord-toast-close";
  closeButton.textContent = "Fechar";
  closeButton.addEventListener("click", () => dismissToast(toast));

  body.appendChild(title);
  body.appendChild(text);
  toast.appendChild(body);
  toast.appendChild(closeButton);
  toastStack.appendChild(toast);

  window.requestAnimationFrame(() => {
    toast.classList.add("is-visible");
  });

  if (!isError) {
    window.setTimeout(() => dismissToast(toast), 3000);
  }
}

function showResult(message, isError = false, useAlert = true) {
  setStatus(message, isError);
  if (useAlert) {
    showToast(message, isError);
  }
}

function normalizeDelayInputValue(inputEl, fallback) {
  const parsed = Number(inputEl?.value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(15, Math.trunc(parsed)));
}

function syncDelayInputValue(inputEl, fallback) {
  if (!inputEl) return;
  inputEl.value = String(normalizeDelayInputValue(inputEl, fallback));
}

function getStageDelays() {
  return {
    delay_image_to_text1: normalizeDelayInputValue(delayImageToText1Input, 5),
    delay_text1_to_text2: normalizeDelayInputValue(delayText1ToText2Input, 1),
    delay_text2_to_separator: normalizeDelayInputValue(delayText2ToSeparatorInput, 2),
  };
}

function setSendProgress(current, total, active, text = "") {
  const safeTotal = Math.max(1, Number(total) || 1);
  const safeCurrent = Math.max(0, Math.min(safeTotal, Number(current) || 0));
  const percentage = Math.round((safeCurrent / safeTotal) * 100);

  sendProgress.classList.toggle("hidden", !active);
  sendProgressFill.style.width = `${percentage}%`;
  sendProgressLabel.textContent = text || `Enviando ${safeCurrent}/${safeTotal}`;
}

function setPasteProcessingButtonsDisabled(disabled) {
  if (parseReadyTextBtn) parseReadyTextBtn.disabled = Boolean(disabled);
  if (importChannelTextBtn) importChannelTextBtn.disabled = Boolean(disabled);
}

async function withPasteProcessingLock(taskFn) {
  if (state.isPasteProcessing) {
    showResult("Já existe um processamento em andamento na aba Colar Texto Pronto.", true);
    return false;
  }

  state.isPasteProcessing = true;
  setPasteProcessingButtonsDisabled(true);
  try {
    await taskFn();
    return true;
  } finally {
    state.isPasteProcessing = false;
    setPasteProcessingButtonsDisabled(false);
    setSendProgress(0, 1, false, "");
  }
}

function nextFrame() {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

function sendItemLabel(entryOrMeta, fallbackId = "") {
  const number = Number(entryOrMeta?.number) || 0;
  const title = String(entryOrMeta?.title || "").trim();
  if (number && title) return `[ ${number} ] ${title}`;
  if (number) return `[ ${number} ]`;
  if (title) return title;
  if (fallbackId) return `ID ${fallbackId}`;
  return "Anime";
}

function collectMissingNumbers(entries) {
  const numbers = entries
    .map((entry) => Number(entry?.number) || 0)
    .filter((value) => value > 0)
    .sort((a, b) => a - b);

  if (!numbers.length) {
    return [];
  }

  const unique = [...new Set(numbers)];
  const missing = [];
  for (let current = unique[0]; current <= unique[unique.length - 1]; current += 1) {
    if (!unique.includes(current)) {
      missing.push(current);
    }
  }
  return missing;
}

function applySendingLockToButtons() {
  const selectors = [
    "#sendSelectedBtn",
    "#sendSelectedListBtn",
    "#sendSavedSelectedBtn",
    "[data-action='send']",
    "[data-action='send-saved']",
  ];

  for (const selector of selectors) {
    for (const button of document.querySelectorAll(selector)) {
      button.disabled = Boolean(state.isSending);
    }
  }
}

async function runWithSendingLock(taskFn) {
  if (state.isSending) {
    showResult("Já existe um envio em processamento. Aguarde finalizar.", true);
    return false;
  }

  state.isSending = true;
  applySendingLockToButtons();
  try {
    await taskFn();
    return true;
  } finally {
    state.isSending = false;
    applySendingLockToButtons();
    setSendProgress(0, 1, false, "");
  }
}

function normalizeDisplayDate(value) {
  if (!value) return "";
  return String(value).replace("T", " ").slice(0, 19);
}

function formatDurationLabel(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

function publicationAgeLabel(entry) {
  const hasPublication = Boolean(entry.published_at);
  if (!hasPublication) return "-";
  const age = formatDurationLabel(entry.published_age_seconds);
  return entry.published_expired ? `${age} (EXPIRED)` : age;
}

function ratingLabel(value) {
  if (Number(value) === 6) return "6 - ⭐⭐⭐⭐⭐🏆";
  return `${value} - ${"⭐".repeat(Number(value))}`;
}

function opinionRatingLabel(value) {
  const parsed = Number(value) || 1;
  if (parsed === 11) return "11 - ❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️💛";
  return `${parsed} - ${"❤️".repeat(parsed)}`;
}

function normalizeDigits(value, limit = 10) {
  return String(value || "")
    .replace(/\D/g, "")
    .slice(0, limit);
}

function clampInt(value, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, Math.trunc(parsed)));
}

function formatDateMask(value) {
  const digits = normalizeDigits(value, 8);
  const p1 = digits.slice(0, 2);
  const p2 = digits.slice(2, 4);
  const p3 = digits.slice(4, 8);

  if (!p2) return p1;
  if (!p3) return `${p1}/${p2}`;
  return `${p1}/${p2}/${p3}`;
}

function normalizeGoogleApproval(value) {
  const digits = normalizeDigits(value, 3);
  if (!digits) return "";
  const bounded = clampInt(digits, 1, 100);
  return `${bounded}%`;
}

function normalizeBoundedText(value, min, max, maxDigits) {
  const digits = normalizeDigits(value, maxDigits);
  if (!digits) return "";
  return String(clampInt(digits, min, max));
}

function normalizeReleaseEpisodes(type, value, fallbackSpecial = "") {
  const normalizedType = type === "Filme" || type === "OVA" ? type : "Temporada";
  const raw = String(value || "").trim();

  if (normalizedType !== "Temporada" && raw.toUpperCase() === "N") {
    return "N";
  }

  const numeric = normalizeBoundedText(raw, 1, 10000, 5);
  if (numeric) return numeric;

  if (normalizedType !== "Temporada" && fallbackSpecial) {
    return fallbackSpecial;
  }

  return "";
}

function parseReleaseRow(raw, index) {
  if (raw && typeof raw === "object" && raw.type) {
    const type = raw.type === "Filme" || raw.type === "OVA" ? raw.type : "Temporada";
    return {
      type,
      season_number: clampInt(raw.season_number || index + 1, 1, 999),
      episodes: normalizeReleaseEpisodes(type, raw.episodes || "", type === "Temporada" ? "" : "N"),
      date: String(raw.date || ""),
    };
  }

  const seasonText = String((raw && raw.season) || "").trim();
  const seasonMatch = seasonText.match(/^Temporada\s+(\d{1,3})$/i);
  if (seasonMatch) {
    return {
      type: "Temporada",
      season_number: clampInt(seasonMatch[1], 1, 999),
      episodes: normalizeReleaseEpisodes("Temporada", (raw && raw.episodes) || raw.episode_count || ""),
      date: String(raw.date || ""),
    };
  }

  const movieMatch = seasonText.match(/^Filme(?:\s+(\d{1,3}))?$/i);
  if (movieMatch) {
    return {
      type: "Filme",
      season_number: clampInt(movieMatch[1] || index + 1, 1, 999),
      episodes: normalizeReleaseEpisodes("Filme", (raw && raw.episodes) || raw.episode_count || "N", "N"),
      date: String(raw.date || ""),
    };
  }

  const ovaMatch = seasonText.match(/^OVA(?:\s+(\d{1,3}))?$/i);
  if (ovaMatch) {
    return {
      type: "OVA",
      season_number: clampInt(ovaMatch[1] || index + 1, 1, 999),
      episodes: normalizeReleaseEpisodes("OVA", (raw && raw.episodes) || raw.episode_count || "N", "N"),
      date: String(raw.date || ""),
    };
  }

  return {
    type: "Temporada",
    season_number: index + 1,
    episodes: normalizeReleaseEpisodes("Temporada", (raw && raw.episodes) || raw.episode_count || ""),
    date: String((raw && raw.date) || ""),
  };
}

function releaseSeasonLabel(item) {
  if (item.type === "Filme") return `Filme ${clampInt(item.season_number || 1, 1, 999)}`;
  if (item.type === "OVA") return `OVA ${clampInt(item.season_number || 1, 1, 999)}`;
  return `Temporada ${clampInt(item.season_number || 1, 1, 999)}`;
}

function nextSeasonNumber(entry) {
  const numbers = (entry.release_dates || [])
    .filter((row) => row.type === "Temporada")
    .map((row) => clampInt(row.season_number || 1, 1, 999));
  const maxNumber = numbers.length ? Math.max(...numbers) : 0;
  return maxNumber + 1;
}

function computeReleaseTotals(entry) {
  const rows = Array.isArray(entry.release_dates) ? entry.release_dates : [];
  const totalSeasons = rows.reduce((sum, row) => {
    const type = String(row.type || "").trim().toLowerCase();
    return sum + (type === "temporada" ? 1 : 0);
  }, 0);
  const totalEpisodes = rows.reduce((sum, row) => {
    const eps = String(row.episodes || "").trim().toUpperCase();
    if (eps === "N") return sum;
    return sum + (Number(eps) || 0);
  }, 0);
  entry.seasons = totalSeasons > 0 ? String(totalSeasons) : "";
  entry.episodes = totalEpisodes > 0 ? String(totalEpisodes) : "";
}

function previewRatingBadge(value) {
  const parsed = clampInt(Number(value) || 1, 1, 6);
  if (parsed === 6) {
    return "⭐⭐⭐⭐⭐🏆";
  }
  return "⭐".repeat(parsed);
}

function previewOpinionBadge(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "-";
  }
  const parsed = clampInt(Number(value) || 1, 1, 11);
  if (parsed === 11) return "❤️❤️❤️❤️❤️❤️❤️❤️❤️❤️💛";
  return "❤️".repeat(parsed);
}

function previewAudioBadges(audio, language) {
  const normalizedAudio = String(audio || "").toLowerCase();
  const languageLabel = String(language || "Japonês").trim();
  if (normalizedAudio === "dublado") return "[✅](Pt-Br)";
  if (normalizedAudio.includes("original") && normalizedAudio.includes("dublado")) {
    return `[✅](${languageLabel}) [✅](Pt-Br)`;
  }
  return `[✅](${languageLabel})`;
}

function previewSubtitleBadges(subtitle) {
  const subtitleLabel = String(subtitle || "").trim();
  if (!subtitleLabel || subtitleLabel.toLowerCase() === "sem legenda") return "";
  return `[✅](${subtitleLabel})`;
}

function buildPreviewMessage(entry) {
  const payload = toPayload(entry);
  const parsedNumber = Number(payload.number);
  const numberText = Number.isFinite(parsedNumber) && parsedNumber > 0
    ? String(Math.trunc(parsedNumber)).padStart(2, "0")
    : "00";
  const hasTemporada = (payload.release_dates || []).some((item) => /^Temporada\s+\d{1,3}$/i.test(String(item.season || "").trim()));
  const seasonLines = (payload.release_dates || []).map((item) => {
    const seasonLabel = String(item.season || "");
    const episodesCount = String(item.episodes || "0").trim();
    const releaseDate = String(item.date || "").trim();
    const dateText = releaseDate ? `(${releaseDate})` : "";

    if (episodesCount.toUpperCase() === "N") {
      return dateText ? `   ${seasonLabel} ->  ${dateText}` : `   ${seasonLabel} ->`;
    }

    return dateText
      ? `   ${seasonLabel} -> ${episodesCount} Episodios ${dateText}`
      : `   ${seasonLabel} -> ${episodesCount} Episodios`;
  });
  const seasonLinesText = seasonLines.length ? seasonLines.join("\n") : "   Temporada 1 -> 0 Episodios";
  const updatesText = (payload.updates || []).join(" | ");
  const audioBadges = previewAudioBadges(payload.audio, payload.language);
  const subtitleBadges = previewSubtitleBadges(payload.subtitle);

  const lines = [];
  lines.push(["```md", `[ ${numberText} ]( ${payload.title || ""} )`, "```"].join("\n"));
  const ratingRows = [
    ["História", previewRatingBadge(payload.history_rating)],
    ["Animação", previewRatingBadge(payload.animation_rating)],
    ["Trilha Sonora", previewRatingBadge(payload.soundtrack_rating)],
    ["AniWiki Rank", previewOpinionBadge(payload.opinion_rating)],
  ];
  lines.push(
    [
      "```md",
      ...ratingRows.map(([label, value]) => `# ${(label + ":").padEnd(14, " ")} ${value}`),
      "```",
    ].join("\n")
  );
  lines.push(
    [
      "```cs",
      `# Gênero: ${payload.genre || ""}`,
      "# Temporadas e Episódios:",
      seasonLinesText,
      `# Avaliação dos Usuários da Google: (${payload.google_approval || ""})`,
      `# Studio: ${payload.studio || ""}`,
      `# Escrito por: ${payload.writer || ""}`,
      `# Audio: ${audioBadges}`,
      `# Legendado: ${subtitleBadges}`,
      `# Classificação: ${payload.classification || ""}`,
      "```",
    ].join("\n")
  );
  const totalsLines = ["```diff"];
  if (payload.seasons) totalsLines.push(`- Número de Temporadas: ${payload.seasons}`);
  if (hasTemporada && payload.episodes) totalsLines.push(`- Número de Episódios: ${payload.episodes}`);
  totalsLines.push("```");
  if (totalsLines.length > 2) {
    lines.push(totalsLines.join("\n"));
  }
  lines.push(["```ini", `[ATUALIZAÇÃO: ${updatesText}]`, "```"].join("\n"));
  lines.push(["```cs", `Sinopse: ${payload.synopsis || ""}`, "```"].join("\n"));

  if ((payload.links || []).length) {
    const linkLines = ["ASSISTIR EM:"];
    payload.links.forEach((link, index) => {
      linkLines.push(`Link ${index} => <${link}>`);
    });
    lines.push(linkLines.join("\n"));
  }
  return lines.join("\n\n");
}

function splitContentForDiscordClient(content, maxLen = 1900) {
  if (content.length <= maxLen) {
    return [content];
  }

  const chunks = [];
  let current = "";

  for (const paragraph of content.split("\n\n")) {
    const piece = paragraph.trim();
    if (!piece) {
      continue;
    }

    const candidate = current ? `${current}\n\n${piece}` : piece;
    if (candidate.length <= maxLen) {
      current = candidate;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = "";
    }

    if (piece.length <= maxLen) {
      current = piece;
      continue;
    }

    let rest = piece;
    while (rest.length > maxLen) {
      chunks.push(rest.slice(0, maxLen));
      rest = rest.slice(maxLen);
    }
    current = rest;
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function defaultEntry(number) {
  return {
    id: null,
    number,
    title: "",
    image_local_path: "",
    image_public_url: "",
    history_rating: 5,
    animation_rating: 5,
    soundtrack_rating: 5,
    opinion_rating: "",
    genre: state.options.genres[0] || "Action",
    release_dates: [{ type: "Temporada", season_number: 1, episodes: "", date: "" }],
    google_approval: "",
    studio: "",
    writer: "",
    audio: state.options.audio[0] || "Original",
    language: state.options.languages[0] || "Japones",
    subtitle: state.options.subtitles[0] || "Portugues (BR)",
    classification: state.options.classifications[2] || "+16",
    seasons: "1",
    episodes: "1",
    updates: [""],
    synopsis: "",
    links: [""],
    selected: false,
    validationErrors: [],
  };
}

function normalizeEntry(raw) {
  const normalizedReleaseDates = Array.isArray(raw.release_dates) && raw.release_dates.length
    ? raw.release_dates.map((item, index) => parseReleaseRow(item, index))
    : [parseReleaseRow({ season: "Temporada 1", date: raw.release_date || "" }, 0)];

  const rawOpinionRating = raw.opinion_rating ?? raw.opinion_hearts ?? "";

  const normalized = {
    id: raw.id || null,
    number: Number(raw.number) || 0,
    title: raw.title || "",
    image_local_path: raw.image_local_path || "",
    image_public_url: raw.image_public_url || raw.image_url || "",
    history_rating: Number(raw.history_rating) || 1,
    animation_rating: Number(raw.animation_rating) || 1,
    soundtrack_rating: Number(raw.soundtrack_rating) || 1,
    opinion_rating: rawOpinionRating === "" || rawOpinionRating === null || rawOpinionRating === undefined
      ? ""
      : clampInt(rawOpinionRating, 1, 11),
    genre: raw.genre || (state.options.genres[0] || "Action"),
    release_dates: normalizedReleaseDates,
    google_approval: normalizeGoogleApproval(raw.google_approval || ""),
    studio: raw.studio || "",
    writer: raw.writer || "",
    audio: raw.audio || (state.options.audio[0] || "Original"),
    language: raw.language || (state.options.languages[0] || "Japones"),
    subtitle: raw.subtitle || (state.options.subtitles[0] || "Portugues (BR)"),
    classification: raw.classification || "+16",
    seasons: normalizeBoundedText(raw.seasons || "", 1, 999, 3),
    episodes: normalizeBoundedText(raw.episodes || "", 1, 10000, 5),
    updates: Array.isArray(raw.updates) && raw.updates.length ? raw.updates : [raw.update_note || ""],
    synopsis: raw.synopsis || "",
    links: Array.isArray(raw.links) && raw.links.length ? raw.links : [""],
    selected: Boolean(raw.selected),
    validationErrors: Array.isArray(raw.validationErrors) ? raw.validationErrors : [],
    created_at: raw.created_at || "",
    updated_at: raw.updated_at || "",
    published_message_ids: Array.isArray(raw.published_message_ids) ? raw.published_message_ids : [],
    published_channel_id: raw.published_channel_id || "",
    published_mode: raw.published_mode || "",
    published_at: raw.published_at || "",
    published_age_seconds: Number(raw.published_age_seconds) || 0,
    published_expired: Boolean(raw.published_expired),
  };

  computeReleaseTotals(normalized);
  return normalized;
}

function syncEntryNumbersFromSaved() {
  const map = new Map(state.savedEntries.map((item) => [item.id, item.number]));
  for (const entry of state.entries) {
    if (entry.id && map.has(entry.id)) {
      entry.number = map.get(entry.id);
    }
  }
}

function updateNextNumber() {
  const all = [...state.entries, ...state.savedEntries];
  const maxNumber = all.reduce((max, item) => Math.max(max, Number(item.number) || 0), 0);
  state.nextNumber = Math.max(1, maxNumber + 1);
}

function entryErrorLabel(entry) {
  const number = Number(entry?.number) || 0;
  const title = String(entry?.title || "").trim() || "Sem título";
  return `[${number || "?"}] ${title}`;
}

function validateEntriesBatch(entries) {
  const invalidEntries = [];

  for (const entry of entries) {
    const validation = validateEntry(entry);
    if (validation.isValid) {
      entry.validationErrors = [];
      continue;
    }

    entry.validationErrors = validation.fields;
    invalidEntries.push({
      entry,
      message: validation.message,
    });
  }

  renderCreateViews();
  return invalidEntries;
}

function toPayload(entry) {
  const opinionRaw = String(entry.opinion_rating ?? "").trim();
  const parsedOpinion = Number(opinionRaw);
  const opinionValue = opinionRaw && Number.isFinite(parsedOpinion)
    ? clampInt(parsedOpinion, 1, 11)
    : null;
  computeReleaseTotals(entry);
  return {
    id: entry.id,
    number: Number(entry.number) || 0,
    title: String(entry.title || "").trim(),
    image_local_path: String(entry.image_local_path || "").trim(),
    image_public_url: String(entry.image_public_url || "").trim(),
    history_rating: Number(entry.history_rating) || 1,
    animation_rating: Number(entry.animation_rating) || 1,
    soundtrack_rating: Number(entry.soundtrack_rating) || 1,
    opinion_rating: opinionValue,
    genre: String(entry.genre || "").trim(),
    release_dates: (entry.release_dates || [])
      .map((item) => ({
        season: releaseSeasonLabel(item),
        episodes: normalizeReleaseEpisodes(item.type, item.episodes, item.type === "Temporada" ? "" : "N"),
        date: formatDateMask(item.date),
      }))
      .filter((item) => item.season && item.date && item.episodes),
    google_approval: normalizeGoogleApproval(entry.google_approval),
    studio: String(entry.studio || "").trim(),
    writer: String(entry.writer || "").trim(),
    audio: String(entry.audio || "").trim(),
    language: String(entry.language || "").trim(),
    subtitle: String(entry.subtitle || "").trim(),
    classification: String(entry.classification || "").trim(),
    seasons: normalizeBoundedText(entry.seasons, 1, 999, 3),
    episodes: normalizeBoundedText(entry.episodes, 1, 10000, 5),
    updates: (entry.updates || []).map((v) => String(v || "").trim()).filter(Boolean),
    synopsis: String(entry.synopsis || "").trim(),
    links: (entry.links || []).map((v) => String(v || "").trim()).filter(Boolean),
  };
}

function validateEntry(entry) {
  const payload = toPayload(entry);

  const isValidReleaseDate = (value) => {
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) return false;
    const [day, month, year] = value.split("/").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  };

  if (!payload.number) return { isValid: false, message: "Campo obrigatório: Número", fields: ["number"] };
  if (!payload.title) return { isValid: false, message: "Campo obrigatório: Título", fields: ["title"] };
  if (!payload.image_local_path) return { isValid: false, message: "Campo obrigatório: Imagem Banner", fields: ["image_local_path"] };
  if (!payload.genre) return { isValid: false, message: "Campo obrigatório: Gênero", fields: ["genre"] };
  if (!payload.release_dates.length) {
    return { isValid: false, message: "Campo obrigatório: Datas de lançamento", fields: ["release_dates"] };
  }
  if (
    payload.release_dates.some((item) => {
      const label = String(item.season || "");
      const isSpecial = /^Filme\s+\d{1,3}$|^OVA\s+\d{1,3}$/i.test(label);
      const eps = String(item.episodes || "").trim().toUpperCase();
      if (isSpecial && eps === "N") return false;
      return !(Number(eps) > 0);
    })
  ) {
    return {
      isValid: false,
      message: "Informe a quantidade de episódios em cada temporada, filme ou OVA",
      fields: ["release_dates", "release_dates_episodes"],
    };
  }
  if (payload.release_dates.some((item) => !isValidReleaseDate(item.date))) {
    return {
      isValid: false,
      message: "Data de lançamento deve estar no formato dd/mm/aaaa",
      fields: ["release_dates", "release_dates_date"],
    };
  }
  if (!payload.google_approval) {
    return { isValid: false, message: "Campo obrigatório: Aprovação Google", fields: ["google_approval"] };
  }
  if (!/^(100|[1-9]\d?)%$/.test(payload.google_approval)) {
    return { isValid: false, message: "Aprovação Google deve ser de 1% a 100%", fields: ["google_approval"] };
  }
  if (!payload.studio) return { isValid: false, message: "Campo obrigatório: Studio", fields: ["studio"] };
  if (!payload.writer) return { isValid: false, message: "Campo obrigatório: Escrito por", fields: ["writer"] };
  if (payload.opinion_rating === null || payload.opinion_rating === undefined) {
    return { isValid: false, message: "Campo obrigatório: AniWiki Rank", fields: ["opinion_rating"] };
  }
  if (!payload.audio) return { isValid: false, message: "Campo obrigatório: Áudio", fields: ["audio"] };
  if (!payload.language) return { isValid: false, message: "Campo obrigatório: Língua", fields: ["language"] };
  if (!payload.subtitle) return { isValid: false, message: "Campo obrigatório: Legenda", fields: ["subtitle"] };
  if (!payload.classification) {
    return { isValid: false, message: "Campo obrigatório: Classificação", fields: ["classification"] };
  }
  if (!payload.updates.length) return { isValid: false, message: "Campo obrigatório: Atualizações", fields: ["updates"] };
  if (!payload.synopsis) return { isValid: false, message: "Campo obrigatório: Sinopse", fields: ["synopsis"] };
  if (!payload.links.length) return { isValid: false, message: "Campo obrigatório: Links", fields: ["links"] };
  return { isValid: true, message: "", fields: [] };
}

function renderSelectOptions(selectEl, options, getLabel = (value) => value, includeEmptyOption = false) {
  const current = String(selectEl.value || "");
  selectEl.innerHTML = "";

  if (includeEmptyOption) {
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "Selecione";
    selectEl.appendChild(emptyOption);
  }

  for (const optionValue of options) {
    const option = document.createElement("option");
    option.value = String(optionValue);
    option.textContent = getLabel(optionValue);
    selectEl.appendChild(option);
  }

  if (current === "" && includeEmptyOption) {
    selectEl.value = "";
    return;
  }

  if (current && options.map(String).includes(current)) {
    selectEl.value = current;
  }
}

function renderStudioOptions() {
  studioDatalist.innerHTML = "";
  for (const studio of state.options.studios || []) {
    const option = document.createElement("option");
    option.value = studio;
    studioDatalist.appendChild(option);
  }
}

function makeDynamicInput(value, placeholder, onInput, onRemove) {
  const row = document.createElement("div");
  row.className = "dynamic-row";

  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.placeholder = placeholder;
  input.addEventListener("input", onInput);

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "-";
  removeButton.className = "danger small";
  removeButton.addEventListener("click", onRemove);

  row.appendChild(input);
  row.appendChild(removeButton);
  return row;
}

function renderReleaseDates(container, entry, onChanged = () => {}) {
  container.innerHTML = "";

  entry.release_dates.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "dynamic-row release-row";

    const typeSelect = document.createElement("select");
    ["Temporada", "Filme", "OVA"].forEach((type) => {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = type;
      typeSelect.appendChild(option);
    });
    typeSelect.value = item.type;

    const seasonNumberInput = document.createElement("input");
    seasonNumberInput.type = "text";
    seasonNumberInput.inputMode = "numeric";
    seasonNumberInput.placeholder = "N";
    seasonNumberInput.value = item.type === "Temporada" ? String(item.season_number || 1) : "";
    seasonNumberInput.disabled = item.type !== "Temporada";

    const episodeCountInput = document.createElement("input");
    episodeCountInput.type = "text";
    episodeCountInput.inputMode = "text";
    episodeCountInput.placeholder = "Eps/N";
    episodeCountInput.value = normalizeReleaseEpisodes(item.type, item.episodes || "", item.type === "Temporada" ? "" : "N");

    const dateInput = document.createElement("input");
    dateInput.type = "text";
    dateInput.inputMode = "numeric";
    dateInput.placeholder = "dd/mm/aaaa";
    dateInput.value = formatDateMask(item.date || "");

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "-";
    removeButton.className = "danger small";

    typeSelect.addEventListener("change", () => {
      entry.release_dates[index].type = typeSelect.value;
      if (typeSelect.value === "Temporada") {
        entry.release_dates[index].season_number = nextSeasonNumber(entry);
        if (String(entry.release_dates[index].episodes || "").trim().toUpperCase() === "N") {
          entry.release_dates[index].episodes = "";
        }
      } else {
        entry.release_dates[index].season_number = clampInt(entry.release_dates[index].season_number || 1, 1, 999);
        entry.release_dates[index].episodes = normalizeReleaseEpisodes(typeSelect.value, entry.release_dates[index].episodes || "N", "N");
      }
      renderReleaseDates(container, entry, onChanged);
      onChanged();
    });

    seasonNumberInput.addEventListener("input", () => {
      const normalized = normalizeBoundedText(seasonNumberInput.value, 1, 999, 3);
      seasonNumberInput.value = normalized;
      entry.release_dates[index].season_number = normalized ? Number(normalized) : 1;
      onChanged();
    });

    episodeCountInput.addEventListener("input", () => {
      const normalized = normalizeReleaseEpisodes(typeSelect.value, episodeCountInput.value, typeSelect.value === "Temporada" ? "" : "N");
      episodeCountInput.value = normalized;
      entry.release_dates[index].episodes = normalized;
      onChanged();
    });

    dateInput.addEventListener("input", () => {
      const masked = formatDateMask(dateInput.value);
      dateInput.value = masked;
      entry.release_dates[index].date = masked;
      onChanged();
    });

    removeButton.addEventListener("click", () => {
      if (entry.release_dates.length === 1) return;
      entry.release_dates.splice(index, 1);
      renderReleaseDates(container, entry, onChanged);
      onChanged();
    });

    row.appendChild(typeSelect);
    row.appendChild(seasonNumberInput);
    row.appendChild(episodeCountInput);
    row.appendChild(dateInput);
    row.appendChild(removeButton);
    container.appendChild(row);
  });
}

function renderUpdates(container, entry, onChanged = () => {}) {
  container.innerHTML = "";
  entry.updates.forEach((value, index) => {
    const row = makeDynamicInput(
      value,
      "Ex.: Próxima temporada em 2027",
      () => {
        entry.updates[index] = row.querySelector("input").value;
        onChanged();
      },
      () => {
        if (entry.updates.length === 1) return;
        entry.updates.splice(index, 1);
        renderUpdates(container, entry, onChanged);
        onChanged();
      }
    );
    container.appendChild(row);
  });
}

function renderLinks(container, entry, onChanged = () => {}) {
  container.innerHTML = "";
  entry.links.forEach((value, index) => {
    const row = makeDynamicInput(
      value,
      "https://site.com/anime",
      () => {
        entry.links[index] = row.querySelector("input").value;
        onChanged();
      },
      () => {
        if (entry.links.length === 1) return;
        entry.links.splice(index, 1);
        renderLinks(container, entry, onChanged);
        onChanged();
      }
    );
    container.appendChild(row);
  });
}

async function uploadLocalImage(file) {
  const formData = new FormData();
  formData.append("image", file);

  const response = await fetch("/api/upload-image", { method: "POST", body: formData });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Erro no upload da imagem");
  return data;
}

async function importImageFromUrl(url) {
  const response = await fetch("/api/import-image-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: url }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Erro ao importar imagem");
  return data;
}

async function persistImageForSavedEntry(entry) {
  if (!entry?.id) {
    return { ok: true, persisted: false };
  }

  const response = await fetch(`/api/animes/${entry.id}/image`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image_local_path: String(entry.image_local_path || "").trim(),
      image_public_url: String(entry.image_public_url || "").trim(),
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao persistir imagem");
  }

  Object.assign(entry, normalizeEntry({ ...entry, ...data }));
  await loadSavedEntries();
  return { ok: true, persisted: true };
}

async function testWebhook(webhookUrl) {
  const response = await fetch("/api/webhook-test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ webhook_url: webhookUrl }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao testar webhook");
  }
}

async function testBotConnection(botToken, botChannelId) {
  const response = await fetch("/api/bot-test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bot_token: botToken, bot_channel_id: botChannelId }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao testar bot");
  }
}

async function clearDiscordBotChannel() {
  const botToken = String(botTokenInput?.value || "").trim();
  const channelId = String(botManageChannelIdInput?.value || "").trim();
  if (!botToken) {
    throw new Error("Informe o token do bot");
  }
  if (!channelId) {
    throw new Error("Informe o ID do canal que deve ser limpo");
  }

  const response = await fetch("/api/bot-clear-channel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bot_token: botToken, bot_channel_id: channelId }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao limpar canal do Discord");
  }
  return data;
}

async function clearSystemDatabase() {
  const response = await fetch("/api/system/clear-database", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao limpar base do sistema");
  }
  return data;
}

function getBotManagementChannelId() {
  return String(botManageChannelIdInput?.value || "").trim();
}

function copyConfiguredChannelToBotManagement() {
  if (!botManageChannelIdInput) return;
  botManageChannelIdInput.value = String(botChannelIdInput?.value || "").trim();
}

async function testBotManagementChannel() {
  const botToken = String(botTokenInput?.value || "").trim();
  const channelId = getBotManagementChannelId();
  if (!botToken) {
    throw new Error("Informe o token do bot");
  }
  if (!channelId) {
    throw new Error("Informe o canal alvo para teste");
  }
  await testBotConnection(botToken, channelId);
}

async function fetchBotPresenceStatus() {
  const response = await fetch("/api/bot-presence/status");
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao obter status de presença do bot");
  }
  return data;
}

function renderBotPresenceStatus(statusData) {
  if (!botPresenceStatus) return;
  const isRunning = Boolean(statusData?.running);
  botPresenceStatus.textContent = isRunning ? `Presença: online (PID ${statusData.pid})` : "Presença: offline";
  botPresenceStatus.classList.toggle("is-error", !isRunning);
  botPresenceStatus.classList.toggle("is-success", isRunning);
}

async function refreshBotPresenceStatus() {
  try {
    const status = await fetchBotPresenceStatus();
    renderBotPresenceStatus(status);
  } catch (error) {
    if (botPresenceStatus) {
      botPresenceStatus.textContent = `Presença: erro (${error.message})`;
      botPresenceStatus.classList.add("is-error");
      botPresenceStatus.classList.remove("is-success");
    }
  }
}

function getDeliveryPayload() {
  const delays = getStageDelays();
  return {
    delivery_mode: String(deliveryModeSelect?.value || "webhook"),
    webhook_url: String(webhookUrlInput?.value || "").trim(),
    bot_token: String(botTokenInput?.value || "").trim(),
    bot_guild_id: String(botGuildIdInput?.value || "").trim(),
    bot_channel_id: String(botChannelIdInput?.value || "").trim(),
    bot_enabled: Boolean(state.botEnabled),
    delay_image_to_text1: delays.delay_image_to_text1,
    delay_text1_to_text2: delays.delay_text1_to_text2,
    delay_text2_to_separator: delays.delay_text2_to_separator,
  };
}

function renderBotPowerButton() {
  for (const btn of [botPowerBtn]) {
    if (!btn) continue;
    btn.textContent = state.botEnabled ? "Desligar bot" : "Ligar bot";
    btn.classList.toggle("danger", state.botEnabled);
    btn.classList.toggle("accent", !state.botEnabled);
  }
}

function setWebhookState(connected) {
  state.webhookConnected = connected;
  webhookToggleBtn.classList.toggle("webhook-online", connected);
  webhookToggleBtn.classList.toggle("webhook-offline", !connected);
  if (state.deliveryMode === "bot") {
    webhookToggleText.textContent = connected ? "Bot conectado" : "Bot desconectado";
  } else {
    webhookToggleText.textContent = connected ? "Webhook conectado" : "Webhook desconectado";
  }
}

function renderDeliveryModeFields() {
  const mode = String(deliveryModeSelect?.value || "webhook");
  state.deliveryMode = mode;
  webhookFields?.classList.toggle("hidden", mode !== "webhook");
  botFields?.classList.toggle("hidden", mode !== "bot");
  renderBotPowerButton();

  if (mode === "bot") {
    setWebhookState(Boolean(botTokenInput?.value?.trim() && botChannelIdInput?.value?.trim() && state.botEnabled));
  } else {
    setWebhookState(Boolean(webhookUrlInput?.value?.trim()));
  }
}

async function toggleBotPower() {
  const nextState = !state.botEnabled;
  const response = await fetch("/api/bot-toggle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled: nextState, bot_token: String(botTokenInput?.value || "").trim() }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao alternar estado do bot");
  }
  state.botEnabled = Boolean(data.bot_enabled);
  if (data.presence) {
    renderBotPresenceStatus(data.presence);
  }
  renderDeliveryModeFields();
}

function toggleWebhookPanel(forceOpen) {
  const open = typeof forceOpen === "boolean" ? forceOpen : !webhookControl.classList.contains("expanded");
  webhookControl.classList.toggle("expanded", open);
}

function heartsText(value) {
  const safe = clampInt(Number(value) || 1, 1, 10);
  return "❤️".repeat(safe);
}

function renderAdminAccess() {
  for (const item of document.querySelectorAll("[data-admin-only='1']")) {
    item.classList.toggle("hidden", !state.isAdmin);
  }

  webhookControl?.classList.toggle("hidden", !state.isAdmin);
  adminLogoutBtn?.classList.toggle("hidden", !state.isAdmin);
  if (adminStatusText) {
    adminStatusText.textContent = state.isAdmin
      ? `Admin conectado: ${state.adminUsername}`
      : "Modo público: somente Criar Anime e Catálogo";
    adminStatusText.classList.toggle("is-success", state.isAdmin);
    adminStatusText.classList.toggle("is-error", !state.isAdmin);
  }

  if (!state.isAdmin && state.activeTab !== "create" && state.activeTab !== "catalog") {
    switchTab("catalog");
  }
}

async function loadAdminStatus() {
  const response = await fetch("/api/admin/status");
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao consultar sessão admin");
  }
  state.isAdmin = Boolean(data.is_admin);
  state.adminUsername = String(data.admin_username || "admin");
  renderAdminAccess();
}

async function loginAdmin() {
  const username = String(adminUsernameInput?.value || "").trim();
  const password = String(adminPasswordInput?.value || "").trim();
  if (!username || !password) {
    showResult("Informe usuário e senha de Admin.", true);
    return;
  }

  const response = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const data = await response.json();
  if (!response.ok) {
    showResult(data.error || "Falha no login de Admin.", true);
    return;
  }

  state.isAdmin = Boolean(data.is_admin);
  state.adminUsername = String(data.admin_username || username);
  if (adminLoginPanel) adminLoginPanel.classList.add("hidden");
  if (adminPasswordInput) adminPasswordInput.value = "";
  renderAdminAccess();
  await loadInitialData();
  showResult("Admin autenticado com sucesso.", false);
}

async function logoutAdmin() {
  const response = await fetch("/api/admin/logout", { method: "POST" });
  const data = await response.json();
  if (!response.ok) {
    showResult(data.error || "Falha ao sair do Admin.", true);
    return;
  }
  state.isAdmin = false;
  renderAdminAccess();
  await loadInitialData();
  showResult("Sessão de Admin encerrada.", false);
}

function renderCatalogGenreFilter() {
  if (!catalogGenreFilter) return;
  const selected = String(catalogGenreFilter.value || "");
  catalogGenreFilter.innerHTML = "";

  const allOption = document.createElement("option");
  allOption.value = "";
  allOption.textContent = "Todos";
  catalogGenreFilter.appendChild(allOption);

  for (const genre of state.options?.genres || []) {
    const option = document.createElement("option");
    option.value = genre;
    option.textContent = genre;
    catalogGenreFilter.appendChild(option);
  }

  if (selected && (state.options?.genres || []).includes(selected)) {
    catalogGenreFilter.value = selected;
  }
}

function getOrAskNickname() {
  const key = "aniwiki_nick";
  const cached = String(window.localStorage.getItem(key) || "").trim();
  if (cached) return cached;

  const nick = String(window.prompt("Escolha um nick para comentar e avaliar no AniWiki:") || "").trim();
  if (!nick) {
    throw new Error("Nick é obrigatório para comentar.");
  }
  window.localStorage.setItem(key, nick);
  return nick;
}

function getCurrentNickname() {
  return String(window.localStorage.getItem("aniwiki_nick") || "").trim();
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function catalogFieldRow(label, value) {
  return `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value || "-")}</p>`;
}

function renderCatalogReleaseDates(releaseDates = []) {
  if (!Array.isArray(releaseDates) || !releaseDates.length) {
    return '<p class="empty-label">Sem datas cadastradas.</p>';
  }

  const items = releaseDates.map((item) => {
    const season = escapeHtml(item.season || "Temporada");
    const episodes = escapeHtml(item.episodes || "-");
    const date = escapeHtml(item.date || "-");
    return `<li><strong>${season}</strong> • ${episodes} eps • ${date}</li>`;
  });
  return `<ul class="catalog-inline-list">${items.join("")}</ul>`;
}

function renderCatalogStringList(values = [], emptyText = "Nenhum item cadastrado.") {
  if (!Array.isArray(values) || !values.length) {
    return `<p class="empty-label">${escapeHtml(emptyText)}</p>`;
  }
  return `<ul class="catalog-inline-list">${values.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul>`;
}

function renderCatalogLinks(links = []) {
  if (!Array.isArray(links) || !links.length) {
    return '<p class="empty-label">Sem links cadastrados.</p>';
  }
  const items = links.map((link) => {
    const safeLink = String(link || "").trim();
    const safeLabel = escapeHtml(safeLink);
    return `<li><a href="${safeLink}" target="_blank" rel="noopener noreferrer">${safeLabel}</a></li>`;
  });
  return `<ul class="catalog-inline-list">${items.join("")}</ul>`;
}

function buildCatalogCard(item) {
  const card = document.createElement("details");
  card.className = "saved-card catalog-card catalog-details-card";

  const viewerAverage = Number(item.viewer_average_hearts || 0);
  const viewerTotal = Number(item.viewer_ratings_count || 0);
  const commentsCount = Number(item.comments_count || 0);
  const synopsis = String(item.synopsis || "").trim() || "Sem sinopse cadastrada.";

  card.innerHTML = `
    <summary class="catalog-summary">
      <div class="saved-card-header">
        <h3>[ ${item.number || 0} ] ${escapeHtml(item.title || "Sem título")}</h3>
      </div>
      <div class="saved-card-body">
        <img src="${item.image_public_url || ""}" alt="Capa do anime ${escapeHtml(item.title || "")}" />
        <div class="saved-meta">
          <p><strong>Gênero:</strong> ${escapeHtml(item.genre || "-")}</p>
          <p><strong>AniWiki Rank:</strong> ${escapeHtml(item.opinion_rating || "-")}</p>
          <p data-role="fanRatingMeta"><strong>Opinião dos fãs:</strong> ${viewerAverage.toFixed(2)} / 10 (${viewerTotal} nota(s))</p>
          <p data-role="commentsMeta"><strong>Comentários:</strong> ${commentsCount}</p>
          <p><strong>Classificação:</strong> ${escapeHtml(item.classification || "-")}</p>
        </div>
      </div>
    </summary>
  `;

  const panel = document.createElement("div");
  panel.className = "community-panel";
  panel.innerHTML = `
    <div class="catalog-full-content">
      <section class="catalog-info-grid">
        <article class="catalog-info-block">
          <h4>Informações</h4>
          ${catalogFieldRow("História", ratingLabel(item.history_rating || 1))}
          ${catalogFieldRow("Animação", ratingLabel(item.animation_rating || 1))}
          ${catalogFieldRow("Trilha Sonora", ratingLabel(item.soundtrack_rating || 1))}
          ${catalogFieldRow("AniWiki Rank", opinionRatingLabel(item.opinion_rating || 1))}
          ${catalogFieldRow("Studio", item.studio || "-")}
          ${catalogFieldRow("Escrito por", item.writer || "-")}
          ${catalogFieldRow("Google", item.google_approval || "-")}
          ${catalogFieldRow("Áudio", item.audio || "-")}
          ${catalogFieldRow("Língua", item.language || "-")}
          ${catalogFieldRow("Legenda", item.subtitle || "-")}
          ${catalogFieldRow("Temporadas", item.seasons || "-")}
          ${catalogFieldRow("Episódios", item.episodes || "-")}
        </article>
        <article class="catalog-info-block">
          <h4>Sinopse</h4>
          <p>${escapeHtml(synopsis)}</p>
        </article>
      </section>
      <section class="catalog-info-block">
        <h4>Datas por temporada</h4>
        ${renderCatalogReleaseDates(item.release_dates || [])}
      </section>
      <section class="catalog-info-block">
        <h4>Atualizações</h4>
        ${renderCatalogStringList(item.updates || [], "Sem atualizações cadastradas.")}
      </section>
      <section class="catalog-info-block">
        <h4>Links para assistir</h4>
        ${renderCatalogLinks(item.links || [])}
      </section>
    </div>
    <div class="community-form">
      <label>Nota (1-10 corações)
        <select data-role="heartsInput">
          ${Array.from({ length: 10 }, (_v, i) => `<option value="${i + 1}">${i + 1} - ${"❤️".repeat(i + 1)}</option>`).join("")}
        </select>
      </label>
      <label>Comentário
        <textarea data-role="commentInput" rows="3" placeholder="O que você achou desse anime?"></textarea>
      </label>
      <button type="button" data-role="sendCommentBtn" class="accent">Salvar meu comentário</button>
      <p data-role="communitySummary" class="status"></p>
    </div>
    <div data-role="commentsList" class="community-comments-list"></div>
  `;
  card.appendChild(panel);

  const summaryEl = panel.querySelector('[data-role="communitySummary"]');
  const commentsListEl = panel.querySelector('[data-role="commentsList"]');
  const heartsInputEl = panel.querySelector('[data-role="heartsInput"]');
  const commentInputEl = panel.querySelector('[data-role="commentInput"]');
  const sendBtn = panel.querySelector('[data-role="sendCommentBtn"]');
  const fanRatingMetaEl = card.querySelector('[data-role="fanRatingMeta"]');
  const commentsMetaEl = card.querySelector('[data-role="commentsMeta"]');

  const updateMetaSummary = (summary, threadCount) => {
    const avg = Number(summary?.average_hearts || 0).toFixed(2);
    const total = Number(summary?.total_ratings || 0);
    if (fanRatingMetaEl) {
      fanRatingMetaEl.innerHTML = `<strong>Opinião dos fãs:</strong> ${avg} / 10 (${total} nota(s))`;
    }
    if (commentsMetaEl) {
      commentsMetaEl.innerHTML = `<strong>Comentários:</strong> ${Number(threadCount || 0)}`;
    }
  };

  const renderComments = (comments = []) => {
    commentsListEl.innerHTML = "";
    if (!comments.length) {
      const empty = document.createElement("p");
      empty.className = "empty-label";
      empty.textContent = "Ainda não há comentários para este anime.";
      commentsListEl.appendChild(empty);
      return;
    }

    for (const row of comments) {
      const commentCard = document.createElement("article");
      commentCard.className = "community-comment";

      const header = document.createElement("header");
      const nick = document.createElement("strong");
      nick.textContent = row.nickname || "Usuário";
      const hearts = document.createElement("span");
      hearts.textContent = heartsText(row.hearts || 1);
      header.appendChild(nick);
      header.appendChild(hearts);

      const text = document.createElement("p");
      text.textContent = row.comment_text || "";

      const date = document.createElement("small");
      date.textContent = normalizeDisplayDate(row.created_at || "");

      commentCard.appendChild(header);
      commentCard.appendChild(text);
      commentCard.appendChild(date);

      const history = Array.isArray(row.history) ? row.history : [];
      if (history.length) {
        const historyWrap = document.createElement("div");
        historyWrap.className = "community-comment-history";

        const historyTitle = document.createElement("strong");
        historyTitle.className = "community-comment-history-title";
        historyTitle.textContent = "Histórico";
        historyWrap.appendChild(historyTitle);

        history
          .slice()
          .reverse()
          .forEach((historyItem) => {
            const historyCard = document.createElement("article");
            historyCard.className = "community-comment-history-item";

            const historyHeader = document.createElement("header");
            const historyHearts = document.createElement("span");
            historyHearts.textContent = heartsText(historyItem.hearts || 1);
            const historyDate = document.createElement("small");
            historyDate.textContent = normalizeDisplayDate(historyItem.created_at || "");
            historyHeader.appendChild(historyHearts);
            historyHeader.appendChild(historyDate);

            const historyText = document.createElement("p");
            historyText.textContent = historyItem.comment_text || "";

            historyCard.appendChild(historyHeader);
            historyCard.appendChild(historyText);
            historyWrap.appendChild(historyCard);
          });

        commentCard.appendChild(historyWrap);
      }

      commentsListEl.appendChild(commentCard);
    }
  };

  const applyCommunityPayload = (data) => {
    const avg = Number(data?.summary?.average_hearts || 0).toFixed(2);
    const total = Number(data?.summary?.total_ratings || 0);
    summaryEl.textContent = `Média atual: ${avg}/10 em ${total} avaliação(ões).`;
    const comments = Array.isArray(data.comments) ? data.comments : [];
    updateMetaSummary(data.summary, comments.length);
    renderComments(comments);

    const currentNick = getCurrentNickname();
    if (currentNick) {
      const ownComment = comments.find((row) => String(row.nickname || "").trim().toLowerCase() === currentNick.toLowerCase());
      if (ownComment) {
        heartsInputEl.value = String(ownComment.hearts || 1);
        commentInputEl.value = String(ownComment.comment_text || "");
        sendBtn.textContent = "Atualizar meu comentário";
      } else {
        sendBtn.textContent = "Salvar meu comentário";
      }
    }
  };

  const loadCommunity = async () => {
    const response = await fetch(`/api/animes/${item.id}/community`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Falha ao carregar comentários");
    applyCommunityPayload(data);
  };

  sendBtn.addEventListener("click", async () => {
    try {
      const nickname = getOrAskNickname();
      const hearts = Number(heartsInputEl.value || 1);
      const comment_text = String(commentInputEl.value || "").trim();
      if (!comment_text) {
        throw new Error("Escreva um comentário antes de enviar.");
      }

      sendBtn.disabled = true;
      const response = await fetch(`/api/animes/${item.id}/community`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname, hearts, comment_text }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Falha ao enviar comentário.");
      }

      showResult(
        data.is_new_thread
          ? "Comentário publicado com sucesso."
          : "Comentário atualizado com histórico preservado logo abaixo.",
        false,
        false,
      );
      applyCommunityPayload(data);
    } catch (error) {
      showResult(error.message || "Falha ao comentar.", true, false);
    } finally {
      sendBtn.disabled = false;
    }
  });

  loadCommunity().catch((error) => {
    summaryEl.textContent = `Falha ao carregar comunidade: ${error.message}`;
    summaryEl.classList.add("is-error");
  });

  return card;
}

function renderCatalogList() {
  if (!catalogList) return;
  catalogList.innerHTML = "";
  if (!state.catalogEntries.length) {
    const empty = document.createElement("p");
    empty.className = "empty-label";
    empty.textContent = "Nenhum anime encontrado para esse filtro.";
    catalogList.appendChild(empty);
    return;
  }
  for (const item of state.catalogEntries) {
    catalogList.appendChild(buildCatalogCard(item));
  }
}

async function loadCatalog() {
  const genre = encodeURIComponent(String(catalogGenreFilter?.value || "").trim());
  const minHearts = encodeURIComponent(String(catalogHeartsFilter?.value || "0").trim());
  const query = `genre=${genre}&min_hearts=${minHearts}`;
  const response = await fetch(`/api/catalog?${query}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Falha ao carregar catálogo");
  }
  state.catalogEntries = Array.isArray(data) ? data : [];
  renderCatalogList();
}

function switchTab(tab) {
  if (!state.isAdmin && ["create-list", "create-chain", "create-paste", "bot", "saved"].includes(tab)) {
    showResult("Aba disponível apenas para Admin.", true);
    return;
  }

  state.activeTab = tab;
  for (const button of document.querySelectorAll(".tab-button")) {
    button.classList.toggle("is-active", button.dataset.tab === tab);
  }
  document.getElementById("catalogTab")?.classList.toggle("is-active", tab === "catalog");
  document.getElementById("createTab").classList.toggle("is-active", tab === "create");
  document.getElementById("createListTab").classList.toggle("is-active", tab === "create-list");
  document.getElementById("createChainTab").classList.toggle("is-active", tab === "create-chain");
  document.getElementById("createPasteTab").classList.toggle("is-active", tab === "create-paste");
  document.getElementById("botTab").classList.toggle("is-active", tab === "bot");
  document.getElementById("savedTab").classList.toggle("is-active", tab === "saved");
  document.getElementById("createActions").classList.toggle("hidden", tab !== "create");
  document.getElementById("createListActions").classList.toggle("hidden", tab !== "create-list");
  document.getElementById("savedActions").classList.toggle("hidden", tab !== "saved");
}

function parseChainedTitles(rawValue) {
  const source = String(rawValue || "");
  const titles = source
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const unique = [];
  const seen = new Set();
  for (const title of titles) {
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(title);
  }
  return unique;
}

function hasMeaningfulEntry(entry) {
  return Boolean(
    entry.id
      || String(entry.title || "").trim()
      || String(entry.synopsis || "").trim()
      || String(entry.image_local_path || "").trim()
  );
}

async function generateChainedEntries() {
  const titles = parseChainedTitles(chainedTitlesInput?.value || "");
  if (!titles.length) {
    showResult("Informe os animes separados por vírgula para gerar a lista.", true);
    return;
  }

  const hasExistingData = state.entries.some((entry) => hasMeaningfulEntry(entry));
  if (hasExistingData) {
    const proceed = window.confirm("Isso vai substituir a lista atual de criação. Deseja continuar?");
    if (!proceed) return;
  }

  beginLoading(`Criando lista encadeada com ${titles.length} anime(s)...`);
  try {
    const chainedEntries = [];
    for (const title of titles) {
      const entry = defaultEntry(state.nextNumber);
      state.nextNumber += 1;
      entry.title = title;
      entry.selected = true;
      chainedEntries.push(entry);
    }

    state.entries = chainedEntries;
    renderCreateViews();
    switchTab("create-list");

    let success = 0;
    let partial = 0;
    let failed = 0;

    for (const [index, entry] of state.entries.entries()) {
      setLoadingText(`Preenchendo ${index + 1}/${state.entries.length}: ${entry.title}`);
      setStatus(`Preenchendo ${index + 1}/${state.entries.length}: ${entry.title}`);
      const result = await autofillEntry(entry, { silent: true, rerender: false });
      if (result.ok) {
        if (result.partial) {
          partial += 1;
        } else {
          success += 1;
        }
      } else {
        failed += 1;
      }
    }

    renderCreateViews();

    const parts = [];
    if (success) parts.push(`${success} completo(s)`);
    if (partial) parts.push(`${partial} parcial(is)`);
    if (failed) parts.push(`${failed} com falha`);
    showResult(`Lista encadeada criada: ${parts.join(", ")}.`, failed > 0 || partial > 0);
  } finally {
    endLoading();
  }
}

async function importReadyTextEntries() {
  await withPasteProcessingLock(async () => {
    const rawText = String(readyTextInput?.value || "").trim();
    if (!rawText) {
      showResult("Cole o texto pronto antes de converter.", true);
      return;
    }

    const hasExistingData = state.entries.some((entry) => hasMeaningfulEntry(entry));
    if (hasExistingData) {
      const proceed = window.confirm("Isso vai substituir a lista atual de criação. Deseja continuar?");
      if (!proceed) return;
    }

    beginLoading("Convertendo blocos prontos e baixando imagens...");
    try {
      const stageText = "Convertendo blocos prontos e baixando imagens... analisando blocos";
      setLoadingText(stageText);
      setStatus(stageText);
      setSendProgress(0, 1, true, stageText);

      const response = await fetch("/api/parse-ready-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: rawText }),
      });
      const data = await response.json();

      if (!response.ok) {
        showResult(data.error || "Falha ao converter os blocos prontos.", true);
        return;
      }

      const importedRaw = Array.isArray(data.entries) ? data.entries : [];
      if (!importedRaw.length) {
        showResult("Nenhum anime valido foi encontrado no texto colado.", true);
        return;
      }

      const importedEntries = [];
      const total = importedRaw.length;
      for (const [index, rawEntry] of importedRaw.entries()) {
        const fallbackNumber = state.nextNumber;
        const merged = normalizeEntry({
          ...defaultEntry(fallbackNumber),
          ...rawEntry,
          id: null,
          selected: true,
        });

        const progressLabel = sendItemLabel(merged);
        const progressText = `Convertendo blocos prontos e baixando imagens... ${index + 1}/${total}: ${progressLabel}`;
        setLoadingText(progressText);
        setStatus(progressText);
        setSendProgress(index + 1, total, true, progressText);

        if (!Number(merged.number)) {
          merged.number = fallbackNumber;
        }

        importedEntries.push(merged);
        state.nextNumber = Math.max(state.nextNumber, Number(merged.number) + 1);

        if ((index + 1) % 10 === 0 || index === total - 1) {
          await nextFrame();
        }
      }

      state.entries = importedEntries;
      renderCreateViews();
      switchTab("create-list");

      const warnings = Array.isArray(data.warnings) ? data.warnings : [];
      if (warnings.length) {
        showResult(`Importação concluída com ${warnings.length} aviso(s).`, true);
      } else {
        showResult(`Importação concluída: ${importedEntries.length} anime(s) preenchido(s).`, false);
      }
    } catch (error) {
      showResult(`Falha ao importar texto pronto: ${error.message}`, true);
    } finally {
      endLoading();
    }
  });
}

async function importReadyTextFromDiscordChannel() {
  const channelId = String(importChannelIdInput?.value || "").trim();
  if (!channelId) {
    showResult("Informe o ID do canal para importar.", true);
    return;
  }

  beginLoading("Importando mensagens do canal...");
  try {
    const response = await fetch("/api/import-ready-text-from-channel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...getDeliveryPayload(),
        channel_id: channelId,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      showResult(data.error || "Falha ao importar texto do canal.", true);
      return;
    }

    const rawText = String(data.raw_text || "").trim();
    if (!rawText) {
      showResult("O canal não possui mensagens de texto para importar.", true);
      return;
    }

    if (readyTextInput) {
      readyTextInput.value = rawText;
    }
    showResult(
      `Importação concluída: ${data.text_messages_count || 0} mensagem(ns) em texto de ${data.messages_count || 0} total.`,
      false,
    );
  } finally {
    endLoading();
  }
}

function createCard(entry, options = {}) {
  const { startOpen = true } = options;
  const isListMode = !startOpen;
  const fragment = animeCardTemplate.content.cloneNode(true);
  const details = fragment.querySelector("details");
  const summaryEl = fragment.querySelector("summary");
  const summaryText = fragment.querySelector('[data-role="summary"]');
  const summaryTitleWrap = fragment.querySelector('[data-role="summaryTitleWrap"]');
  const summaryTitleInput = fragment.querySelector('[data-role="summaryTitleInput"]');
  const summaryToggleBtn = fragment.querySelector('[data-role="summaryToggle"]');
  const savedInfo = fragment.querySelector('[data-role="savedInfo"]');
  const selectBox = fragment.querySelector('[data-role="select"]');
  const imagePreview = fragment.querySelector('[data-role="imagePreview"]');
  const savedStatusInput = fragment.querySelector('[data-role="savedStatus"]');
  const titleBodyInput = fragment.querySelector('input[data-field="title"]');
  const selectedFileName = fragment.querySelector('[data-role="selectedFileName"]');
  const releaseDatesContainer = fragment.querySelector('[data-role="releaseDatesContainer"]');
  const updatesContainer = fragment.querySelector('[data-role="updatesContainer"]');
  const linksContainer = fragment.querySelector('[data-role="linksContainer"]');
  const messageCounter = fragment.querySelector('[data-role="messageCounter"]');
  const requiredGroups = {
    release_dates: fragment.querySelector('[data-required-group="release_dates"] .dynamic-header'),
    updates: fragment.querySelector('[data-required-group="updates"] .dynamic-header'),
    links: fragment.querySelector('[data-required-group="links"] .dynamic-header'),
  };
  const validationTargets = {
    number: fragment.querySelector('input[data-field="number"]')?.closest("label"),
    title: fragment.querySelector('input[data-field="title"]')?.closest("label"),
    image_local_path: fragment.querySelector(".file-upload-wrap"),
    genre: fragment.querySelector('select[data-field="genre"]')?.closest("label"),
    release_dates: fragment.querySelector('[data-required-group="release_dates"]'),
    release_dates_episodes: fragment.querySelector('[data-required-group="release_dates"]'),
    release_dates_date: fragment.querySelector('[data-required-group="release_dates"]'),
    google_approval: fragment.querySelector('input[data-field="google_approval"]')?.closest("label"),
    studio: fragment.querySelector('input[data-field="studio"]')?.closest("label"),
    writer: fragment.querySelector('input[data-field="writer"]')?.closest("label"),
    opinion_rating: fragment.querySelector('select[data-field="opinion_rating"]')?.closest("label"),
    audio: fragment.querySelector('select[data-field="audio"]')?.closest("label"),
    language: fragment.querySelector('select[data-field="language"]')?.closest("label"),
    subtitle: fragment.querySelector('select[data-field="subtitle"]')?.closest("label"),
    classification: fragment.querySelector('select[data-field="classification"]')?.closest("label"),
    updates: fragment.querySelector('[data-required-group="updates"]'),
    synopsis: fragment.querySelector('textarea[data-field="synopsis"]')?.closest("label"),
    links: fragment.querySelector('[data-required-group="links"]'),
  };
  const requiredControls = [];

  const applyValidationHighlight = () => {
    const errors = new Set(Array.isArray(entry.validationErrors) ? entry.validationErrors : []);
    const hasErrors = errors.size > 0;

    details.classList.toggle("has-error", hasErrors);
    summaryEl.classList.toggle("has-error", hasErrors);
    summaryText.classList.toggle("has-error", hasErrors);
    savedInfo.classList.toggle("has-error", hasErrors);

    for (const [key, el] of Object.entries(validationTargets)) {
      if (!el) continue;
      el.classList.toggle("field-error", errors.has(key));
    }
  };

  const updateSummary = () => {
    const title = entry.title?.trim() || "";
    const usingInlineTitle = isListMode && summaryTitleWrap && summaryTitleInput;

    if (usingInlineTitle) {
      summaryText.textContent = `[ ${entry.number || 0} ]`;
      summaryTitleWrap.classList.remove("hidden");
      summaryToggleBtn.classList.remove("hidden");
      summaryToggleBtn.textContent = details.open ? "▴" : "▾";
      summaryToggleBtn.setAttribute("aria-label", details.open ? "Recolher anime" : "Expandir anime");
      if (document.activeElement !== summaryTitleInput) {
        summaryTitleInput.value = title;
      }
    } else {
      summaryText.textContent = title ? `[ ${entry.number || 0} ] ${title}` : `[ ${entry.number || 0} ]`;
      summaryTitleWrap.classList.add("hidden");
      summaryToggleBtn.classList.add("hidden");
    }

    if (entry.id) {
      const label = `SALVO #${entry.id} (${normalizeDisplayDate(entry.updated_at || entry.created_at)})`;
      savedInfo.textContent = label;
      savedStatusInput.value = label;
    } else {
      savedInfo.textContent = "NÃO SALVO";
      savedStatusInput.value = "Não salvo";
    }

    if (entry.image_public_url) {
      imagePreview.src = entry.image_public_url;
      imagePreview.style.display = "block";
    } else {
      imagePreview.removeAttribute("src");
      imagePreview.style.display = "none";
    }

    const preview = buildPreviewMessage(entry);
    if (usingInlineTitle) {
      messageCounter.innerHTML = `<div class="counter-compact"><strong>${preview.length}</strong> caracteres</div>`;
      messageCounter.classList.add("compact-counter");
      messageCounter.classList.remove("counter-warn");
      return;
    }

    const chunks = splitContentForDiscordClient(preview, 1900);
    const maxChunk = Math.max(...chunks.map((chunk) => chunk.length));
    messageCounter.innerHTML = [
      `<div class="counter-heading">Mensagem ${entry.number || 0}</div>`,
      `<div class="counter-row"><span class="counter-label">Caracteres</span><strong>${preview.length}</strong></div>`,
      `<div class="counter-row"><span class="counter-label">Blocos</span><strong>${chunks.length}</strong></div>`,
      `<div class="counter-row"><span class="counter-label">Maior bloco</span><strong>${maxChunk}/1900</strong></div>`,
    ].join("");
    messageCounter.classList.remove("compact-counter");
    messageCounter.classList.toggle("counter-warn", chunks.length > 1 || maxChunk > 1800);
  };

  const updateRequiredMarkers = () => {
    for (const item of requiredControls) {
      item.el.classList.toggle("required-empty", !item.isFilled());
    }

    const hasReleaseDate = (entry.release_dates || []).some((item) => formatDateMask(item.date || "").length === 10);
    const hasUpdate = (entry.updates || []).some((item) => String(item || "").trim().length > 0);
    const hasLink = (entry.links || []).some((item) => String(item || "").trim().length > 0);

    requiredGroups.release_dates.classList.toggle("required-empty", !hasReleaseDate);
    requiredGroups.updates.classList.toggle("required-empty", !hasUpdate);
    requiredGroups.links.classList.toggle("required-empty", !hasLink);
    applyValidationHighlight();
  };

  const refreshCardState = () => {
    computeReleaseTotals(entry);
    updateSummary();
    updateRequiredMarkers();
  };

  if (summaryTitleInput) {
    summaryTitleInput.value = String(entry.title || "");
    summaryTitleInput.addEventListener("click", (event) => event.stopPropagation());
    summaryTitleInput.addEventListener("mousedown", (event) => event.stopPropagation());
    summaryTitleInput.addEventListener("keydown", (event) => event.stopPropagation());
    summaryTitleInput.addEventListener("input", () => {
      entry.title = summaryTitleInput.value;
      entry.validationErrors = [];
      if (titleBodyInput && titleBodyInput.value !== summaryTitleInput.value) {
        titleBodyInput.value = summaryTitleInput.value;
      }
      refreshCardState();
    });
  }

  if (isListMode && summaryEl) {
    summaryEl.addEventListener("click", (event) => {
      const clickedToggle = event.target.closest('[data-role="summaryToggle"]');
      if (clickedToggle) {
        event.preventDefault();
        details.open = !details.open;
        refreshCardState();
        return;
      }

      const clickedInput = event.target.closest('[data-role="summaryTitleInput"]');
      if (clickedInput) {
        event.preventDefault();
        summaryTitleInput.focus();
        return;
      }

      const clickedSelect = event.target.closest('[data-role="select"]') || event.target.closest(".select-wrap");
      if (clickedSelect) {
        event.preventDefault();
        selectBox.checked = !selectBox.checked;
        entry.selected = selectBox.checked;
        return;
      }

      event.preventDefault();
    });
  }

  for (const selectEl of fragment.querySelectorAll("select[data-field]")) {
    const field = selectEl.dataset.field;

    if (field === "genre") {
      renderSelectOptions(selectEl, state.options.genres);
    } else if (field === "audio") {
      renderSelectOptions(selectEl, state.options.audio);
    } else if (field === "language") {
      renderSelectOptions(selectEl, state.options.languages);
    } else if (field === "subtitle") {
      renderSelectOptions(selectEl, state.options.subtitles);
    } else if (field === "classification") {
      renderSelectOptions(selectEl, state.options.classifications);
    } else if (field === "opinion_rating") {
      renderSelectOptions(selectEl, state.options.opinion_ratings, opinionRatingLabel, true);
    } else {
      renderSelectOptions(selectEl, state.options.ratings, ratingLabel);
    }

    selectEl.value = String(entry[field] ?? selectEl.value);
    selectEl.addEventListener("change", () => {
      if (field === "opinion_rating") {
        const selectedValue = String(selectEl.value || "").trim();
        entry[field] = selectedValue ? clampInt(selectedValue, 1, 11) : "";
      } else {
        entry[field] = selectEl.value;
      }
      entry.validationErrors = [];
      refreshCardState();
    });

    if (selectEl.hasAttribute("required")) {
      requiredControls.push({
        el: selectEl.closest("label"),
        isFilled: () => String(selectEl.value || "").trim().length > 0,
      });
    }
  }

  for (const inputEl of fragment.querySelectorAll("input[data-field], textarea[data-field]")) {
    const field = inputEl.dataset.field;

    if (field === "image_file") {
      inputEl.addEventListener("change", async () => {
        if (!inputEl.files || !inputEl.files[0]) return;
        try {
          setStatus("Enviando imagem local...");
          const upload = await uploadLocalImage(inputEl.files[0]);
          entry.image_local_path = upload.image_local_path;
          entry.image_public_url = upload.image_public_url;
          entry.validationErrors = [];
          selectedFileName.textContent = inputEl.files[0].name;
          await persistImageForSavedEntry(entry);
          refreshCardState();
          setStatus("Imagem banner anexada com sucesso.");
        } catch (error) {
          setStatus(error.message, true);
        }
      });

      requiredControls.push({
        el: fragment.querySelector(".file-upload-wrap"),
        isFilled: () => String(entry.image_local_path || "").trim().length > 0,
      });
      continue;
    }

    if (field === "number") {
      inputEl.value = entry.number;
      continue;
    }

    inputEl.value = entry[field] ?? "";
    inputEl.addEventListener("input", () => {
      if (field === "google_approval") {
        inputEl.value = normalizeGoogleApproval(inputEl.value);
      }
      if (field === "seasons") {
        inputEl.value = normalizeBoundedText(inputEl.value, 1, 999, 3);
      }
      if (field === "episodes") {
        inputEl.value = normalizeBoundedText(inputEl.value, 1, 10000, 5);
      }

      entry[field] = inputEl.value;
      entry.validationErrors = [];
      refreshCardState();
    });

    if (inputEl.hasAttribute("required")) {
      requiredControls.push({
        el: inputEl.closest("label"),
        isFilled: () => String(inputEl.value || "").trim().length > 0,
      });
    }
  }

  const imageFileInput = fragment.querySelector('[data-field="image_file"]');
  fragment.querySelector('[data-action="pick-image"]').addEventListener("click", () => {
    imageFileInput.click();
  });

  selectBox.checked = Boolean(entry.selected);
  selectBox.addEventListener("change", () => {
    entry.selected = selectBox.checked;
    entry.validationErrors = [];
  });

  renderReleaseDates(releaseDatesContainer, entry, refreshCardState);
  renderUpdates(updatesContainer, entry, refreshCardState);
  renderLinks(linksContainer, entry, refreshCardState);

  fragment.querySelector('[data-action="add-release-date"]').addEventListener("click", () => {
    entry.release_dates.push({ type: "Temporada", season_number: nextSeasonNumber(entry), episodes: "", date: "" });
    entry.validationErrors = [];
    renderReleaseDates(releaseDatesContainer, entry, refreshCardState);
    refreshCardState();
  });

  fragment.querySelector('[data-action="add-update"]').addEventListener("click", () => {
    entry.updates.push("");
    entry.validationErrors = [];
    renderUpdates(updatesContainer, entry, refreshCardState);
    refreshCardState();
  });

  fragment.querySelector('[data-action="add-link"]').addEventListener("click", () => {
    entry.links.push("");
    entry.validationErrors = [];
    renderLinks(linksContainer, entry, refreshCardState);
    refreshCardState();
  });

  const saveOnlyBtn = fragment.querySelector('[data-action="save"]');
  if (saveOnlyBtn) {
    saveOnlyBtn.addEventListener("click", async () => {
      await saveEntry(entry, true);
      updateSummary();
    });
  }

  fragment.querySelector('[data-action="send"]').addEventListener("click", async () => {
    await runWithSendingLock(async () => {
      beginLoading(`Preparando envio: ${sendItemLabel(entry, entry.id)}`);
      setSendProgress(0, 1, true, `Preparando envio: ${sendItemLabel(entry, entry.id)}`);
      try {
        const ok = await saveEntry(entry, false);
        if (!ok || !entry.id) return;
        setLoadingText(`Enviando 1/1: ${sendItemLabel(entry, entry.id)}`);
        setSendProgress(0, 1, true, `Enviando 1/1: ${sendItemLabel(entry, entry.id)}`);
        await sendOne(entry.id);
      } finally {
        endLoading();
      }
    });
  });

  fragment.querySelector('[data-action="duplicate"]').addEventListener("click", () => {
    const clone = normalizeEntry({ ...entry, id: null, created_at: "", updated_at: "", selected: false });
    clone.number = state.nextNumber;
    clone.title = `${clone.title} (cópia)`;
    clone.image_local_path = "";
    clone.image_public_url = "";
    state.nextNumber += 1;
    state.entries.unshift(clone);
      renderCreateViews();
    setStatus("Anime duplicado. Selecione a imagem banner da cópia.");
  });

  fragment.querySelector('[data-action="autofill"]').addEventListener("click", async () => {
    await autofillEntry(entry);
  });

  fragment.querySelector('[data-action="autofill-image"]').addEventListener("click", async () => {
    await autofillImageOnly(entry);
  });

  fragment.querySelector('[data-action="delete"]').addEventListener("click", async () => {
    const canDelete = window.confirm("Deseja mesmo excluir este anime?");
    if (!canDelete) return;

    if (entry.id) {
      const response = await fetch(`/api/animes/${entry.id}`, { method: "DELETE" });
      if (!response.ok) {
        setStatus("Não foi possível excluir no banco.", true);
        return;
      }
      await loadSavedEntries();
      state.entries = state.entries.filter((item) => item !== entry);
      renderCreateViews();
      setStatus("Anime removido e numeração reordenada.");
      return;
    }

    state.entries = state.entries.filter((item) => item !== entry);
    if (!state.entries.length) {
      state.entries.unshift(defaultEntry(state.nextNumber));
      state.nextNumber += 1;
    }
    renderCreateViews();
    setStatus("Anime removido.");
  });

  refreshCardState();
  details.open = startOpen;
  return fragment;
}

function createSavedCard(entry) {
  const fragment = savedCardTemplate.content.cloneNode(true);
  const title = fragment.querySelector('[data-role="savedTitle"]');
  const idEl = fragment.querySelector('[data-role="savedId"]');
  const dateEl = fragment.querySelector('[data-role="savedDate"]');
  const genreEl = fragment.querySelector('[data-role="savedGenre"]');
  const classEl = fragment.querySelector('[data-role="savedClass"]');
  const publishedEl = fragment.querySelector('[data-role="savedPublished"]');
  const publishedAgeEl = fragment.querySelector('[data-role="savedPublishedAge"]');
  const imageEl = fragment.querySelector('[data-role="savedImage"]');
  const selectEl = fragment.querySelector('[data-role="selectSaved"]');

  title.textContent = `[ ${entry.number} ] ${entry.title}`;
  idEl.textContent = entry.id;
  dateEl.textContent = normalizeDisplayDate(entry.updated_at || entry.created_at) || "-";
  genreEl.textContent = entry.genre || "-";
  classEl.textContent = entry.classification || "-";
  const messageCount = Array.isArray(entry.published_message_ids) ? entry.published_message_ids.length : 0;
  if (messageCount > 0) {
    const modeLabel = entry.published_mode === "bot" ? "Bot" : "Webhook";
    const channelLabel = entry.published_channel_id ? `Canal ${entry.published_channel_id}` : "Canal não informado";
    publishedEl.textContent = `${modeLabel} - ${messageCount} mensagem(ns) - ${channelLabel}`;
  } else {
    publishedEl.textContent = "Não publicado";
  }
  if (publishedAgeEl) {
    publishedAgeEl.textContent = publicationAgeLabel(entry);
  }
  imageEl.src = entry.image_public_url || "";
  imageEl.style.display = entry.image_public_url ? "block" : "none";

  selectEl.checked = Boolean(entry.selected);
  selectEl.addEventListener("change", () => {
    entry.selected = selectEl.checked;
  });

  fragment.querySelector('[data-action="edit-saved"]').addEventListener("click", () => {
    const clone = normalizeEntry({ ...entry, selected: false });
    const existing = state.entries.find((item) => item.id === clone.id);
    if (existing) {
      Object.assign(existing, clone);
      state.entries = [existing, ...state.entries.filter((item) => item !== existing)];
    } else {
      state.entries.unshift(clone);
    }
    switchTab("create");
    renderCreateViews();
    setStatus("Anime salvo carregado para edição na aba Criar Anime.");
  });

  fragment.querySelector('[data-action="send-saved"]').addEventListener("click", async () => {
    await runWithSendingLock(async () => {
      beginLoading(`Enviando 1/1: ${sendItemLabel(entry, entry.id)}`);
      try {
        setLoadingText(`Enviando 1/1: ${sendItemLabel(entry, entry.id)}`);
        setSendProgress(0, 1, true, `Enviando 1/1: ${sendItemLabel(entry, entry.id)}`);
        await sendOne(entry.id);
        await loadSavedEntries();
        renderCreateViews();
      } finally {
        endLoading();
      }
    });
  });

  fragment.querySelector('[data-action="simulate-saved"]').addEventListener("click", async () => {
    await simulateByIds([entry.id]);
  });

  fragment.querySelector('[data-action="refresh-publication"]').addEventListener("click", async () => {
    const canRefresh = window.confirm("Deseja excluir a publicação atual e publicar novamente?");
    if (!canRefresh) return;
    const response = await fetch(`/api/publications/${entry.id}/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(getDeliveryPayload()),
    });
    const data = await response.json();
    if (!response.ok) {
      showResult(data.error || "Falha ao atualizar publicação.", true);
      return;
    }
    await loadSavedEntries();
    renderCreateViews();
    showResult("Publicação atualizada com sucesso.", false);
  });

  fragment.querySelector('[data-action="delete-publication"]').addEventListener("click", async () => {
    const canDeletePublication = window.confirm("Deseja excluir a publicação do Discord?\nIsso não apaga o anime salvo no sistema.");
    if (!canDeletePublication) return;
    const response = await fetch(`/api/publications/${entry.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(getDeliveryPayload()),
    });
    const data = await response.json();
    if (!response.ok) {
      showResult(data.error || "Falha ao excluir publicação.", true);
      return;
    }
    await loadSavedEntries();
    renderCreateViews();
    showResult("Publicação removida com sucesso.", false);
  });

  fragment.querySelector('[data-action="delete-saved"]').addEventListener("click", async () => {
    const canDelete = window.confirm("Deseja excluir este anime salvo?");
    if (!canDelete) return;
    const response = await fetch(`/api/animes/${entry.id}`, { method: "DELETE" });
    if (!response.ok) {
      setStatus("Falha ao excluir anime salvo.", true);
      return;
    }
    await loadSavedEntries();
    renderCreateViews();
    setStatus("Anime salvo excluído e numeração reordenada.");
  });

  return fragment;
}

function renderCreateList(target, startOpen, sortByNumber = false) {
  target.innerHTML = "";
  const source = sortByNumber
    ? [...state.entries].sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0))
    : state.entries;

  source.forEach((entry) => {
    target.appendChild(createCard(entry, { startOpen }));
  });
}

function renderCreateViews() {
  renderCreateList(animeList, true, false);
  renderCreateList(animeListBatch, false, true);
  applySendingLockToButtons();
}

function renderSavedList() {
  savedAnimeList.innerHTML = "";
  if (!state.savedEntries.length) {
    const empty = document.createElement("p");
    empty.className = "empty-label";
    empty.textContent = "Nenhum anime salvo ainda.";
    savedAnimeList.appendChild(empty);
    return;
  }

  state.savedEntries.forEach((entry) => {
    savedAnimeList.appendChild(createSavedCard(entry));
  });
  applySendingLockToButtons();
}

function buildPublicationLink(url, text) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = text;
  return link;
}

function renderServerPublicationsBoard(payload) {
  if (!publicationServersBoard) return;

  publicationServersBoard.innerHTML = "";
  const servers = Array.isArray(payload?.servers) ? payload.servers : [];
  if (!servers.length) {
    const empty = document.createElement("p");
    empty.className = "empty-label";
    empty.textContent = "Nenhuma publicação encontrada em servidor/canal.";
    publicationServersBoard.appendChild(empty);
    return;
  }

  servers.forEach((server) => {
    const details = document.createElement("details");
    details.className = "server-publications-card";

    const summary = document.createElement("summary");
    summary.className = "server-publications-summary";

    const logo = document.createElement("img");
    logo.className = "server-publications-logo";
    logo.alt = `Logo de ${server?.guild?.name || "Servidor"}`;
    logo.src = server?.guild?.icon_url || "https://cdn.discordapp.com/embed/avatars/0.png";

    const meta = document.createElement("div");
    meta.className = "server-publications-meta";

    const title = document.createElement("strong");
    title.textContent = server?.guild?.name || "Servidor sem nome";

    const subtitle = document.createElement("small");
    subtitle.textContent = `ID: ${server?.guild?.id || "desconhecido"} • ${server?.publications_count || 0} publicação(ões)`;

    meta.appendChild(title);
    meta.appendChild(subtitle);

    summary.appendChild(logo);
    summary.appendChild(meta);
    details.appendChild(summary);

    const content = document.createElement("div");
    content.className = "server-publications-content";

    const channels = Array.isArray(server?.channels) ? server.channels : [];
    channels.forEach((channel) => {
      const section = document.createElement("section");
      section.className = "server-channel-section";

      const channelTitle = document.createElement("h4");
      channelTitle.textContent = `#${channel?.name || "canal"} (${channel?.id || "sem id"})`;
      section.appendChild(channelTitle);

      const list = document.createElement("ul");
      list.className = "server-publications-list";

      const publications = Array.isArray(channel?.publications) ? channel.publications : [];
      publications.forEach((item) => {
        const row = document.createElement("li");
        const ageLabel = formatDurationLabel(item?.published_age_seconds || 0);
        const statusLabel = item?.published_expired ? ` | EXPIRED (${ageLabel})` : ` | ${ageLabel}`;
        const label = `[ ${item?.number || 0} ] ${item?.title || "Sem título"}${statusLabel}`;

        if (item?.original_url) {
          row.appendChild(buildPublicationLink(item.original_url, label));
        } else {
          row.textContent = label;
        }

        list.appendChild(row);
      });

      section.appendChild(list);
      content.appendChild(section);
    });

    details.appendChild(content);
    publicationServersBoard.appendChild(details);
  });
}

async function loadServerPublicationsBoard() {
  if (!publicationServersBoard) return;
  try {
    const response = await fetch("/api/publications/by-server");
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Falha ao carregar publicações por servidor");
    }
    renderServerPublicationsBoard(data);
  } catch (error) {
    publicationServersBoard.innerHTML = "";
    const fail = document.createElement("p");
    fail.className = "empty-label";
    fail.textContent = `Falha ao carregar: ${error.message}`;
    publicationServersBoard.appendChild(fail);
  }
}

async function loadSavedEntries() {
  const response = await fetch("/api/animes");
  const data = await response.json();
  state.savedEntries = (data || []).map((item) => normalizeEntry({ ...item, selected: false }));
  syncEntryNumbersFromSaved();
  updateNextNumber();
  renderSavedList();
  if (state.isAdmin) {
    await loadServerPublicationsBoard();
  } else if (publicationServersBoard) {
    publicationServersBoard.innerHTML = "";
  }
}

async function loadOptions() {
  const response = await fetch("/api/options");
  const data = await response.json();
  state.options = data;
  renderStudioOptions();
}

async function loadInitialData() {
  beginLoading("Carregando dados iniciais...");
  try {
    const nextRes = await fetch("/api/animes/next-number");
    const next = await nextRes.json();

    let config = null;
    if (state.isAdmin) {
      const configRes = await fetch("/api/config");
      config = await configRes.json();
      if (!configRes.ok) {
        throw new Error(config.error || "Falha ao carregar configuração do Admin");
      }
    }

    deliveryModeSelect.value = config?.delivery_mode || "webhook";
    webhookUrlInput.value = config?.webhook_url || "";
    botTokenInput.value = config?.bot_token || "";
    botGuildIdInput.value = config?.bot_guild_id || "";
    botChannelIdInput.value = config?.bot_channel_id || "";
    if (botManageChannelIdInput) {
      botManageChannelIdInput.value = config?.bot_channel_id || "";
    }
    if (delayImageToText1Input) delayImageToText1Input.value = String(config?.delay_image_to_text1 ?? 5);
    if (delayText1ToText2Input) delayText1ToText2Input.value = String(config?.delay_text1_to_text2 ?? 1);
    if (delayText2ToSeparatorInput) delayText2ToSeparatorInput.value = String(config?.delay_text2_to_separator ?? 2);
    syncDelayInputValue(delayImageToText1Input, 5);
    syncDelayInputValue(delayText1ToText2Input, 1);
    syncDelayInputValue(delayText2ToSeparatorInput, 2);
    if (scheduleRunAtInput) {
      const next = new Date(Date.now() + 10 * 60 * 1000);
      next.setSeconds(0, 0);
      scheduleRunAtInput.value = next.toISOString().slice(0, 16);
    }
    state.botEnabled = Boolean(config?.bot_enabled);
    renderDeliveryModeFields();
    state.nextNumber = Number(next.next_number) || 1;

    await loadSavedEntries();
    renderCatalogGenreFilter();
    await loadCatalog();

    if (!state.entries.length) {
      state.entries.unshift(defaultEntry(state.nextNumber));
      state.nextNumber += 1;
    }

    if (state.deliveryMode === "bot") {
      setWebhookState(Boolean(config?.bot_token && config?.bot_channel_id && config?.bot_enabled));
    } else {
      setWebhookState(Boolean(config?.webhook_url));
    }

    if (state.isAdmin) {
      await refreshBotPresenceStatus();
    }

    renderCreateViews();
    setStatus(`Carregados ${state.savedEntries.length} animes salvos.`);
  } finally {
    endLoading();
  }
}

async function autofillEntry(entry, { silent = false, rerender = true } = {}) {
  const title = String(entry.title || "").trim();
  if (!title) {
    if (!silent) {
      setStatus("Digite o nome do anime antes de auto preencher.", true);
    }
    return { ok: false, reason: "missing-title" };
  }

  try {
    if (!silent) {
      beginLoading("Buscando informações automáticas...");
    }

    if (!silent) {
      setStatus("Buscando informações automáticas...");
    }

    const response = await fetch(`/api/autofill?title=${encodeURIComponent(title)}`);
    const data = await response.json();
    if (!response.ok) {
      if (!silent) {
        setStatus(data.error || "Falha no auto preenchimento.", true);
      }
      return { ok: false, reason: "autofill-error", message: data.error || "Falha no auto preenchimento." };
    }

    Object.assign(entry, normalizeEntry({ ...entry, ...data }));

    let imageImportError = "";
    if (data.image_source_url) {
      try {
        const imported = await importImageFromUrl(data.image_source_url);
        entry.image_local_path = imported.image_local_path;
        entry.image_public_url = imported.image_public_url;
      } catch (error) {
        imageImportError = String(error.message || "Falha na imagem");
      }
    }

    if (rerender) {
      renderCreateViews();
    }

    if (imageImportError) {
      if (!silent) {
        setStatus(`Auto preenchimento parcial. Falha na imagem: ${imageImportError}`, true);
      }
      return { ok: true, partial: true, message: imageImportError };
    }

    if (!silent) {
      setStatus("Dados automáticos preenchidos. Revise e salve.");
    }
    return { ok: true, partial: false };
  } catch (error) {
    if (!silent) {
      setStatus(`Erro no auto preenchimento: ${error.message}`, true);
    }
    return { ok: false, reason: "exception", message: String(error.message || "Erro no auto preenchimento") };
  } finally {
    if (!silent) {
      endLoading();
    }
  }
}

async function autofillImageOnly(entry, { silent = false, rerender = true } = {}) {
  const title = String(entry.title || "").trim();
  if (!title) {
    if (!silent) {
      setStatus("Digite o nome do anime antes de buscar imagem.", true);
    }
    return { ok: false, reason: "missing-title" };
  }

  try {
    if (!silent) {
      beginLoading("Buscando imagem pelo nome...");
      setStatus("Buscando imagem pelo nome...");
    }

    const response = await fetch(`/api/autofill?title=${encodeURIComponent(title)}`);
    const data = await response.json();
    if (!response.ok) {
      if (!silent) {
        setStatus(data.error || "Falha ao buscar imagem.", true);
      }
      return { ok: false, reason: "autofill-error", message: data.error || "Falha ao buscar imagem." };
    }

    const imageSourceUrl = String(data.image_source_url || "").trim();
    if (!imageSourceUrl) {
      if (!silent) {
        setStatus("Nenhuma imagem encontrada para esse nome.", true);
      }
      return { ok: false, reason: "missing-image" };
    }

    const imported = await importImageFromUrl(imageSourceUrl);
    entry.image_local_path = imported.image_local_path;
    entry.image_public_url = imported.image_public_url;
    entry.validationErrors = [];
    await persistImageForSavedEntry(entry);

    if (rerender) {
      renderCreateViews();
    }

    if (!silent) {
      setStatus("Imagem atualizada pelo nome do anime.");
    }
    return { ok: true };
  } catch (error) {
    if (!silent) {
      setStatus(`Falha ao trocar imagem: ${error.message}`, true);
    }
    return { ok: false, reason: "exception", message: String(error.message || "Falha ao trocar imagem") };
  } finally {
    if (!silent) {
      endLoading();
    }
  }
}

async function autofillAllEntries() {
  if (!state.entries.length) {
    showResult("Nenhum anime para auto preencher.", true);
    return;
  }

  const selectedEntries = state.entries.filter((entry) => entry.selected);
  if (!selectedEntries.length) {
    showResult("Selecione pelo menos um anime para auto preencher.", true);
    return;
  }

  const entriesWithTitle = selectedEntries.filter((entry) => String(entry.title || "").trim());
  if (!entriesWithTitle.length) {
    showResult("Os animes selecionados precisam ter nome para auto preencher.", true);
    return;
  }

  let success = 0;
  let partial = 0;
  let failed = 0;

  beginLoading(`Auto preenchendo ${entriesWithTitle.length} anime(s)...`);
  try {
    for (const [index, entry] of entriesWithTitle.entries()) {
      setLoadingText(`Auto preenchendo ${index + 1}/${entriesWithTitle.length}...`);
      setStatus(`Auto preenchendo ${index + 1}/${entriesWithTitle.length}...`);
      const result = await autofillEntry(entry, { silent: true, rerender: false });
      if (result.ok) {
        if (result.partial) {
          partial += 1;
        } else {
          success += 1;
        }
      } else {
        failed += 1;
      }
    }
  } finally {
    endLoading();
  }

  renderCreateViews();

  const parts = [];
  if (success) parts.push(`${success} completo(s)`);
  if (partial) parts.push(`${partial} parcial(is)`);
  if (failed) parts.push(`${failed} com falha`);
  const summary = `Auto preenchimento finalizado: ${parts.join(", ")}.`;

  showResult(summary, failed > 0 || partial > 0);
}

async function saveWebhook() {
  const payload = getDeliveryPayload();

  try {
    if (payload.delivery_mode === "webhook") {
      if (!payload.webhook_url) {
        throw new Error("Informe a URL do webhook");
      }
      setStatus("Testando webhook...");
      await testWebhook(payload.webhook_url);
    } else {
      if (!payload.bot_token) {
        throw new Error("Informe o token do bot");
      }
      if (!payload.bot_channel_id) {
        throw new Error("Informe o ID do canal");
      }
      setStatus("Testando bot...");
      await testBotConnection(payload.bot_token, payload.bot_channel_id);
    }

    const saveResponse = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const saveData = await saveResponse.json();
    if (!saveResponse.ok) {
      throw new Error(saveData.error || "Não foi possível salvar a configuração");
    }

    setWebhookState(true);
    toggleWebhookPanel(false);
    showResult(payload.delivery_mode === "webhook" ? "Webhook salvo e teste enviado com sucesso." : "Bot salvo e teste enviado com sucesso.", false);
  } catch (error) {
    setWebhookState(false);
    toggleWebhookPanel(true);
    showResult(`Falha na conexão: ${error.message}`, true);
  }
}

async function saveEntry(entry, showSuccess = true) {
  const validation = validateEntry(entry);
  if (!validation.isValid) {
    entry.validationErrors = validation.fields;
    renderCreateViews();
    showResult(`${entryErrorLabel(entry)}: ${validation.message}`, true);
    return false;
  }

  entry.validationErrors = [];

  const response = await fetch("/api/animes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toPayload(entry)),
  });
  const data = await response.json();

  if (!response.ok) {
    showResult(`${entryErrorLabel(entry)}: ${data.error || "Erro ao salvar anime."}`, true);
    return false;
  }

  Object.assign(entry, normalizeEntry({ ...entry, ...data }));
  await loadSavedEntries();
  renderCreateViews();

  if (showSuccess) {
    showResult(`Anime [${entry.number}] salvo com sucesso.`, false);
  }
  return true;
}

async function saveAll() {
  beginLoading("Salvando animes...");
  try {
    const invalidEntries = validateEntriesBatch(state.entries);
    if (invalidEntries.length) {
      const preview = invalidEntries.slice(0, 5).map((item) => `${entryErrorLabel(item.entry)}: ${item.message}`).join(" | ");
      showResult(`Existem ${invalidEntries.length} anime(s) com erro. ${preview}`, true);
      return;
    }

    for (const entry of state.entries) {
      const ok = await saveEntry(entry, false);
      if (!ok) return;
    }
    showResult("Todos os animes foram salvos.", false);
  } finally {
    endLoading();
  }
}

async function sendOne(id, { silent = false } = {}) {
  const response = await fetch(`/api/send/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(getDeliveryPayload()),
  });
  const data = await response.json();

  if (!response.ok) {
    if (!silent) {
      showResult(data.error || "Erro ao enviar para Discord.", true);
    }
    return false;
  }

  if (!silent) {
    showResult("Mensagem enviada com sucesso.", false);
  }
  return true;
}

async function sendBatchByIds(ids, entriesById = new Map()) {
  if (!ids.length) {
    showResult("Nenhum item para envio.", true);
    return;
  }

  const total = ids.length;
  let sent = 0;
  const failed = [];

  beginLoading(`Preparando envio de ${total} anime(s)...`);
  try {
    setSendProgress(0, total, true, `Preparando envio de ${total} anime(s)...`);

    for (const [index, id] of ids.entries()) {
      const entryMeta = entriesById.get(id) || null;
      const label = sendItemLabel(entryMeta, id);
      setLoadingText(`Enviando ${index + 1}/${total}: ${label}`);
      setSendProgress(index, total, true, `Enviando ${index + 1}/${total}: ${label}`);
      const ok = await sendOne(id, { silent: true });
      if (ok) {
        sent += 1;
        setSendProgress(index + 1, total, true, `Enviado ${index + 1}/${total}: ${label}`);
      } else {
        failed.push(label);
        setSendProgress(index + 1, total, true, `Falha em ${index + 1}/${total}: ${label}`);
      }
    }

    if (failed.length) {
      const preview = failed.slice(0, 4).join(" | ");
      showResult(`Enviados ${sent}/${total}. Falharam ${failed.length}. ${preview}`, true);
    } else {
      showResult(`Enviados ${sent}/${total} com sucesso.`, false);
    }

    setSendProgress(sent, total, false, "");
  } finally {
    endLoading();
  }
}

async function simulateByIds(ids) {
  if (!ids.length) {
    showResult("Nenhum item para simulação.", true);
    return;
  }

  const response = await fetch("/api/simulate-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...getDeliveryPayload(), ids }),
  });
  const data = await response.json();
  if (!response.ok) {
    showResult(data.error || "Falha na simulação.", true);
    return;
  }

  const totals = data?.totals || {};
  const animes = Number(totals.animes) || 0;
  const totalSeconds = Number(totals.estimated_total_seconds) || 0;
  const totalMessages = Number(totals.estimated_total_messages) || 0;
  showResult(
    `Simulação: ${animes} anime(s), ${totalMessages} mensagem(ns), duração estimada ${formatDurationLabel(totalSeconds)}.`,
    false,
  );
}

async function scheduleByIds(ids) {
  if (!ids.length) {
    showResult("Selecione pelo menos um anime para agendar.", true);
    return;
  }
  const runAt = String(scheduleRunAtInput?.value || "").trim();
  if (!runAt) {
    showResult("Informe a data/hora do agendamento.", true);
    return;
  }

  const response = await fetch("/api/schedule-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...getDeliveryPayload(), ids, run_at: runAt }),
  });
  const data = await response.json();
  if (!response.ok) {
    showResult(data.error || "Falha ao agendar publicação.", true);
    return;
  }

  showResult(`Agendados ${data.created || 0} anime(s) para ${normalizeDisplayDate(data.run_at)}.`, false);
}

async function showScheduleJobsSummary() {
  const response = await fetch("/api/schedule-jobs");
  const data = await response.json();
  if (!response.ok) {
    showResult(data.error || "Falha ao carregar agendamentos.", true);
    return;
  }

  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  if (!jobs.length) {
    showResult("Nenhum agendamento encontrado.", false);
    return;
  }

  const pending = jobs.filter((item) => item.status === "pending").length;
  const sent = jobs.filter((item) => item.status === "sent").length;
  const failed = jobs.filter((item) => item.status === "error").length;
  showResult(`Agendamentos: ${jobs.length} total | pendentes ${pending} | enviados ${sent} | erro ${failed}.`, false);
}

async function sendSelectedFromCreate() {
  const selected = state.entries
    .filter((entry) => entry.selected)
    .sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0));
  if (!selected.length) {
    showResult("Selecione pelo menos um anime.", true);
    return;
  }

  await runWithSendingLock(async () => {
    const missingNumbers = collectMissingNumbers(selected);
    if (missingNumbers.length) {
      const preview = missingNumbers.slice(0, 10).join(", ");
      showResult(`Atenção: há lacunas na numeração selecionada (${preview}).`, true);
    }

    const invalidEntries = validateEntriesBatch(selected);
    if (invalidEntries.length) {
      const preview = invalidEntries.slice(0, 5).map((item) => `${entryErrorLabel(item.entry)}: ${item.message}`).join(" | ");
      showResult(`Existem ${invalidEntries.length} anime(s) com erro. ${preview}`, true);
      return;
    }

    for (const [index, entry] of selected.entries()) {
      if (!entry.id) {
        setLoadingText(`Salvando ${index + 1}/${selected.length}: ${sendItemLabel(entry)}`);
        const ok = await saveEntry(entry, false);
        if (!ok) return;
      }
    }

    const ids = selected.filter((entry) => entry.id).map((entry) => entry.id);
    const entriesById = new Map(selected.filter((entry) => entry.id).map((entry) => [entry.id, entry]));
    await sendBatchByIds(ids, entriesById);
  });
}

async function sendSelectedFromSaved() {
  const selected = state.savedEntries.filter((entry) => entry.selected);
  const ids = selected.map((entry) => entry.id);
  if (!ids.length) {
    showResult("Selecione pelo menos um anime salvo.", true);
    return;
  }

  await runWithSendingLock(async () => {
    const missingNumbers = collectMissingNumbers(selected);
    if (missingNumbers.length) {
      const preview = missingNumbers.slice(0, 10).join(", ");
      showResult(`Atenção: há lacunas na numeração selecionada (${preview}).`, true);
    }

    const entriesById = new Map(selected.map((entry) => [entry.id, entry]));
    await sendBatchByIds(ids, entriesById);
  });
}

async function simulateSelectedFromSaved() {
  const ids = state.savedEntries.filter((entry) => entry.selected).map((entry) => entry.id);
  if (!ids.length) {
    showResult("Selecione pelo menos um anime salvo para simular.", true);
    return;
  }
  await simulateByIds(ids);
}

async function scheduleSelectedFromSaved() {
  const ids = state.savedEntries.filter((entry) => entry.selected).map((entry) => entry.id);
  if (!ids.length) {
    showResult("Selecione pelo menos um anime salvo para agendar.", true);
    return;
  }
  await scheduleByIds(ids);
}

function addAnime() {
  const entry = defaultEntry(state.nextNumber);
  state.nextNumber += 1;
  state.entries.unshift(entry);
  renderCreateViews();
  setStatus("Novo anime adicionado no topo.");
}

function toggleSelectAllEntries() {
  if (!state.entries.length) {
    showResult("Nenhum anime disponível para seleção.", true);
    return;
  }

  const allSelected = state.entries.every((entry) => entry.selected);
  const nextValue = !allSelected;
  for (const entry of state.entries) {
    entry.selected = nextValue;
  }

  renderCreateViews();
  setStatus(nextValue ? "Todos os animes foram selecionados." : "Seleção removida de todos os animes.");
}

document.getElementById("saveWebhookBtn").addEventListener("click", saveWebhook);
deliveryModeSelect.addEventListener("change", () => {
  renderDeliveryModeFields();
});

for (const [inputEl, fallback] of [
  [delayImageToText1Input, 5],
  [delayText1ToText2Input, 1],
  [delayText2ToSeparatorInput, 2],
]) {
  if (!inputEl) continue;
  inputEl.addEventListener("input", () => {
    if (Number(inputEl.value) > 15) {
      inputEl.value = "15";
    }
  });
  inputEl.addEventListener("change", () => syncDelayInputValue(inputEl, fallback));
  inputEl.addEventListener("blur", () => syncDelayInputValue(inputEl, fallback));
}

for (const stepperBtn of document.querySelectorAll(".discord-stepper-btn")) {
  stepperBtn.addEventListener("click", () => {
    const targetId = String(stepperBtn.dataset.stepTarget || "");
    const direction = Number(stepperBtn.dataset.stepDirection || 0);
    const inputEl = document.getElementById(targetId);
    if (!inputEl || !Number.isFinite(direction)) return;
    const nextValue = normalizeDelayInputValue(
      { value: (Number(inputEl.value || 0) || 0) + direction },
      Number(inputEl.min || 0),
    );
    inputEl.value = String(nextValue);
    inputEl.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

botPowerBtn.addEventListener("click", async () => {
  try {
    await toggleBotPower();
    showResult(state.botEnabled ? "Bot ligado." : "Bot desligado.", false);
  } catch (error) {
    showResult(`Falha ao alternar bot: ${error.message}`, true);
  }
});
if (botManageUseConfigChannelBtn) {
  botManageUseConfigChannelBtn.addEventListener("click", () => {
    copyConfiguredChannelToBotManagement();
    showResult("Canal configurado copiado para a área de manipulação do bot.", false);
  });
}
if (botManageTestChannelBtn) {
  botManageTestChannelBtn.addEventListener("click", async () => {
    beginLoading("Testando acesso do bot ao canal...");
    try {
      await testBotManagementChannel();
      showResult(`Bot validado para o canal ${getBotManagementChannelId()}.`, false);
    } catch (error) {
      showResult(`Falha ao testar canal do bot: ${error.message}`, true);
    } finally {
      endLoading();
    }
  });
}
if (botManageClearChannelBtn) {
  botManageClearChannelBtn.addEventListener("click", async () => {
    const channelId = getBotManagementChannelId();
    const confirmed = window.confirm(
      `Deseja limpar completamente o canal ${channelId || "informado"}?\n\nIsso vai apagar todas as mensagens que o bot conseguir remover.`
    );
    if (!confirmed) return;

    beginLoading("Limpando canal do Discord...");
    try {
      const result = await clearDiscordBotChannel();
      const failedCount = Array.isArray(result.failed) ? result.failed.length : 0;
      if (failedCount) {
        showResult(`Canal limpo parcialmente: ${result.deleted || 0} removidas, ${failedCount} falharam.`, true);
      } else {
        showResult(`Canal limpo com sucesso: ${result.deleted || 0} mensagem(ns) removida(s).`, false);
      }
    } catch (error) {
      showResult(`Falha ao limpar canal: ${error.message}`, true);
    } finally {
      endLoading();
    }
  });
}
if (cloneUseConfigGuildBtn) {
  cloneUseConfigGuildBtn.addEventListener("click", () => {
    if (!cloneSourceGuildIdInput) return;
    cloneSourceGuildIdInput.value = String(botGuildIdInput?.value || "").trim();
    showResult("Servidor configurado copiado como origem.", false);
  });
}
if (cloneInviteBotBtn) {
  cloneInviteBotBtn.addEventListener("click", async () => {
    const botToken = String(botTokenInput?.value || "").trim();
    beginLoading("Abrindo convite do bot...");
    try {
      const response = await fetch("/api/bot/invite-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot_token: botToken }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Falha ao gerar o convite");
      }
      window.open(data.url, "_blank", "noopener");
      showResult("Convite aberto. Escolha o servidor novo, autorize o bot e volte para clonar.", false);
    } catch (error) {
      showResult(`Falha ao abrir o convite: ${error.message}`, true);
    } finally {
      endLoading();
    }
  });
}
if (cloneChannelsBtn) {
  cloneChannelsBtn.addEventListener("click", async () => {
    const botToken = String(botTokenInput?.value || "").trim();
    const sourceGuildId = String(cloneSourceGuildIdInput?.value || "").trim();
    const targetGuildId = String(cloneTargetGuildIdInput?.value || "").trim();
    if (!botToken) {
      showResult("Informe o token do bot.", true);
      return;
    }
    if (!sourceGuildId || !targetGuildId) {
      showResult("Informe o servidor atual e o servidor novo.", true);
      return;
    }
    if (sourceGuildId === targetGuildId) {
      showResult("O servidor novo precisa ser diferente do atual.", true);
      return;
    }

    const confirmed = window.confirm(
      "Clonar os canais do servidor atual para o servidor novo?\n\nIsso cria as categorias e os nomes dos canais. Não copia mensagens e não apaga nada."
    );
    if (!confirmed) return;

    beginLoading("Clonando categorias e canais...");
    try {
      const response = await fetch("/api/bot/clone-channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bot_token: botToken,
          source_guild_id: sourceGuildId,
          target_guild_id: targetGuildId,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Falha ao clonar canais");
      }
      const failedCount = Number(data.failed_count || 0);
      const summary = `Canais clonados de ${data.source_guild_name || sourceGuildId} para ${data.target_guild_name || targetGuildId}: ${data.created_count || 0} criados, ${data.skipped_count || 0} já existiam, ${failedCount} falharam.`;
      showResult(summary, failedCount > 0);
    } catch (error) {
      showResult(`Falha ao clonar canais: ${error.message}`, true);
    } finally {
      endLoading();
    }
  });
}
if (botManageClearDatabaseBtn) {
  botManageClearDatabaseBtn.addEventListener("click", async () => {
    const confirmed = window.confirm(
      "Deseja limpar totalmente a base local do sistema?\n\nIsso removerá animes e agendamentos salvos."
    );
    if (!confirmed) return;

    beginLoading("Limpando base do sistema...");
    try {
      const result = await clearSystemDatabase();
      state.entries = [];
      await loadSavedEntries();
      if (!state.entries.length) {
        state.entries.unshift(defaultEntry(state.nextNumber));
        state.nextNumber += 1;
      }
      renderCreateViews();
      showResult(
        `Base limpa com sucesso: ${result.animes_count || 0} anime(s), ${result.scheduled_count || 0} agendamento(s).`,
        false,
      );
    } catch (error) {
      showResult(`Falha ao limpar base do sistema: ${error.message}`, true);
    } finally {
      endLoading();
    }
  });
}
if (botPresenceStartBtn) {
  botPresenceStartBtn.addEventListener("click", async () => {
    try {
      const payload = { bot_token: String(botTokenInput?.value || "").trim() };
      const response = await fetch("/api/bot-presence/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Falha ao iniciar presença do bot");
      }
      renderBotPresenceStatus(data);
      showResult("Presença do bot iniciada (online no Discord).", false);
    } catch (error) {
      showResult(`Falha ao iniciar presença: ${error.message}`, true);
    }
  });
}
if (botPresenceStopBtn) {
  botPresenceStopBtn.addEventListener("click", async () => {
    try {
      const response = await fetch("/api/bot-presence/stop", { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Falha ao parar presença do bot");
      }
      renderBotPresenceStatus(data);
      showResult("Presença do bot parada.", false);
    } catch (error) {
      showResult(`Falha ao parar presença: ${error.message}`, true);
    }
  });
}
webhookToggleBtn.addEventListener("click", () => {
  toggleWebhookPanel();
});

if (adminLoginBtn) {
  adminLoginBtn.addEventListener("click", () => {
    adminLoginPanel?.classList.toggle("hidden");
  });
}
if (adminSubmitBtn) {
  adminSubmitBtn.addEventListener("click", async () => {
    beginLoading("Validando login de admin...");
    try {
      await loginAdmin();
    } finally {
      endLoading();
    }
  });
}
if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener("click", async () => {
    beginLoading("Encerrando sessão admin...");
    try {
      await logoutAdmin();
    } finally {
      endLoading();
    }
  });
}
if (catalogGenreFilter) {
  catalogGenreFilter.addEventListener("change", () => {
    loadCatalog().catch((error) => showResult(error.message || "Falha ao filtrar catálogo.", true));
  });
}
if (catalogHeartsFilter) {
  catalogHeartsFilter.addEventListener("change", () => {
    loadCatalog().catch((error) => showResult(error.message || "Falha ao filtrar catálogo.", true));
  });
}
if (reloadCatalogBtn) {
  reloadCatalogBtn.addEventListener("click", () => {
    loadCatalog().then(() => showResult("Catálogo atualizado.", false, false)).catch((error) => {
      showResult(error.message || "Falha ao atualizar catálogo.", true);
    });
  });
}

document.getElementById("addAnimeBtn").addEventListener("click", addAnime);
document.getElementById("addAnimeListBtn").addEventListener("click", addAnime);
document.getElementById("toggleSelectAllListBtn").addEventListener("click", toggleSelectAllEntries);
document.getElementById("autofillAllBtn").addEventListener("click", autofillAllEntries);
document.getElementById("generateChainBtn").addEventListener("click", generateChainedEntries);
if (importChannelTextBtn) {
  importChannelTextBtn.addEventListener("click", importReadyTextFromDiscordChannel);
}
if (parseReadyTextBtn) {
  parseReadyTextBtn.addEventListener("click", importReadyTextEntries);
}
document.getElementById("saveAllBtn").addEventListener("click", saveAll);
document.getElementById("saveAllListBtn").addEventListener("click", saveAll);
document.getElementById("sendSelectedBtn").addEventListener("click", sendSelectedFromCreate);
document.getElementById("sendSelectedListBtn").addEventListener("click", sendSelectedFromCreate);
document.getElementById("reloadSavedBtn").addEventListener("click", async () => {
  await loadSavedEntries();
  setStatus("Lista de salvos atualizada.");
});
document.getElementById("sendSavedSelectedBtn").addEventListener("click", sendSelectedFromSaved);
document.getElementById("simulateSavedSelectedBtn").addEventListener("click", simulateSelectedFromSaved);
document.getElementById("scheduleSavedSelectedBtn").addEventListener("click", scheduleSelectedFromSaved);
document.getElementById("refreshScheduleJobsBtn").addEventListener("click", showScheduleJobsSummary);

for (const tabButton of document.querySelectorAll(".tab-button")) {
  tabButton.addEventListener("click", () => switchTab(tabButton.dataset.tab));
}

(async () => {
  try {
    await loadAdminStatus();
    await loadOptions();
    await loadInitialData();
  } catch (error) {
    setStatus(`Falha ao carregar dados iniciais: ${error.message}`, true);
  }
})();
