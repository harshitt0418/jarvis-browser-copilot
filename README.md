# Jarvis Browser Copilot

A powerful Chrome Extension (Manifest V3) that lets you control your browser, analyze web pages, chat with AI, and run research workflows — all completely free, with no paid APIs required.

> Add your free Groq and Gemini keys in code before packaging if you want AI features enabled by default.

![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)
![Voice Commands](https://img.shields.io/badge/Voice%20Commands-Web%20Speech-111827?style=for-the-badge)
![AI](https://img.shields.io/badge/AI-Groq%20%2B%20Gemini-0F172A?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Active%20Project-16A34A?style=for-the-badge)

---

## Preview

![Jarvis popup preview](./assets/jarvis-popup-preview.svg)

![Highlight and Ask preview](./assets/jarvis-highlight-ask-preview.svg)

---

## Why This Project

- Control the browser with natural voice and typed commands
- Ask AI about the current page or a highlighted passage
- Run fast page insights without heavy local models
- Research all open tabs from one compact workflow

## ✨ Features

### 🎙️ Voice Commands
- Hands-free browser control via Web Speech API
- Auto-starts listening when the popup opens
- Supports commands like: `open youtube`, `search ai tools`, `play`, `pause`, `scroll down`, `close tab`, `summarize page`, and 200+ more
- Speaks responses back using Chrome TTS

### 🤖 AI Assistant (Groq + Gemini — Free)
- In-popup chat panel: ask anything about the current page
- Quick actions: **Summarize Page**, **Explain Page**, **Extract Notes**
- Powered by **Groq Llama 3.3 70B** (primary, 14,400 req/day free)
- Falls back to **Gemini 2.0 Flash** (Google, free)
- Concise answers — 2-3 sentences

### 🔍 Highlight & Ask
- Select any text on a webpage → floating **"Ask Jarvis ✦"** button appears
- Click it → type a question (or press Enter for "Explain this")
- Jarvis answers using **only your selected text** as context — accurate, focused answers
- Dismiss with × button, Escape key, or clicking outside

### 🧠 Page Insights
- Reading time and word count
- Keyword-based topic detection
- Page type detection (video, article, e-commerce, GitHub, etc.)
- Context-aware command suggestions based on what you're viewing

### 📋 Command Palette (`Ctrl + Shift + J`)
- Smart autocomplete with keyboard navigation
- Site-aware suggestions

### 🗂️ Multi-Tab Research Mode
- Analyze all open tabs at once
- Aggregates text from every tab
- Generates a combined research summary with topics, key insights, and sources

### 🌐 Browser Automation
- Open any website by name
- Tab management: open, close, duplicate, pin, switch, restore closed
- Navigation: back, forward, refresh, zoom in/out
- Scroll, find on page, toggle fullscreen, copy URL/title
- Media controls: play, pause, mute, unmute, next track

---

## 🚀 Installation (Developer Mode)

1. Open `chrome://extensions` in Chrome
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `Jarvis Browser copilot` folder
5. Pin the extension to your toolbar
6. Open any webpage and click the Jarvis icon (or press `Alt + J`)

## Quick Start For AI

1. Open [background.js](./background.js)
2. Paste your free Groq key into `JARVIS_DEFAULT_GROQ_KEY`
3. Paste your free Gemini key into `JARVIS_DEFAULT_GEMINI_KEY`
4. Reload the extension in `chrome://extensions`

---

## 💬 Usage Examples

| Say or type | What happens |
|---|---|
| `open youtube` | Opens YouTube |
| `search machine learning` | Google search |
| `summarize page` | AI summary of current page |
| `play` / `pause` | Toggle video/audio on the page |
| `scroll down` | Scrolls page down |
| `close tab` | Closes current tab |
| `analyze open tabs` | Multi-tab research mode |
| `explain repository` | GitHub repo overview |
| Select text → Ask Jarvis ✦ | Highlight & Ask AI about selection |

---

## 🏗️ Architecture

| File | Responsibility |
|---|---|
| `manifest.json` | MV3 config, permissions, content scripts |
| `background.js` | Central message router, browser automation, AI orchestration |
| `content.js` | Page extraction, insights, media controls, Highlight & Ask UI |
| `api-service.js` | Groq + Gemini API wrappers |
| `assistant-chat.js` | In-popup AI chat logic |
| `popup.html` + `popup.js` | Extension popup UI |
| `commands.js` | Command registry and autocomplete |
| `commandPalette.js` | Command palette overlay lifecycle |
| `page-insights.js` | Text extraction and insight helpers |
| `research.js` | Multi-tab aggregation engine |
| `voice.js` | Web Speech API controller |
| `ui.js` | Suggestion list renderer |
| `ui-theme.css` | Shared visual system (dark glassmorphism) |

---

## 🔑 AI Keys

AI features use free-tier providers. Add your own keys in [background.js](./background.js) before packaging, or set them from your own build flow:

- **Groq** (primary): Free at [console.groq.com](https://console.groq.com) — 14,400 req/day
- **Gemini** (fallback): Free at [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

---

## ⚡ Performance

- All page analysis runs locally — no heavy NLP libraries
- Single-pass content extraction per page
- AI calls only when explicitly triggered
- Minimal DOM footprint for injected UI elements

---

## Roadmap

- Better per-site media controls for iframe-heavy players
- Optional export for research summaries
- More site-specific context suggestions
- Lightweight onboarding screen for API key setup

---

## 📄 License

MIT
