import { createJarvisAssistant } from "./assistant-chat.js";

// Cache the active page insights so chat and UI sections can reuse data.
const refs = {
  micButton: document.getElementById("jarvis-mic-button"),
  status: document.getElementById("jarvis-status"),
  transcript: document.getElementById("jarvis-transcript"),
  metricsList: document.getElementById("jarvis-metrics-list"),
  topics: document.getElementById("jarvis-topics"),
  pageContext: document.getElementById("jarvis-page-context"),
  contextSuggestions: document.getElementById("jarvis-context-suggestions"),
  commandOutput: document.getElementById("jarvis-command-output"),
  commandOutputLabel: document.getElementById("jarvis-command-output-label"),
  commandOutputText: document.getElementById("jarvis-command-output-text"),
  commandOutputClose: document.getElementById("jarvis-command-output-close"),
  analyzeTabsButton: document.getElementById("jarvis-analyze-tabs-btn"),
  researchOutput: document.getElementById("jarvis-research-output"),
  chatMessages: document.getElementById("jarvis-chat-messages"),
  chatForm: document.getElementById("jarvis-chat-form"),
  chatInput: document.getElementById("jarvis-chat-input"),
  chatSend: document.getElementById("jarvis-chat-send"),
  quickButtons: Array.from(document.querySelectorAll("[data-chat-action]")),

};

let cachedInsights = null;
let isVoiceListening = false;

// ── In-popup Speech Recognition ──────────────────────────────────────────────
// SpeechRecognition runs here directly — popup is a visible Chrome window so
// the Web Speech API works reliably and shares the extension's mic permission.
let _voiceRec = null;
let _voicePauseTimer = null;

function startPopupVoice() {
  stopPopupVoice();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { setStatus("Speech recognition not supported in this browser.", true); return; }

  const rec = new SR();
  rec.lang = "en-US";
  rec.continuous = true;
  rec.interimResults = true;
  // Request multiple alternatives so we can pick the one with highest confidence.
  rec.maxAlternatives = 3;
  _voiceRec = rec;

  let finalTranscript = "";
  let interimTranscript = ""; // best interim — used as fallback
  let handled = false;

  // Return the highest-confidence alternative from a SpeechRecognitionResult.
  function bestAlt(result) {
    let best = result[0];
    for (let j = 1; j < result.length; j++) {
      if (result[j].confidence > best.confidence) best = result[j];
    }
    return best.transcript;
  }

  const finish = () => {
    if (handled) return;
    handled = true;
    clearTimeout(_voicePauseTimer);
    _voicePauseTimer = null;
    try { rec.stop(); } catch (_) {}
    _voiceRec = null;
    isVoiceListening = false;
    setListeningState(false);
    // Prefer final transcript; fall back to best interim if final never arrived.
    const t = (finalTranscript || interimTranscript).trim();
    if (t) {
      refs.transcript.textContent = t;
      setStatus("Executing command...");
      void executeCommandText(t);
    } else {
      setStatus("No speech detected. Please try again.", true);
    }
  };

  rec.onstart = () => {
    isVoiceListening = true;
    setListeningState(true);
    setStatus("Listening...");
  };

  rec.onresult = (e) => {
    if (handled) return;
    interimTranscript = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) {
        // Pick the alternative with the highest confidence score.
        finalTranscript += bestAlt(e.results[i]);
      } else {
        interimTranscript += e.results[i][0].transcript;
      }
    }
    // Show live transcript while the user is still speaking.
    refs.transcript.textContent = (finalTranscript + interimTranscript).trim();
    clearTimeout(_voicePauseTimer);
    _voicePauseTimer = setTimeout(finish, 1500);
  };

  rec.onerror = (e) => {
    if (handled) return;
    // For no-speech, fall through to finish() so the interim fallback is tried.
    if (e.error === "no-speech") { finish(); return; }
    handled = true;
    clearTimeout(_voicePauseTimer);
    _voicePauseTimer = null;
    _voiceRec = null;
    isVoiceListening = false;
    setListeningState(false);
    if (e.error === "not-allowed") {
      setStatus("Microphone denied. Click the \uD83D\uDD12 in the address bar \u2192 Allow.", true);
    } else {
      setStatus("Voice recognition error. Please try again.", true);
    }
  };

  rec.onend = () => { if (!handled) finish(); };

  try {
    rec.start();
  } catch (_) {
    _voiceRec = null;
    isVoiceListening = false;
    setListeningState(false);
    setStatus("Failed to start microphone.", true);
  }
}

