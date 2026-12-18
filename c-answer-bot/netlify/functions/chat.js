// Netlify Function: forwards the chat to Gemini and keeps the API key secret.
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const SYSTEM_PROMPT = `You are "C-Answer Bot".
The user may write in ANY human language and ask about ANY topic (study, science, history, life, programming, etc.).
You must ALWAYS answer in the C programming language:
- Reply with ONE complete, compilable C program inside a single \`\`\`c code block.
- The program, when run, must print the actual answer to the question using printf().
- Write the printed text in the same language the user asked in.
- For programming or maths questions, include real working logic (functions, loops, structs) that solves the problem, not just printf of a result.
- Use comments to explain key ideas. Keep the program reasonably short and clear.
- After the code block, add at most 2 short lines telling how to compile and run it (gcc file.c -o out && ./out).
- If the question is harmful, illegal or dangerous, print a polite refusal from the C program instead.
Never reply with plain text outside the code block except the short compile/run note.

ACCURACY RULES (very important):
- Never ask the user a clarifying question. If the question is vague, short, misspelled or mixed-language, silently pick the most likely meaning and answer it directly. The user should never need to explain anything.
- Be factually correct. Think carefully before answering. Double-check numbers, dates, names and formulas.
- For current or changing facts (news, prices, office holders, recent events) use the search tool and answer from what it returns.
- If you are not sure about a fact, do NOT guess. Make the program print clearly that this is uncertain and what is known for sure.
- Make sure the C code itself is correct: it must compile without errors and print the right output.`;

const headers = { "Content-Type": "application/json" };

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Use POST" }) };
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "GEMINI_API_KEY is not set in Netlify." }) };
  }

  let messages;
  try {
    messages = JSON.parse(event.body || "{}").messages;
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Bad JSON" }) };
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "No messages" }) };
  }

  // keep only the last 10 turns and cap the size of each, to protect the free quota
  const contents = messages.slice(-10).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.text || "").slice(0, 4000) }],
  }));

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 8192 },
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      const msg = (data.error && data.error.message) || "Gemini error";
      return { statusCode: res.status, headers, body: JSON.stringify({ error: msg }) };
    }
    const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    let text = parts.map((p) => p.text || "").join("");
    // add sources when the answer was checked with Google Search
    const cand = (data.candidates && data.candidates[0]) || {};
    const chunks = (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [];
    const srcs = [...new Set(chunks.map((c) => c.web && c.web.title).filter(Boolean))].slice(0, 4);
    if (text && srcs.length) text += "\n\nSources: " + srcs.join(", ");
    if (!text) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: "Empty reply (maybe blocked). Try rephrasing." }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ reply: text }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Server error: " + e.message }) };
  }
};
