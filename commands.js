/*
  Command registry + autocomplete helpers.
  This file only defines command data and matching logic.
*/

(function exposeJarvisCommands(globalScope) {
  const BASE_COMMANDS = [
    // --- Core actions ---
    { commandText: "search", subtitle: "Search the web" },
    { commandText: "close tab", subtitle: "Close current tab" },
    { commandText: "close other tabs", subtitle: "Close all tabs except current" },
    { commandText: "summarize page", subtitle: "Summarize this page" },
    { commandText: "analyze open tabs", subtitle: "Generate combined multi-tab summary" },

    // --- Tab Management ---
    { commandText: "new tab", subtitle: "Open a new tab" },
    { commandText: "new window", subtitle: "Open a new browser window" },
    { commandText: "reopen tab", subtitle: "Restore the last closed tab" },
    { commandText: "next tab", subtitle: "Switch to the next tab" },
    { commandText: "previous tab", subtitle: "Switch to the previous tab" },
    { commandText: "go to tab 1", subtitle: "Switch to tab 1" },
    { commandText: "go to tab 2", subtitle: "Switch to tab 2" },
    { commandText: "go to tab 3", subtitle: "Switch to tab 3" },
    { commandText: "go to tab 4", subtitle: "Switch to tab 4" },
    { commandText: "go to tab 5", subtitle: "Switch to tab 5" },
    { commandText: "mute tab", subtitle: "Mute the current tab" },
    { commandText: "unmute tab", subtitle: "Unmute the current tab" },
    { commandText: "pin tab", subtitle: "Pin the current tab" },
    { commandText: "duplicate tab", subtitle: "Duplicate the current tab" },

    // --- Page Navigation ---
    { commandText: "go back", subtitle: "Navigate to the previous page" },
    { commandText: "go forward", subtitle: "Navigate to the next page" },
    { commandText: "refresh", subtitle: "Reload the page" },
    { commandText: "hard reload", subtitle: "Reload page and clear cache" },
    { commandText: "stop loading", subtitle: "Stop the page from loading" },

    // --- Scrolling ---
    { commandText: "scroll down", subtitle: "Scroll the page down" },
    { commandText: "scroll up", subtitle: "Scroll the page up" },
    { commandText: "scroll to top", subtitle: "Jump to the top of the page" },
    { commandText: "scroll to bottom", subtitle: "Jump to the bottom of the page" },
    { commandText: "page down", subtitle: "Scroll down one screen" },
    { commandText: "page up", subtitle: "Scroll up one screen" },

    // --- Zoom ---
    { commandText: "zoom in", subtitle: "Increase page zoom" },
    { commandText: "zoom out", subtitle: "Decrease page zoom" },
    { commandText: "reset zoom", subtitle: "Reset zoom to 100%" },

    // --- Bookmarks ---
    { commandText: "bookmark this page", subtitle: "Save this page as a bookmark" },
    { commandText: "open bookmarks", subtitle: "Open Chrome bookmarks manager" },

    // --- History / Downloads / Settings ---
    { commandText: "open history", subtitle: "Open browser history" },
    { commandText: "open downloads", subtitle: "Open Chrome downloads page" },
    { commandText: "open settings", subtitle: "Open Chrome settings" },
    { commandText: "open extensions", subtitle: "Open Chrome extensions page" },

    // --- Copy ---
    { commandText: "copy url", subtitle: "Copy the current page URL to clipboard" },
    { commandText: "copy title", subtitle: "Copy the current page title to clipboard" },

    // --- Fullscreen ---
    { commandText: "fullscreen", subtitle: "Toggle fullscreen mode" },

    // --- Media Controls ---
    { commandText: "play", subtitle: "Play the media on this page" },
    { commandText: "pause", subtitle: "Pause the media on this page" },
    { commandText: "mute video", subtitle: "Mute media audio" },
    { commandText: "unmute video", subtitle: "Unmute media audio" },
    { commandText: "next video", subtitle: "Skip to the next track/video" },

    // --- Find on Page ---
    { commandText: "find on page", subtitle: "Search for text on this page" },

    // --- Search Engines ---
    { commandText: "open google", subtitle: "Open Google" },
    { commandText: "open bing", subtitle: "Open Bing" },
    { commandText: "open yahoo", subtitle: "Open Yahoo" },
    { commandText: "open duckduckgo", subtitle: "Open DuckDuckGo" },
    { commandText: "open yandex", subtitle: "Open Yandex" },

    // --- Social Media ---
    { commandText: "open facebook", subtitle: "Open Facebook" },
    { commandText: "open instagram", subtitle: "Open Instagram" },
    { commandText: "open twitter", subtitle: "Open X / Twitter" },
    { commandText: "open x", subtitle: "Open X (formerly Twitter)" },
    { commandText: "open linkedin", subtitle: "Open LinkedIn" },
    { commandText: "open reddit", subtitle: "Open Reddit" },
    { commandText: "open pinterest", subtitle: "Open Pinterest" },
    { commandText: "open snapchat", subtitle: "Open Snapchat" },
    { commandText: "open threads", subtitle: "Open Threads" },
    { commandText: "open koo", subtitle: "Open Koo" },

    // --- Video & Entertainment ---
    { commandText: "open youtube", subtitle: "Open YouTube" },
    { commandText: "open netflix", subtitle: "Open Netflix" },
    { commandText: "open disney plus", subtitle: "Open Disney+" },
    { commandText: "open hotstar", subtitle: "Open JioCinema / Hotstar" },
    { commandText: "open sonyliv", subtitle: "Open SonyLIV" },
    { commandText: "open zee5", subtitle: "Open ZEE5" },
    { commandText: "open mx player", subtitle: "Open MX Player" },
    { commandText: "open jio cinema", subtitle: "Open JioCinema" },
    { commandText: "open voot", subtitle: "Open Voot" },
    { commandText: "open imdb", subtitle: "Open IMDb" },

    // --- Messaging & Communication ---
    { commandText: "open whatsapp", subtitle: "Open WhatsApp Web" },
    { commandText: "open telegram", subtitle: "Open Telegram Web" },
    { commandText: "open discord", subtitle: "Open Discord" },
    { commandText: "open zoom", subtitle: "Open Zoom" },
    { commandText: "open google meet", subtitle: "Open Google Meet" },
    { commandText: "open skype", subtitle: "Open Skype" },

    // --- E-Commerce ---
    { commandText: "open amazon", subtitle: "Open Amazon India" },
    { commandText: "open flipkart", subtitle: "Open Flipkart" },
    { commandText: "open meesho", subtitle: "Open Meesho" },
    { commandText: "open myntra", subtitle: "Open Myntra" },
    { commandText: "open ajio", subtitle: "Open AJIO" },
    { commandText: "open snapdeal", subtitle: "Open Snapdeal" },
    { commandText: "open tata cliq", subtitle: "Open Tata CLiQ" },
    { commandText: "open pepperfry", subtitle: "Open Pepperfry" },
    { commandText: "open nykaa", subtitle: "Open Nykaa" },
    { commandText: "open olx", subtitle: "Open OLX India" },

    // --- Payments & Finance ---
    { commandText: "open paytm", subtitle: "Open Paytm" },
    { commandText: "open phonepe", subtitle: "Open PhonePe" },
    { commandText: "open gpay", subtitle: "Open Google Pay" },
    { commandText: "open groww", subtitle: "Open Groww" },
    { commandText: "open zerodha", subtitle: "Open Zerodha" },
    { commandText: "open upstox", subtitle: "Open Upstox" },
    { commandText: "open coinbase", subtitle: "Open Coinbase" },
    { commandText: "open moneycontrol", subtitle: "Open Moneycontrol" },

    // --- Education & Learning ---
    { commandText: "open byjus", subtitle: "Open BYJU'S" },
    { commandText: "open unacademy", subtitle: "Open Unacademy" },
    { commandText: "open coursera", subtitle: "Open Coursera" },
    { commandText: "open udemy", subtitle: "Open Udemy" },
    { commandText: "open khan academy", subtitle: "Open Khan Academy" },
    { commandText: "open geeksforgeeks", subtitle: "Open GeeksforGeeks" },
    { commandText: "open w3schools", subtitle: "Open W3Schools" },
    { commandText: "open tutorialspoint", subtitle: "Open Tutorialspoint" },
    { commandText: "open nptel", subtitle: "Open NPTEL" },
    { commandText: "open swayam", subtitle: "Open SWAYAM" },

    // --- Developer & Tech Tools ---
    { commandText: "open github", subtitle: "Open GitHub" },
    { commandText: "open stackoverflow", subtitle: "Open Stack Overflow" },
    { commandText: "open npm", subtitle: "Open npmjs.com" },
    { commandText: "open codepen", subtitle: "Open CodePen" },
    { commandText: "open replit", subtitle: "Open Replit" },
    { commandText: "open vercel", subtitle: "Open Vercel" },
    { commandText: "open netlify", subtitle: "Open Netlify" },

    // --- AI Tools ---
    { commandText: "open chatgpt", subtitle: "Open ChatGPT" },
    { commandText: "open gemini", subtitle: "Open Google Gemini" },
    { commandText: "open claude", subtitle: "Open Claude AI" },
    { commandText: "open hugging face", subtitle: "Open Hugging Face" },
    { commandText: "open midjourney", subtitle: "Open Midjourney" },
    { commandText: "open canva", subtitle: "Open Canva" },

    // --- News ---
    { commandText: "open times of india", subtitle: "Open Times of India" },
    { commandText: "open ndtv", subtitle: "Open NDTV" },
    { commandText: "open indian express", subtitle: "Open Indian Express" },
    { commandText: "open hindustan times", subtitle: "Open Hindustan Times" },
    { commandText: "open the hindu", subtitle: "Open The Hindu" },
    { commandText: "open livemint", subtitle: "Open Livemint" },
    { commandText: "open news18", subtitle: "Open News18" },
    { commandText: "open aaj tak", subtitle: "Open Aaj Tak" },

    // --- Sports ---
    { commandText: "open cricbuzz", subtitle: "Open Cricbuzz" },
    { commandText: "open espncricinfo", subtitle: "Open ESPNcricinfo" },
    { commandText: "open sportstar", subtitle: "Open Sportstar" },

    // --- Travel & Booking ---
    { commandText: "open irctc", subtitle: "Open IRCTC" },
    { commandText: "open makemytrip", subtitle: "Open MakeMyTrip" },
    { commandText: "open goibibo", subtitle: "Open Goibibo" },
    { commandText: "open yatra", subtitle: "Open Yatra" },
    { commandText: "open booking", subtitle: "Open Booking.com" },
    { commandText: "open airbnb", subtitle: "Open Airbnb" },

    // --- Productivity ---
    { commandText: "open google drive", subtitle: "Open Google Drive" },
    { commandText: "open google docs", subtitle: "Open Google Docs" },
    { commandText: "open google sheets", subtitle: "Open Google Sheets" },
    { commandText: "open gmail", subtitle: "Open Gmail" },
    { commandText: "open office", subtitle: "Open Microsoft Office" },
    { commandText: "open notion", subtitle: "Open Notion" },
    { commandText: "open figma", subtitle: "Open Figma" },

    // --- Utility ---
    { commandText: "open speedtest", subtitle: "Open Speedtest" },
    { commandText: "open archive", subtitle: "Open Internet Archive" },
    { commandText: "open weather", subtitle: "Open Weather.com" },
    { commandText: "open google maps", subtitle: "Open Google Maps" },
    { commandText: "open google translate", subtitle: "Open Google Translate" },
    { commandText: "open remove bg", subtitle: "Open Remove.bg" },

    // --- Wikipedia ---
      { commandText: "open wikipedia", subtitle: "Open Wikipedia" } 
  ];

  const CONTEXT_COMMANDS = {
    youtube: [
      { commandText: "summarize video", subtitle: "Summarize the current video page" },
      { commandText: "extract topics", subtitle: "Extract key topics from this video" },
      { commandText: "what is this video about", subtitle: "Get a quick description of the video" }
    ],
    github: [
      { commandText: "explain repository", subtitle: "Explain what this repository does" },
      { commandText: "get tech stack", subtitle: "Show languages, topics & description" },
      { commandText: "show project overview", subtitle: "Reading time, words & topic overview" }
    ],
    stackoverflow: [
      { commandText: "extract solution", subtitle: "Pull out the accepted (or top) answer" },
      { commandText: "summarize page", subtitle: "Summarize the question and answers" },
      { commandText: "extract topics", subtitle: "What technologies does this Q&A cover?" }
    ],
    twitter: [
      { commandText: "summarize page", subtitle: "Summarize what's on screen" },
      { commandText: "extract topics", subtitle: "Detect trending topics on this page" }
    ],
    reddit: [
      { commandText: "summarize page", subtitle: "Summarize this thread or feed" },
      { commandText: "extract notes", subtitle: "Extract key points from the discussion" },
      { commandText: "extract topics", subtitle: "What topics are being discussed?" }
    ],
    linkedin: [
      { commandText: "summarize page", subtitle: "Summarize this profile or post" },
      { commandText: "extract notes", subtitle: "Extract skills and key highlights" }
    ],
    googledocs: [
      { commandText: "summarize page", subtitle: "Summarize this document" },
      { commandText: "extract notes", subtitle: "Extract action items and key points" },
      { commandText: "extract topics", subtitle: "Identify the main topics covered" }
    ],
    gmail: [
      { commandText: "summarize page", subtitle: "Summarize visible email content" },
      { commandText: "extract notes", subtitle: "Extract action items from this email" }
    ],
    notion: [
      { commandText: "summarize page", subtitle: "Summarize this Notion page" },
      { commandText: "extract notes", subtitle: "Extract key points and action items" },
      { commandText: "extract topics", subtitle: "Detect the main topics" }
    ],
    wikipedia: [
      { commandText: "summarize article", subtitle: "Summarize this Wikipedia article" },
      { commandText: "extract topics", subtitle: "Extract the key facts and topics" },
      { commandText: "extract notes", subtitle: "Create concise study notes" }
    ],
    amazon: [
      { commandText: "extract features", subtitle: "Get key product features" },
      { commandText: "summarize page", subtitle: "Summarize this product page" }
    ],
    search: [
      { commandText: "extract topics", subtitle: "What topics appear in these results?" },
      { commandText: "summarize page", subtitle: "Summarize the search results" }
    ],
    blog: [
      { commandText: "summarize article", subtitle: "Summarize the current article" },
      { commandText: "extract notes", subtitle: "Create concise notes from this post" },
      { commandText: "extract topics", subtitle: "Identify key topics in this article" }
    ]
  };

  const DEFAULT_CONTEXT_COMMANDS = [
    { commandText: "summarize page", subtitle: "Summarize this page content" },
    { commandText: "extract topics", subtitle: "Detect key topics from page text" }
  ];

  function getContextSuggestions(context = "general") {
    const key = String(context || "general").toLowerCase();
    const source = CONTEXT_COMMANDS[key] || DEFAULT_CONTEXT_COMMANDS;

    return source.map((item) => ({
      commandText: item.commandText,
      label: item.commandText,
      subtitle: item.subtitle || "Run command"
    }));
  }

  function getCommandRegistry(context = "general") {
    const contextual = getContextSuggestions(context);
    const merged = [...contextual, ...BASE_COMMANDS];

    return dedupeByCommand(merged).map((item) => ({
      commandText: item.commandText,
      label: item.commandText,
      subtitle: item.subtitle || "Run command"
    }));
  }

  function getAutocompleteSuggestions(rawInput, context = "general") {
    const input = (rawInput || "").trim().toLowerCase();
    const registry = getCommandRegistry(context);

    // Step 1: Generate dynamic search suggestions for inputs like "search ai".
    const dynamic = buildDynamicSuggestions(rawInput);
    const allSuggestions = dedupeByCommand([...dynamic, ...registry]);

    // Step 2: Empty input returns the default prioritized command list.
    if (!input) {
      return allSuggestions;
    }

    // Step 3: Score each command so prefix matches rank higher than contains matches.
    const ranked = allSuggestions
      .map((item) => ({ item, score: matchScore(item.commandText.toLowerCase(), input) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);

    return ranked;
  }

  function buildDynamicSuggestions(rawInput) {
    const input = (rawInput || "").trim();
    const lower = input.toLowerCase();

    if (!lower.startsWith("search ")) return [];

    const query = input.slice(7).trim();
    if (!query) {
      return [{ commandText: "search <query>", label: "search <query>", subtitle: "Search for a query" }];
    }

    return [
      {
        commandText: `search ${query}`,
        label: `search ${query}`,
        subtitle: "Search this exact query"
      },
      {
        commandText: `search ${query} tools`,
        label: `search ${query} tools`,
        subtitle: "Search for tools"
      },
      {
        commandText: `search ${query} news`,
        label: `search ${query} news`,
        subtitle: "Search recent news"
      }
    ];
  }

  function matchScore(command, input) {
    if (command === input) return 300;
    if (command.startsWith(input)) return 220;
    if (command.includes(input)) return 120;

    const tokens = input.split(/\s+/).filter(Boolean);
    const matchesAllTokens = tokens.length > 0 && tokens.every((token) => command.includes(token));
    if (matchesAllTokens) return 80;

    return 0;
  }

  function dedupeByCommand(items) {
    const seen = new Set();
    const result = [];

    items.forEach((item) => {
      const key = (item.commandText || "").toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      result.push(item);
    });

    return result;
  }

  globalScope.JarvisCommands = {
    getCommandRegistry,
    getAutocompleteSuggestions,
    getContextSuggestions
  };
})(typeof self !== "undefined" ? self : window);
