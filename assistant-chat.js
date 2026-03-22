/*
  Lightweight assistant logic for popup chat.
  Uses existing page insights and summary endpoints (no external AI APIs).
*/

export function createJarvisAssistant(options) {
  const sendRuntimeMessage = options.sendRuntimeMessage;

  if (typeof sendRuntimeMessage !== "function") {
    throw new Error("sendRuntimeMessage is required to create Jarvis assistant.");
  }

  let cachedSummary = "";

  async function ask(question, insights) {
    const normalizedQuestion = (question || "").trim();
    if (!normalizedQuestion) {
      return "Ask me something about this page and I will help.";
    }

    // --- Tier 1: Google Gemini (free AI — much more accurate) ---------------
    // Only if the user has saved a Gemini API key in settings.
    try {
      const result = await sendRuntimeMessage("CHAT_WITH_AI", { question: normalizedQuestion });
      if (result?.answer) return result.answer;
    } catch (err) {
      // "NO_GEMINI_KEY" = key not configured — silently fall through to local logic.
      // Any other error (network, invalid key, etc.) also falls through.
      if (err?.message && !err.message.includes("NO_GEMINI_KEY")) {
        console.warn("[Jarvis] Gemini chat error:", err.message);
      }
    }

    // --- Tier 2: local NLP fallback (always works, no key needed) -----------
    const q = normalizedQuestion.toLowerCase();

    // Try to answer directly from contextual metrics first
    // (handles "how long", "what's the price", "who is the author", etc.)
    const metricAnswer = _answerFromMetrics(q, insights?.contextualMetrics);
    if (metricAnswer) return metricAnswer;

    if (matches(q, ["summarize", "summary", "what is this", "what is this about", "about this page", "about this video"])) {
      const summary = await getSummary();
      return summary || "I could not generate a summary for this page.";
    }

    if (matches(q, ["explain", "article", "understand this page"])) {
      return buildExplanation(insights, await getSummary());
    }

    if (matches(q, ["extract notes", "notes", "key insights", "main points", "bullet points"])) {
      return buildNotes(insights, await getSummary());
    }

    if (matches(q, ["reading time", "word count", "topics", "insights", "info", "details", "stats"])) {
      return buildInsightsAnswer(insights);
    }

    // Fallback: show the page metrics + a condensed context hint
    return buildGeneralAnswer(insights, q);
  }

  async function getSummary() {
    if (cachedSummary) return cachedSummary;

    try {
      cachedSummary = await sendRuntimeMessage("GET_ACTIVE_PAGE_SUMMARY");
      return cachedSummary;
    } catch (_error) {
      return "";
    }
  }

  function clearCache() {
    cachedSummary = "";
  }

  return {
    ask,
    clearCache
  };
}

// ---------------------------------------------------------------------------
// Site-type helpers
// ---------------------------------------------------------------------------

/** True for sites where "reading time / word count" is meaningless. */
function _isNonTextSite(domain) {
  if (!domain) return false;
  const d = domain.toLowerCase();
  return (
    d.includes("youtube.com") ||
    d.includes("netflix.com") || d.includes("hotstar.com") ||
    d.includes("amazon.")     || d.includes("flipkart.com") ||
    d.includes("cricbuzz.com") || d.includes("espncricinfo.com") ||
    d.includes("moneycontrol.com") || d.includes("tradingview.com") ||
    d.includes("groww.in")    || d.includes("zerodha.com") ||
    d.includes("irctc.co.in") || d.includes("makemytrip.com")
  );
}

/** Friendly site label for explanations. */
function _siteLabel(domain) {
  if (!domain) return "this page";
  const d = domain.toLowerCase();
  if (d.includes("youtube.com"))        return "this YouTube video";
  if (d.includes("github.com"))         return "this GitHub repository";
  if (d.includes("stackoverflow.com") ||
      d.includes("stackexchange.com"))  return "this Stack Overflow question";
  if (d.includes("reddit.com"))         return "this Reddit post";
  if (d.includes("linkedin.com"))       return "this LinkedIn profile";
  if (d.includes("twitter.com") ||
      d.includes("x.com"))              return "this X (Twitter) account";
  if (d.includes("wikipedia.org"))      return "this Wikipedia article";
  if (d.includes("amazon.") ||
      d.includes("flipkart.com"))       return "this product page";
  if (d.includes("cricbuzz.com") ||
      d.includes("espncricinfo.com"))   return "this cricket match page";
  if (d.includes("moneycontrol.com") ||
      d.includes("tradingview.com") ||
      d.includes("groww.in"))           return "this financial page";
  return "this page";
}

// ---------------------------------------------------------------------------
// Core builders
// ---------------------------------------------------------------------------

/**
 * Build a short "insights at a glance" answer.
 * Uses contextualMetrics when available (site-specific labels + values),
 * falls back to reading time / word count for text-heavy pages.
 */
function buildInsightsAnswer(insights) {
  if (!insights) return "I could not read page insights right now.";

  const metrics = Array.isArray(insights.contextualMetrics) && insights.contextualMetrics.length > 0
    ? insights.contextualMetrics
    : null;

  if (metrics) {
    return metrics.map(m => `${m.label}: ${m.value}`).join("\n");
  }

  // Generic fallback for text pages
  const reading = Number(insights.readingTimeMinutes) || 0;
  const words   = Number(insights.wordCount) || 0;
  const topics  = Array.isArray(insights.topics) && insights.topics.length > 0
    ? insights.topics.join(", ")
    : "Not detected";

  return `Reading Time: ${reading} min\nWord Count: ${words.toLocaleString()}\nTopics: ${topics}`;
}