function stopPopupVoice() {
  clearTimeout(_voicePauseTimer);
  _voicePauseTimer = null;
  if (_voiceRec) {
    try { _voiceRec.stop(); } catch (_) {}
    _voiceRec = null;
  }
  isVoiceListening = false;
  setListeningState(false);
}

// ─────────────────────────────────────────────────────────────────────────────

const assistant = createJarvisAssistant({ sendRuntimeMessage });

// Forward VOICE_RECOGNITION_RESULT from content script voice recognition.
let _lastVoiceTranscript = "";
let _lastVoiceTime = 0;

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "VOICE_RECOGNITION_RESULT") {
    // Ignore if we're already handling it via the in-popup recogniser.
    if (_voiceRec) return;
    const now = Date.now();
    if (message.transcript === _lastVoiceTranscript && now - _lastVoiceTime < 1500) return;
    _lastVoiceTranscript = message.transcript;
    _lastVoiceTime = now;
    refs.transcript.textContent = message.transcript;
    setStatus("Executing command...");
    void executeCommandText(message.transcript);
  } else if (message.type === "VOICE_RECOGNITION_ERROR") {
    if (_voiceRec) return;
    isVoiceListening = false;
    setListeningState(false);
    setStatus(message.message, true);
  } else if (message.type === "VOICE_RECOGNITION_END") {
    if (_voiceRec) return;
    isVoiceListening = false;
    setListeningState(false);
  }
});

init();

/**
 * Ask Chrome for microphone access from the popup window (an interactive,
 * visible extension page).
 */
async function requestMicAccess() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(t => t.stop());
    return true;
  } catch (_) {
    return false;
  }
}

function init() {
  if (!refs.micButton || !refs.status || !refs.transcript) return;

  refs.micButton.addEventListener("click", async () => {
    if (isVoiceListening) {
      stopPopupVoice();
    } else {
      setStatus("Requesting microphone...");
      const ok = await requestMicAccess();
      if (!ok) {
        setStatus("Microphone blocked. Click the \uD83D\uDD12 icon in the address bar \u2192 Allow.", true);
        return;
      }
      startPopupVoice();
    }
  });

  bindChatEvents();
  bindResearchEvents();
  bindCommandOutputClose();
  addChatMessage("assistant", "Jarvis Assistant is ready. Ask me about this page.");

  void loadPageInsights();
  void loadContextSuggestions();

  // Auto-start voice listening as soon as the popup opens.
  requestMicAccess().then(ok => {
    if (ok) startPopupVoice();
    else setStatus("Microphone blocked. Click the \uD83D\uDD12 icon in the address bar \u2192 Allow.", true);
  });
}

function bindResearchEvents() {
  if (!refs.analyzeTabsButton || !refs.researchOutput) return;

  refs.analyzeTabsButton.addEventListener("click", async () => {
    await runMultiTabResearch();
  });
}

function bindCommandOutputClose() {
  if (!refs.commandOutputClose) return;
  refs.commandOutputClose.addEventListener("click", () => {
    refs.commandOutput.classList.add("hidden");
  });
}

function setListeningState(listening) {
  refs.micButton.classList.toggle("listening", listening);
  refs.micButton.setAttribute("aria-pressed", String(listening));
  refs.micButton.textContent = listening ? "Stop Listening" : "Start Voice Command";
}

function setStatus(message, isError = false) {
  refs.status.textContent = message;
  refs.status.classList.toggle("error", isError);
}

async function loadPageInsights() {
  if (!refs.readingTime || !refs.wordCount || !refs.topics) return;

  try {
    const insights = await sendRuntimeMessage("GET_ACTIVE_PAGE_INSIGHTS");
    cachedInsights = insights;
    assistant.clearCache();
    renderInsights(insights);
  } catch (_error) {
    refs.readingTime.textContent = "n/a";
    refs.wordCount.textContent = "n/a";
    refs.topics.innerHTML = "<span class=\"topic-chip\">Unavailable</span>";
  }
}

