/*
  Jarvis Browser Copilot - Background Service Worker (Manifest V3)
  Responsibilities:
  - Browser automation (open/search/manage tabs)
  - Handle commands from popup/command palette
  - Coordinate with content scripts for page insights
*/

// ---------------------------------------------------------------------------
// DEFAULT API KEYS — add your own free keys below so AI works out of the box.
// Groq  (free):   https://console.groq.com          → create API key (gsk_...)
// Gemini (free):  https://aistudio.google.com/apikey → create API key (AIza...)
// ---------------------------------------------------------------------------
const JARVIS_DEFAULT_GROQ_KEY    = "";  // paste your gsk_... key here
const JARVIS_DEFAULT_GEMINI_KEY  = "";  // paste your AIza... key here

// Shared research helper used for multi-tab analysis.
importScripts("research.js");

// External API helpers (Wikipedia, Groq, Gemini, Jina).
importScripts("api-service.js");

const JARVIS_HISTORY_KEY = "jarvisCommandHistory";
const MAX_HISTORY_ITEMS = 100;

const STATIC_COMMAND_MAP = {
  // --- Search Engines ---
  "open google": { type: "OPEN_WEBSITE", url: "https://www.google.com" },
  "open bing": { type: "OPEN_WEBSITE", url: "https://www.bing.com" },
  "open yahoo": { type: "OPEN_WEBSITE", url: "https://www.yahoo.com" },
  "open duckduckgo": { type: "OPEN_WEBSITE", url: "https://duckduckgo.com" },
  "open yandex": { type: "OPEN_WEBSITE", url: "https://www.yandex.com" },

  // --- Social Media ---
  "open facebook": { type: "OPEN_WEBSITE", url: "https://www.facebook.com" },
  "open instagram": { type: "OPEN_WEBSITE", url: "https://www.instagram.com" },
  "open twitter": { type: "OPEN_WEBSITE", url: "https://x.com" },
  "open x": { type: "OPEN_WEBSITE", url: "https://x.com" },
  "open linkedin": { type: "OPEN_WEBSITE", url: "https://www.linkedin.com" },
  "open reddit": { type: "OPEN_WEBSITE", url: "https://www.reddit.com" },
  "open pinterest": { type: "OPEN_WEBSITE", url: "https://www.pinterest.com" },
  "open snapchat": { type: "OPEN_WEBSITE", url: "https://www.snapchat.com" },
  "open threads": { type: "OPEN_WEBSITE", url: "https://www.threads.net" },
  "open koo": { type: "OPEN_WEBSITE", url: "https://www.kooapp.com" },

  // --- Video & Entertainment ---
  "open youtube": { type: "OPEN_WEBSITE", url: "https://www.youtube.com" },
  "open netflix": { type: "OPEN_WEBSITE", url: "https://www.netflix.com" },
  "open disney plus": { type: "OPEN_WEBSITE", url: "https://www.disneyplus.com" },
  "open hotstar": { type: "OPEN_WEBSITE", url: "https://www.hotstar.com" },
  "open sonyliv": { type: "OPEN_WEBSITE", url: "https://www.sonyliv.com" },
  "open zee5": { type: "OPEN_WEBSITE", url: "https://www.zee5.com" },
  "open mx player": { type: "OPEN_WEBSITE", url: "https://www.mxplayer.in" },
  "open jio cinema": { type: "OPEN_WEBSITE", url: "https://www.jiocinema.com" },
  "open voot": { type: "OPEN_WEBSITE", url: "https://www.voot.com" },
  "open imdb": { type: "OPEN_WEBSITE", url: "https://www.imdb.com" },

  // --- Messaging & Communication ---
  "open whatsapp": { type: "OPEN_WEBSITE", url: "https://web.whatsapp.com" },
  "open telegram": { type: "OPEN_WEBSITE", url: "https://web.telegram.org" },
  "open discord": { type: "OPEN_WEBSITE", url: "https://discord.com" },
  "open zoom": { type: "OPEN_WEBSITE", url: "https://zoom.us" },
  "open google meet": { type: "OPEN_WEBSITE", url: "https://meet.google.com" },
  "open skype": { type: "OPEN_WEBSITE", url: "https://www.skype.com" },

  // --- E-Commerce ---
  "open amazon": { type: "OPEN_WEBSITE", url: "https://www.amazon.in" },
  "open flipkart": { type: "OPEN_WEBSITE", url: "https://www.flipkart.com" },
  "open meesho": { type: "OPEN_WEBSITE", url: "https://www.meesho.com" },
  "open myntra": { type: "OPEN_WEBSITE", url: "https://www.myntra.com" },
  "open ajio": { type: "OPEN_WEBSITE", url: "https://www.ajio.com" },
  "open snapdeal": { type: "OPEN_WEBSITE", url: "https://www.snapdeal.com" },
  "open tata cliq": { type: "OPEN_WEBSITE", url: "https://www.tatacliq.com" },
  "open pepperfry": { type: "OPEN_WEBSITE", url: "https://www.pepperfry.com" },
  "open nykaa": { type: "OPEN_WEBSITE", url: "https://www.nykaa.com" },
  "open olx": { type: "OPEN_WEBSITE", url: "https://www.olx.in" },

  // --- Payments & Finance ---
  "open paytm": { type: "OPEN_WEBSITE", url: "https://www.paytm.com" },
  "open phonepe": { type: "OPEN_WEBSITE", url: "https://www.phonepe.com" },
  "open gpay": { type: "OPEN_WEBSITE", url: "https://pay.google.com" },
  "open google pay": { type: "OPEN_WEBSITE", url: "https://pay.google.com" },
  "open groww": { type: "OPEN_WEBSITE", url: "https://groww.in" },
  "open zerodha": { type: "OPEN_WEBSITE", url: "https://zerodha.com" },
  "open upstox": { type: "OPEN_WEBSITE", url: "https://upstox.com" },
  "open coinbase": { type: "OPEN_WEBSITE", url: "https://www.coinbase.com" },
  "open moneycontrol": { type: "OPEN_WEBSITE", url: "https://www.moneycontrol.com" },

  // --- Education & Learning ---
  "open byjus": { type: "OPEN_WEBSITE", url: "https://byjus.com" },
  "open unacademy": { type: "OPEN_WEBSITE", url: "https://unacademy.com" },
  "open coursera": { type: "OPEN_WEBSITE", url: "https://www.coursera.org" },
  "open udemy": { type: "OPEN_WEBSITE", url: "https://www.udemy.com" },
  "open khan academy": { type: "OPEN_WEBSITE", url: "https://www.khanacademy.org" },
  "open geeksforgeeks": { type: "OPEN_WEBSITE", url: "https://www.geeksforgeeks.org" },
  "open w3schools": { type: "OPEN_WEBSITE", url: "https://www.w3schools.com" },
  "open tutorialspoint": { type: "OPEN_WEBSITE", url: "https://www.tutorialspoint.com" },
  "open nptel": { type: "OPEN_WEBSITE", url: "https://nptel.ac.in" },
  "open swayam": { type: "OPEN_WEBSITE", url: "https://swayam.gov.in" },

  // --- Developer & Tech Tools ---
  "open github": { type: "OPEN_WEBSITE", url: "https://github.com" },
  "open stackoverflow": { type: "OPEN_WEBSITE", url: "https://stackoverflow.com" },
  "open npm": { type: "OPEN_WEBSITE", url: "https://www.npmjs.com" },
  "open codepen": { type: "OPEN_WEBSITE", url: "https://codepen.io" },
  "open replit": { type: "OPEN_WEBSITE", url: "https://replit.com" },
  "open vercel": { type: "OPEN_WEBSITE", url: "https://vercel.com" },
  "open netlify": { type: "OPEN_WEBSITE", url: "https://www.netlify.com" },

  // --- AI Tools ---
  "open chatgpt": { type: "OPEN_WEBSITE", url: "https://chatgpt.com" },
  "open gemini": { type: "OPEN_WEBSITE", url: "https://gemini.google.com" },
  "open claude": { type: "OPEN_WEBSITE", url: "https://claude.ai" },
  "open hugging face": { type: "OPEN_WEBSITE", url: "https://huggingface.co" },
  "open midjourney": { type: "OPEN_WEBSITE", url: "https://www.midjourney.com" },
  "open canva": { type: "OPEN_WEBSITE", url: "https://www.canva.com" },

  // --- News ---
  "open times of india": { type: "OPEN_WEBSITE", url: "https://timesofindia.indiatimes.com" },
  "open ndtv": { type: "OPEN_WEBSITE", url: "https://www.ndtv.com" },
  "open indian express": { type: "OPEN_WEBSITE", url: "https://indianexpress.com" },
  "open hindustan times": { type: "OPEN_WEBSITE", url: "https://www.hindustantimes.com" },
  "open the hindu": { type: "OPEN_WEBSITE", url: "https://www.thehindu.com" },
  "open livemint": { type: "OPEN_WEBSITE", url: "https://www.livemint.com" },
  "open news18": { type: "OPEN_WEBSITE", url: "https://www.news18.com" },
  "open aaj tak": { type: "OPEN_WEBSITE", url: "https://www.aajtak.in" },

  // --- Sports ---
  "open cricbuzz": { type: "OPEN_WEBSITE", url: "https://www.cricbuzz.com" },
  "open espncricinfo": { type: "OPEN_WEBSITE", url: "https://www.espncricinfo.com" },
  "open sportstar": { type: "OPEN_WEBSITE", url: "https://sportstar.thehindu.com" },

  // --- Travel & Booking ---
  "open irctc": { type: "OPEN_WEBSITE", url: "https://www.irctc.co.in" },
  "open makemytrip": { type: "OPEN_WEBSITE", url: "https://www.makemytrip.com" },
  "open goibibo": { type: "OPEN_WEBSITE", url: "https://www.goibibo.com" },
  "open yatra": { type: "OPEN_WEBSITE", url: "https://www.yatra.com" },
  "open booking": { type: "OPEN_WEBSITE", url: "https://www.booking.com" },
  "open airbnb": { type: "OPEN_WEBSITE", url: "https://www.airbnb.com" },

  // --- Productivity ---
  "open google drive": { type: "OPEN_WEBSITE", url: "https://drive.google.com" },
  "open google docs": { type: "OPEN_WEBSITE", url: "https://docs.google.com" },
  "open google sheets": { type: "OPEN_WEBSITE", url: "https://sheets.google.com" },
  "open gmail": { type: "OPEN_WEBSITE", url: "https://mail.google.com" },
  "open office": { type: "OPEN_WEBSITE", url: "https://www.office.com" },
  "open notion": { type: "OPEN_WEBSITE", url: "https://www.notion.so" },
  "open figma": { type: "OPEN_WEBSITE", url: "https://www.figma.com" },

  // --- Utility ---
  "open speedtest": { type: "OPEN_WEBSITE", url: "https://www.speedtest.net" },
  "open archive": { type: "OPEN_WEBSITE", url: "https://archive.org" },
  "open weather": { type: "OPEN_WEBSITE", url: "https://weather.com" },
  "open google maps": { type: "OPEN_WEBSITE", url: "https://maps.google.com" },
  "open google translate": { type: "OPEN_WEBSITE", url: "https://translate.google.com" },
  "open remove bg": { type: "OPEN_WEBSITE", url: "https://www.remove.bg" },

  // --- Wikipedia ---
  "open wikipedia": { type: "OPEN_WEBSITE", url: "https://www.wikipedia.org" },

  // -----------------------------------------------------------------------
  // Speech recognition aliases
  // These handle how voice recognition commonly transcribes site names that
  // are abbreviations, digit-in-name, or compound words run together.
  // -----------------------------------------------------------------------

  // Cricbuzz — often heard as "crick buzz" / "cricket buzz"
  "open crick buzz": { type: "OPEN_WEBSITE", url: "https://www.cricbuzz.com" },
  "open cricket buzz": { type: "OPEN_WEBSITE", url: "https://www.cricbuzz.com" },
  "open crickbuzz": { type: "OPEN_WEBSITE", url: "https://www.cricbuzz.com" },

  // ESPNcricinfo — various speech forms
  "open espn cric info": { type: "OPEN_WEBSITE", url: "https://www.espncricinfo.com" },
  "open espn cricket info": { type: "OPEN_WEBSITE", url: "https://www.espncricinfo.com" },
  "open espn cricinfo": { type: "OPEN_WEBSITE", url: "https://www.espncricinfo.com" },
  "open espn crick info": { type: "OPEN_WEBSITE", url: "https://www.espncricinfo.com" },

  // IRCTC — spelt out letter by letter
  "open i r c t c": { type: "OPEN_WEBSITE", url: "https://www.irctc.co.in" },
  "open i.r.c.t.c": { type: "OPEN_WEBSITE", url: "https://www.irctc.co.in" },

  // NDTV — spelt out
  "open n d t v": { type: "OPEN_WEBSITE", url: "https://www.ndtv.com" },

  // OLX — spelt out
  "open o l x": { type: "OPEN_WEBSITE", url: "https://www.olx.in" },

  // NPTEL — spelt out
  "open n p t e l": { type: "OPEN_WEBSITE", url: "https://nptel.ac.in" },

  // Zee5 — digit spoken as word
  "open zee five": { type: "OPEN_WEBSITE", url: "https://www.zee5.com" },
  "open zee 5": { type: "OPEN_WEBSITE", url: "https://www.zee5.com" },

  // BYJU's — common abbreviated speech
  "open byju": { type: "OPEN_WEBSITE", url: "https://byjus.com" },
  "open byju's": { type: "OPEN_WEBSITE", url: "https://byjus.com" },

  // TataCliQ — "cliq" misheard as "click"
  "open tata click": { type: "OPEN_WEBSITE", url: "https://www.tatacliq.com" },
  "open tata clic": { type: "OPEN_WEBSITE", url: "https://www.tatacliq.com" },

  // W3Schools — "w3" spoken as "w three"
  "open w three schools": { type: "OPEN_WEBSITE", url: "https://www.w3schools.com" },
  "open w 3 schools": { type: "OPEN_WEBSITE", url: "https://www.w3schools.com" },

  // Tutorialspoint — said with a space before "point"
  "open tutorial point": { type: "OPEN_WEBSITE", url: "https://www.tutorialspoint.com" },
  "open tutorials point": { type: "OPEN_WEBSITE", url: "https://www.tutorialspoint.com" },

  // GeeksforGeeks — spoken with spaces
  "open geek for geeks": { type: "OPEN_WEBSITE", url: "https://www.geeksforgeeks.org" },
  "open geeks for geeks": { type: "OPEN_WEBSITE", url: "https://www.geeksforgeeks.org" },

  // SonyLIV — said with space
  "open sony liv": { type: "OPEN_WEBSITE", url: "https://www.sonyliv.com" },
  "open sony live": { type: "OPEN_WEBSITE", url: "https://www.sonyliv.com" },

  // JioCinema / Hotstar disambiguation
  "open jio": { type: "OPEN_WEBSITE", url: "https://www.jiocinema.com" },

  // MX Player — letters spelt
  "open m x player": { type: "OPEN_WEBSITE", url: "https://www.mxplayer.in" },

  // Moneycontrol — said with space
  "open money control": { type: "OPEN_WEBSITE", url: "https://www.moneycontrol.com" },

  // Livemint — said with space
  "open live mint": { type: "OPEN_WEBSITE", url: "https://www.livemint.com" },

  // Midjourney — said with space
  "open mid journey": { type: "OPEN_WEBSITE", url: "https://www.midjourney.com" },

  // PhonePe — said with space
  "open phone pay": { type: "OPEN_WEBSITE", url: "https://www.phonepe.com" },

  // Goibibo — said with space
  "open go ibibo": { type: "OPEN_WEBSITE", url: "https://www.goibibo.com" },

  // Hugging Face — alternative spellings
  "open huggingface": { type: "OPEN_WEBSITE", url: "https://huggingface.co" },

  // Disney+ — various names
  "open disney": { type: "OPEN_WEBSITE", url: "https://www.disneyplus.com" },
  "open disney hotstar": { type: "OPEN_WEBSITE", url: "https://www.disneyplus.com" },

  // Stack Overflow — said with space
  "open stack overflow": { type: "OPEN_WEBSITE", url: "https://stackoverflow.com" },

  // Khan Academy — said as one word
  "open khanacademy": { type: "OPEN_WEBSITE", url: "https://www.khanacademy.org" },

  // Google services — informal names
  "open maps": { type: "OPEN_WEBSITE", url: "https://maps.google.com" },
  "open translate": { type: "OPEN_WEBSITE", url: "https://translate.google.com" },
  "open drive": { type: "OPEN_WEBSITE", url: "https://drive.google.com" },
  "open docs": { type: "OPEN_WEBSITE", url: "https://docs.google.com" },
  "open sheets": { type: "OPEN_WEBSITE", url: "https://sheets.google.com" },
  "open meet": { type: "OPEN_WEBSITE", url: "https://meet.google.com" },
  // --- Tab Management ---
  "new tab": { type: "NEW_TAB" },
  "open new tab": { type: "NEW_TAB" },
  "open tab": { type: "NEW_TAB" },
  "new window": { type: "NEW_WINDOW" },
  "open new window": { type: "NEW_WINDOW" },
  "reopen tab": { type: "REOPEN_CLOSED_TAB" },
  "reopen closed tab": { type: "REOPEN_CLOSED_TAB" },
  "undo close tab": { type: "REOPEN_CLOSED_TAB" },
  "restore tab": { type: "REOPEN_CLOSED_TAB" },
  "next tab": { type: "NEXT_TAB" },
  "go to next tab": { type: "NEXT_TAB" },
  "previous tab": { type: "PREV_TAB" },
  "go to previous tab": { type: "PREV_TAB" },
  "prev tab": { type: "PREV_TAB" },
  "go to tab 1": { type: "GO_TO_TAB_N", index: 0 },
  "go to tab 2": { type: "GO_TO_TAB_N", index: 1 },
  "go to tab 3": { type: "GO_TO_TAB_N", index: 2 },
  "go to tab 4": { type: "GO_TO_TAB_N", index: 3 },
  "go to tab 5": { type: "GO_TO_TAB_N", index: 4 },
  "go to tab 6": { type: "GO_TO_TAB_N", index: 5 },
  "go to tab 7": { type: "GO_TO_TAB_N", index: 6 },
  "go to tab 8": { type: "GO_TO_TAB_N", index: 7 },
  "go to tab 9": { type: "GO_TO_TAB_N", index: 8 },
  "tab 1": { type: "GO_TO_TAB_N", index: 0 },
  "tab 2": { type: "GO_TO_TAB_N", index: 1 },
  "tab 3": { type: "GO_TO_TAB_N", index: 2 },
  "tab 4": { type: "GO_TO_TAB_N", index: 3 },
  "tab 5": { type: "GO_TO_TAB_N", index: 4 },
  "mute tab": { type: "MUTE_TAB" },
  "mute this tab": { type: "MUTE_TAB" },
  "unmute tab": { type: "UNMUTE_TAB" },
  "unmute this tab": { type: "UNMUTE_TAB" },
  "pin tab": { type: "PIN_TAB" },
  "pin this tab": { type: "PIN_TAB" },
  "unpin tab": { type: "UNPIN_TAB" },
  "duplicate tab": { type: "DUPLICATE_TAB" },
  "duplicate this tab": { type: "DUPLICATE_TAB" },

  // --- Page Navigation ---
  "go back": { type: "GO_BACK" },
  "back": { type: "GO_BACK" },
  "previous page": { type: "GO_BACK" },
  "go forward": { type: "GO_FORWARD" },
  "forward": { type: "GO_FORWARD" },
  "next page": { type: "GO_FORWARD" },
  "refresh": { type: "REFRESH_PAGE" },
  "refresh page": { type: "REFRESH_PAGE" },
  "reload": { type: "REFRESH_PAGE" },
  "reload page": { type: "REFRESH_PAGE" },
  "hard reload": { type: "HARD_RELOAD" },
  "force reload": { type: "HARD_RELOAD" },
  "clear cache reload": { type: "HARD_RELOAD" },
  "stop": { type: "STOP_LOADING" },
  "stop loading": { type: "STOP_LOADING" },

  // --- Scrolling ---
  "scroll down": { type: "SCROLL_DOWN" },
  "scroll up": { type: "SCROLL_UP" },
  "scroll to top": { type: "SCROLL_TOP" },
  "go to top": { type: "SCROLL_TOP" },
  "top of page": { type: "SCROLL_TOP" },
  "scroll to bottom": { type: "SCROLL_BOTTOM" },
  "go to bottom": { type: "SCROLL_BOTTOM" },
  "bottom of page": { type: "SCROLL_BOTTOM" },
  "page down": { type: "SCROLL_DOWN_PAGE" },
  "page up": { type: "SCROLL_UP_PAGE" },

  // --- Zoom ---
  "zoom in": { type: "ZOOM_IN" },
  "increase zoom": { type: "ZOOM_IN" },
  "make bigger": { type: "ZOOM_IN" },
  "zoom out": { type: "ZOOM_OUT" },
  "decrease zoom": { type: "ZOOM_OUT" },
  "make smaller": { type: "ZOOM_OUT" },
  "reset zoom": { type: "ZOOM_RESET" },
  "default zoom": { type: "ZOOM_RESET" },
  "zoom reset": { type: "ZOOM_RESET" },

  // --- Bookmarks ---
  "bookmark this": { type: "BOOKMARK_PAGE" },
  "bookmark page": { type: "BOOKMARK_PAGE" },
  "bookmark this page": { type: "BOOKMARK_PAGE" },
  "save page": { type: "BOOKMARK_PAGE" },
  "add bookmark": { type: "BOOKMARK_PAGE" },
  "open bookmarks": { type: "OPEN_BOOKMARKS" },
  "bookmarks": { type: "OPEN_BOOKMARKS" },
  "show bookmarks": { type: "OPEN_BOOKMARKS" },

  // --- History ---
  "open history": { type: "OPEN_HISTORY" },
  "history": { type: "OPEN_HISTORY" },
  "show history": { type: "OPEN_HISTORY" },
  "browser history": { type: "OPEN_HISTORY" },

  // --- Downloads ---
  "open downloads": { type: "OPEN_DOWNLOADS" },
  "downloads": { type: "OPEN_DOWNLOADS" },
  "show downloads": { type: "OPEN_DOWNLOADS" },

  // --- Copy ---
  "copy url": { type: "COPY_URL" },
  "copy link": { type: "COPY_URL" },
  "copy page url": { type: "COPY_URL" },
  "copy address": { type: "COPY_URL" },
  "copy title": { type: "COPY_TITLE" },
  "copy page title": { type: "COPY_TITLE" },

  // --- Fullscreen ---
  "fullscreen": { type: "TOGGLE_FULLSCREEN" },
  "full screen": { type: "TOGGLE_FULLSCREEN" },
  "toggle fullscreen": { type: "TOGGLE_FULLSCREEN" },
  "exit fullscreen": { type: "EXIT_FULLSCREEN" },

  // --- Media Controls ---
  "play": { type: "MEDIA_PLAY_PAUSE" },
  "pause": { type: "MEDIA_PLAY_PAUSE" },
  "play pause": { type: "MEDIA_PLAY_PAUSE" },
  "play video": { type: "MEDIA_PLAY_PAUSE" },
  "pause video": { type: "MEDIA_PLAY_PAUSE" },
  "mute video": { type: "MEDIA_MUTE" },
  "mute audio": { type: "MEDIA_MUTE" },
  "unmute video": { type: "MEDIA_UNMUTE" },
  "unmute audio": { type: "MEDIA_UNMUTE" },
  "next video": { type: "MEDIA_NEXT" },
  "skip video": { type: "MEDIA_NEXT" },

  // --- Find on Page ---
  "find on page": { type: "FIND_ON_PAGE", query: "" },
  "find": { type: "FIND_ON_PAGE", query: "" },

  // --- Dev Tools ---
  "developer tools": { type: "OPEN_DEVTOOLS" },
  "open dev tools": { type: "OPEN_DEVTOOLS" },
  "open developer tools": { type: "OPEN_DEVTOOLS" },
  "devtools": { type: "OPEN_DEVTOOLS" },
  "inspect": { type: "OPEN_DEVTOOLS" },

  // --- Settings / Extensions ---
  "open settings": { type: "OPEN_SETTINGS" },
  "chrome settings": { type: "OPEN_SETTINGS" },
  "open extensions": { type: "OPEN_EXTENSIONS" },
  "extensions": { type: "OPEN_EXTENSIONS" },

  "close tab": { type: "CLOSE_TAB" },
  "close tabs": { type: "CLOSE_OTHER_TABS" },
  "close other tabs": { type: "CLOSE_OTHER_TABS" },
  "summarize page": { type: "SUMMARIZE_PAGE" },
  "summarize video": { type: "SUMMARIZE_PAGE" },
  "summarize article": { type: "SUMMARIZE_PAGE" },
  "what is this video about": { type: "SUMMARIZE_PAGE" },
  "extract topics": { type: "EXTRACT_TOPICS" },
  "extract key facts": { type: "EXTRACT_TOPICS" },
  "extract trending topics": { type: "EXTRACT_TOPICS" },
  "extract notes": { type: "EXTRACT_NOTES" },
  "extract key points": { type: "EXTRACT_NOTES" },
  "extract action items": { type: "EXTRACT_NOTES" },
  "extract skills": { type: "EXTRACT_NOTES" },
  "explain repository": { type: "EXPLAIN_REPOSITORY" },
  "show project overview": { type: "SHOW_PROJECT_OVERVIEW" },
  "get tech stack": { type: "EXTRACT_TECH_STACK" },
  "extract solution": { type: "EXTRACT_SOLUTION" },
  "extract features": { type: "EXTRACT_PRODUCT_FEATURES" },
  "analyze open tabs": { type: "ANALYZE_OPEN_TABS" }
};

