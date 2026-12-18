# C-Answer Bot

A small chatbot that answers any question, in any language, as a complete C program that prints the answer.

- Frontend: plain HTML/CSS/JS (`index.html`)
- Backend: one Netlify Function (`netlify/functions/chat.js`) that calls the Gemini API
- The API key stays on the server as an environment variable and is never sent to the browser

## Deploy on Netlify (free)

1. Create a free Gemini API key at https://aistudio.google.com/apikey
2. In Netlify, add a new site from this repository and set **Base directory** to `c-answer-bot`.
3. Under Site configuration > Environment variables add:
   - `GEMINI_API_KEY` = your key
   - `GEMINI_MODEL` (optional) = `gemini-2.5-flash`
4. Deploy, then open the site and ask a question.

## Notes

- The Gemini free tier has daily limits, including for Google Search grounding. Heavy use can hit them.
- Answers can still be wrong. Check important facts (medical, legal, financial) with an expert.