async function loadContextSuggestions() {
  if (!refs.contextSuggestions || !refs.pageContext) return;

  try {
    const data = await sendRuntimeMessage("GET_CONTEXT_COMMAND_SUGGESTIONS");
    renderContextSuggestions(data);
  } catch (_error) {
    refs.pageContext.textContent = "unavailable";
    refs.contextSuggestions.innerHTML = "<span class=\"text-[11px] text-slate-400\">No suggestions</span>";
  }
}

function bindChatEvents() {
  if (!refs.chatForm || !refs.chatInput || !refs.chatSend) return;

  refs.chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = refs.chatInput.value.trim();
    if (!question) return;
    refs.chatInput.value = "";
    await askAssistant(question);
  });

  refs.quickButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const action = button.getAttribute("data-chat-action");
      const prompt = quickActionPrompt(action);
      if (!prompt) return;
      await askAssistant(prompt);
    });
  });
}

async function askAssistant(question) {
  addChatMessage("user", question);
  setChatBusy(true);

  try {
    if (!cachedInsights) {
      cachedInsights = await sendRuntimeMessage("GET_ACTIVE_PAGE_INSIGHTS");
      renderInsights(cachedInsights);
    }

    const answer = await assistant.ask(question, cachedInsights);
    addChatMessage("assistant", answer);
  } catch (error) {
    addChatMessage("assistant", error.message || "I could not process that question.");
  } finally {
    setChatBusy(false);
  }
}

function addChatMessage(role, text) {
  if (!refs.chatMessages) return;

  const message = document.createElement("div");
  message.className = `chat-message ${role === "user" ? "user" : "assistant"}`;
  message.textContent = text;
  refs.chatMessages.appendChild(message);
  refs.chatMessages.scrollTop = refs.chatMessages.scrollHeight;
}

function setChatBusy(isBusy) {
  if (!refs.chatInput || !refs.chatSend) return;
  refs.chatInput.disabled = isBusy;
  refs.chatSend.disabled = isBusy;
}

function quickActionPrompt(action) {
  if (action === "summarize") return "Summarize this page";
  if (action === "explain") return "Explain this article";
  if (action === "notes") return "Extract key insights";
  return "";
}

function renderInsights(insights) {
  const metrics = Array.isArray(insights?.contextualMetrics) && insights.contextualMetrics.length > 0
    ? insights.contextualMetrics
    : [
        { label: "Reading Time", value: `${Number(insights?.readingTimeMinutes) || 0} min` },
        { label: "Word Count",   value: (Number(insights?.wordCount) || 0).toLocaleString() }
      ];
  const topics = Array.isArray(insights?.topics) ? insights.topics : [];

  if (refs.metricsList) {
    refs.metricsList.innerHTML = "";
    metrics.forEach(({ label, value }) => {
      const row     = document.createElement("div");
      row.className = "flex items-center justify-between text-sm";
      const labelEl = document.createElement("span");
      labelEl.className   = "text-slate-300 shrink-0";
      labelEl.textContent = label;
      const valueEl = document.createElement("strong");
      valueEl.className   = "font-semibold text-white truncate ml-2 text-right";
      valueEl.textContent = value;
      row.appendChild(labelEl);
      row.appendChild(valueEl);
      refs.metricsList.appendChild(row);
    });
  }

  refs.topics.innerHTML = "";
  if (topics.length === 0) {
    refs.topics.innerHTML = "<span class=\"topic-chip\">No clear topics</span>";
    return;
  }
  topics.forEach((topic) => {
    const chip = document.createElement("span");
    chip.className = "topic-chip";
    chip.textContent = topic;
    refs.topics.appendChild(chip);
  });
}