chrome.runtime.onInstalled.addListener((details) => {
  console.log("Jarvis Browser Copilot installed.");
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  }
});

// Keyboard shortcut handler (Ctrl + Shift + J)
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "open-command-palette") return;

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) return;

  // Notify content script so the page UI layer can open a command palette overlay.
  chrome.tabs.sendMessage(activeTab.id, { type: "JARVIS_OPEN_COMMAND_PALETTE" });
  await addToHistory({ source: "shortcut", command: "open-command-palette" });
});

// Central message router for popup, command palette, and content scripts.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, data: result }))
    .catch((error) => {
      console.error("[Jarvis] Message handling failed:", error);
      sendResponse({ ok: false, error: error.message || "Unknown error" });
    });

  // Keep the message channel open for async response.
  return true;
});

async function handleMessage(message, sender) {
  const { type, payload = {} } = message || {};

  switch (type) {
    case "EXECUTE_COMMAND_TEXT":
      return executeCommandText(payload.commandText, sender);

    case "OPEN_WEBSITE":
      return openWebsite(payload.url);

    case "SEARCH_QUERY":
      return searchQuery(payload.query);

    case "GET_TABS":
      return getTabs();

    case "CLOSE_TAB":
      return closeTab(payload.tabId, sender);

    case "CLOSE_OTHER_TABS":
      return closeOtherTabs(payload.keepTabId, sender);

    case "SWITCH_TAB":
      return switchTab(payload.tabId);

    case "DUPLICATE_TAB":
      return duplicateTab(payload.tabId, sender);

    case "PIN_TAB":
      return pinTab(payload.tabId, payload.pinned);

    case "GET_COMMAND_HISTORY":
      return getHistory();

    case "CLEAR_COMMAND_HISTORY":
      await chrome.storage.local.remove(JARVIS_HISTORY_KEY);
      return { cleared: true };

    case "GET_ACTIVE_PAGE_INSIGHTS":
      return getActivePageInsights();

    case "GET_CONTEXT_COMMAND_SUGGESTIONS":
      return getActiveContextCommandSuggestions();

    case "GET_ACTIVE_PAGE_SUMMARY":
      return getActivePageSummary();

    case "ASK_ABOUT_SELECTION": {
      const { selectedText, question } = message.payload || {};
      if (!selectedText) return { error: "No text selected." };

      const prompt  = (question && question.trim()) ? question.trim() : "Explain this passage briefly.";
      const passage = selectedText.slice(0, 2000);

      // Tier 1 — Groq (fast, accurate, focused on the selection only)
      const groqKeyS = await getGroqKey();
      if (groqKeyS) {
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 15000);
          const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${groqKeyS}` },
            body: JSON.stringify({
              model: "llama-3.3-70b-versatile",
              messages: [
                {
                  role: "system",
                  content:
                    "You are Jarvis. The user has highlighted a passage on a web page. " +
                    "Answer their question based ONLY on the selected passage below. " +
                    "Be accurate, direct, and concise (2-3 sentences, under 60 words). " +
                    "Do not add information beyond what is in the passage."
                },
                { role: "user", content: `Selected passage:\n"${passage}"\n\nQuestion: ${prompt}` }
              ],
              max_tokens: 150,
              temperature: 0.2
            }),
            signal: controller.signal
          });
          clearTimeout(t);
          if (res.ok) {
            const data = await res.json();
            const answer = data.choices?.[0]?.message?.content?.trim();
            if (answer) return { answer };
          }
        } catch (e) {
          console.warn("[Jarvis] ASK_ABOUT_SELECTION Groq error:", e.message);
        }
      }

      // Tier 2 — Gemini fallback
      const geminiKeyS = await getGeminiKey();
      if (!geminiKeyS) return { error: "No AI key available. Please add a key in AI Settings." };
      const fallbackAnswer = await self.JarvisApiService.askGemini(
        prompt,
        { summary: `Selected passage:\n"${passage}"` },
        geminiKeyS
      );
      return { answer: fallbackAnswer };
    }

    case "CHAT_WITH_AI": {
      // Build rich page context for grounding the AI answer.
      let pageContext = { title: "", url: "", summary: "", metrics: [] };
      try {
        const activeTabId = await getRequiredActiveTabId();
        const [tabInfo] = await chrome.tabs.query({ active: true, currentWindow: true });
        pageContext.title = tabInfo?.title || "";
        pageContext.url   = tabInfo?.url   || "";

        const insights = await getActivePageInsights();
        if (Array.isArray(insights?.contextualMetrics)) {
          pageContext.metrics = insights.contextualMetrics;
        }

        // Prefer full page text for richer AI grounding; fall back to local summary.
        try {
          const textRes = await chrome.tabs.sendMessage(activeTabId, { type: "GET_PAGE_TEXT" });
          const raw = (textRes?.text || "").split(/\s+/).slice(0, 1800).join(" ");
          pageContext.summary = raw || "";
        } catch (_) {
          const summaryRes = await chrome.tabs.sendMessage(activeTabId, { type: "GET_PAGE_SUMMARY" });
          let rawSummary = summaryRes?.summary || "";
          rawSummary = rawSummary
            .split("\n")
            .map(l => l.trim())
            .filter(l =>
              l.length > 0 &&
              !/^https?:\/\//i.test(l) &&
              !/^-{3,}/.test(l) &&
              !/forms\.gle|adjust\.com/i.test(l) &&
              !/disclaimer|copyright|solely for/i.test(l)
            )
            .join("\n");
          pageContext.summary = rawSummary;
        }
      } catch (_) { /* best-effort context — proceed even if partial */ }

      const question = message.payload?.question || "";

      // Tier 1 — Groq / Llama 3.3 70B (free, high accuracy)
      const groqKey = await getGroqKey();
      if (groqKey) {
        try {
          const answer = await self.JarvisApiService.askGroq(question, pageContext, groqKey);
          return { answer };
        } catch (e) {
          console.warn("[Jarvis] Groq chat error:", e.message);
          if (e.message.includes("Invalid Groq")) throw e;
        }
      }

      // Tier 2 — Gemini 2.0 Flash (free default key)
      const geminiKey = await getGeminiKey();
      if (!geminiKey) throw new Error("NO_GEMINI_KEY");

      const answer = await self.JarvisApiService.askGemini(question, pageContext, geminiKey);
      return { answer };
    }

    case "ANALYZE_OPEN_TABS":
      return analyzeOpenTabs();

    case "NEW_TAB":
      return chrome.tabs.create({}).then((tab) => ({ tabId: tab.id, message: "Opened a new tab." }));

    case "NEW_WINDOW":
      return chrome.windows.create({}).then((win) => ({ windowId: win.id, message: "Opened a new window." }));

    case "GO_BACK": {
      const tab = await getRequiredActiveTab();
      if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
        return { message: "Can't navigate back on browser pages." };
      }
      try { await chrome.tabs.goBack(tab.id); } catch (_) {}
      return { message: "Navigated back." };
    }

    case "GO_FORWARD": {
      const tab = await getRequiredActiveTab();
      if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
        return { message: "Can't navigate forward on browser pages." };
      }
      try { await chrome.tabs.goForward(tab.id); } catch (_) {}
      return { message: "Navigated forward." };
    }

    case "REFRESH_PAGE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.reload(tabId);
      return { message: "Page refreshed." };
    }

    case "ZOOM_IN": {
      const tabId = await getRequiredActiveTabId();
      const msg = await adjustZoom(tabId, 0.1);
      return { message: msg };
    }

    case "ZOOM_OUT": {
      const tabId = await getRequiredActiveTabId();
      const msg = await adjustZoom(tabId, -0.1);
      return { message: msg };
    }

    case "ZOOM_RESET": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.setZoom(tabId, 0);
      return { message: "Zoom reset to 100%." };
    }

    case "MUTE_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(t.id, { muted: true });
      return { message: "Tab muted." };
    }

    case "UNMUTE_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(t.id, { muted: false });
      return { message: "Tab unmuted." };
    }

    case "BOOKMARK_PAGE": {
      const tab = await getRequiredActiveTab();
      await chrome.bookmarks.create({ title: tab.title || "Bookmarked page", url: tab.url });
      return { message: `Bookmarked: ${tab.title || tab.url}` };
    }

    case "OPEN_BOOKMARKS":
      await chrome.tabs.create({ url: "chrome://bookmarks" });
      return { message: "Opened bookmarks manager." };

    case "OPEN_HISTORY":
      await chrome.tabs.create({ url: "chrome://history" });
      return { message: "Opened browser history." };

    case "OPEN_DOWNLOADS":
      await chrome.tabs.create({ url: "chrome://downloads" });
      return { message: "Opened downloads page." };

    case "OPEN_SETTINGS":
      await chrome.tabs.create({ url: "chrome://settings" });
      return { message: "Opened Chrome settings." };

    case "OPEN_EXTENSIONS":
      await chrome.tabs.create({ url: "chrome://extensions" });
      return { message: "Opened extensions page." };

    case "SCROLL_DOWN":
    case "SCROLL_UP":
    case "SCROLL_TOP":
    case "SCROLL_BOTTOM":
    case "SCROLL_DOWN_PAGE":
    case "SCROLL_UP_PAGE":
    case "FIND_ON_PAGE":
    case "COPY_URL":
    case "COPY_TITLE":
    case "TOGGLE_FULLSCREEN":
    case "EXIT_FULLSCREEN":
    case "MEDIA_PLAY_PAUSE":
    case "MEDIA_MUTE":
    case "MEDIA_UNMUTE":
    case "MEDIA_NEXT": {
      const tabId = await getRequiredActiveTabId();
      const res = await chrome.tabs.sendMessage(tabId, { type, ...payload });
      return res || { ok: true };
    }

    case "NEXT_TAB": {
      const result = await switchToAdjacentTab(1);
      return result;
    }

    case "PREV_TAB": {
      const result = await switchToAdjacentTab(-1);
      return result;
    }

    case "REOPEN_CLOSED_TAB": {
      const sessions = await chrome.sessions.getRecentlyClosed({ maxResults: 1 });
      if (!sessions.length) return { message: "No recently closed tabs to restore." };
      const entry = sessions[0];
      await chrome.sessions.restore(entry.tab?.sessionId || entry.window?.sessionId);
      return { message: "Restored the last closed tab." };
    }

    case "JARVIS_SPEAK": {
      const text = payload?.text;
      if (text && typeof text === "string") {
        chrome.tts.speak(text.trim(), { rate: 1.1, volume: 1.0, enqueue: false });
      }
      return { ok: true };
    }

    default:
      throw new Error(`Unsupported message type: ${type}`);
  }
}

async function executeCommandText(commandText, sender) {
  if (!commandText || typeof commandText !== "string") {
    throw new Error("Command text is required.");
  }

  const parsed = parseNaturalCommand(commandText);
  if (!parsed) {
    throw new Error("Command not recognized.");
  }

  switch (parsed.type) {
    case "OPEN_WEBSITE": {
      const result = await openWebsite(parsed.url);
      return { action: "OPEN_WEBSITE", ...result };
    }

    case "SEARCH_QUERY": {
      const result = await searchQuery(parsed.query);
      return { action: "SEARCH_QUERY", query: parsed.query, ...result };
    }

    case "CLOSE_TAB": {
      const result = await closeTab(parsed.tabId, sender);
      return { action: "CLOSE_TAB", ...result };
    }

    case "CLOSE_OTHER_TABS": {
      const result = await closeOtherTabs(parsed.keepTabId, sender);
      return { action: "CLOSE_OTHER_TABS", ...result };
    }

    case "SUMMARIZE_PAGE": {
      const tab = await getRequiredActiveTab();
      let summary = null;

      // Tier 0 — Groq / Llama 3.3 70B (free, high accuracy)
      const groqKeyForSummary = await getGroqKey();
      if (groqKeyForSummary) {
        try {
          const textRes = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_TEXT" });
          const text = (textRes?.text || "").trim();
          if (text) summary = await self.JarvisApiService.summarizeWithGroq(text, groqKeyForSummary);
        } catch (e) {
          console.warn("[Jarvis] Groq summarization failed:", e.message);
        }
      }

      const tabUrl = tab.url ? new URL(tab.url) : null;
      const isWikiMainPage = tabUrl &&
        tabUrl.hostname.includes("wikipedia.org") &&
        /^\/wiki\/main_page$/i.test(tabUrl.pathname);

      // YouTube is a client-side SPA — Jina Reader fetches server-rendered
      // HTML which does not contain the actual video description. Skip Jina
      // and go straight to DOM extraction via GET_PAGE_SUMMARY.
      const isYouTube = tabUrl && tabUrl.hostname.includes("youtube.com");

      if (isYouTube) {
        try {
          const res = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_SUMMARY" });
          summary = res?.summary || null;
        } catch (e) {
          console.warn("[Jarvis] YouTube DOM extraction failed:", e.message);
        }
      }

      // Wikipedia Main Page — DOM-section extractor in content.js handles it.
      // Skip REST API ("Main_Page" is not an article) and Jina Reader
      // (would return the same mixed multi-article content).
      if (!summary && isWikiMainPage) {
        try {
          const res = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_SUMMARY" });
          summary = res?.summary || null;
        } catch (e) {
          console.warn("[Jarvis] Wikipedia Main Page DOM extraction failed:", e.message);
        }
      }

      // Tier 1 — Wikipedia article pages: official REST API, no key, editorial quality.
      if (!summary && tabUrl && tabUrl.hostname.includes("wikipedia.org") && !isWikiMainPage) {
        try {
          const title = decodeURIComponent(tabUrl.pathname.replace(/^\/wiki\//, ""));
          summary = await self.JarvisApiService.fetchWikipediaSummary(title);
        } catch (e) {
          console.warn("[Jarvis] Wikipedia API failed, falling back:", e.message);
        }
      }

      // Tier 2 — Jina AI Reader: free, no key, returns clean article text.
      //           Skip for YouTube (SPA — Jina can't read it) and Wikipedia Main Page.
      if (!summary && tab.url && !isWikiMainPage && !isYouTube) {
        try {
          const cleanText = await self.JarvisApiService.fetchJinaReaderText(tab.url);
          const localRes = await chrome.tabs.sendMessage(tab.id, {
            type: "SUMMARIZE_GIVEN_TEXT",
            text: cleanText
          });
          summary = localRes?.summary || null;
        } catch (e) {
          console.warn("[Jarvis] Jina Reader fallback:", e.message);
        }
      }

      // Tier 3 — Local NLP on raw DOM text (always works offline).
      if (!summary) {
        const localRes = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_SUMMARY" });
        summary = localRes?.summary || "";
      }

      if (!summary) throw new Error("Unable to summarize the active page.");
      await addToHistory({ command: "SUMMARIZE_PAGE" });
      return { action: "SUMMARIZE_PAGE", summary };
    }

    case "EXTRACT_TOPICS": {
      const tab = await getRequiredActiveTab();
      let topics = null;
      let sourceText = null;

      const tabUrl2 = tab.url ? new URL(tab.url) : null;
      const isWikiMainPage2 = tabUrl2 &&
        tabUrl2.hostname.includes("wikipedia.org") &&
        /^\/wiki\/main_page$/i.test(tabUrl2.pathname);

      // Wikipedia Main Page — topics come from the Featured Article section only
      // (extracted by the section-aware DOM extractor in content.js via insights).
      if (isWikiMainPage2) {
        const insights = await getActivePageInsights();
        topics = Array.isArray(insights?.topics) ? insights.topics : [];
      }

      // Tier 1 — Wikipedia article pages: REST API (no key).
      if (!topics && tabUrl2 && tabUrl2.hostname.includes("wikipedia.org") && !isWikiMainPage2) {
        try {
          const title = decodeURIComponent(tabUrl2.pathname.replace(/^\/wiki\//, ""));
          sourceText = await self.JarvisApiService.fetchWikipediaSummary(title);
        } catch (e) {
          console.warn("[Jarvis] Wikipedia topics fallback:", e.message);
        }
      }

      // Tier 2 — Groq for topic source text (free, fast).
      if (!topics && !sourceText) {
        const groqKey = await getGroqKey();
        if (groqKey) {
          try {
            const pageTextRes = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_TEXT" });
            sourceText = await self.JarvisApiService.summarizeWithGroq(pageTextRes?.text || "", groqKey);
          } catch (e) {
            console.warn("[Jarvis] Groq topics source failed:", e.message);
          }
        }
      }

      // Tier 3 — Jina Reader clean text (free, no key).
      //           Skip for Wikipedia Main Page (same mixed content problem).
      if (!topics && !sourceText && tab.url && !isWikiMainPage2) {
        try {
          sourceText = await self.JarvisApiService.fetchJinaReaderText(tab.url);
        } catch (e) {
          console.warn("[Jarvis] Jina topics fallback:", e.message);
        }
      }

      if (!topics) {
        if (sourceText) {
          topics = self.JarvisApiService.extractTopicsFromText(sourceText, 6);
        } else {
          // Tier 4 — local NLP on raw DOM text.
          const insights = await getActivePageInsights();
          topics = Array.isArray(insights?.topics) ? insights.topics : [];
        }
      }

      const message = topics.length > 0 ? topics.join(", ") : "No clear topics detected.";
      await addToHistory({ command: "EXTRACT_TOPICS" });
      return { action: "EXTRACT_TOPICS", message };
    }

    case "EXPLAIN_REPOSITORY": {
      const insights = await getActivePageInsights();
      const summary = await getActivePageSummary();
      const message = buildRepositoryExplanation(insights, summary);
      await addToHistory({ command: "EXPLAIN_REPOSITORY" });
      return { action: "EXPLAIN_REPOSITORY", message };
    }

    case "SHOW_PROJECT_OVERVIEW": {
      const insights = await getActivePageInsights();
      const summary = await getActivePageSummary();
      const message = buildProjectOverview(insights, summary);
      await addToHistory({ command: "SHOW_PROJECT_OVERVIEW" });
      return { action: "SHOW_PROJECT_OVERVIEW", message };
    }

    case "EXTRACT_NOTES": {
      const insights = await getActivePageInsights();
      const summary = await getActivePageSummary();
      const message = buildExtractedNotes(insights, summary);
      await addToHistory({ command: "EXTRACT_NOTES" });
      return { action: "EXTRACT_NOTES", message };
    }

    case "ANALYZE_OPEN_TABS": {
      const result = await analyzeOpenTabs();
      await addToHistory({ command: "ANALYZE_OPEN_TABS" });
      return { action: "ANALYZE_OPEN_TABS", ...result };
    }

    case "EXTRACT_TECH_STACK": {
      const activeTabId = await getRequiredActiveTabId();
      const res = await chrome.tabs.sendMessage(activeTabId, { type: "GET_TECH_STACK" });
      await addToHistory({ command: "EXTRACT_TECH_STACK" });
      return { action: "EXTRACT_TECH_STACK", message: res?.result || "Unable to extract tech stack." };
    }

    case "EXTRACT_SOLUTION": {
      const activeTabId = await getRequiredActiveTabId();
      const res = await chrome.tabs.sendMessage(activeTabId, { type: "GET_ACCEPTED_SOLUTION" });
      await addToHistory({ command: "EXTRACT_SOLUTION" });
      return { action: "EXTRACT_SOLUTION", message: res?.result || "No solution found on this page." };
    }

    case "EXTRACT_PRODUCT_FEATURES": {
      const activeTabId = await getRequiredActiveTabId();
      const res = await chrome.tabs.sendMessage(activeTabId, { type: "GET_PRODUCT_FEATURES" });
      await addToHistory({ command: "EXTRACT_PRODUCT_FEATURES" });
      return { action: "EXTRACT_PRODUCT_FEATURES", message: res?.result || "Unable to extract product features." };
    }

    // -----------------------------------------------------------------------
    // Tab management
    // -----------------------------------------------------------------------
    case "NEW_TAB": {
      const tab = await chrome.tabs.create({});
      await addToHistory({ command: "NEW_TAB" });
      return { action: "NEW_TAB", tabId: tab.id, message: "Opened a new tab." };
    }

    case "NEW_WINDOW": {
      const win = await chrome.windows.create({});
      await addToHistory({ command: "NEW_WINDOW" });
      return { action: "NEW_WINDOW", windowId: win.id, message: "Opened a new window." };
    }

    case "REOPEN_CLOSED_TAB": {
      const sessions = await chrome.sessions.getRecentlyClosed({ maxResults: 1 });
      if (!sessions.length) return { action: "REOPEN_CLOSED_TAB", message: "No recently closed tabs to restore." };
      const entry = sessions[0];
      await chrome.sessions.restore(entry.tab?.sessionId || entry.window?.sessionId);
      await addToHistory({ command: "REOPEN_CLOSED_TAB" });
      return { action: "REOPEN_CLOSED_TAB", message: "Restored the last closed tab." };
    }

    case "NEXT_TAB": {
      const result = await switchToAdjacentTab(1);
      await addToHistory({ command: "NEXT_TAB" });
      return { action: "NEXT_TAB", ...result };
    }

    case "PREV_TAB": {
      const result = await switchToAdjacentTab(-1);
      await addToHistory({ command: "PREV_TAB" });
      return { action: "PREV_TAB", ...result };
    }

    case "GO_TO_TAB_N": {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const idx = parsed.index;
      if (idx < 0 || idx >= tabs.length) {
        throw new Error(`Tab ${idx + 1} does not exist (${tabs.length} tabs open).`);
      }
      await chrome.tabs.update(tabs[idx].id, { active: true });
      await addToHistory({ command: "GO_TO_TAB_N", input: idx + 1 });
      return { action: "GO_TO_TAB_N", tabId: tabs[idx].id, message: `Switched to tab ${idx + 1}: ${tabs[idx].title}` };
    }

    case "MUTE_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(t.id, { muted: true });
      await addToHistory({ command: "MUTE_TAB" });
      return { action: "MUTE_TAB", message: "Tab muted." };
    }

    case "UNMUTE_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(t.id, { muted: false });
      await addToHistory({ command: "UNMUTE_TAB" });
      return { action: "UNMUTE_TAB", message: "Tab unmuted." };
    }

    case "UNPIN_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(t.id, { pinned: false });
      await addToHistory({ command: "UNPIN_TAB" });
      return { action: "UNPIN_TAB", message: "Tab unpinned." };
    }

    case "PIN_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.update(t.id, { pinned: true });
      await addToHistory({ command: "PIN_TAB" });
      return { action: "PIN_TAB", message: "Tab pinned." };
    }

    case "DUPLICATE_TAB": {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      const dup = await chrome.tabs.duplicate(t.id);
      await addToHistory({ command: "DUPLICATE_TAB" });
      return { action: "DUPLICATE_TAB", tabId: dup?.id, message: "Tab duplicated." };
    }

    // -----------------------------------------------------------------------
    // Page navigation
    // -----------------------------------------------------------------------
    case "GO_BACK": {
      const tab = await getRequiredActiveTab();
      if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
        return { action: "GO_BACK", message: "Can't navigate back on browser pages." };
      }
      try { await chrome.tabs.goBack(tab.id); } catch (_) {}
      await addToHistory({ command: "GO_BACK" });
      return { action: "GO_BACK", message: "Navigated back." };
    }

    case "GO_FORWARD": {
      const tab = await getRequiredActiveTab();
      if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
        return { action: "GO_FORWARD", message: "Can't navigate forward on browser pages." };
      }
      try { await chrome.tabs.goForward(tab.id); } catch (_) {}
      await addToHistory({ command: "GO_FORWARD" });
      return { action: "GO_FORWARD", message: "Navigated forward." };
    }

    case "REFRESH_PAGE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.reload(tabId);
      await addToHistory({ command: "REFRESH_PAGE" });
      return { action: "REFRESH_PAGE", message: "Page refreshed." };
    }

    case "HARD_RELOAD": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.reload(tabId, { bypassCache: true });
      await addToHistory({ command: "HARD_RELOAD" });
      return { action: "HARD_RELOAD", message: "Hard reload complete (cache cleared)." };
    }

    case "STOP_LOADING": {
      const tabId = await getRequiredActiveTabId();
      try {
        await chrome.scripting.executeScript({ target: { tabId }, func: () => window.stop() });
      } catch (_) {
        // chrome:// pages don't allow scripting — ignore silently
      }
      await addToHistory({ command: "STOP_LOADING" });
      return { action: "STOP_LOADING", message: "Page loading stopped." };
    }

    // -----------------------------------------------------------------------
    // Zoom
    // -----------------------------------------------------------------------
    case "ZOOM_IN": {
      const tabId = await getRequiredActiveTabId();
      const message = await adjustZoom(tabId, 0.1);
      await addToHistory({ command: "ZOOM_IN" });
      return { action: "ZOOM_IN", message };
    }

    case "ZOOM_OUT": {
      const tabId = await getRequiredActiveTabId();
      const message = await adjustZoom(tabId, -0.1);
      await addToHistory({ command: "ZOOM_OUT" });
      return { action: "ZOOM_OUT", message };
    }

    case "ZOOM_RESET": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.setZoom(tabId, 0);
      await addToHistory({ command: "ZOOM_RESET" });
      return { action: "ZOOM_RESET", message: "Zoom reset to 100%." };
    }

    // -----------------------------------------------------------------------
    // Bookmarks
    // -----------------------------------------------------------------------
    case "BOOKMARK_PAGE": {
      const tab = await getRequiredActiveTab();
      await chrome.bookmarks.create({ title: tab.title || "Bookmarked page", url: tab.url });
      await addToHistory({ command: "BOOKMARK_PAGE", input: tab.url });
      return { action: "BOOKMARK_PAGE", message: `Bookmarked: ${tab.title || tab.url}` };
    }

    case "OPEN_BOOKMARKS": {
      await chrome.tabs.create({ url: "chrome://bookmarks" });
      await addToHistory({ command: "OPEN_BOOKMARKS" });
      return { action: "OPEN_BOOKMARKS", message: "Opened bookmarks manager." };
    }

    // -----------------------------------------------------------------------
    // History / Downloads / Settings / Extensions
    // -----------------------------------------------------------------------
    case "OPEN_HISTORY": {
      await chrome.tabs.create({ url: "chrome://history" });
      await addToHistory({ command: "OPEN_HISTORY" });
      return { action: "OPEN_HISTORY", message: "Opened browser history." };
    }

    case "OPEN_DOWNLOADS": {
      await chrome.tabs.create({ url: "chrome://downloads" });
      await addToHistory({ command: "OPEN_DOWNLOADS" });
      return { action: "OPEN_DOWNLOADS", message: "Opened downloads page." };
    }

    case "OPEN_SETTINGS": {
      await chrome.tabs.create({ url: "chrome://settings" });
      await addToHistory({ command: "OPEN_SETTINGS" });
      return { action: "OPEN_SETTINGS", message: "Opened Chrome settings." };
    }

    case "OPEN_EXTENSIONS": {
      await chrome.tabs.create({ url: "chrome://extensions" });
      await addToHistory({ command: "OPEN_EXTENSIONS" });
      return { action: "OPEN_EXTENSIONS", message: "Opened extensions page." };
    }

    // -----------------------------------------------------------------------
    // Page-level actions (delegated to content script)
    // -----------------------------------------------------------------------
    case "SCROLL_DOWN": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "SCROLL_DOWN" });
      await addToHistory({ command: "SCROLL_DOWN" });
      return { action: "SCROLL_DOWN", message: "Scrolled down." };
    }

    case "SCROLL_UP": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "SCROLL_UP" });
      await addToHistory({ command: "SCROLL_UP" });
      return { action: "SCROLL_UP", message: "Scrolled up." };
    }

    case "SCROLL_TOP": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "SCROLL_TOP" });
      await addToHistory({ command: "SCROLL_TOP" });
      return { action: "SCROLL_TOP", message: "Scrolled to top." };
    }

    case "SCROLL_BOTTOM": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "SCROLL_BOTTOM" });
      await addToHistory({ command: "SCROLL_BOTTOM" });
      return { action: "SCROLL_BOTTOM", message: "Scrolled to bottom." };
    }

    case "SCROLL_DOWN_PAGE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "SCROLL_DOWN_PAGE" });
      await addToHistory({ command: "SCROLL_DOWN_PAGE" });
      return { action: "SCROLL_DOWN_PAGE", message: "Scrolled down one page." };
    }

    case "SCROLL_UP_PAGE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "SCROLL_UP_PAGE" });
      await addToHistory({ command: "SCROLL_UP_PAGE" });
      return { action: "SCROLL_UP_PAGE", message: "Scrolled up one page." };
    }

    case "FIND_ON_PAGE": {
      const tabId = await getRequiredActiveTabId();
      const query = parsed.query || "";
      await chrome.tabs.sendMessage(tabId, { type: "FIND_ON_PAGE", query });
      await addToHistory({ command: "FIND_ON_PAGE", input: query });
      return { action: "FIND_ON_PAGE", message: query ? `Finding "${query}" on page.` : "Opened find bar." };
    }

    case "COPY_URL": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "COPY_URL" });
      await addToHistory({ command: "COPY_URL" });
      return { action: "COPY_URL", message: "Page URL copied to clipboard." };
    }

    case "COPY_TITLE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "COPY_TITLE" });
      await addToHistory({ command: "COPY_TITLE" });
      return { action: "COPY_TITLE", message: "Page title copied to clipboard." };
    }

    case "TOGGLE_FULLSCREEN": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "TOGGLE_FULLSCREEN" });
      await addToHistory({ command: "TOGGLE_FULLSCREEN" });
      return { action: "TOGGLE_FULLSCREEN", message: "Toggled fullscreen." };
    }

    case "EXIT_FULLSCREEN": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "EXIT_FULLSCREEN" });
      await addToHistory({ command: "EXIT_FULLSCREEN" });
      return { action: "EXIT_FULLSCREEN", message: "Exited fullscreen." };
    }

    case "MEDIA_PLAY_PAUSE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "MEDIA_PLAY_PAUSE" });
      await addToHistory({ command: "MEDIA_PLAY_PAUSE" });
      return { action: "MEDIA_PLAY_PAUSE", message: "Toggled media play/pause." };
    }

    case "MEDIA_MUTE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "MEDIA_MUTE" });
      await addToHistory({ command: "MEDIA_MUTE" });
      return { action: "MEDIA_MUTE", message: "Muted media." };
    }

    case "MEDIA_UNMUTE": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "MEDIA_UNMUTE" });
      await addToHistory({ command: "MEDIA_UNMUTE" });
      return { action: "MEDIA_UNMUTE", message: "Unmuted media." };
    }

    case "MEDIA_NEXT": {
      const tabId = await getRequiredActiveTabId();
      await chrome.tabs.sendMessage(tabId, { type: "MEDIA_NEXT" });
      await addToHistory({ command: "MEDIA_NEXT" });
      return { action: "MEDIA_NEXT", message: "Skipped to next media." };
    }

    case "OPEN_DEVTOOLS": {
      // DevTools cannot be opened programmatically by extensions in MV3.
      // We inform the user to use the keyboard shortcut instead.
      return { action: "OPEN_DEVTOOLS", message: "Press F12 or Ctrl+Shift+I to open Developer Tools (extensions cannot open DevTools directly)." };
    }

    default:
      throw new Error("Unsupported parsed command.");
  }
}

async function openWebsite(url) {
  if (!url || typeof url !== "string") {
    throw new Error("A valid URL is required.");
  }

  const normalizedUrl = normalizeUrl(url.trim());
  const tab = await chrome.tabs.create({ url: normalizedUrl });
  await addToHistory({ command: "OPEN_WEBSITE", input: normalizedUrl });
  return { tabId: tab.id, url: tab.url };
}

async function searchQuery(query) {
  if (!query || typeof query !== "string") {
    throw new Error("A search query is required.");
  }

  const encoded = encodeURIComponent(query.trim());
  const url = `https://www.google.com/search?q=${encoded}`;
  const tab = await chrome.tabs.create({ url });
  await addToHistory({ command: "SEARCH_QUERY", input: query.trim() });
  return { tabId: tab.id, url };
}

async function getTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  return tabs.map((tab) => ({
    id: tab.id,
    title: tab.title,
    url: tab.url,
    active: tab.active,
    pinned: tab.pinned
  }));
}

async function closeTab(tabId, sender) {
  const idToClose = await resolveTabId(tabId, sender);
  await chrome.tabs.remove(idToClose);
  await addToHistory({ command: "CLOSE_TAB", input: idToClose });
  return { closed: idToClose };
}

async function closeOtherTabs(keepTabId, sender) {
  const activeKeepTabId = await resolveTabId(keepTabId, sender);
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const tabsToClose = tabs
    .filter((tab) => typeof tab.id === "number" && tab.id !== activeKeepTabId)
    .map((tab) => tab.id);

  if (tabsToClose.length > 0) {
    await chrome.tabs.remove(tabsToClose);
  }

  await addToHistory({ command: "CLOSE_OTHER_TABS", input: activeKeepTabId });
  return { kept: activeKeepTabId, closedCount: tabsToClose.length };
}

async function switchTab(tabId) {
  if (typeof tabId !== "number") {
    throw new Error("A numeric tabId is required to switch tabs.");
  }

  await chrome.tabs.update(tabId, { active: true });
  await addToHistory({ command: "SWITCH_TAB", input: tabId });
  return { activeTabId: tabId };
}

async function duplicateTab(tabId, sender) {
  const idToDuplicate = await resolveTabId(tabId, sender);
  const duplicated = await chrome.tabs.duplicate(idToDuplicate);
  await addToHistory({ command: "DUPLICATE_TAB", input: idToDuplicate });
  return { originalTabId: idToDuplicate, duplicatedTabId: duplicated?.id };
}

async function pinTab(tabId, pinned = true) {
  if (typeof tabId !== "number") {
    throw new Error("A numeric tabId is required to pin/unpin a tab.");
  }

  const updated = await chrome.tabs.update(tabId, { pinned: Boolean(pinned) });
  await addToHistory({ command: "PIN_TAB", input: { tabId, pinned: Boolean(pinned) } });
  return { tabId: updated.id, pinned: updated.pinned };
}

async function getActivePageInsights() {
  const activeTabId = await getRequiredActiveTabId();
  const response = await chrome.tabs.sendMessage(activeTabId, { type: "GET_PAGE_INSIGHTS" });
  return response;
}

async function getActiveContextCommandSuggestions() {
  const activeTabId = await getRequiredActiveTabId();
  const response = await chrome.tabs.sendMessage(activeTabId, { type: "GET_CONTEXT_COMMAND_SUGGESTIONS" });
  return response || { pageContext: "general", suggestions: [] };
}

async function getActivePageSummary() {
  const activeTabId = await getRequiredActiveTabId();
  const response = await chrome.tabs.sendMessage(activeTabId, { type: "GET_PAGE_SUMMARY" });
  if (!response?.summary) {
    throw new Error("Unable to summarize the active page.");
  }

  return response.summary;
}

async function analyzeOpenTabs() {
  // Collect all tabs and keep only normal web pages where content scripts can run.
  const allTabs = await chrome.tabs.query({});
  const analyzableTabs = allTabs.filter((tab) => isAnalyzableUrl(tab.url));

  const tabDocs = await Promise.all(
    analyzableTabs.map(async (tab) => {
      try {
        // One message per tab keeps research mode fast and reduces duplicate extraction.
        const data = await chrome.tabs.sendMessage(tab.id, { type: "GET_PAGE_RESEARCH_DATA" });
        const text = data?.text || "";
        const insights = data?.insights || {};

        return {
          tabId: tab.id,
          title: data?.title || tab.title || "Untitled",
          url: tab.url,
          text,
          topics: Array.isArray(insights?.topics) ? insights.topics : []
        };
      } catch (_error) {
        // Ignore tabs where script injection or messaging fails.
        return null;
      }
    })
  );

  const validDocs = tabDocs.filter(Boolean);
  const summary = self.JarvisResearch.buildResearchSummary(validDocs, {
    maxTopics: 5,
    maxInsights: 3
  });

  return {
    ...summary,
    sourcesAnalyzed: summary.sourcesAnalyzed,
    sourceUrls: validDocs.map((doc) => doc.url).filter(Boolean)
  };
}

async function getHistory() {
  const data = await chrome.storage.local.get(JARVIS_HISTORY_KEY);
  return data[JARVIS_HISTORY_KEY] || [];
}

async function addToHistory(entry) {
  const history = await getHistory();
  const item = {
    timestamp: new Date().toISOString(),
    ...entry
  };

  const nextHistory = [item, ...history].slice(0, MAX_HISTORY_ITEMS);
  await chrome.storage.local.set({ [JARVIS_HISTORY_KEY]: nextHistory });
}

function normalizeUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

async function getRequiredActiveTabId() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) {
    throw new Error("No active tab found.");
  }

  return activeTab.id;
}

