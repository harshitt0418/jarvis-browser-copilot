/*
  Jarvis Browser Copilot - Content Script
  Responsibilities:
  - Extract page text
  - Detect page type
  - Provide page insights
  - Communicate with popup/command palette via runtime messaging
*/

const pageDataUtils = window.JarvisPageData || {
  normalizeWhitespace: (text) => (text || "").replace(/\s+/g, " ").trim(),
  extractPageText: (doc) => {
    const root = doc.querySelector("article, main, [role='main']") || doc.body;
    return root ? (root.textContent || "").replace(/\s+/g, " ").trim() : "";
  },
  countWords: (text) => (text ? text.split(/\s+/).filter(Boolean).length : 0),
  estimateReadingTimeMinutes: (wordCount, wordsPerMinute = 200) =>
    wordCount > 0 ? Number((wordCount / wordsPerMinute).toFixed(1)) : 0,
  buildKeywordFrequency: (text) => {
    const map = new Map();
    (text || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 3)
      .forEach((token) => {
        map.set(token, (map.get(token) || 0) + 1);
      });
    return map;
  },
  detectTopics: (text, maxTopics = 5) => {
    const FALLBACK_STOP = new Set([
      "the","and","for","with","that","this","from","have","your","you","are",
      "was","were","has","had","not","but","about","into","also","more","than",
      "what","when","where","which","their","there","they","will","would","could",
      "them","then","those","these","been","being","over","under","after","before",
      "while","because","each","other","such","only","very","just","some","much",
      "most","many","first","last","next","back","page","site","link","read","view",
      "edit","section","article","articles","featured","search","home","menu",
      "wikipedia","wiki","history","talk","jump","navigation","references","contents"
    ]);
    return Array.from((text || "").toLowerCase().split(/[^a-z0-9]+/)
      .filter((token) =>
        token.length >= 4 &&
        !FALLBACK_STOP.has(token) &&
        !/^\d+$/.test(token)
      )
      .reduce((acc, token) => {
        acc.set(token, (acc.get(token) || 0) + 1);
        return acc;
      }, new Map()).entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => (b[1] * Math.log(b[0].length + 1)) - (a[1] * Math.log(a[0].length + 1)))
      .slice(0, maxTopics)
      .map(([token]) => token);
  }
};

const commandPalette = createCommandPalette();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  try {
    const { type } = message || {};

    if (type === "GET_PAGE_TEXT") {
      // For YouTube return only description + title — not the whole SPA DOM
      // which contains chapters, recommendations, sidebar, UI chrome.
      sendResponse({ text: location.hostname.includes("youtube.com")
        ? extractYouTubeDescription()
        : extractPageText() });
      return;
    }

    if (type === "GET_PAGE_TYPE") {
      sendResponse({ pageType: detectPageType() });
      return;
    }

    if (type === "GET_PAGE_INSIGHTS") {
      sendResponse(getPageInsights());
      return;
    }

    if (type === "GET_PAGE_RESEARCH_DATA") {
      sendResponse(getPageResearchData());
      return;
    }

    if (type === "GET_PAGE_SUMMARY") {
      sendResponse({ summary: buildSiteSummary() });
      return;
    }

    // Called by background.js after it fetches clean text via Jina Reader.
    // For sites with dedicated DOM extractors, prefer them over Jina text.
    // For generic article/blog pages, use the clean Jina text for better NLP quality.
    if (type === "SUMMARIZE_GIVEN_TEXT") {
      const _host = location.hostname.toLowerCase();
      const _useDOM =
        _host.includes("youtube.com") || isWikipediaMainPage() ||
        _host.includes("github.com") ||
        _host.includes("stackoverflow.com") || _host.includes("stackexchange.com") ||
        _host.includes("reddit.com") || _host.includes("linkedin.com") ||
        _host.includes("twitter.com") || _host.includes("x.com") ||
        isEcommerceHost(_host) || isFinanceHost(_host) ||
        isEducationHost(_host) || isSportsHost(_host);
      const summary = _useDOM
        ? buildSiteSummary()
        : (message.text ? summarizePage(message.text) : buildSiteSummary());
      sendResponse({ summary });
      return;
    }

    if (type === "GET_PAGE_CONTEXT") {
      sendResponse(getPageContext());
      return;
    }

    if (type === "GET_CONTEXT_COMMAND_SUGGESTIONS") {
      sendResponse(getContextCommandSuggestions());
      return;
    }

    if (type === "JARVIS_OPEN_COMMAND_PALETTE") {
      commandPalette.open();
      sendResponse({ triggered: true });
      return;
    }

    if (type === "START_VOICE_RECOGNITION") {
      startVoiceRecognition();
      sendResponse({ started: true });
      return;
    }

    if (type === "STOP_VOICE_RECOGNITION") {
      stopVoiceRecognition();
      sendResponse({ stopped: true });
      return;
    }

    if (type === "GET_TECH_STACK") {
      sendResponse({ result: extractTechStack() });
      return;
    }

    if (type === "GET_ACCEPTED_SOLUTION") {
      sendResponse({ result: extractAcceptedSolution() });
      return;
    }

    if (type === "GET_PRODUCT_FEATURES") {
      sendResponse({ result: extractProductFeatures() });
      return;
    }

    // -----------------------------------------------------------------------
    // Scroll controls
    // -----------------------------------------------------------------------
    if (type === "SCROLL_DOWN") {
      window.scrollBy({ top: 300, behavior: "smooth" });
      sendResponse({ ok: true });
      return;
    }

    if (type === "SCROLL_UP") {
      window.scrollBy({ top: -300, behavior: "smooth" });
      sendResponse({ ok: true });
      return;
    }

    if (type === "SCROLL_TOP") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      sendResponse({ ok: true });
      return;
    }

    if (type === "SCROLL_BOTTOM") {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      sendResponse({ ok: true });
      return;
    }

    if (type === "SCROLL_DOWN_PAGE") {
      window.scrollBy({ top: window.innerHeight * 0.9, behavior: "smooth" });
      sendResponse({ ok: true });
      return;
    }

    if (type === "SCROLL_UP_PAGE") {
      window.scrollBy({ top: -window.innerHeight * 0.9, behavior: "smooth" });
      sendResponse({ ok: true });
      return;
    }

    // -----------------------------------------------------------------------
    // Find on page — opens browser native find bar using keyboard simulation
    // -----------------------------------------------------------------------
    if (type === "FIND_ON_PAGE") {
      const query = message.query || "";
      // Dispatch Ctrl+F to trigger the browser's native find-in-page UI.
      // Then optionally fill the search box if a query was provided.
      window.dispatchEvent(new KeyboardEvent("keydown", {
        key: "f", code: "KeyF", ctrlKey: true, bubbles: true
      }));
      if (query) {
        // Give the find bar a moment to open, then try to fill it
        setTimeout(() => {
          try {
            // Some sites expose a custom find bar; dispatch ctrl+a to select then type
            document.execCommand && document.execCommand("insertText", false, query);
          } catch (_) { /* ignore */ }
        }, 150);
      }
      sendResponse({ ok: true, query });
      return;
    }

    // -----------------------------------------------------------------------
    // Copy URL / Title to clipboard
    // -----------------------------------------------------------------------
    if (type === "COPY_URL") {
      navigator.clipboard.writeText(location.href).then(
        () => sendResponse({ ok: true, copied: location.href }),
        (e) => sendResponse({ ok: false, error: e.message })
      );
      return true; // async
    }

    if (type === "COPY_TITLE") {
      navigator.clipboard.writeText(document.title).then(
        () => sendResponse({ ok: true, copied: document.title }),
        (e) => sendResponse({ ok: false, error: e.message })
      );
      return true; // async
    }

    // -----------------------------------------------------------------------
    // Fullscreen toggle
    // -----------------------------------------------------------------------
    if (type === "TOGGLE_FULLSCREEN") {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
      sendResponse({ ok: true });
      return;
    }

    if (type === "EXIT_FULLSCREEN") {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      sendResponse({ ok: true });
      return;
    }

    // -----------------------------------------------------------------------
    // Media controls — works for <video> and <audio> on the page
    // -----------------------------------------------------------------------
    if (type === "MEDIA_PLAY_PAUSE") {
      const media = document.querySelector("video:not([hidden]), audio:not([hidden])") ||
                    document.querySelector("video, audio");

      function simulateSpaceKey() {
        // Simulate Space on the focused element, the video itself, and the document.
        // Most video players (YouTube, Twitch, etc.) handle this natively.
        const focused = document.activeElement;
        const targets = [focused, media, document.body, document];
        for (const t of targets) {
          if (!t) continue;
          t.dispatchEvent(new KeyboardEvent("keydown",  { key: " ", code: "Space", keyCode: 32, which: 32, bubbles: true, cancelable: true }));
          t.dispatchEvent(new KeyboardEvent("keypress", { key: " ", code: "Space", keyCode: 32, which: 32, bubbles: true, cancelable: true }));
          t.dispatchEvent(new KeyboardEvent("keyup",    { key: " ", code: "Space", keyCode: 32, which: 32, bubbles: true, cancelable: true }));
        }
      }

      if (media) {
        if (media.paused) {
          // media.play() requires a user-gesture context; if blocked, fall back to Space key.
          media.play().catch(() => simulateSpaceKey());
        } else {
          media.pause();
        }
        sendResponse({ ok: true });
      } else {
        // No HTML5 element found (e.g. custom/iframe players) — try Space key as fallback.
        simulateSpaceKey();
        sendResponse({ ok: true, fallback: true });
      }
      return;
    }

    if (type === "MEDIA_MUTE") {
      const media = document.querySelector("video, audio");
      if (media) { media.muted = true; sendResponse({ ok: true }); }
      else sendResponse({ ok: false, error: "No media element found." });
      return;
    }

    if (type === "MEDIA_UNMUTE") {
      const media = document.querySelector("video, audio");
      if (media) { media.muted = false; sendResponse({ ok: true }); }
      else sendResponse({ ok: false, error: "No media element found." });
      return;
    }

    if (type === "MEDIA_NEXT") {
      // Try YouTube next-video button first, then generic "next" button.
      const btn = document.querySelector(".ytp-next-button, [aria-label='Next'], [title='Next'], .next-button");
      if (btn) { btn.click(); sendResponse({ ok: true }); }
      else sendResponse({ ok: false, error: "No next-track button found." });
      return;
    }

    sendResponse({ error: `Unsupported message type: ${type}` });
  } catch (error) {
    console.error("[Jarvis] Content script error:", error);
    sendResponse({ error: error.message || "Unknown content script error" });
  }
});

