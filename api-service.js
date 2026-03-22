/*
  Jarvis API Service
  ------------------
  Wraps free external APIs for richer summaries and topics.

  APIs used:
    1. Wikipedia REST API — free, no key, for Wikipedia pages only.
       https://en.wikipedia.org/api/rest_v1/page/summary/{title}
    2. Jina AI Reader — free, no key, cleans any web page.
    3. Groq (Llama 3.3 70B) — free, fast, high accuracy.
       https://console.groq.com
    4. Google Gemini 2.0 Flash — free default fallback.
       https://aistudio.google.com/apikey

  If all AI calls fail, callers fall back to local NLP (page-insights.js).
*/

(function exposeJarvisApiService(scope) {

  // Expanded stop-word set (same as page-insights.js) used when extracting
  // topics from an API-returned summary string in the service worker context.
  const STOP_WORDS = new Set([
    "the","and","for","with","that","this","from","have","your","you","are",
    "was","were","has","had","not","but","about","into","also","more","than",
    "what","when","where","which","their","there","they","will","would","could",
    "them","then","those","these","been","being","over","under","after","before",
    "while","because","each","other","such","only","very","just","some","much",
    "can","may","should","shall","must","might","need","used","use","our","its",
    "any","all","one","two","new","now","out","see","get","got","let","set",
    "how","who","why","her","his","him","she","too","even","both","many","most",
    "few","own","via","yet","nor","per","due","add","ago","put","end",
    "menu","home","back","next","prev","page","pages","site","link","links",
    "click","here","read","view","show","hide","open","close","edit","save",
    "sign","login","logout","profile","settings","account","help","contact",
    "terms","privacy","cookie","policy","share","follow","like","comment",
    "post","subscribe","download","upload","select","article","articles",
    "section","part","list","table","figure","image","photo","video","file",
    "contents","content","main","index","overview","summary","introduction",
    "references","related","featured","popular","latest","recent","best",
    "first","last","category","type","item","wikipedia","wikimedia","wiki",
    "retrieved","cite","citation","source","sources","note","notes","further",
    "reading","jump","navigation","talk","history","contributor","portal",
    "language","revision","version"
  ]);

  /**
   * Fetch a clean, readable text version of any URL via Jina AI Reader.
   * Completely free, no account or API key required.
   * https://jina.ai/reader/
   *
   * Jina Reader fetches the URL server-side, strips ads/nav/boilerplate,
   * and returns a clean plain-text or markdown article body.
   * This dramatically improves local NLP accuracy for all users.
   *
   * @param {string} pageUrl  Full URL of the page to clean.
   * @returns {Promise<string>} Clean plain-text content.
   */
  async function fetchJinaReaderText(pageUrl) {
    if (!pageUrl) throw new Error("pageUrl is required.");
    const jinaUrl = `https://r.jina.ai/${encodeURIComponent(pageUrl)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000); // 8 s timeout
    try {
      const res = await fetch(jinaUrl, {
        headers: { Accept: "text/plain", "X-Return-Format": "text" },
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`Jina Reader responded ${res.status}`);
      const text = (await res.text()).trim();
      if (!text) throw new Error("Jina Reader returned empty content.");
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Fetch a Wikipedia article summary via the public REST API.
   * No API key required.
   * @param {string} articleTitle  Raw title as it appears in the URL after /wiki/
   * @returns {Promise<string>}    Plain-text extract (paragraph).
   */
  async function fetchWikipediaSummary(articleTitle) {
    const slug = encodeURIComponent(articleTitle.replace(/ /g, "_"));
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Wikipedia API responded ${res.status}`);
    const data = await res.json();
    if (!data.extract) throw new Error("Wikipedia API returned no extract.");
    return data.extract;
  }



  /**
   * Extract topic keywords from a short text string.
   * Runs entirely locally (no network) — suitable for service worker use.
   * Designed to be called on an already-summarized text for best accuracy.
   * @param {string} text
   * @param {number} maxTopics
   * @returns {string[]}
   */
  function extractTopicsFromText(text, maxTopics = 5) {
    const freq = new Map();
    (text || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !STOP_WORDS.has(t) && !/^\d+$/.test(t))
      .forEach((t) => freq.set(t, (freq.get(t) || 0) + 1));

    return Array.from(freq.entries())
      .sort((a, b) => (b[1] * Math.log(b[0].length + 1)) - (a[1] * Math.log(a[0].length + 1)))
      .slice(0, maxTopics)
      .map(([word]) => word);
  }

  /**
   * Ask Google Gemini a question about a page.
   * Uses gemini-2.0-flash — FREE tier, more accurate than 1.5-flash.
   * Get a free API key at: https://aistudio.google.com/apikey
   */
  async function askGemini(question, context, apiKey) {
    if (!question || !apiKey) throw new Error("question and apiKey are required.");

    const GEMINI_URL =
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    // Build a compact page context block so Gemini has grounding facts.
    const metricsText = Array.isArray(context?.metrics) && context.metrics.length > 0
      ? context.metrics.map(m => `  ${m.label}: ${m.value}`).join("\n")
      : "";

    const contextBlock = [
      context?.title  ? `Page title: ${context.title}`              : "",
      context?.url    ? `URL: ${context.url}`                       : "",
      context?.summary ? `Page summary:\n${context.summary.slice(0, 800)}` : "",
      metricsText     ? `Key metrics:\n${metricsText}`              : ""
    ].filter(Boolean).join("\n");

    const userMessage = contextBlock
      ? `${contextBlock}\n\nQuestion: ${question}`
      : question;

    const body = {
      systemInstruction: {
        parts: [{
          text:
            "You are Jarvis, a browser assistant. Answer questions about the current web page " +
            "based only on the context provided. Reply in 2-3 sentences (under 60 words). " +
            "Do not make up facts not in the context. " +
            "If context is insufficient, say so in one sentence."
        }]
      },
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      generationConfig: { maxOutputTokens: 120, temperature: 0.25 }
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(GEMINI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err?.error?.message || `Gemini API responded ${res.status}`;
        // 400 / API_KEY_INVALID
        if (res.status === 400 && msg.toLowerCase().includes("api key")) {
          throw new Error("Invalid Gemini API key. Check your key in AI Settings.");
        }
        throw new Error(msg);
      }

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error("Gemini returned an empty response.");
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Ask Groq a question using Llama 3.3 70B — FREE, no credit card needed.
   * Groq runs on dedicated hardware so responses are near-instant.
   * Get a free key at: https://console.groq.com
   *
   * @param {string} question
   * @param {object} context  { title, url, summary, metrics[] }
   * @param {string} apiKey   Groq API key (starts with "gsk_")
   * @returns {Promise<string>}
   */
  async function askGroq(question, context, apiKey) {
    if (!question || !apiKey) throw new Error("question and apiKey are required.");

    const metricsText = Array.isArray(context?.metrics) && context.metrics.length > 0
      ? context.metrics.map(m => `  ${m.label}: ${m.value}`).join("\n")
      : "";

    const contextBlock = [
      context?.title   ? `Page title: ${context.title}`                       : "",
      context?.url     ? `URL: ${context.url}`                                : "",
      context?.summary ? `Page content:\n${context.summary.slice(0, 2000)}`  : "",
      metricsText      ? `Key metrics:\n${metricsText}`                       : ""
    ].filter(Boolean).join("\n");

    const userMessage = contextBlock
      ? `${contextBlock}\n\nQuestion: ${question}`
      : question;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            {
              role: "system",
              content:
                "You are Jarvis, a helpful browser assistant. Answer questions about the " +
                "current web page based on the page content provided. Reply in 2-3 sentences " +
                "(under 60 words). Be direct. If context is insufficient, say so briefly."
            },
            { role: "user", content: userMessage }
          ],
          max_tokens: 120,
          temperature: 0.3
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err?.error?.message || `Groq API responded ${res.status}`;
        if (res.status === 401) throw new Error("Invalid Groq API key. Check your key in AI Settings.");
        if (res.status === 429) throw new Error("Groq rate limit reached. Please try again in a moment.");
        throw new Error(msg);
      }

      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error("Groq returned an empty response.");
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Summarize raw page text using Groq (Llama 3.3 70B) — free & fast.
   * @param {string} pageText  Raw extracted page text.
   * @param {string} apiKey    Groq API key.
   * @returns {Promise<string>} 3-5 sentence summary.
   */
  async function summarizeWithGroq(pageText, apiKey) {
    if (!pageText || !apiKey) throw new Error("pageText and apiKey are required.");

    const truncated = pageText.split(/\s+/).slice(0, 2500).join(" ");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            {
              role: "system",
              content:
                "Summarize the following web page in 2-3 sentences (under 60 words). " +
                "Cover only the most important point. Be direct."
            },
            { role: "user", content: truncated }
          ],
          max_tokens: 120,
          temperature: 0.2
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message || `Groq API responded ${res.status}`);
      }

      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error("Groq returned an empty summary.");
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }

  scope.JarvisApiService = {
    fetchWikipediaSummary,
    fetchJinaReaderText,
    extractTopicsFromText,
    askGemini,
    askGroq,
    summarizeWithGroq
  };
})(typeof self !== "undefined" ? self : window);