/** Returns the full tab object for the active tab (URL + id). */
async function getRequiredActiveTab() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.id) throw new Error("No active tab found.");
  return activeTab;
}

/** Reads the stored Groq API key (null if not set). */
async function getGroqKey() {
  const data = await chrome.storage.local.get("jarvisGroqKey");
  return data.jarvisGroqKey || JARVIS_DEFAULT_GROQ_KEY || null;
}

/** Reads the stored Google Gemini API key (null if not set). */
async function getGeminiKey() {
  // User's own key takes priority (set via AI Settings in the popup).
  const data = await chrome.storage.local.get("jarvisGeminiKey");
  return data.jarvisGeminiKey || JARVIS_DEFAULT_GEMINI_KEY || null;
}

async function resolveTabId(tabId, sender) {
  if (typeof tabId === "number") return tabId;

  const senderTabId = sender?.tab?.id;
  if (typeof senderTabId === "number") return senderTabId;

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (typeof activeTab?.id === "number") return activeTab.id;

  throw new Error("No tabId available for this operation.");
}

/** Adjust the zoom level of a tab by +/- delta, clamped to [0.25, 5]. */
async function adjustZoom(tabId, delta) {
  const current = await chrome.tabs.getZoom(tabId);
  const next = Math.min(5, Math.max(0.25, Math.round((current + delta) * 10) / 10));
  await chrome.tabs.setZoom(tabId, next);
  return `Zoom set to ${Math.round(next * 100)}%.`;
}