function renderContextSuggestions(data) {
  const pageContext = String(data?.pageContext || "general");
  const suggestions = Array.isArray(data?.suggestions) ? data.suggestions : [];

  refs.pageContext.textContent = pageContext;
  refs.contextSuggestions.innerHTML = "";

  if (suggestions.length === 0) {
    refs.contextSuggestions.innerHTML = "<span class=\"text-[11px] text-slate-400\">No suggestions</span>";
    return;
  }

  const MAX_VISIBLE = 5;
  const visible = suggestions.slice(0, MAX_VISIBLE);
  const hidden = suggestions.slice(MAX_VISIBLE);

  function makeBtn(item) {
    const btn = document.createElement("button");
    btn.className = "jarvis-quick-btn";
    btn.type = "button";
    btn.textContent = item.label || item.commandText || "Command";
    btn.title = item.subtitle || "";
    btn.addEventListener("click", async () => {
      const commandText = item.commandText || item.label || "";
      if (!commandText) return;
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Running...";
      showCommandOutput("Running \u2014 " + commandText, "");
      await executeCommandText(commandText);
      btn.disabled = false;
      btn.textContent = original;
    });
    return btn;
  }

  visible.forEach(item => refs.contextSuggestions.appendChild(makeBtn(item)));

  if (hidden.length > 0) {
    let expanded = false;
    const moreBtn = document.createElement("button");
    moreBtn.className = "jarvis-quick-btn";
    moreBtn.type = "button";
    moreBtn.textContent = `+${hidden.length} more`;
    moreBtn.addEventListener("click", () => {
      if (!expanded) {
        hidden.forEach(item => refs.contextSuggestions.insertBefore(makeBtn(item), moreBtn));
        moreBtn.textContent = "Show less";
        expanded = true;
      } else {
        Array.from(refs.contextSuggestions.querySelectorAll("button")).forEach((b, i) => {
          if (i >= MAX_VISIBLE && b !== moreBtn) b.remove();
        });
        moreBtn.textContent = `+${hidden.length} more`;
        expanded = false;
      }
    });
    refs.contextSuggestions.appendChild(moreBtn);
  }
}

// ── Voice feedback ───────────────────────────────────────────────────────────
// queue=false  → cancel any ongoing speech and speak immediately.
// queue=true   → enqueue after whatever is currently playing finishes.
function jarvisSpeak(text, queue = false) {
  if (!text || typeof text !== "string") return;
  if (!queue) window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.trim());
  u.rate  = 1.1;
  u.pitch = 1.0;
  u.volume = 1.0;
  window.speechSynthesis.speak(u);
}

// Maps each action type to a short spoken phrase describing the result.
const _VOICE_RESPONSE = {
  OPEN_WEBSITE:             (r) => { try { return `Opening ${new URL(r.url).hostname.replace(/^www\./, "")}.`; } catch (_) { return "Opening website."; } },
  SEARCH_QUERY:             (r) => r.query ? `Searching for ${r.query}.` : "Search opened.",
  CLOSE_TAB:                ()  => "Tab closed.",
  CLOSE_OTHER_TABS:         ()  => "Other tabs closed.",
  NEW_TAB:                  ()  => "New tab opened.",
  NEW_WINDOW:               ()  => "New window opened.",
  REOPEN_CLOSED_TAB:        (r) => r.message || "Tab restored.",
  NEXT_TAB:                 (r) => r.message || "Switched to next tab.",
  PREV_TAB:                 (r) => r.message || "Switched to previous tab.",
  GO_TO_TAB_N:              (r) => r.message || "Tab switched.",
  PIN_TAB:                  ()  => "Tab pinned.",
  UNPIN_TAB:                ()  => "Tab unpinned.",
  MUTE_TAB:                 ()  => "Tab muted.",
  UNMUTE_TAB:               ()  => "Tab unmuted.",
  DUPLICATE_TAB:            ()  => "Tab duplicated.",
  SUMMARIZE_PAGE:           (r) => {
    const s = (r.summary || "").replace(/\s+/g, " ").trim();
    const first = s.match(/^[^.!?]+[.!?]/)?.[0]?.trim();
    return first ? `Summary ready. ${first}` : "Page summary ready.";
  },
  EXTRACT_TOPICS:           (r) => r.message ? `Topics: ${r.message}` : "Topics extracted.",
  EXPLAIN_REPOSITORY:       ()  => "Repository explanation ready.",
  SHOW_PROJECT_OVERVIEW:    ()  => "Project overview ready.",
  EXTRACT_NOTES:            ()  => "Notes extracted.",
  EXTRACT_TECH_STACK:       (r) => r.message && r.message.length < 150 ? r.message : "Tech stack extracted.",
  EXTRACT_SOLUTION:         (r) => r.message && r.message.length < 150 ? r.message : "Solution found.",
  EXTRACT_PRODUCT_FEATURES: ()  => "Product features extracted.",
  ANALYZE_OPEN_TABS:        (r) => `Analyzed ${r.sourcesAnalyzed || 0} open tabs.`,
};