function getPageContext() {
  const collected = collectPageSignals();
  const insights = buildInsightsPayload(collected);

  return {
    url: location.href,
    title: document.title,
    pageType: insights.pageType,
    text: collected.text,
    insights
  };
}

function getPageInsights() {
  return buildInsightsPayload(collectPageSignals());
}

function getPageResearchData() {
  const collected = collectPageSignals();

  return {
    url: location.href,
    title: document.title,
    text: collected.text,
    insights: buildInsightsPayload(collected)
  };
}

// Collect page text-derived signals once so consumers avoid repeating extraction work.
function collectPageSignals() {
  // YouTube: use description-only text so topics don't come from chapter
  // titles, related video names, or sidebar UI labels.
  const isYouTube = location.hostname.includes("youtube.com");
  const text = isYouTube ? extractYouTubeDescription() : extractPageText();
  const wordCount = pageDataUtils.countWords(text);

  // For Wikipedia Main Page use Featured Article text for topic scoring only.
  const topicText = isWikipediaMainPage()
    ? (extractWikipediaMainPageSections().featuredText || text)
    : text;

  return {
    text,
    wordCount,
    readingTimeMinutes: pageDataUtils.estimateReadingTimeMinutes(wordCount, 200),
    topics: pageDataUtils.detectTopics(topicText, 5),
    pageType: detectPageType()
  };
}

// ===========================================================================
// CONTEXTUAL METRICS
// Show metrics that are actually meaningful for the current site type instead
// of always showing "Reading Time / Word Count" (useless on streaming sites,
// e-commerce, sports score pages, etc.)
// ===========================================================================

/** Safe multi-selector DOM reader — returns first non-empty trimmed text. */
function read(...selectors) {
  for (const sel of selectors) {
    try {
      const t = document.querySelector(sel)?.textContent?.trim();
      if (t) return t;
    } catch (_) { /* invalid selector — skip */ }
  }
  return null;
}

function readMeta(name) {
  return document.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.content?.trim() || null;
}

// --- Host classification helpers -------------------------------------------
function isVideoStreamingHost(h) {
  return ["netflix.com", "hotstar.com", "sonyliv.com", "zee5.com", "jiocinema.com",
    "voot.com", "mxplayer.in", "disneyplus.com", "primevideo.com", "hulu.com",
    "twitch.tv", "dailymotion.com"].some(s => h.includes(s));
}
function isEcommerceHost(h) {
  return ["amazon.", "flipkart.com", "meesho.com", "myntra.com", "ajio.com",
    "snapdeal.com", "tatacliq.com", "pepperfry.com", "nykaa.com", "olx.in",
    "shopclues.com", "indiamart.com"].some(s => h.includes(s));
}
function isNewsHost(h) {
  return ["timesofindia.", "ndtv.com", "indianexpress.com", "hindustantimes.com",
    "thehindu.com", "livemint.com", "news18.com", "aajtak.in", "bbc.com",
    "cnn.com", "reuters.com", "theguardian.com", "techcrunch.com",
    "wired.com", "medium.com", "substack.com"].some(s => h.includes(s));
}
function isFinanceHost(h) {
  return ["moneycontrol.com", "groww.in", "zerodha.com", "upstox.com",
    "coinbase.com", "nseindia.com", "bseindia.com", "investing.com",
    "tradingview.com"].some(s => h.includes(s));
}
function isEducationHost(h) {
  return ["coursera.org", "udemy.com", "khanacademy.org", "byjus.com",
    "unacademy.com", "geeksforgeeks.org", "w3schools.com", "tutorialspoint.com",
    "nptel.ac.in", "swayam.gov.in", "edx.org", "skillshare.com"].some(s => h.includes(s));
}
function isSportsHost(h) {
  return ["cricbuzz.com", "espncricinfo.com", "sportstar.", "espn.com",
    "nba.com", "fifa.com", "goal.com", "sportskeeda.com"].some(s => h.includes(s));
}
function isTravelHost(h) {
  return ["irctc.co.in", "makemytrip.com", "goibibo.com", "yatra.com",
    "booking.com", "airbnb.com", "tripadvisor.com", "expedia.com",
    "skyscanner."].some(s => h.includes(s));
}
function isSocialHost(h) {
  return ["twitter.com", "x.com", "instagram.com", "facebook.com", "reddit.com",
    "linkedin.com", "threads.net", "pinterest.com", "snapchat.com",
    "kooapp.com"].some(s => h.includes(s));
}

// --- Extractors ------------------------------------------------------------

function extractGenericMetrics() {
  const wc = pageDataUtils.countWords(extractPageText());
  const rt = pageDataUtils.estimateReadingTimeMinutes(wc, 200);
  return [
    { label: "Reading Time", value: `${rt} min` },
    { label: "Word Count",   value: wc.toLocaleString() }
  ];
}

