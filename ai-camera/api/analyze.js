const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];

// Paste your full math-dictation PROMPT string here
const DEFAULT_PROMPT = `...your prompt here...`;

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY" });
  }

  const { image } = req.body || {};
  if (!image || typeof image !== "string") {
    return res.status(400).json({ error: "Missing image" });
  }

  const base64 = image.includes(",") ? image.split(",")[1] : image;
  const body = JSON.stringify({
    contents: [{
      parts: [
        { text: DEFAULT_PROMPT },
        { inline_data: { mime_type: "image/jpeg", data: base64 } },
      ],
    }],
    generationConfig: {
      responseMimeType: "application/json",
    },
  });

  let last = "";
  for (let round = 0; round < 2; round++) {
    for (const model of MODELS) {
      try {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": process.env.GEMINI_API_KEY,
            },
            body,
          }
        );

        const data = await r.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (r.ok && text) return res.status(200).json({ text });

        last = data.error?.message || `HTTP ${r.status}`;
        // Don't keep retrying client/auth errors
        if (r.status >= 400 && r.status < 500 && r.status !== 429) {
          return res.status(r.status).json({ error: last });
        }
      } catch (e) {
        last = e.message;
      }
    }
    if (round === 0) await new Promise(ok => setTimeout(ok, 1500));
  }

  return res.status(502).json({ error: "Gemini is busy, try again: " + last });
};