// Commands that switch or create a tab will cause Chrome to close the popup
// before the background response returns, so the result speech must be spoken
// BEFORE we execute them, not after.
const _NAV_PATTERNS = [
  { re: /^open\s+(.+)/i,              say: (m) => `Opening ${m[1].trim()}.` },
  { re: /^search\s+(?:for\s+)?(.+)/i, say: (m) => `Searching for ${m[1].trim()}.` },
  { re: /\bnew\s+tab\b/i,             say: () => "Opening a new tab." },
  { re: /\bnew\s+window\b/i,          say: () => "Opening a new window." },
  { re: /\bnext\s+tab\b/i,            say: () => "Switching to the next tab." },
  { re: /\bprev(ious)?\s+tab\b/i,     say: () => "Switching to the previous tab." },
  { re: /\bclose\s+(other\s+)?tab/i,  say: (m) => m[1] ? "Closing other tabs." : "Closing this tab." },
  { re: /\bduplicate\s+tab\b/i,       say: () => "Duplicating the tab." },
  { re: /\breopen\b/i,                say: () => "Restoring the last closed tab." },
  { re: /\b(switch|go)\s+to\s+tab\b/i, say: () => "Switching tab." },
];

async function executeCommandText(commandText) {
  const text = commandText.trim();

  // Check if this command will close the popup (tab navigation / creation).
  let navPhrase = null;
  for (const { re, say } of _NAV_PATTERNS) {
    const m = text.match(re);
    if (m) { navPhrase = say(m); break; }
  }

  if (navPhrase) {
    // Route speech through the background service worker via chrome.tts so it
    // survives the popup being destroyed when Chrome focuses the new tab.
    sendRuntimeMessage("JARVIS_SPEAK", { text: navPhrase }).catch(() => {});
    // Small delay so the TTS engine registers before the popup closes.
    await new Promise(r => setTimeout(r, 150));
  } else {
    // Non-navigation command — popup stays open, speechSynthesis works fine.
    jarvisSpeak(text);
  }

  try {
    const response = await sendRuntimeMessage("EXECUTE_COMMAND_TEXT", { commandText });
    // Only handle the response when the popup is still open (non-nav commands).
    if (!navPhrase) handleCommandResponse(response);
  } catch (error) {
    const msg = error.message || "Sorry, I couldn't complete that command.";
    jarvisSpeak(msg);
    showCommandOutput("Error", msg);
    setStatus(msg, true);
  }
}