function extractYouTubeMetrics() {
  const duration = read(".ytp-time-duration");
  const current  = read(".ytp-time-current");
  const channel  = read("#channel-name a", "#owner-name a", "ytd-channel-name a");
  const views    = read(".view-count");
  const m = [];

  if (duration) {
    m.push({ label: "Duration", value: duration });
    if (current) {
      const toSec = (t) => t.split(":").reduce((s, v) => s * 60 + parseInt(v, 10), 0);
      const rem   = Math.max(0, toSec(duration) - toSec(current));
      const rMin  = Math.floor(rem / 60);
      const rSec  = rem % 60;
      const remStr = rMin > 59
        ? `${Math.floor(rMin / 60)}h ${rMin % 60}m`
        : `${rMin}m ${String(rSec).padStart(2, "0")}s`;
      m.push({ label: "Remaining", value: remStr });
      const pct = Math.round((toSec(current) / toSec(duration)) * 100);
      m.push({ label: "Progress",  value: `${pct}%` });
    }
  }
  if (channel) m.push({ label: "Channel", value: channel });
  if (views)   m.push({ label: "Views",   value: views   });
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractVideoStreamingMetrics() {
  const video = document.querySelector("video");
  const m = [];
  const fmtSec = (sec) => {
    const h   = Math.floor(sec / 3600);
    const min = Math.floor((sec % 3600) / 60);
    const s   = Math.floor(sec % 60);
    if (h > 0) return `${h}h ${min}m`;
    return `${min}m ${String(s).padStart(2, "0")}s`;
  };

  if (video && isFinite(video.duration) && video.duration > 0) {
    m.push({ label: "Total Duration", value: fmtSec(video.duration) });
    if (video.currentTime > 0) {
      const remaining = video.duration - video.currentTime;
      m.push({ label: "Time Remaining", value: fmtSec(remaining) });
      m.push({ label: "Progress",       value: `${Math.round((video.currentTime / video.duration) * 100)}%` });
    }
  }
  // Strip streaming service name from page title to get show/movie name.
  const rawTitle = document.title.replace(/\s*[\-\u2013\u2014|·]\s*.+$/g, "").trim();
  if (rawTitle) m.push({ label: "Now Playing", value: rawTitle });
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractEcommerceMetrics(host) {
  const m = [];
  if (host.includes("amazon.")) {
    const price        = read(".a-price-whole", "#priceblock_ourprice",
                              "#corePriceDisplay_desktop_feature_div .a-price-whole");
    const symbol       = read(".a-price-symbol") || "\u20b9";
    const rating       = document.querySelector("#acrPopover")?.title?.trim() ||
                         read("#averageCustomerReviews .a-size-base");
    const reviews      = read("#acrCustomerReviewText");
    const availability = read("#availability span");
    if (price)        m.push({ label: "Price",        value: `${symbol}${price}` });
    if (rating)       m.push({ label: "Rating",       value: `${rating} \u2605` });
    if (reviews)      m.push({ label: "Reviews",      value: reviews });
    if (availability) m.push({ label: "Availability", value: availability.slice(0, 30) });

  } else if (host.includes("flipkart.com")) {
    const price   = read("._30jeq3", "._16Jk6d");
    const rating  = read("._3LWZlK");
    const reviews = read("._2_R_DZ span");
    if (price)   m.push({ label: "Price",   value: price });
    if (rating)  m.push({ label: "Rating",  value: `${rating} \u2605` });
    if (reviews) m.push({ label: "Reviews", value: reviews });

  } else {
    const price  = read("[itemprop='price']", "[class*='price']", "[class*='Price']");
    const rating = read("[itemprop='ratingValue']", "[class*='rating']");
    if (price)  m.push({ label: "Price",  value: price.slice(0, 20) });
    if (rating) m.push({ label: "Rating", value: `${rating.slice(0, 6)} \u2605` });
  }
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractArticleMetrics() {
  const wc = pageDataUtils.countWords(extractPageText());
  const rt = pageDataUtils.estimateReadingTimeMinutes(wc, 200);
  const m  = [
    { label: "Reading Time", value: `${rt} min` },
    { label: "Word Count",   value: wc.toLocaleString() }
  ];
  const author = readMeta("author") ||
                 read("[rel='author']", ".author-name", ".byline a", ".article__author");
  const published = readMeta("article:published_time") ||
                    document.querySelector("time[datetime]")?.getAttribute("datetime") ||
                    read(".published-date", ".article-date", ".post-date");
  if (author) m.push({ label: "Author", value: author.slice(0, 30) });
  if (published) {
    try {
      const d = new Date(published);
      const fmt = !isNaN(d.getTime())
        ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : published.slice(0, 20);
      m.push({ label: "Published", value: fmt });
    } catch (_) { m.push({ label: "Published", value: published.slice(0, 20) }); }
  }
  return m;
}

function extractFinanceMetrics(host) {
  const m = [];
  if (host.includes("moneycontrol.com")) {
    const nse    = read(".nsecp", ".pcstkspr");
    const bse    = read(".bsecp");
    const change = read(".stprisefall", ".bsechange");
    if (nse)    m.push({ label: "NSE Price", value: nse    });
    if (bse)    m.push({ label: "BSE Price", value: bse    });
    if (change) m.push({ label: "Change",    value: change });
  } else if (host.includes("groww.in")) {
    const price  = read("[class*='priceValue']", "[class*='currentPrice']");
    const change = read("[class*='percentChange']", "[class*='priceChange']");
    if (price)  m.push({ label: "Price",  value: price  });
    if (change) m.push({ label: "Change", value: change });
  } else if (host.includes("tradingview.com")) {
    const price  = read(".tv-symbol-price-quote__value");
    const change = read(".tv-symbol-price-quote__change-value");
    if (price)  m.push({ label: "Price",  value: price  });
    if (change) m.push({ label: "Change", value: change });
  }
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractEducationMetrics(host) {
  const m = [];
  if (host.includes("udemy.com")) {
    const duration   = read("[data-purpose='course-length']", ".curriculum-header-length");
    const instructor = read(".instructor-name", ".udlite-heading-xl");
    const rating     = read(".star-rating-value", ".rating-number");
    const students   = read("[data-purpose='enrollment-number']", ".enrollment-number");
    if (duration)   m.push({ label: "Course Length", value: duration });
    if (instructor) m.push({ label: "Instructor",    value: instructor.slice(0, 25) });
    if (rating)     m.push({ label: "Rating",        value: `${rating} \u2605` });
    if (students)   m.push({ label: "Students",      value: students });
  } else if (host.includes("coursera.org")) {
    const duration   = read(".rc-MetaItem time", ".cds-productCard-moduleInfo");
    const instructor = read(".rc-InstructorNames", ".instructor-name");
    const rating     = read(".avg-rating-number", ".ratings-text");
    if (duration)   m.push({ label: "Duration",   value: duration.slice(0, 20) });
    if (instructor) m.push({ label: "Instructor", value: instructor.slice(0, 25) });
    if (rating)     m.push({ label: "Rating",     value: `${rating} \u2605` });
  } else {
    // geeksforgeeks, w3schools, tutorialspoint — reading time still meaningful
    m.push(...extractGenericMetrics());
  }
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractSportsMetrics(host) {
  const m = [];
  if (host.includes("cricbuzz.com")) {
    const score  = read(".cb-scrd-hdr-rw", ".cb-text-complete", ".cb-dnger-col");
    const status = read(".cb-text-inprogress", ".cb-text-complete", ".cb-text-stumps");
    const match  = read(".cb-srs-cat", ".cb-nav-main");
    if (score)  m.push({ label: "Score",        value: score.slice(0, 35)  });
    if (status) m.push({ label: "Match Status", value: status.slice(0, 30) });
    if (match)  m.push({ label: "Series",       value: match.slice(0, 30)  });
  } else if (host.includes("espncricinfo.com")) {
    const score  = read(".score-widget-score", ".cscore_score");
    const status = read(".status-text", ".cscore_info-lead");
    if (score)  m.push({ label: "Score",  value: score.slice(0, 30)  });
    if (status) m.push({ label: "Status", value: status.slice(0, 25) });
  }
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractTravelMetrics() {
  const m = [];
  // Most travel SPAs are behind auth — try common patterns as best effort.
  const price = read("[class*='price']", "[class*='Price']",
                     "[class*='fare']",  "[class*='Fare']", ".amount");
  const route = read(".station-name", ".city-name", "[class*='route']");
  if (route) m.push({ label: "Route",         value: route.slice(0, 35) });
  if (price) m.push({ label: "Starting From", value: price.slice(0, 20) });
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractSocialMetrics() {
  const postCount = document.querySelectorAll("article, [role='article']").length;
  const wc = pageDataUtils.countWords(extractPageText());
  const m  = [];
  if (postCount > 0) m.push({ label: "Posts in View", value: String(postCount) });
  m.push(             { label: "Content Size",  value: `${wc.toLocaleString()} words` });
  return m;
}

function extractGitHubInsightMetrics() {
  const stars    = read("#repo-stars-counter-star");
  const forks    = read("#repo-network-counter");
  const language = read(".repository-content .color-fg-muted a");
  const issues   = read("#issues-repo-tab-count");
  const lastPush = document.querySelector("relative-time")?.getAttribute("datetime") || null;
  const m = [];
  if (stars)    m.push({ label: "Stars",       value: stars    });
  if (forks)    m.push({ label: "Forks",       value: forks    });
  if (language) m.push({ label: "Language",    value: language });
  if (issues)   m.push({ label: "Open Issues", value: issues   });
  if (lastPush) {
    try {
      const d = new Date(lastPush);
      if (!isNaN(d.getTime())) {
        m.push({ label: "Last Push", value: d.toLocaleDateString("en-IN",
          { day: "numeric", month: "short", year: "numeric" }) });
      }
    } catch (_) { /* ignore */ }
  }
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractStackOverflowInsightMetrics() {
  const votes   = read(".js-vote-count");
  const answers = document.querySelectorAll(".answer").length;
  const views   = read("[title*='views'] .vote-count-post", "#qattr-views");
  const tags    = Array.from(document.querySelectorAll(".post-tag, a.s-tag"))
                    .slice(0, 4).map(t => t.textContent.trim()).join(", ");
  const m = [];
  if (votes)          m.push({ label: "Question Score", value: votes            });
  m.push(              { label: "Answers",       value: String(answers)  });
  if (views)          m.push({ label: "Views",          value: views            });
  if (tags)           m.push({ label: "Tags",           value: tags             });
  return m.length > 0 ? m : extractGenericMetrics();
}

function extractWikipediaInsightMetrics() {
  const wc         = pageDataUtils.countWords(extractPageText());
  const rt         = pageDataUtils.estimateReadingTimeMinutes(wc, 200);
  const sections   = document.querySelectorAll("h2 .mw-headline").length;
  const references = document.querySelectorAll(".references li, .reflist li").length;
  const m = [
    { label: "Reading Time", value: `${rt} min` },
    { label: "Word Count",   value: wc.toLocaleString() }
  ];
  if (sections > 0)   m.push({ label: "Sections",   value: String(sections)   });
  if (references > 0) m.push({ label: "References", value: String(references) });
  return m;
}

/**
 * Main entry point — returns { label, value }[] for the current page.
 * Consumer: buildInsightsPayload → popup.js renderInsights.
 */
function collectContextualMetrics() {
  const host = location.hostname.toLowerCase();
  if (host.includes("youtube.com"))                                                 return extractYouTubeMetrics();
  if (isVideoStreamingHost(host))                                                   return extractVideoStreamingMetrics();
  if (host.includes("github.com"))                                                  return extractGitHubInsightMetrics();
  if (host.includes("stackoverflow.com") || host.includes("stackexchange.com"))    return extractStackOverflowInsightMetrics();
  if (host.includes("wikipedia.org"))                                               return extractWikipediaInsightMetrics();
  if (isEcommerceHost(host))                                                        return extractEcommerceMetrics(host);
  if (isNewsHost(host))                                                             return extractArticleMetrics();
  if (isFinanceHost(host))                                                          return extractFinanceMetrics(host);
  if (isEducationHost(host))                                                        return extractEducationMetrics(host);
  if (isSportsHost(host))                                                           return extractSportsMetrics(host);
  if (isTravelHost(host))                                                           return extractTravelMetrics();
  if (isSocialHost(host))                                                           return extractSocialMetrics();
  return extractGenericMetrics();
}

function buildInsightsPayload(collected) {
  const payload = collected || collectPageSignals();

  return {
    url: location.href,
    title: document.title,
    domain: location.hostname,
    pageType: payload.pageType,
    wordCount: payload.wordCount,
    readingTimeMinutes: payload.readingTimeMinutes,
    topics: payload.topics,
    headingCount: document.querySelectorAll("h1, h2, h3").length,
    linkCount: document.querySelectorAll("a[href]").length,
    imageCount: document.querySelectorAll("img").length,
    contextualMetrics: collectContextualMetrics(),
    generatedAt: new Date().toISOString()
  };
}

function extractPageText() {
  return pageDataUtils.extractPageText(document);
}

function detectPageType() {
  const host = location.hostname.toLowerCase();
  const path = location.pathname.toLowerCase();

  if (host.includes("youtube.com") || document.querySelector("video")) return "video";
  if (document.querySelector("article") || path.includes("/blog") || path.includes("/news")) return "article";
  if (document.querySelector("input[type='search']") && document.querySelector("form")) return "search";
  if (path.includes("/product") || hasEcommerceSignals()) return "shopping";
  if (document.querySelector("pre code, code")) return "documentation";

  return "general";
}

function detectPageContext() {
  const host = location.hostname.toLowerCase();
  const path = location.pathname.toLowerCase();

  // --- Video ---
  if (host.includes("youtube.com") || document.querySelector("ytd-app")) {
    return "youtube";
  }

  // --- Code hosting ---
  if (host.includes("github.com")) {
    return "github";
  }

  // --- Q&A ---
  if (host.includes("stackoverflow.com") || host.includes("stackexchange.com")) {
    return "stackoverflow";
  }

  // --- Social ---
  if (host.includes("twitter.com") || host.includes("x.com")) {
    return "twitter";
  }

  if (host.includes("reddit.com")) {
    return "reddit";
  }

  if (host.includes("linkedin.com")) {
    return "linkedin";
  }

  // --- Productivity / Docs ---
  if (host.includes("docs.google.com") || host.includes("sheets.google.com") || host.includes("slides.google.com")) {
    return "googledocs";
  }

  if (host.includes("mail.google.com")) {
    return "gmail";
  }

  if (host.includes("notion.so") || document.querySelector("[data-block-id]")) {
    return "notion";
  }

  // --- Reference ---
  if (host.includes("wikipedia.org")) {
    return "wikipedia";
  }

  // --- Shopping ---
  if (host.includes("amazon.") || host.includes("flipkart.com")) {
    return "amazon";
  }

  // --- Search results ---
  if ((host.includes("google.com") || host.includes("bing.com")) && path.includes("/search")) {
    return "search";
  }

  // --- Article / blog (content heuristics) ---
  if (
    document.querySelector("article") ||
    path.includes("/blog") ||
    path.includes("/news") ||
    document.querySelector("meta[property='article:published_time']")
  ) {
    return "blog";
  }

  return "general";
}

function getContextCommandSuggestions() {
  const pageContext = detectPageContext();
  const resolver = window.JarvisCommands?.getContextSuggestions;
  const suggestions = typeof resolver === "function"
    ? resolver(pageContext)
    : [
        { commandText: "summarize page", label: "summarize page", subtitle: "Summarize this page content" },
        { commandText: "extract topics", label: "extract topics", subtitle: "Detect key topics from page text" }
      ];

  return {
    pageContext,
    suggestions
  };
}

function hasEcommerceSignals() {
  const buyText = /(add to cart|buy now|checkout|price)/i;
  const bodyText = document.body?.innerText || "";
  return buyText.test(bodyText);
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// YouTube — description-only extraction
// ---------------------------------------------------------------------------

/**
 * Extract ONLY the video title, channel name, and description from a YouTube
 * watch page.  Filters out:
 *  - Chapter / timestamp lines  ("0:00 Intro", "4:14 Topic name")
 *  - YouTube AI / UI labels     ("AskGet answers", "Chapters", "Transcript",
 *                                "Show more", "Explore the podcast ...")
 *  - Sidebar recommended video text
 *
 * Returns a short plain-text block suitable for NLP summarisation.
 */
function extractYouTubeDescription() {
  // Title — try multiple selectors across YT layout versions.
  const title =
    document.querySelector("h1.ytd-watch-metadata yt-formatted-string")?.textContent?.trim() ||
    document.querySelector("#title h1 yt-formatted-string")?.textContent?.trim() ||
    document.querySelector("ytd-video-primary-info-renderer h1 yt-formatted-string")?.textContent?.trim() ||
    document.title.replace(/ [-–|·] YouTube$/, "").trim();

  // Channel name.
  const channel =
    document.querySelector("ytd-channel-name#channel-name a")?.textContent?.trim() ||
    document.querySelector("#channel-name a")?.textContent?.trim() ||
    document.querySelector("#owner-name a")?.textContent?.trim() || "";

  // Description element — try modern and legacy selectors.
  const descEl =
    document.querySelector("ytd-expandable-video-description-body-renderer") ||
    document.querySelector("#description-inline-expander #attributed-snippet-text") ||
    document.querySelector("ytd-text-inline-expander #attributed-snippet-text") ||
    document.querySelector("#description ytd-text-inline-expander") ||
    document.querySelector("#description yt-formatted-string") ||
    document.querySelector("ytd-video-secondary-info-renderer #description");

  // Regex patterns for lines to discard.
  const TIMESTAMP_LINE  = /^\d{1,2}:\d{2}(:\d{2})?\s*(.{0,80})?$/;  // "4:14 Chapter name"
  const UI_BOILERPLATE  = /^(show (more|less)|more|less|transcript|chapters|view all|ask|askget|follow along|explore the podcast|\d+\s+episodes?|\d+\s+comments?|subscribe|subscribed|like|dislike|share|clip|thanks|save|report)/i;

  let descText = "";
  if (descEl) {
    descText = (descEl.textContent || "")
      .split("\n")
      .map(l => l.trim())
      .filter(Boolean)
      .filter(l => !TIMESTAMP_LINE.test(l) && !UI_BOILERPLATE.test(l) && l.length > 8)
      .join(" ")
      .replace(/\s{2,}/g, " ")
      .trim()
      .slice(0, 700);
  }

  const parts = [];
  if (title)    parts.push(`Video: ${title}`);
  if (channel)  parts.push(`Channel: ${channel}`);
  if (descText) parts.push(`Description: ${descText}`);

  return parts.join("\n") || title || "";
}

/**
 * Build a human-readable summary for a YouTube video page.
 * Returns the description block directly instead of running
 * keyword-frequency sentence scoring (the description is already
 * the creator's curated summary).
 */
function buildYouTubeSummary() {
  const raw = extractYouTubeDescription();
  if (!raw) return "No video description found.";

  // If the description block is short enough, return it as-is.
  if (raw.length <= 500) return raw;

  // For longer descriptions run extractive summarisation so the result
  // stays concise (picks the 3 most informative sentences).
  const descStart = raw.indexOf("Description: ");
  const descOnly  = descStart >= 0 ? raw.slice(descStart + 13) : raw;
  const header    = descStart >= 0 ? raw.slice(0, descStart).trim() : "";
  const summary   = summarizePage(descOnly);
  return header ? `${header}\n\n${summary}` : summary;
}

// ---------------------------------------------------------------------------
// Wikipedia Main Page — section-aware extraction
// ---------------------------------------------------------------------------

/**
 * True when the user is on the Wikipedia homepage.
 * The Main Page is a multi-article portal, not a single article, so generic
 * keyword scoring across the full text produces incoherent mixed summaries.
 */
function isWikipediaMainPage() {
  return location.hostname.includes("wikipedia.org") &&
    /^\/wiki\/main_page$/i.test(location.pathname);
}

/**
 * Parse the Wikipedia Main Page DOM into named sections.
 * Wikipedia's Main Page uses stable element IDs for each section.
 * Returns plain-text strings per section.
 */
function extractWikipediaMainPageSections() {
  const clean = (el) =>
    el ? el.textContent.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim() : "";

  // Today's Featured Article — the primary, most focused section.
  const tfaEl = document.querySelector("#mp-tfa");
  const featuredTitle =
    document.querySelector("#mp-tfa-h2 a, #mp-tfa span.mw-headline a")?.textContent?.trim() || "";
  const featuredText = tfaEl
    ? Array.from(tfaEl.querySelectorAll("p"))
        .map((p) => clean(p))
        .filter((t) => t.length > 40)
        .slice(0, 4)
        .join(" ")
    : "";

  // In the News
  const itnEl = document.querySelector("#mp-itn");
  const newItems = itnEl
    ? Array.from(itnEl.querySelectorAll("li"))
        .map((li) => clean(li))
        .filter((t) => t.length > 15)
        .slice(0, 4)
    : [];

  // Did You Know
  const dykEl = document.querySelector("#mp-dyk");
  const dykItems = dykEl
    ? Array.from(dykEl.querySelectorAll("li"))
        .map((li) => clean(li))
        .filter((t) => t.length > 15)
        .slice(0, 3)
    : [];

  // On This Day
  const otdEl = document.querySelector("#mp-otd");
  const otdItems = otdEl
    ? Array.from(otdEl.querySelectorAll("li"))
        .map((li) => clean(li))
        .filter((t) => t.length > 15)
        .slice(0, 2)
    : [];

  return { featuredTitle, featuredText, newItems, dykItems, otdItems };
}

/**
 * Build a structured, section-aware summary for the Wikipedia Main Page.
 * Runs the keyword-scoring summariser on Featured Article text only,
 * then appends news/DYK/OTD as labelled bullet lists.
 */
function buildWikipediaMainPageSummary() {
  const { featuredTitle, featuredText, newItems, dykItems, otdItems } =
    extractWikipediaMainPageSections();
  const parts = [];

  if (featuredText) {
    const header = featuredTitle
      ? `Today's Featured Article — ${featuredTitle}:`
      : "Today's Featured Article:";
    parts.push(`${header}\n${summarizePage(featuredText)}`);
  }

  if (newItems.length > 0) {
    parts.push(`In the News:\n${newItems.map((i) => `• ${i}`).join("\n")}`);
  }

  if (dykItems.length > 0) {
    parts.push(`Did You Know:\n${dykItems.map((i) => `• ${i}`).join("\n")}`);
  }

  if (otdItems.length > 0) {
    parts.push(`On This Day:\n${otdItems.map((i) => `• ${i}`).join("\n")}`);
  }

  return parts.length > 0 ? parts.join("\n\n") : summarizePage(extractPageText());
}

// ===========================================================================
// PER-SITE SUMMARY BUILDERS
// Each function returns a crisp, accurate, structured plain-text summary
// tailored to what actually matters on that type of page.
// ===========================================================================

/**
 * Strip common noise selectors from a cloned DOM element in-place.
 * Used by multiple builders to clean a content root before text extraction.
 */
function _removeNoise(clone) {
  const NOISE = [
    "nav", "header", "footer", "aside", "script", "style",
    "[class*='sidebar']", "[class*='Sidebar']",
    "[class*='related']", "[class*='recommend']",
    "[class*='promo']",   "[class*='banner']",
    "[class*='ad-']",     "[id*='ad-']",
    "[class*='popup']",   "[class*='modal']",
    "[class*='newsletter']", "[class*='subscribe']",
    "[class*='social']",  "[class*='share']",
    "[class*='cookie']",  "[class*='gdpr']",
    "[class*='breadcrumb']", "[class*='comment']",
    "[class*='widget']",  "[class*='flyout']",
    "[class*='navigation']", "[data-testid*='sidebar']"
  ];
  NOISE.forEach(sel => {
    try { clone.querySelectorAll(sel).forEach(el => el.remove()); } catch (_) {}
  });
}

/**
 * Smart generic fallback: clones the main content element, strips all common
 * junk (nav, ads, sidebar, social, popups, comments), then runs the
 * keyword-scoring summariser on the cleaned text.
 */
function buildGenericPageSummary() {
  const root = document.querySelector("article, main, [role='main']") || document.body;
  if (!root) return summarizePage(extractPageText());
  const clone = root.cloneNode(true);
  _removeNoise(clone);
  const cleanText = clone.textContent.replace(/\s+/g, " ").trim();
  return cleanText.length > 80 ? summarizePage(cleanText) : summarizePage(extractPageText());
}

/** GitHub: repo overview — name, description, language, stars, topics. */
function buildGitHubSummary() {
  const repoName = document.querySelector(
    "strong[itemprop='name'] a, h1.mr-2 span[itemprop='name'], [data-testid='breadcrumb-repository']"
  )?.textContent?.trim() || document.title.replace(/ [·\-|].*$/, "").trim();

  const repoDesc = read(
    ".repository-description p",
    "[data-testid='repository-description']",
    ".f4.my-3", ".About p"
  );
  const stars   = read("#repo-stars-counter-star");
  const forks   = read("#repo-network-counter");
  const language = read("span[itemprop='programmingLanguage'], .repository-content .color-fg-muted a");
  const topics  = Array.from(
    document.querySelectorAll("a[data-octo-click='topic_click'], .topic-tag, a[data-ga-click*='topic']")
  ).slice(0, 6).map(el => el.textContent.trim()).filter(Boolean).join(", ");

  const parts = [];
  if (repoName) parts.push(`Repository: ${repoName}`);
  if (repoDesc) parts.push(`About: ${repoDesc.slice(0, 200)}`);
  if (language) parts.push(`Language: ${language}`);
  if (stars)    parts.push(`Stars: ${stars}${forks ? "  |  Forks: " + forks : ""}`);
  if (topics)   parts.push(`Topics: ${topics}`);

  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** Stack Overflow: question title, tags, and the accepted (or top) answer. */
function buildStackOverflowSummary() {
  const question = document.querySelector(
    ".question-hyperlink, h1[itemprop='name'], #question-header h1"
  )?.textContent?.trim();
  const tags = Array.from(document.querySelectorAll(".post-tag, a.s-tag"))
    .slice(0, 5).map(t => t.textContent.trim()).join(", ");

  const acceptedEl = document.querySelector(
    ".accepted-answer .s-prose, .accepted-answer .post-text"
  );
  const topEl = document.querySelector(".answer .s-prose, .answer .post-text");

  const parts = [];
  if (question) parts.push(`Question: ${question.slice(0, 200)}`);
  if (tags)     parts.push(`Tags: ${tags}`);
  if (acceptedEl) {
    parts.push(`Accepted Answer:\n${acceptedEl.textContent.replace(/\s+/g, " ").trim().slice(0, 500)}`);
  } else if (topEl) {
    parts.push(`Top Answer:\n${topEl.textContent.replace(/\s+/g, " ").trim().slice(0, 500)}`);
  }

  return parts.length >= 2 ? parts.join("\n\n") : buildGenericPageSummary();
}

/** Reddit: post title + self-text body (strips nav, sidebar, vote counts). */
function buildRedditSummary() {
  const title =
    document.querySelector("h1[id*='post-title'], div[data-click-id='text'] h1")?.textContent?.trim() ||
    document.querySelector("shreddit-post")?.getAttribute("post-title") ||
    document.title.replace(/ : .*$/, "").trim();

  const bodyEl =
    document.querySelector("[data-click-id='text'] .RichTextJSON-root") ||
    document.querySelector("div[id*='post-rtjson-content']") ||
    document.querySelector(".expando .md");
  const body = bodyEl
    ? Array.from(bodyEl.querySelectorAll("p"))
        .map(p => p.textContent.trim())
        .filter(t => t.length > 30)
        .slice(0, 4)
        .join(" ")
    : "";

  const subreddit =
    document.querySelector("[data-testid='subreddit-name'], .subredditName a")?.textContent?.trim() || "";
  const stats =
    document.querySelector("[id*='vote-arrows'] ~ [class*='score'], .score.unvoted")?.textContent?.trim() || "";

  const parts = [];
  if (subreddit) parts.push(`Subreddit: ${subreddit}`);
  if (title)     parts.push(`Post: ${title}`);
  if (stats)     parts.push(`Votes: ${stats}`);
  if (body)      parts.push(`Content: ${body.slice(0, 500)}`);

  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** LinkedIn: name, headline, location, current company, about section. */
function buildLinkedInSummary() {
  const name     = read(".text-heading-xlarge, h1.text-heading-xlarge");
  const headline = read(".text-body-medium.break-words");
  const location = read(".text-body-small.inline.t-black--light.break-words");
  const company  = read(".pv-text-details__right-panel-item-text");
  const about    =
    document.querySelector("#about ~ .pvs-list__outer-container p")?.textContent?.trim() ||
    read(".pv-shared-text-with-see-more span[aria-hidden='true']");

  const parts = [];
  if (name)     parts.push(`Name: ${name}`);
  if (headline) parts.push(`Headline: ${headline.slice(0, 150)}`);
  if (location) parts.push(`Location: ${location.slice(0, 60)}`);
  if (company)  parts.push(`Company: ${company.slice(0, 80)}`);
  if (about)    parts.push(`About: ${about.slice(0, 400)}`);

  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** Twitter/X: account bio + visible tweet texts. */
function buildTwitterSummary() {
  const name    = read("[data-testid='UserName'] span");
  const bio     = read("[data-testid='UserDescription']");
  const tweets  = Array.from(
    document.querySelectorAll("article[data-testid='tweet'] [data-testid='tweetText']")
  ).slice(0, 5).map(el => el.textContent.trim()).filter(t => t.length > 10);

  const parts = [];
  if (name) parts.push(`Account: ${name}`);
  if (bio)  parts.push(`Bio: ${bio.slice(0, 200)}`);
  if (tweets.length > 0)
    parts.push(`Recent tweets:\n${tweets.map(t => `• ${t.slice(0, 180)}`).join("\n")}`);

  return parts.length >= 2 ? parts.join("\n\n") : buildGenericPageSummary();
}

/** Amazon / Flipkart / generic e-commerce: product name, price, rating, key features. */
function buildEcommerceSummary(host) {
  const parts = [];

  if (host.includes("amazon.")) {
    const title  = read("#productTitle");
    const price  = read(
      ".a-price-whole",
      "#priceblock_ourprice",
      "#corePriceDisplay_desktop_feature_div .a-price-whole"
    );
    const symbol = read(".a-price-symbol") || "₹";
    const rating = document.querySelector("#acrPopover")?.title?.trim() ||
                   read("#averageCustomerReviews .a-size-base");
    const reviews = read("#acrCustomerReviewText");
    const features = Array.from(document.querySelectorAll("#feature-bullets li span.a-list-item"))
      .slice(0, 4).map(el => el.textContent.trim()).filter(Boolean);
    if (title)              parts.push(`Product: ${title.slice(0, 150)}`);
    if (price)              parts.push(`Price: ${symbol}${price}`);
    if (rating)             parts.push(`Rating: ${rating}${reviews ? " (" + reviews + ")" : ""}`);
    if (features.length > 0) parts.push(`Key features:\n${features.map(f => `• ${f}`).join("\n")}`);

  } else if (host.includes("flipkart.com")) {
    const title  = read(".B_NuCI, ._35KyD6, h1._9E25nV, h1.yhB1nd");
    const price  = read("._30jeq3, ._16Jk6d");
    const rating = read("._3LWZlK");
    const specs  = Array.from(document.querySelectorAll("._21lJbe li, ._2418kt li"))
      .slice(0, 4).map(el => el.textContent.trim()).filter(Boolean);
    if (title)              parts.push(`Product: ${title.slice(0, 150)}`);
    if (price)              parts.push(`Price: ${price}`);
    if (rating)             parts.push(`Rating: ${rating} ★`);
    if (specs.length > 0)   parts.push(`Key specs:\n${specs.map(s => `• ${s}`).join("\n")}`);

  } else {
    const title = read("h1, [itemprop='name']");
    const price = read("[itemprop='price'], [class*='price'], [class*='Price']");
    if (title) parts.push(`Product: ${title.slice(0, 150)}`);
    if (price) parts.push(`Price: ${price.slice(0, 30)}`);
  }

  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** News / blog article: title, author, date, summarised body (junk stripped). */
function buildNewsSummary() {
  const title    = read(
    "h1.article-title", "h1.story-title", "h1[itemprop='headline']",
    "article h1", "h1"
  );
  const subtitle = read(
    ".article-subtitle", ".story-subtitle",
    "h2[itemprop='alternativeHeadline']", ".summary-text", ".lead p"
  );
  const author    = readMeta("author") ||
                    read("[rel='author']", ".author-name", ".byline a", ".article__author");
  const published = readMeta("article:published_time") ||
                    document.querySelector("time[datetime]")?.getAttribute("datetime");

  // Clone article body and strip junk
  const articleEl = document.querySelector(
    "article, [itemprop='articleBody'], .article-body, .story-body, .post-content, main"
  );
  let bodyText = "";
  if (articleEl) {
    const clone = articleEl.cloneNode(true);
    _removeNoise(clone);
    clone.querySelectorAll(
      "[class*='related'], [class*='recommend'], [class*='promo'], [class*='ad']," +
      "[class*='social'], [class*='share'], [class*='subscribe'], [class*='newsletter']," +
      "[class*='popup'], [class*='tags'], figure, figcaption"
    ).forEach(el => { try { el.remove(); } catch (_) {} });
    bodyText = clone.textContent.replace(/\s+/g, " ").trim();
  }

  const parts = [];
  if (title)    parts.push(`Article: ${title.slice(0, 180)}`);
  if (subtitle) parts.push(`${subtitle.slice(0, 150)}`);

  if (author || published) {
    let byline = author ? `By ${author.slice(0, 40)}` : "";
    if (published) {
      try {
        const d = new Date(published);
        byline += `${byline ? " · " : ""}${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
      } catch (_) { byline += `${byline ? " · " : ""}${published.slice(0, 20)}`; }
    }
    if (byline) parts.push(byline);
  }
  if (bodyText) parts.push(`\nSummary:\n${summarizePage(bodyText)}`);

  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** Finance: asset/stock name, current price, change, short description. */
function buildFinanceSummary(host) {
  const parts = [];
  if (host.includes("moneycontrol.com")) {
    const name   = read("h1.pcstname, .pcstname, [class*='companyName']");
    const price  = read(".nsecp, .pcstkspr, [class*='priceValue']");
    const change = read(".stprisefall, .bsechange, [class*='priceChange']");
    const about  = read(".pcstabout p, .about_para p");
    if (name)   parts.push(`Stock: ${name}`);
    if (price)  parts.push(`Price: ₹${price}`);
    if (change) parts.push(`Change: ${change}`);
    if (about)  parts.push(`About: ${about.slice(0, 300)}`);

  } else if (host.includes("tradingview.com")) {
    const symbol = read(".tv-symbol-header__short-title");
    const price  = read(".tv-symbol-price-quote__value");
    const change = read(".tv-symbol-price-quote__change-value");
    const desc   = read(".tv-widget-description__body");
    if (symbol) parts.push(`Asset: ${symbol}`);
    if (price)  parts.push(`Price: ${price}`);
    if (change) parts.push(`Change: ${change}`);
    if (desc)   parts.push(`About: ${desc.slice(0, 300)}`);

  } else if (host.includes("groww.in")) {
    const name   = read("h1, [class*='companyName'], [class*='stockName']");
    const price  = read("[class*='priceValue'], [class*='currentPrice']");
    const change = read("[class*='percentChange'], [class*='priceChange']");
    if (name)   parts.push(`Asset: ${name.slice(0, 60)}`);
    if (price)  parts.push(`Price: ${price}`);
    if (change) parts.push(`Change: ${change}`);

  } else {
    const name  = read("h1, .symbol-name, [class*='symbol']");
    const price = read("[class*='price'], [class*='Price']");
    if (name)  parts.push(`Asset: ${name.slice(0, 60)}`);
    if (price) parts.push(`Price: ${price.slice(0, 30)}`);
  }
  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** Education: course / tutorial title, instructor, rating, description. */
function buildEducationSummary(host) {
  // GFG, W3Schools, Tutorialspoint are article-like — treat as news/blog
  if (
    host.includes("geeksforgeeks.org") ||
    host.includes("w3schools.com") ||
    host.includes("tutorialspoint.com")
  ) return buildNewsSummary();

  const title      = read("h1, .course-title, [class*='course-title'], [data-purpose='lead-title']");
  const instructor = read(".instructor-name, [class*='instructor'], .rc-InstructorNames");
  const desc       = read(
    ".course-description p", "[data-purpose='lead-description']",
    ".description p", "p.lead", ".ud-clp-lead p"
  );
  const rating     = read(".star-rating-value, .avg-rating-number, .ratings-text, [class*='rating']");
  const duration   = read(
    "[data-purpose='course-length']", ".curriculum-header-length",
    ".rc-MetaItem time", ".cds-productCard-moduleInfo"
  );

  const parts = [];
  if (title)      parts.push(`Course: ${title.slice(0, 150)}`);
  if (instructor) parts.push(`Instructor: ${instructor.slice(0, 60)}`);
  if (rating)     parts.push(`Rating: ${rating.slice(0, 10)} ★`);
  if (duration)   parts.push(`Duration: ${duration.slice(0, 30)}`);
  if (desc)       parts.push(`About: ${desc.slice(0, 350)}`);

  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/** Sports: match teams, score, and status. */
function buildSportsSummary(host) {
  const parts = [];
  if (host.includes("cricbuzz.com")) {
    const match  = read(".cb-nav-main, .cb-srs-cat");
    const teams  = Array.from(
      document.querySelectorAll(".cb-team-scores .cb-team-name, .cb-teams-info span")
    ).slice(0, 2).map(el => el.textContent.trim()).join(" vs ");
    const score  = read(".cb-scrd-hdr-rw, .cb-text-complete, .cb-dnger-col");
    const status = read(".cb-text-inprogress, .cb-text-complete, .cb-text-stumps");
    if (match)  parts.push(`Match: ${match.slice(0, 80)}`);
    if (teams)  parts.push(`Teams: ${teams}`);
    if (score)  parts.push(`Score: ${score.slice(0, 80)}`);
    if (status) parts.push(`Status: ${status.slice(0, 60)}`);

  } else if (host.includes("espncricinfo.com")) {
    const headline = read("h1, .match-info .team-names");
    const score    = read(".score-widget-score, .cscore_score");
    const status   = read(".status-text, .cscore_info-lead");
    if (headline) parts.push(`Match: ${headline.slice(0, 120)}`);
    if (score)    parts.push(`Score: ${score.slice(0, 80)}`);
    if (status)   parts.push(`Status: ${status.slice(0, 60)}`);

  } else {
    const title = read("h1, .match-title, [class*='score-board']");
    const score = read("[class*='score']");
    if (title) parts.push(`Match: ${title.slice(0, 120)}`);
    if (score) parts.push(`Score: ${score.slice(0, 60)}`);
  }
  return parts.length >= 2 ? parts.join("\n") : buildGenericPageSummary();
}

/**
 * Main dispatcher — picks the best summary strategy for the current page.
 * Falls back to buildGenericPageSummary() which cleans the DOM before scoring.
 */
function buildSiteSummary() {
  const host = location.hostname.toLowerCase();

  if (host.includes("youtube.com"))                                               return buildYouTubeSummary();
  if (isWikipediaMainPage())                                                      return buildWikipediaMainPageSummary();
  // Wikipedia article pages — keep using the REST API / clean NLP path from background.js
  if (host.includes("wikipedia.org"))                                             return summarizePage(extractPageText());
  if (host.includes("github.com"))                                                return buildGitHubSummary();
  if (host.includes("stackoverflow.com") || host.includes("stackexchange.com"))  return buildStackOverflowSummary();
  if (host.includes("reddit.com"))                                                return buildRedditSummary();
  if (host.includes("linkedin.com"))                                              return buildLinkedInSummary();
  if (host.includes("twitter.com") || host.includes("x.com"))                   return buildTwitterSummary();
  if (isEcommerceHost(host))                                                      return buildEcommerceSummary(host);
  if (isNewsHost(host))                                                           return buildNewsSummary();
  if (isFinanceHost(host))                                                        return buildFinanceSummary(host);
  if (isEducationHost(host))                                                      return buildEducationSummary(host);
  if (isSportsHost(host))                                                         return buildSportsSummary(host);
  return buildGenericPageSummary();
}

// Specialized DOM extractors for specific commands
// ---------------------------------------------------------------------------

function extractTechStack() {
  // GitHub repository: languages bar + topic chips + repo description
  const languages = Array.from(
    document.querySelectorAll("[data-ga-click*='language'], span[itemprop='programmingLanguage'], .color-fg-muted a")
  )
    .map((el) => el.textContent.trim())
    .filter((t) => t.length > 0 && t.length < 30);

  const topics = Array.from(
    document.querySelectorAll("a[data-octo-click='topic_click'], .topic-tag, a[data-ga-click*='topic']")
  )
    .map((el) => el.textContent.trim())
    .filter((t) => t.length > 0);

  const description =
    document.querySelector(".repository-description p, [data-testid='repository-description'], .f4.my-3")?.textContent.trim() ||
    "No description found.";

  if (languages.length === 0 && topics.length === 0) {
    return summarizePage(extractPageText());
  }

  const parts = [`Repository: ${document.title.replace(/ [·\-|].*$/, "").trim()}`];
  if (description !== "No description found.") parts.push(`Description: ${description}`);
  if (languages.length > 0) parts.push(`Languages: ${[...new Set(languages)].slice(0, 6).join(", ")}`);
  if (topics.length > 0) parts.push(`Topics: ${[...new Set(topics)].slice(0, 8).join(", ")}`);
  return parts.join("\n");
}

function extractAcceptedSolution() {
  // Stack Overflow: accepted answer or highest-voted answer
  const accepted = document.querySelector(".accepted-answer .s-prose, .accepted-answer .post-text, [itemprop='acceptedAnswer'] .post-text");
  if (accepted) {
    return accepted.textContent.replace(/\s+/g, " ").trim().slice(0, 800);
  }

  // Fallback: first answer body
  const first = document.querySelector(".answer .s-prose, .answer .post-text");
  if (first) {
    return "(No accepted answer — top answer):\n" + first.textContent.replace(/\s+/g, " ").trim().slice(0, 800);
  }

  return summarizePage(extractPageText());
}

function extractProductFeatures() {
  // Amazon: feature bullets list
  const bullets = Array.from(
    document.querySelectorAll("#feature-bullets li span.a-list-item, .a-unordered-list .a-list-item")
  )
    .map((el) => el.textContent.trim())
    .filter((t) => t.length > 5)
    .slice(0, 8);

  const title = document.querySelector("#productTitle, h1")?.textContent.trim() || document.title;

  if (bullets.length === 0) {
    return summarizePage(extractPageText());
  }

  return `Product: ${title}\n\nKey Features:\n${bullets.map((b) => `• ${b}`).join("\n")}`;
}

function normalizeWhitespace(text) {
  return pageDataUtils.normalizeWhitespace(text);
}

function createCommandPalette() {
  const fallbackPalette = {
    open: () => {},
    close: () => {}
  };

  if (!window.JarvisCommandPalette?.create) {
    return fallbackPalette;
  }

  return window.JarvisCommandPalette.create({
    // Context helps prioritize domain-specific commands while typing.
    getContext: detectPageContext,
    // All command execution stays centralized in background.js.
    runCommand: async (commandText) => {
      const result = await sendRuntimeMessage("EXECUTE_COMMAND_TEXT", {
        commandText: commandText.trim()
      });

      if (result?.action === "SUMMARIZE_PAGE") {
        return { status: result.summary };
      }

      if (result?.action === "ANALYZE_OPEN_TABS" && typeof result.summaryText === "string") {
        return { status: result.summaryText };
      }

      if (typeof result?.message === "string" && result.message.trim()) {
        return { status: result.message };
      }

      return { close: true };
    }
  });
}

function summarizePage(text) {
  const cleanText = normalizeWhitespace(text);
  if (!cleanText) {
    return "No readable page text found.";
  }

  const sentences = cleanText
    .split(/(?<=[.!?])\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 30);

  if (sentences.length === 0) {
    return "Summary unavailable for this page.";
  }

  const keywordScores = buildKeywordScores(cleanText);
  const ranked = sentences
    .map((sentence) => ({
      sentence,
      score: sentenceScore(sentence, keywordScores)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.sentence);

  return ranked.join(" ");
}

function buildKeywordScores(text) {
  return pageDataUtils.buildKeywordFrequency(text);
}

function sentenceScore(sentence, keywordScores) {
  const words = sentence.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return 0;

  const total = words.reduce((sum, word) => sum + (keywordScores.get(word) || 0), 0);
  return total / words.length;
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

// ---------------------------------------------------------------------------
// Voice Recognition — runs in the page (https://) context so the browser
// can properly show a microphone permission prompt for this origin.
// Results are sent back to the popup via chrome.runtime.sendMessage.
// ---------------------------------------------------------------------------

let _voiceRecognition = null;
let _voicePauseTimer = null;   // 2-second pause timer — fires the command

function startVoiceRecognition() {
  stopVoiceRecognition();

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    chrome.runtime.sendMessage({
      type: "VOICE_RECOGNITION_ERROR",
      message: "Speech recognition is not supported in this browser."
    });
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  // continuous = true  → keeps the mic open so the user can take their time.
  // interimResults = true → lets us reset the pause timer on every syllable,
  //                         giving a natural "stop talking → execute" feel.
  recognition.continuous = true;
  recognition.interimResults = true;
  // Request multiple alternatives so we can pick the one with highest confidence.
  recognition.maxAlternatives = 3;
  _voiceRecognition = recognition;

  let _resultHandled = false;
  let _finalTranscript = "";
  let _interimTranscript = ""; // best interim text — used as fallback

  // Return the highest-confidence alternative from a SpeechRecognitionResult.
  function _bestAlt(result) {
    let best = result[0];
    for (let j = 1; j < result.length; j++) {
      if (result[j].confidence > best.confidence) best = result[j];
    }
    return best.transcript;
  }

  function _scheduleExecution() {
    clearTimeout(_voicePauseTimer);
    _voicePauseTimer = setTimeout(() => {
      if (_resultHandled) return;
      _resultHandled = true;
      _voicePauseTimer = null;
      try { recognition.stop(); } catch (_) {}
      _voiceRecognition = null;
      // Prefer final transcript; fall back to best interim if final never arrived.
      const transcript = (_finalTranscript || _interimTranscript).trim();
      if (transcript) {
        chrome.runtime.sendMessage({ type: "VOICE_RECOGNITION_RESULT", transcript });
      } else {
        chrome.runtime.sendMessage({
          type: "VOICE_RECOGNITION_ERROR",
          message: "No speech detected. Please try again."
        });
      }
    }, 1500); // 1.5 s of silence before executing — snappier than 2 s
  }

  recognition.onstart = () => {
    chrome.runtime.sendMessage({ type: "VOICE_RECOGNITION_START" });
  };

  recognition.onresult = (event) => {
    if (_resultHandled) return;

    _interimTranscript = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) {
        // Pick the alternative with the highest confidence score.
        _finalTranscript += _bestAlt(event.results[i]);
      } else {
        _interimTranscript += event.results[i][0].transcript;
      }
    }

    // Reset the pause timer on every speech event (interim or final).
    _scheduleExecution();
  };

  recognition.onerror = (event) => {
    if (_resultHandled) return;
    _resultHandled = true;
    clearTimeout(_voicePauseTimer);
    _voicePauseTimer = null;
    _voiceRecognition = null;

    let message = "Speech recognition failed. Please try again.";
    if (event?.error === "not-allowed") {
      message = "Microphone access denied. Click the lock icon in the address bar and allow microphone for this site.";
    } else if (event?.error === "no-speech") {
      // Triggered when there is total silence before any speech starts.
      // If we already have a partial transcript, execute it instead.
      const fallback = (_finalTranscript || _interimTranscript).trim();
      if (fallback) {
        chrome.runtime.sendMessage({ type: "VOICE_RECOGNITION_RESULT", transcript: fallback });
        return;
      }
      message = "No speech detected. Please speak clearly.";
    } else if (event?.error === "audio-capture") {
      message = "No microphone found.";
    }
    chrome.runtime.sendMessage({ type: "VOICE_RECOGNITION_ERROR", message });
  };

  recognition.onend = () => {
    // If recognition ended before the timer fired (e.g. user clicked Stop),
    // immediately execute whatever was already accumulated.
    const accumulated = (_finalTranscript || _interimTranscript).trim();
    if (!_resultHandled && accumulated) {
      _resultHandled = true;
      clearTimeout(_voicePauseTimer);
      _voicePauseTimer = null;
      chrome.runtime.sendMessage({ type: "VOICE_RECOGNITION_RESULT", transcript: _finalTranscript.trim() });
    }
    chrome.runtime.sendMessage({ type: "VOICE_RECOGNITION_END" });
    _voiceRecognition = null;
  };

  recognition.start();
}

function stopVoiceRecognition() {
  clearTimeout(_voicePauseTimer);
  _voicePauseTimer = null;
  if (_voiceRecognition) {
    try { _voiceRecognition.stop(); } catch (_) {}
    _voiceRecognition = null;
  }
}

// ── Highlight & Ask ──────────────────────────────────────────────────────────
// Select any text on the page → floating "Ask Jarvis ✦" button →
// type a question (or press Enter to get "Explain this") →
// Groq answers using ONLY the selected text as context.
(function initHighlightAsk() {
  // Inject styles once so the UI looks right on every page
  if (!document.getElementById("jarvis-sel-styles")) {
    const s = document.createElement("style");
    s.id = "jarvis-sel-styles";
    s.textContent = `
#jarvis-sel-btn {
  all: unset;
  box-sizing: border-box;
  position: fixed;
  z-index: 2147483640;
  cursor: pointer;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
  box-shadow: 0 2px 12px rgba(99,102,241,0.55);
  white-space: nowrap;
  user-select: none;
  transition: opacity 0.12s, transform 0.12s;
  animation: _jselbtnin 0.15s ease;
}
#jarvis-sel-btn:hover  { opacity: .9; transform: scale(1.04); }
#jarvis-sel-btn:active { transform: scale(0.97); }
@keyframes _jselbtnin {
  from { opacity: 0; transform: translateY(4px) scale(0.95); }
  to   { opacity: 1; transform: translateY(0)   scale(1);    }
}
#jarvis-sel-card {
  all: unset;
  box-sizing: border-box;
  position: fixed;
  z-index: 2147483641;
  width: 316px;
  border-radius: 14px;
  background: rgba(15,15,28,0.94);
  backdrop-filter: blur(18px) saturate(1.6);
  -webkit-backdrop-filter: blur(18px) saturate(1.6);
  border: 1px solid rgba(99,102,241,0.35);
  box-shadow: 0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04) inset;
  padding: 14px 14px 12px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: _jselcardin 0.18s cubic-bezier(0.34,1.56,0.64,1);
}
@keyframes _jselcardin {
  from { opacity: 0; transform: translateY(8px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0)   scale(1);    }
}
.jarvis-sel-close {
  all: unset;
  position: absolute;
  top: 8px; right: 10px;
  font-size: 17px;
  line-height: 1;
  color: rgba(255,255,255,0.45);
  cursor: pointer;
  transition: color 0.12s;
}
.jarvis-sel-close:hover { color: rgba(255,255,255,0.85); }
.jarvis-sel-preview {
  all: unset;
  display: block;
  font-size: 11.5px;
  color: rgba(255,255,255,0.5);
  font-style: italic;
  line-height: 1.4;
  padding: 6px 8px;
  border-left: 2px solid rgba(99,102,241,0.6);
  max-height: 54px;
  overflow: hidden;
}
.jarvis-sel-inputrow {
  display: flex;
  gap: 6px;
  align-items: center;
}
.jarvis-sel-input {
  all: unset;
  flex: 1;
  background: rgba(255,255,255,0.07);
  border: 1px solid rgba(255,255,255,0.14);
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 12.5px;
  color: #f1f1f5;
  caret-color: #6366f1;
  transition: border-color 0.15s;
}
.jarvis-sel-input::placeholder { color: rgba(255,255,255,.3); }
.jarvis-sel-input:focus { border-color: rgba(99,102,241,.65); outline: none; }
.jarvis-sel-sendbtn {
  all: unset;
  padding: 7px 13px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: #6366f1;
  cursor: pointer;
  transition: background 0.12s, transform 0.1s;
  white-space: nowrap;
}
.jarvis-sel-sendbtn:hover  { background: #5153e0; }
.jarvis-sel-sendbtn:active { transform: scale(0.96); }
.jarvis-sel-sendbtn:disabled { opacity: .5; cursor: default; }
.jarvis-sel-answer {
  font-size: 13px;
  line-height: 1.55;
  color: #e4e4f0;
  background: rgba(255,255,255,0.05);
  border-radius: 8px;
  padding: 9px 10px;
  white-space: pre-wrap;
  word-break: break-word;
}
`;
    document.head.appendChild(s);
  }

  let _lastText  = "";
  let _lastRect  = null;

  function removeEl(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }

  function hideAll() {
    removeEl("jarvis-sel-btn");
    removeEl("jarvis-sel-card");
  }

  /* ── Floating pill button that appears above the selection ── */
  function showBtn(rect) {
    removeEl("jarvis-sel-btn");
    const btn = document.createElement("button");
    btn.id = "jarvis-sel-btn";
    btn.setAttribute("aria-label", "Ask Jarvis about selected text");
    btn.innerHTML = "Ask Jarvis <span style='opacity:.75'>✦</span>";

    const vw   = window.innerWidth;
    const btnW = 120;
    let top  = rect.top - 42;
    let left = rect.left + rect.width / 2 - btnW / 2;
    if (top < 8)          top  = rect.bottom + 8;
    if (left < 8)         left = 8;
    if (left + btnW > vw - 8) left = vw - btnW - 8;

    btn.style.cssText = `top:${top}px;left:${left}px`;

    btn.addEventListener("mousedown", (e) => e.stopPropagation());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      window.getSelection()?.removeAllRanges();
      showCard(_lastRect);
    });

    document.body.appendChild(btn);
  }

  /* ── Answer card ── */
  function showCard(rect) {
    removeEl("jarvis-sel-btn");
    removeEl("jarvis-sel-card");

    const card = document.createElement("div");
    card.id = "jarvis-sel-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Ask Jarvis");

    const vw     = window.innerWidth;
    const cardW  = 316;
    let top  = (rect ? rect.bottom : 80) + 10;
    let left = rect ? rect.left + rect.width / 2 - cardW / 2 : vw / 2 - cardW / 2;
    if (left < 8)              left = 8;
    if (left + cardW > vw - 8) left = vw - cardW - 8;
    if (top + 220 > window.innerHeight) top = Math.max(8, (rect ? rect.top : 60) - 230);

    card.style.cssText = `top:${top}px;left:${left}px`;

    /* Close button */
    const closeBtn = document.createElement("button");
    closeBtn.className = "jarvis-sel-close";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.addEventListener("click", hideAll);

    /* Selection preview */
    const preview = document.createElement("p");
    preview.className = "jarvis-sel-preview";
    const shortText = _lastText.length > 110 ? _lastText.slice(0, 110) + "…" : _lastText;
    preview.textContent = "\u201C" + shortText + "\u201D";

    /* Input row */
    const inputRow = document.createElement("div");
    inputRow.className = "jarvis-sel-inputrow";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "jarvis-sel-input";
    input.placeholder = "Ask anything… (Enter = Explain this)";
    setTimeout(() => input.focus(), 60);

    const sendBtn = document.createElement("button");
    sendBtn.className = "jarvis-sel-sendbtn";
    sendBtn.textContent = "Ask";

    inputRow.appendChild(input);
    inputRow.appendChild(sendBtn);

    /* Answer area */
    const answerEl = document.createElement("div");
    answerEl.className = "jarvis-sel-answer";
    answerEl.style.display = "none";

    card.appendChild(closeBtn);
    card.appendChild(preview);
    card.appendChild(inputRow);
    card.appendChild(answerEl);
    document.body.appendChild(card);

    function submit() {
      const question = input.value.trim();
      answerEl.style.display = "block";
      answerEl.textContent   = "Thinking…";
      input.disabled = true;
      sendBtn.disabled = true;
      inputRow.style.opacity = "0.5";

      chrome.runtime.sendMessage(
        { type: "ASK_ABOUT_SELECTION", payload: { selectedText: _lastText, question } },
        (response) => {
          input.disabled = false;
          sendBtn.disabled = false;
          inputRow.style.opacity = "";
          if (chrome.runtime.lastError) {
            answerEl.textContent = "Error: " + chrome.runtime.lastError.message;
            return;
          }
          if (!response?.ok) {
            answerEl.textContent = "Error: " + (response?.error || "Unknown error");
            return;
          }
          answerEl.textContent = response.data?.answer || "No response received.";
        }
      );
    }

    sendBtn.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter")  { e.preventDefault(); submit(); }
      if (e.key === "Escape") { hideAll(); }
    });
  }

  /* ── Selection detection ── */
  document.addEventListener("mouseup", (e) => {
    if (e.target.closest("#jarvis-sel-btn, #jarvis-sel-card")) return;

    const sel  = window.getSelection();
    const text = sel?.toString().trim();

    if (!text || text.length < 10) {
      // Only hide the button — leave any open card alone
      removeEl("jarvis-sel-btn");
      return;
    }

    _lastText = text;
    const range = sel.getRangeAt(0);
    _lastRect   = range.getBoundingClientRect();
    showBtn(_lastRect);
  });

  document.addEventListener("mousedown", (e) => {
    if (!e.target.closest("#jarvis-sel-btn, #jarvis-sel-card")) {
      // Delay so card button click events fire first
      setTimeout(hideAll, 120);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideAll();
  });

  window.addEventListener("scroll", () => {
    // Reposition btn/card isn't worth the complexity — just hide them
    removeEl("jarvis-sel-btn");
    // Leave card open so the user can still see the answer
  }, { passive: true });
}());


