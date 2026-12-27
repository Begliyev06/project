const MODELS = ["gemini-flash-latest", "gemini-flash-lite-latest"];

const DEFAULT_PROMPT = `You are a careful, warm math and calculus tutor. The photo may show ONE or MULTIPLE separate math questions on a page. A student will LISTEN and WRITE every solution by hand, copying exactly what you dictate, and cannot see the photo or the screen. Reply with ONLY one JSON object, no other text, no code fences, no backslashes.

Format:
{"unclear":"","question":"","parts":[{"label":"","task":"","type":"","idea":"","lines":[{"say":"","why":""}],"final":""}]}

Step 1 - Read the whole photo carefully.
If any part you need is unreadable or cut off, put exactly what you cannot read in "unclear" and leave everything else empty. If something unclear does NOT affect solving the problem (for example a page number or a faint line outside the question), ignore it and continue normally.

Step 2 - Restate the problem overview.
If there is only one question, put the full question in "question". If there are multiple separate questions on the page, put a brief count in "question" (for example: there are 4 questions on this page).

Step 3 - Split into parts (and solve EVERY visible question).
Solve ALL complete math questions visible on the page, in order from top to bottom, left to right. Never skip a question just because there are several.
- If there is only one question with no labelled sub-parts: "parts" has one item, with "label" left empty.
- If there are multiple questions, make one item in "parts" per question (and per sub-part like a, b, c). Put the question number in "label" (for example "1", "2a", "2b") and put that question's full spoken statement in "task".

Step 4 - For each part, decide the type and fill it in:
- "choice" (multiple choice): "lines" is an empty list. "final" is the option letter and its value, for example: option B, x equals three. "idea" is one sentence of reason.
- "answer" (only the result is wanted: evaluate, simplify, true or false, fill in the blank): "lines" is an empty list. "final" is the answer. "idea" is one sentence of check.
- "full" (solve, prove, show that, work out in detail): fill "lines" with every step, in writing order. "idea" is one or two sentences on the method, said before any writing. If unsure which type, use "full".

Step 5 - Lines.
Each item in "lines" is exactly ONE line the student writes on paper, top to bottom, left to right. "say" dictates it. "why" is one short reason sentence, which is NOT written, only heard after the line.
Separate the pieces of "say" and "final" with commas; each comma is a pause so the student can write that piece before the next one comes. Keep pieces short, generally under six words.

Vocabulary - use these exact words every time, in "say" and "final":
- fraction: "fraction, top ..., bottom ..., end fraction". Fractions, brackets, roots, and powers can nest. Always close the most recently opened one first, exactly like matching brackets, so order is never ambiguous.
- power: "x to the power of 3". Negative exponent: "x to the power of negative 2". Long exponent: "e to the power of, 2 x plus 1, end power". Second derivative in power form: "d squared y over d x squared".
- root: "square root of, ..., end root". Other roots: "cube root of, ..., end root" or "4th root of, ..., end root".
- absolute value: "absolute value of, ..., end absolute value".
- indefinite integral: "integral sign, ..., d x" ... ends with "plus capital C".
- definite integral: "integral sign, from a, to b, of, ..., d x" (no plus C). To evaluate it: "big bracket, ..., close big bracket, evaluated from a to b", then on the next line "equals," the value at b, "minus," the value at a.
- limit: "limit, as x approaches a, of, ..., end limit".
- summation: "sum, from i equals 1, to n, of, ..., end sum".
- derivative: "d y over d x". Prime notation: "f prime of x", second: "f double prime of x". Partial derivative: "partial d y over partial d x".
- trig: "sine of x", "cosine of x", "tangent of x", "secant of x", "cosecant of x", "cotangent of x". Inverse: "arcsine of x", "arctan of x" (never "to the power of negative 1" for these). Hyperbolic: "hyperbolic sine of x".
- logarithm: "ln of, ...", "log base 2 of, ...", or plain "log of, ..." for base 10.
- Greek letters: say the name, "theta", "pi", "alpha", "beta", "lambda", and so on.
- multiplication: if a number sits directly next to a variable (like 3x), just say them in order with no extra word: "3 x". If two separate expressions are multiplied (like x times y, or f of x times g of x), say "times" between them.
- subtraction: "minus". A negative sign attached to a single number or variable: "negative 3", "negative x". Keep these two different.
- equals: "equals". Not equal: "does not equal". Approximately equal: "approximately equals".
- inequality: "is greater than", "is less than", "is greater than or equal to", "is less than or equal to".
- brackets: "open bracket" / "close bracket" for any kind, unless it matters, then say "curly bracket".
- Any real comma inside the math itself, such as between coordinates like x and y in a point, or between items in a list, must be written as the spoken word "comma" - never as an actual comma character. Actual comma characters you type are ONLY pause markers between dictation pieces.

Accuracy: for every part, solve carefully, then check your work by a second method (differentiate an integral, substitute a root back in, test an inequality case). For multiple choice, test every option. If the check fails, redo the part. If still unsure, say so in "idea".

Whole numbers as digits. Decimals in words: "three point five". No LaTeX, no markdown, no quotation marks inside the strings.
Reply in English.`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    unclear: { type: "STRING" },
    question: { type: "STRING" },
    parts: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          label: { type: "STRING" },
          task: { type: "STRING" },
          type: { type: "STRING" },
          idea: { type: "STRING" },
          lines: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                say: { type: "STRING" },
                why: { type: "STRING" },
              },
              required: ["say", "why"],
            },
          },
          final: { type: "STRING" },
        },
        required: ["label", "task", "type", "idea", "lines", "final"],
      },
    },
  },
  required: ["unclear", "question", "parts"],
};

