
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = "gemini-3.5-flash-lite";

const REQUEST_TIMEOUT_MS = 7000;
const RATE_LIMIT_COOLDOWN_MS = 60000;

let geminiCooldownUntil = 0;

function getFallbackCommentary(ball) {
  const bowler = ball.bowler || "Bowler";
  const batsman = ball.batsman || "Batter";
  const totalRuns = Number(ball.totalRuns) || 0;

  if (ball.wicket) {
    const wicketType = ball.wicketType
      ? ` (${ball.wicketType})`
      : "";

    return `${bowler} to ${batsman}: wicket${wicketType}. Delivery total: ${totalRuns} runs.`;
  }

  return `${bowler} to ${batsman}: ${totalRuns} ${
    totalRuns === 1 ? "run" : "runs"
  } from the delivery.`;
}

async function generateCommentary(ball) {
  const fallback = getFallbackCommentary(ball);

  if (!GEMINI_API_KEY) {
    return fallback;
  }

  if (Date.now() < geminiCooldownUntil) {
    return fallback;
  }

  const ballFacts = {
    batsman: String(ball.batsman || "Unknown"),
    bowler: String(ball.bowler || "Unknown"),
    runs: Number(ball.runs) || 0,
    extras: Number(ball.extras) || 0,
    totalRuns: Number(ball.totalRuns) || 0,
    wicket: Boolean(ball.wicket),
    wicketType: ball.wicketType || null
  };

  const prompt = `
You are a professional cricket commentator.

Write exactly ONE short commentary sentence using ONLY the supplied data.

Rules:
- Do not invent shots, actions, field placements, reactions or statistics.
- Do not assume the batsman scored the delivery runs. Extras may be included.
- Mention a wicket only when wicket is true.
- Do not add facts that are not explicitly provided.
- Maximum 18 words.
- Return commentary only.

Delivery data:
${JSON.stringify(ballFacts)}
`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 60
          }
        })
      }
    );

    if (response.status === 429) {
      geminiCooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      console.warn(
        "Gemini rate limit reached. Using factual commentary for the next 60 seconds."
      );
      return fallback;
    }

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    const candidate = data.candidates?.[0];

    if (candidate?.finishReason !== "STOP") {
      throw new Error("Gemini commentary was incomplete");
    }

    const commentary = candidate.content?.parts?.[0]?.text
      ?.replace(/\s+/g, " ")
      .replace(/^["']|["']$/g, "")
      .trim();

    if (
      !commentary ||
      commentary.split(/\s+/).length > 18 ||
      /[\r\n]/.test(commentary)
    ) {
      throw new Error("Gemini returned invalid commentary");
    }

    return commentary;
  } catch (error) {
    console.error(
      "Gemini commentary failed. Using factual fallback:",
      error.message
    );

    return fallback;
  }
}

module.exports = { generateCommentary };
