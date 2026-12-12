const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];

module.exports = async (req, res) => {
  const { image, prompt } = req.body;
  const base64 = image.split(",")[1];
  const body = JSON.stringify({
    contents: [{
      parts: [
        { text: prompt },
        { inline_data: { mime_type: "image/jpeg", data: base64 } },
      ],
    }],
  });

  let last = "";
  for (let round = 0; round < 2; round++) {
    for (const model of MODELS) {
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
      if (text) return res.status(200).json({ text });
      last = JSON.stringify(data);
    }
    await new Promise(ok => setTimeout(ok, 1500));
  }
  res.status(200).json({ text: "Busy, try again: " + last });
};