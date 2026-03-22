/*
  UI rendering helpers for command palette suggestions.
*/

(function exposeJarvisUi(globalScope) {
  function renderSuggestionList(container, suggestions, selectedIndex) {
    if (!container) return;

    container.innerHTML = "";

    if (!Array.isArray(suggestions) || suggestions.length === 0) {
      const row = document.createElement("li");
      row.className = "jarvis-item";
      row.innerHTML = `
        <div>
          <div class="jarvis-title">No matching commands</div>
          <div class="jarvis-subtitle">Try: open github, search ai tools, analyze open tabs</div>
        </div>
      `;
      container.appendChild(row);
      return;
    }

    suggestions.forEach((suggestion, index) => {
      const row = document.createElement("li");
      row.className = `jarvis-item${index === selectedIndex ? " jarvis-selected" : ""}`;
      row.setAttribute("role", "option");
      row.setAttribute("data-command", suggestion.commandText || "");
      row.setAttribute("data-index", String(index));
      row.innerHTML = `
        <div>
          <div class="jarvis-title">${escapeHtml(suggestion.label || suggestion.commandText || "")}</div>
          <div class="jarvis-subtitle">${escapeHtml(suggestion.subtitle || "Run command")}</div>
        </div>
      `;
      container.appendChild(row);
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  globalScope.JarvisUI = {
    renderSuggestionList
  };
})(typeof self !== "undefined" ? self : window);
