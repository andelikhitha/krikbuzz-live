
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = "gemini-3.5-flash-lite";

// Basic local fallback for clearly abusive language.
// Gemini remains the primary moderation layer.
const blockedWords = [
  "idiot",
  "moron",
  "stupid",
  "abuseword"
];

function localModeration(message) {
  const normalized = message
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ");

  return blockedWords.some(word => {
    const pattern = new RegExp(`\\b${word}\\b`, "i");
    return pattern.test(normalized);
  });
}

async function moderateMessage(message) {
  if (typeof message !== "string" || !message.trim()) {
    return true;
  }

  // Always block clearly abusive messages detected locally.
  if (localModeration(message)) {
    return true;
  }

  // If Gemini is not configured, use the local fallback.
  if (!GEMINI_API_KEY) {
    console.warn("Gemini unavailable. Using local chat moderation.");
    return false;
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Moderate this cricket chat message.
Block targeted abuse, harassment, hate speech, threats and explicit sexual content.
Allow normal cricket discussion, jokes and sports banter.
Return ALLOW or BLOCK only.

Message: ${JSON.stringify(message)}`
            }]
          }],
          generationConfig: {
            responseMimeType: "text/x.enum",
            responseSchema: {
              type: "STRING",
              enum: ["ALLOW", "BLOCK"]
            },
            temperature: 0,
            maxOutputTokens: 20
          }
        })
      }
    );

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();

    const candidate = data.candidates?.[0];

    if (candidate?.finishReason !== "STOP") {
      throw new Error("Gemini moderation incomplete");
    }

    const result = candidate.content?.parts?.[0]?.text
      ?.trim()
      .toUpperCase();

    if (result !== "ALLOW" && result !== "BLOCK") {
      throw new Error("Invalid Gemini moderation response");
    }

    return result === "BLOCK";
  } catch (error) {
    console.error(
      "Gemini moderation unavailable. Using local fallback:",
      error.message
    );

    return localModeration(message);
  }
}

module.exports = { moderateMessage };