/** Switch to the tab adjacent to the active tab (+1 = next, -1 = previous). */
async function switchToAdjacentTab(direction) {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const activeIdx = tabs.findIndex((t) => t.active);
  if (activeIdx === -1) throw new Error("No active tab found.");
  const nextIdx = (activeIdx + direction + tabs.length) % tabs.length;
  await chrome.tabs.update(tabs[nextIdx].id, { active: true });
  return { tabId: tabs[nextIdx].id, message: `Switched to: ${tabs[nextIdx].title}` };
}

function parseNaturalCommand(rawCommandText) {
  const commandText = rawCommandText.trim().toLowerCase();
  if (!commandText) return null;

  // Step 1: Exact lookup.
  const staticCommand = STATIC_COMMAND_MAP[commandText];
  if (staticCommand) {
    return { ...staticCommand };
  }

  // Step 2: Voice fuzzy matching for "open <site>" commands.
  // Speech recognition often inserts spaces into compound site names
  // (e.g. "make my trip" for "makemytrip", "phone pe" for "phonepe").
  // Strip all spaces from both the voiced name and each map key; if they
  // match, treat it as a hit.
  if (commandText.startsWith("open ")) {
    const voicedNameNoSpaces = commandText.slice(5).replace(/\s+/g, "");
    if (voicedNameNoSpaces) {
      const openKeys = Object.keys(STATIC_COMMAND_MAP).filter((k) => k.startsWith("open "));
      for (const key of openKeys) {
        const mapNameNoSpaces = key.slice(5).replace(/\s+/g, "");
        if (voicedNameNoSpaces === mapNameNoSpaces) {
          return { ...STATIC_COMMAND_MAP[key] };
        }
      }
    }
  }

  // Step 3: "search <query>" → web search.
  if (commandText.startsWith("search ")) {
    const query = rawCommandText.trim().slice(7).trim();
    if (!query) return null;
    return { type: "SEARCH_QUERY", query };
  }

  // Step 4: "find <query>" → find on page.
  if (commandText.startsWith("find ")) {
    const query = rawCommandText.trim().slice(5).trim();
    return { type: "FIND_ON_PAGE", query };
  }

  // Step 5: "go to tab <N>" — dynamic tab index from spoken text.
  const tabMatch = commandText.match(/^(?:go to )?tab\s+(\d+)$/);
  if (tabMatch) {
    const n = parseInt(tabMatch[1], 10);
    if (n >= 1 && n <= 20) {
      return { type: "GO_TO_TAB_N", index: n - 1 };
    }
  }

  // Step 6: "switch to tab <N>" variants.
  const switchTabMatch = commandText.match(/^switch to tab\s+(\d+)$/);
  if (switchTabMatch) {
    const n = parseInt(switchTabMatch[1], 10);
    if (n >= 1 && n <= 20) {
      return { type: "GO_TO_TAB_N", index: n - 1 };
    }
  }

  return null;
}

