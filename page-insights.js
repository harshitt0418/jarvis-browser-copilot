/*
  Shared page data helpers for fast insights.
  Uses lightweight text processing only (no heavy NLP libraries).
*/

(function exposeJarvisPageDataHelpers() {
  // Comprehensive stop-word list: structure words, UI chrome, navigation labels,
  // generic web vocabulary, and single-character tokens that carry no topic signal.
  const STOP_WORDS = new Set([
    // Core English function words
    "the","and","for","with","that","this","from","have","your","you","are",
    "was","were","has","had","not","but","about","into","also","more","than",
    "what","when","where","which","their","there","they","will","would","could",
    "them","then","those","these","been","being","over","under","after","before",
    "while","because","each","other","such","only","very","just","some","much",
    "can","may","should","shall","must","might","need","used","use","our","its",
    "any","all","one","two","new","now","out","see","get","got","let","set",
    "how","who","why","her","his","him","she","too","even","both","many","most",
    "few","own","via","yet","nor","per","due","add","ago","put","own","end",
    // Navigation & UI chrome
    "menu","home","back","next","prev","page","pages","site","link","links",
    "click","here","read","view","more","less","show","hide","open","close",
    "edit","save","delete","create","update","submit","cancel","search","find",
    "sign","login","logout","register","profile","settings","account","help",
    "contact","about","terms","privacy","cookie","cookies","policy","legal",
    "share","follow","like","comment","comments","reply","replies","post","posts",
    "subscribe","newsletter","download","upload","print","copy","paste","select",
    "sort","filter","clear","reset","refresh","load","loading","error","warning",
    // Generic content navigation
    "article","articles","section","sections","chapter","chapters","part","parts",
    "list","table","figure","image","photo","video","audio","file","files",
    "contents","content","main","index","overview","summary","introduction",
    "references","external","related","similar","featured","popular","latest",
    "recent","top","best","first","last","next","previous","archived","archive",
    "category","categories","tag","tags","label","labels","type","types","item","items",
    // Wikipedia-specific / encyclopaedia chrome
    "wikipedia","wikimedia","wiki","wikidata","commons","retrieved","cite",
    "citation","cited","source","sources","note","notes","further","reading",
    "jump","navigation","talk","history","contributor","contributors","portal",
    "project","projects","language","languages","revision","revisions","version",
    // Numbers-only and ultra-short tokens are handled in code (see filter below)
  ]);

  function normalizeWhitespace(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  function extractPageText(doc) {
    const root = doc.querySelector("article, main, [role='main']") || doc.body;
    if (!root) return "";

    // Clone the node so DOM cleanup does not modify the visible page.
    const clone = root.cloneNode(true);
    clone
      .querySelectorAll("script, style, noscript, iframe, svg, canvas, nav, header, footer, aside")
      .forEach((node) => node.remove());

    return normalizeWhitespace(clone.textContent || "");
  }

  function countWords(text) {
    if (!text) return 0;
    return text.split(/\s+/).filter(Boolean).length;
  }

  function estimateReadingTimeMinutes(wordCount, wordsPerMinute = 200) {
    if (!wordCount || wordCount < 1) return 0;
    return Number((wordCount / wordsPerMinute).toFixed(1));
  }

  function buildKeywordFrequency(text) {
    const map = new Map();

    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) =>
        token.length >= 4 &&          // ignore tiny tokens
        !STOP_WORDS.has(token) &&      // ignore generic words
        !/^\d+$/.test(token)           // ignore pure numbers (e.g. "000", "2024")
      )
      .forEach((token) => {
        map.set(token, (map.get(token) || 0) + 1);
      });

    return map;
  }

  function detectTopics(text, maxTopics = 5) {
    const frequencies = buildKeywordFrequency(text);
    const totalUniqueTokens = frequencies.size || 1;

    return Array.from(frequencies.entries())
      // Must appear at least twice to filter out one-off proper nouns/noise
      .filter(([, count]) => count >= 2)
      // Score = frequency × word-length bonus (longer = more specific)
      // Divide by totalUniqueTokens to normalise for page length
      .sort((a, b) => {
        const scoreA = a[1] * Math.log(a[0].length + 1);
        const scoreB = b[1] * Math.log(b[0].length + 1);
        return scoreB - scoreA;
      })
      .slice(0, maxTopics)
      .map(([keyword]) => keyword);
  }

  window.JarvisPageData = {
    normalizeWhitespace,
    extractPageText,
    countWords,
    estimateReadingTimeMinutes,
    buildKeywordFrequency,
    detectTopics
  };
})();