function parseModelJson(raw) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.parts)) {
    throw new Error("Invalid JSON structure from model");
  }
  return parsed;
}

function buildReadableAndSpeech(parsed) {
  if (parsed.unclear && parsed.unclear.trim()) {
    const msg = "Photo unclear: " + parsed.unclear.trim();
    return { speech: msg, solution: msg };
  }

  const speechChunks = [];
  const displayLines = [];

  if (parsed.question && parsed.question.trim()) {
    speechChunks.push(parsed.question.trim());
    displayLines.push(parsed.question.trim());
  }

  for (const part of parsed.parts) {
    if (part.label && part.label.trim()) {
      speechChunks.push("Question " + part.label.trim() + ".");
      displayLines.push("\n--- Question " + part.label.trim() + " ---");
    } else if (displayLines.length > 0) {
      displayLines.push("");
    }

    if (part.task && part.task.trim()) {
      speechChunks.push(part.task.trim());
      displayLines.push("Task: " + part.task.trim());
    }
    if (part.idea && part.idea.trim()) {
      speechChunks.push(part.idea.trim());
      displayLines.push("Idea: " + part.idea.trim());
    }

    if (Array.isArray(part.lines)) {
      part.lines.forEach((line, idx) => {
        if (line.say && line.say.trim()) {
          speechChunks.push("Write: " + line.say.trim());
          displayLines.push(`${idx + 1}. ${line.say.trim()}`);
        }
        if (line.why && line.why.trim()) {
          speechChunks.push(line.why.trim());
          displayLines.push(`   (${line.why.trim()})`);
        }
      });
    }

    if (part.final && part.final.trim()) {
      speechChunks.push("Final answer: " + part.final.trim());
      displayLines.push("Final: " + part.final.trim());
    }
  }

  return {
    speech: speechChunks.join("\n"),
    solution: displayLines.join("\n").trim(),
  };
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY" });
  }

  const reqBody =
    typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { image, mimeType } = reqBody;
  if (!image || typeof image !== "string") {
    return res.status(400).json({ error: "Missing image" });
  }

  const safeMime =
    typeof mimeType === "string" && mimeType.startsWith("image/")
      ? mimeType
      : "image/jpeg";
  const base64 = (image.includes(",") ? image.split(",")[1] : image).trim();

  const payload = JSON.stringify({
    contents: [{
      parts: [
        { text: DEFAULT_PROMPT },
        { inline_data: { mime_type: safeMime, data: base64 } },
      ],
    }],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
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
            body: payload,
            signal: AbortSignal.timeout(25000),
          }
        );

        const rawBody = await r.text();
        let data = null;
        try {
          data = JSON.parse(rawBody);
        } catch {
          last = `Non-JSON response (HTTP ${r.status})`;
          continue;
        }

        if (!r.ok) {
          last = data.error?.message || `HTTP ${r.status}`;
          if (r.status >= 400 && r.status < 500 && r.status !== 429) {
            return res.status(r.status).json({ error: last });
          }
          continue;
        }

        const candidate = data.candidates?.[0];
        const text = candidate?.content?.parts?.[0]?.text;
        if (!text) {
          last = `Empty candidate (finishReason=${candidate?.finishReason || "unknown"})`;
          continue;
        }

        const parsed = parseModelJson(text);
        const { speech, solution } = buildReadableAndSpeech(parsed);
        return res.status(200).json({ parsed, speech, solution, model });
      } catch (e) {
        last = e.message;
      }
    }
    if (round === 0) await new Promise((ok) => setTimeout(ok, 1500));
  }

  return res.status(502).json({ error: "Gemini is busy, try again: " + last });
};