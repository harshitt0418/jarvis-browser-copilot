/*
  Jarvis Multi-Tab Research Engine
  --------------------------------
  Lightweight text aggregation + topic extraction for open-tab analysis.
  No external APIs or paid services.
*/

(function exposeJarvisResearchEngine(globalScope) {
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
    // UI chrome and navigation
    "menu","home","back","next","prev","page","pages","site","link","links",
    "click","here","read","view","show","hide","open","close","edit","save",
    "search","find","sign","login","logout","profile","settings","account","help",
    "contact","terms","privacy","cookie","cookies","policy","share","follow",
    "like","comment","reply","post","subscribe","download","upload","select",
    // Generic content labels
    "article","articles","section","chapters","part","list","table","figure",
    "image","photo","video","file","contents","content","main","index",
    "overview","summary","introduction","references","related","featured",
    "popular","latest","recent","best","first","last","category","type","item",
    // Encyclopaedia / wiki chrome
    "wikipedia","wikimedia","wiki","wikidata","commons","retrieved","cite",
    "citation","cited","source","sources","note","notes","further","reading",
    "jump","navigation","talk","history","contributor","portal","project",
    "language","revision","version"
  ]);

  function buildResearchSummary(tabDocs, options = {}) {
    const maxTopics = options.maxTopics || 5;
    const maxInsights = options.maxInsights || 3;

    const validDocs = (tabDocs || []).filter((doc) => typeof doc?.text === "string" && doc.text.trim());
    const sourcesAnalyzed = validDocs.length;

    if (sourcesAnalyzed === 0) {
      return {
        topics: [],
        insights: ["No readable tab content found."],
        sourcesAnalyzed: 0,
        sourceTitles: [],
        summaryText: "Research Summary\n\nTopics detected:\n- None\n\nInsights:\n- No readable tab content found.\n\nSources analyzed:\n0 tabs"
      };
    }

    const topicFrequency = new Map();
    const sourcesPerTopic = new Map();

    validDocs.forEach((doc, sourceIndex) => {
      const tokens = tokenize(doc.text);
      const localTopicSet = new Set();

      tokens.forEach((token) => {
        topicFrequency.set(token, (topicFrequency.get(token) || 0) + 1);
        localTopicSet.add(token);
      });

      localTopicSet.forEach((token) => {
        if (!sourcesPerTopic.has(token)) {
          sourcesPerTopic.set(token, new Set());
        }
        sourcesPerTopic.get(token).add(sourceIndex);
      });
    });

    const topics = Array.from(topicFrequency.entries())
      .filter(([, count]) => count >= 2)
      // Score by frequency × word-length bonus (longer words are more specific)
      .sort((a, b) => (b[1] * Math.log(b[0].length + 1)) - (a[1] * Math.log(a[0].length + 1)))
      .slice(0, maxTopics)
      .map(([topic]) => topic);

    // Build per-source summaries: each source's top 3 distinct topics
    const perSourceTopics = validDocs.map((doc) => {
      const freq = new Map();
      tokenize(doc.text).forEach((t) => freq.set(t, (freq.get(t) || 0) + 1));
      return Array.from(freq.entries())
        .filter(([, c]) => c >= 2)
        .sort((a, b) => (b[1] * Math.log(b[0].length + 1)) - (a[1] * Math.log(a[0].length + 1)))
        .slice(0, 3)
        .map(([t]) => t);
    });

    // Generate human-readable per-tab insights
    const insights = validDocs
      .slice(0, maxInsights)
      .map((doc, i) => {
        const title = doc.title
          ? doc.title.replace(/[|\-–—].*$/, "").trim().slice(0, 50)
          : (doc.url ? new URL(doc.url).hostname : "Tab " + (i + 1));
        const pts = perSourceTopics[i];
        if (pts.length > 0) {
          return `"${title}" covers: ${pts.join(", ")}`;
        }
        return `"${title}" — no clear topics detected`;
      });

    if (insights.length === 0) {
      insights.push("Topics were weakly distributed across tabs.");
    }

    const sourceTitles = validDocs
      .map((doc) => doc.title || doc.url || "Untitled source")
      .slice(0, 8);

    // Build the per-source doc objects consumed by popup.js renderResearchSummary()
    const perSourceDocs = validDocs.map((doc, i) => {
      const docTopics = perSourceTopics[i] || [];
      // First 300 chars of text as an excerpt (strip excess whitespace first)
      const excerpt = doc.text.replace(/\s+/g, " ").trim().slice(0, 300) +
        (doc.text.length > 300 ? "…" : "");
      let domain = "";
      try { domain = new URL(doc.url || "").hostname; } catch (_) {}
      return {
        title: doc.title || "",
        url: doc.url || "",
        domain,
        topics: docTopics,
        excerpt
      };
    });

    return {
      topics,
      insights,
      perSourceDocs,
      sourcesAnalyzed,
      sourceTitles,
      summaryText: formatResearchSummary(topics, insights, sourcesAnalyzed)
    };
  }

  function formatResearchSummary(topics, insights, sourceCount) {
    const topicLines = topics.length > 0 ? topics.map((topic) => `- ${topic}`).join("\n") : "- None";
    const insightLines = insights.length > 0 ? insights.map((line) => `- ${line}`).join("\n") : "- None";

    return [
      "Research Summary",
      "",
      "Topics detected:",
      topicLines,
      "",
      "Insights:",
      insightLines,
      "",
      "Sources analyzed:",
      `${sourceCount} tabs`
    ].join("\n");
  }

  function tokenize(text) {
    return (text || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) =>
        token.length >= 4 &&           // drop tiny tokens
        !STOP_WORDS.has(token) &&       // drop generic words
        !/^\d+$/.test(token)            // drop pure numbers
      );
  }

  globalScope.JarvisResearch = {
    buildResearchSummary,
    formatResearchSummary
  };
})(typeof self !== "undefined" ? self : window);