function buildRepositoryExplanation(insights, summary) {
  const topics = Array.isArray(insights?.topics) ? insights.topics.slice(0, 4).join(", ") : "repository code";
  if (summary) {
    return `This repository appears focused on ${topics}. ${summary}`;
  }

  return `This repository appears focused on ${topics}.`;
}

function buildProjectOverview(insights, summary) {
  const reading = Number(insights?.readingTimeMinutes) || 0;
  const words = Number(insights?.wordCount) || 0;
  const topics = Array.isArray(insights?.topics) && insights.topics.length > 0
    ? insights.topics.slice(0, 5).join(", ")
    : "No clear topics";

  const shortSummary = summary || "Summary is unavailable for this page.";
  return `Reading Time: ${reading} min\nWord Count: ${words.toLocaleString()}\nTopics: ${topics}\nOverview: ${shortSummary}`;
}

function buildExtractedNotes(insights, summary) {
  const topics = Array.isArray(insights?.topics) && insights.topics.length > 0
    ? insights.topics.slice(0, 5).join(", ")
    : "No clear topics";

  return [
    `- Reading Time: ${Number(insights?.readingTimeMinutes) || 0} min`,
    `- Word Count: ${(Number(insights?.wordCount) || 0).toLocaleString()}`,
    `- Topics: ${topics}`,
    `- Summary: ${summary || "Summary unavailable."}`
  ].join("\n");
}

function isAnalyzableUrl(url) {
  if (!url || typeof url !== "string") return false;
  return /^https?:\/\//i.test(url);
}