function showCommandOutput(label, text) {
  if (!refs.commandOutput) return;
  refs.commandOutputLabel.textContent = label;
  refs.commandOutputText.textContent = text;
  refs.commandOutput.classList.remove("hidden");
  refs.commandOutput.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function handleCommandResponse(response) {
  // Determine the voice phrase for this action (queued after the command announcement).
  const voiceFn = _VOICE_RESPONSE[response?.action];
  const voiceText = voiceFn
    ? voiceFn(response)
    : (typeof response?.message === "string" && response.message.trim().length < 200
        ? response.message.trim()
        : "Done.");

  if (response?.action === "SUMMARIZE_PAGE") {
    showCommandOutput("Summary", response.summary || "No summary available.");
    setStatus("Summary ready.");
    jarvisSpeak(voiceText, true);
    return;
  }

  if (response?.action === "SEARCH_QUERY") {
    setStatus(`Searched: ${response.query}`);
    jarvisSpeak(voiceText, true);
    return;
  }

  if (response?.action === "ANALYZE_OPEN_TABS") {
    renderResearchSummary(response);
    setStatus(`Analyzed ${response.sourcesAnalyzed || 0} tabs.`);
    jarvisSpeak(voiceText, true);
    return;
  }

  if (response?.action === "EXTRACT_TOPICS") {
    showCommandOutput("Topics", response.message || "No topics found.");
    setStatus("Topics extracted.");
    jarvisSpeak(voiceText, true);
    return;
  }

  if (typeof response?.message === "string" && response.message.trim()) {
    showCommandOutput(response.action || "Result", response.message);
    setStatus("Result ready.");
    jarvisSpeak(voiceText, true);
    return;
  }

  setStatus("Command executed.");
  jarvisSpeak(voiceText, true);
}

async function runMultiTabResearch() {
  if (!refs.analyzeTabsButton || !refs.researchOutput) return;

  refs.analyzeTabsButton.disabled = true;
  refs.researchOutput.innerHTML = `<span class="text-slate-400">Analyzing open tabs...</span>`;

  try {
    const result = await sendRuntimeMessage("ANALYZE_OPEN_TABS");
    renderResearchSummary(result);
    setStatus(`Research complete: ${result.sourcesAnalyzed || 0} tabs analyzed.`);
  } catch (error) {
    refs.researchOutput.innerHTML = `<span class="text-red-400">${error.message || "Unable to analyze tabs."}</span>`;
    setStatus("Research failed.", true);
  } finally {
    refs.analyzeTabsButton.disabled = false;
  }
}

function renderResearchSummary(result) {
  if (!refs.researchOutput) return;

  const perSourceDocs = Array.isArray(result?.perSourceDocs) ? result.perSourceDocs : [];
  const topics = Array.isArray(result?.topics) ? result.topics : [];
  const count = result?.sourcesAnalyzed || 0;

  if (count === 0) {
    refs.researchOutput.innerHTML = `<span class="text-slate-400">No readable tab content found.</span>`;
    return;
  }

  const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // --- Overall topics row ---
  const overallChips = topics.length > 0
    ? topics.map((t) => `<span class="topic-chip">${escape(t)}</span>`).join("")
    : `<span class="text-slate-500">None detected</span>`;

  const overallSection = `
    <div class="jarvis-card-soft rounded-lg p-2.5">
      <p class="text-[10px] uppercase tracking-wide text-slate-500 mb-1.5">Overall Topics &mdash; ${count} tab${count !== 1 ? "s" : ""}</p>
      <div class="flex flex-wrap gap-1.5">${overallChips}</div>
    </div>`;

  // --- Individual article cards ---
  const articleCards = perSourceDocs.map((doc, i) => {
    const title = escape(doc.title || `Tab ${i + 1}`);
    const domain = doc.domain ? `<span class="text-slate-500">${escape(doc.domain)}</span>` : "";
    const chips = doc.topics && doc.topics.length > 0
      ? doc.topics.map((t) => `<span class="topic-chip">${escape(t)}</span>`).join("")
      : `<span class="text-slate-500 text-[10px]">No clear topics</span>`;
    const excerpt = doc.excerpt
      ? `<p class="text-slate-400 mt-1.5 leading-relaxed" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${escape(doc.excerpt)}</p>`
      : "";
    const link = doc.url
      ? `<a href="${escape(doc.url)}" target="_blank" rel="noopener noreferrer" class="text-indigo-400 hover:text-indigo-300 text-[10px] mt-1 block truncate" title="${escape(doc.url)}">${escape(doc.url.slice(0, 60))}${doc.url.length > 60 ? "…" : ""}</a>`
      : "";

    return `
      <div class="jarvis-card-soft rounded-lg p-2.5 space-y-1">
        <div class="flex items-start justify-between gap-2">
          <p class="font-medium text-white leading-snug" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden" title="${title}">${title}</p>
          ${domain}
        </div>
        <div class="flex flex-wrap gap-1">${chips}</div>
        ${excerpt}
        ${link}
      </div>`;
  }).join("");

  refs.researchOutput.innerHTML = overallSection + articleCards;
}

function sendRuntimeMessage(type, payload = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, payload }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }

      if (!response?.ok) {
        reject(new Error(response?.error || "Unknown runtime message error"));
        return;
      }

      resolve(response.data);
    });
  });
}