/**
 * Build a short explanation of what the page discusses.
 * Uses the summary directly without extra filler, adds site label for context.
 */
function buildExplanation(insights, summary) {
  const label = _siteLabel(insights?.domain);

  if (summary) {
    return `Here is what ${label} is about:\n\n${summary}`;
  }

  const topics = Array.isArray(insights?.topics) && insights.topics.length > 0
    ? insights.topics.slice(0, 4).join(", ")
    : null;

  if (topics) return `${label} covers: ${topics}. Ask "summarize" for a full summary.`;
  return `I could not generate an explanation for ${label}. Try: summarize`;
}

/**
 * Build structured notes / bullet-point key insights, tailored per site type.
 * Prefers contextualMetrics for non-text sites; shows reading time only for
 * article/doc pages where it is genuinely meaningful.
 */
function buildNotes(insights, summary) {
  const notes = [];
  const domain = insights?.domain || "";
  const isNonText = _isNonTextSite(domain);

  // Site-specific metrics first (most valuable)
  if (Array.isArray(insights?.contextualMetrics) && insights.contextualMetrics.length > 0) {
    insights.contextualMetrics.forEach(m => notes.push(`- ${m.label}: ${m.value}`));
  } else if (!isNonText) {
    // Only show reading time / word count for article / documentation pages
    const rt    = Number(insights?.readingTimeMinutes) || 0;
    const words = Number(insights?.wordCount) || 0;
    if (rt > 0 || words > 0) {
      if (rt > 0)    notes.push(`- Reading Time: ${rt} min`);
      if (words > 0) notes.push(`- Word Count: ${words.toLocaleString()}`);
    }
  }

  // Topics (skip for structured pages where metrics already capture the gist)
  if (
    !isNonText &&
    Array.isArray(insights?.topics) &&
    insights.topics.length > 0
  ) {
    notes.push(`- Topics: ${insights.topics.slice(0, 5).join(", ")}`);
  }

  // Summary / content
  if (summary) {
    notes.push(`- Summary: ${summary}`);
  }

  return notes.length > 0 ? notes.join("\n") : "I could not extract notes for this page.";
}

function buildGeneralAnswer(insights, question) {
  // Show all available metrics for this page as the most useful fallback
  const metricLines = Array.isArray(insights?.contextualMetrics) && insights.contextualMetrics.length > 0
    ? insights.contextualMetrics.map(m => `${m.label}: ${m.value}`)
    : null;

  const parts = [];
  if (metricLines) parts.push(metricLines.join("\n"));

  // Show topics if available and no metrics
  if (!metricLines && Array.isArray(insights?.topics) && insights.topics.length > 0) {
    parts.push(`Topics: ${insights.topics.slice(0, 5).join(", ")}`);
  }

  parts.push(`\nFor a detailed answer, try: "summarize" or "key insights"\nOr add a Gemini API key in Settings for AI answers.`);
  return parts.join("\n");
}

/**
 * Try to answer a factual question directly from contextual metrics.
 * Maps common question keywords to metric label patterns.
 * Returns a short answer string, or null if no match.
 */
function _answerFromMetrics(q, metrics) {
  if (!Array.isArray(metrics) || metrics.length === 0) return null;

  // Map of question keywords → metric label fragments to look for
  const INTENT_MAP = [
    { words: ["how long", "duration", "length", "runtime", "run time", "time"],          labels: ["duration", "total duration", "remaining", "progress"] },
    { words: ["channel", "who uploaded", "uploaded by", "creator", "uploader"],          labels: ["channel"] },
    { words: ["views", "how many views", "view count"],                                   labels: ["views"] },
    { words: ["price", "cost", "how much", "rate", "fare", "starting"],                  labels: ["price", "starting from", "fare", "cost"] },
    { words: ["rating", "rated", "stars", "score", "how good"],                          labels: ["rating", "score"] },
    { words: ["reviews", "how many reviews", "review count"],                             labels: ["reviews"] },
    { words: ["author", "written by", "who wrote", "byline"],                            labels: ["author"] },
    { words: ["published", "when was", "date", "posted"],                                labels: ["published"] },
    { words: ["stars", "how many stars", "stargazers"],                                   labels: ["stars"] },
    { words: ["forks", "how many forks"],                                                 labels: ["forks"] },
    { words: ["language", "programming language", "written in", "built in"],             labels: ["language"] },
    { words: ["instructor", "teacher", "who teaches"],                                   labels: ["instructor"] },
    { words: ["availability", "in stock", "stock"],                                      labels: ["availability"] },
    { words: ["progress", "how far", "watched", "how much watched"],                     labels: ["progress"] },
    { words: ["match", "score", "runs", "wickets", "batting"],                           labels: ["score", "match status", "match"] },
    { words: ["reading time", "read time", "minute", "minutes to read"],                 labels: ["reading time"] },
    { words: ["word count", "words", "how many words"],                                  labels: ["word count"] },
    { words: ["open issues", "issues", "bugs"],                                           labels: ["open issues"] },
  ];

  for (const intent of INTENT_MAP) {
    if (!intent.words.some(w => q.includes(w))) continue;

    // Find the best matching metric
    const match = metrics.find(m =>
      intent.labels.some(l => m.label.toLowerCase().includes(l))
    );
    if (match) return `${match.label}: ${match.value}`;
  }

  return null;
}

function matches(text, terms) {
  return terms.some((term) => text.includes(term));
}
