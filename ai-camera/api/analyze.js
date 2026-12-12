module.exports = async (req, res) => {
  const { image, prompt } = req.body;
  const base64 = image.split(",")[1];

  const r = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: "image/jpeg", data: base64 } },
          ],
        }],
      }),
    }
  );

  const data = await r.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  res.status(200).json({ text: text || JSON.stringify(data) });
};