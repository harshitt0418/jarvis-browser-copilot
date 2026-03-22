/*
  Smart command palette controller.
  Handles input, autocomplete updates, keyboard navigation, and command execution.
*/

(function exposeJarvisCommandPalette(globalScope) {
  const IDS = {
    style: "jarvis-copilot-style",
    overlay: "jarvis-copilot-overlay"
  };

  function create(options = {}) {
    const getContext = options.getContext || (() => "general");
    const runCommand = options.runCommand || (async () => ({ close: true }));

    let refs = null;
    let state = {
      inputValue: "",
      selectedIndex: 0,
      suggestions: []
    };

    function open() {
      ensureUi();
      refs.overlay.classList.add("jarvis-open");
      refs.input.value = "";
      state.inputValue = "";
      refreshSuggestions();
      setStatus("Type a command");
      refs.input.focus();
    }

    function close() {
      if (!refs) return;
      refs.overlay.classList.remove("jarvis-open");
    }

    function refreshSuggestions() {
      state.suggestions = globalScope.JarvisCommands.getAutocompleteSuggestions(state.inputValue, getContext());
      if (state.selectedIndex >= state.suggestions.length) {
        state.selectedIndex = Math.max(0, state.suggestions.length - 1);
      }
      globalScope.JarvisUI.renderSuggestionList(refs.suggestionList, state.suggestions, state.selectedIndex);
    }

    function ensureUi() {
      ensureStyle();
      if (refs && refs.overlay?.isConnected) return;

      const overlay = document.createElement("div");
      overlay.id = IDS.overlay;
      overlay.className = "jarvis-overlay";
      overlay.innerHTML = `
        <div class="jarvis-panel" role="dialog" aria-label="Jarvis Command Palette" aria-modal="true">
          <div class="jarvis-input-wrap">
            <input class="jarvis-input" type="text" placeholder="Type a command..." autocomplete="off" />
          </div>
          <ul class="jarvis-suggestions" role="listbox"></ul>
          <div class="jarvis-status" aria-live="polite"></div>
        </div>
      `;

      document.documentElement.appendChild(overlay);

      refs = {
        overlay,
        input: overlay.querySelector(".jarvis-input"),
        suggestionList: overlay.querySelector(".jarvis-suggestions"),
        status: overlay.querySelector(".jarvis-status")
      };

      overlay.addEventListener("mousedown", (event) => {
        if (event.target === overlay) close();
      });

      refs.input.addEventListener("input", (event) => {
        // Autocomplete updates on every keystroke.
        state.inputValue = event.target.value;
        state.selectedIndex = 0;
        refreshSuggestions();
      });

      refs.input.addEventListener("keydown", onInputKeyDown);

      refs.suggestionList.addEventListener("mousemove", (event) => {
        const item = event.target.closest(".jarvis-item[data-index]");
        if (!item) return;
        const index = Number(item.getAttribute("data-index"));
        if (!Number.isNaN(index) && index !== state.selectedIndex) {
          state.selectedIndex = index;
          globalScope.JarvisUI.renderSuggestionList(refs.suggestionList, state.suggestions, state.selectedIndex);
        }
      });

      refs.suggestionList.addEventListener("mousedown", (event) => {
        const item = event.target.closest(".jarvis-item");
        if (!item) return;

        event.preventDefault();
        const commandText = item.getAttribute("data-command") || "";
        void executeCommand(commandText);
      });
    }

    async function executeCommand(commandText) {
      if (!commandText || typeof commandText !== "string") {
        setStatus("Command not recognized");
        return;
      }

      const normalized = commandText.trim().toLowerCase();
      if (normalized === "search" || normalized === "search <query>") {
        setStatus("Type: search your topic");
        return;
      }

      setStatus(`Running: ${normalized}`);

      try {
        const result = await runCommand(commandText.trim());

        if (typeof result?.status === "string" && result.status.trim()) {
          setStatus(result.status);
        }

        if (result?.close) {
          close();
        }
      } catch (error) {
        setStatus(error.message || "Failed to execute command");
      }
    }

    function onInputKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (!state.suggestions.length) return;
        state.selectedIndex = (state.selectedIndex + 1) % state.suggestions.length;
        globalScope.JarvisUI.renderSuggestionList(refs.suggestionList, state.suggestions, state.selectedIndex);
        return;
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        if (!state.suggestions.length) return;
        state.selectedIndex = (state.selectedIndex - 1 + state.suggestions.length) % state.suggestions.length;
        globalScope.JarvisUI.renderSuggestionList(refs.suggestionList, state.suggestions, state.selectedIndex);
        return;
      }

      if (event.key === "Enter") {
        event.preventDefault();
        const selected = state.suggestions[state.selectedIndex];
        const commandText = selected?.commandText || state.inputValue;
        void executeCommand(commandText);
      }
    }

    function setStatus(text) {
      if (!refs) return;
      refs.status.textContent = text;
    }

    return {
      open,
      close
    };
  }

  function ensureStyle() {
    if (document.getElementById(IDS.style)) return;

    const style = document.createElement("style");
    style.id = IDS.style;
    style.textContent = `
      .jarvis-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        display: grid;
        place-items: center;
        background: rgba(15, 23, 42, 0.32);
        backdrop-filter: blur(3px);
        opacity: 0;
        pointer-events: none;
        transition: opacity 160ms ease;
      }

      .jarvis-overlay.jarvis-open {
        opacity: 1;
        pointer-events: auto;
      }

      .jarvis-panel {
        width: min(700px, calc(100vw - 2rem));
        border-radius: 16px;
        background: #101a2f;
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 30px 60px rgba(0, 0, 0, 0.45);
        transform: translateY(12px) scale(0.985);
        opacity: 0;
        transition: transform 180ms ease, opacity 180ms ease;
        overflow: hidden;
      }

      .jarvis-overlay.jarvis-open .jarvis-panel {
        transform: translateY(0) scale(1);
        opacity: 1;
      }

      .jarvis-input-wrap {
        padding: 14px;
        border-bottom: 1px solid rgba(148, 163, 184, 0.22);
      }

      .jarvis-input {
        width: 100%;
        border: none;
        outline: none;
        background: transparent;
        font: 500 16px/1.4 Inter, system-ui, -apple-system, sans-serif;
        color: #f8fafc;
      }

      .jarvis-input::placeholder {
        color: #94a3b8;
      }

      .jarvis-suggestions {
        margin: 0;
        padding: 8px;
        list-style: none;
        max-height: min(360px, 48vh);
        overflow-y: auto;
      }

      .jarvis-item {
        border-radius: 10px;
        padding: 10px 12px;
        cursor: pointer;
        color: #e2e8f0;
        transition: transform 120ms ease, background 120ms ease;
      }

      .jarvis-item + .jarvis-item {
        margin-top: 4px;
      }

      .jarvis-item:hover {
        transform: scale(1.01);
        background: rgba(99, 102, 241, 0.14);
      }

      .jarvis-item.jarvis-selected {
        background: rgba(99, 102, 241, 0.2);
        outline: 1px solid rgba(99, 102, 241, 0.45);
      }

      .jarvis-title {
        font: 600 14px/1.35 Inter, system-ui, -apple-system, sans-serif;
      }

      .jarvis-subtitle {
        margin-top: 2px;
        font: 400 12px/1.3 Inter, system-ui, -apple-system, sans-serif;
        color: #94a3b8;
      }

      .jarvis-status {
        border-top: 1px solid rgba(148, 163, 184, 0.22);
        padding: 10px 14px;
        font: 400 12px/1.3 Inter, system-ui, -apple-system, sans-serif;
        color: #cbd5e1;
        min-height: 16px;
        background: rgba(15, 23, 42, 0.6);
        white-space: pre-wrap;
      }
    `;

    document.documentElement.appendChild(style);
  }

  globalScope.JarvisCommandPalette = {
    create
  };
})(typeof self !== "undefined" ? self : window);
