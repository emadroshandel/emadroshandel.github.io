// Serverless proxy between the portfolio chat and Google Gemini.
// The file keeps its original name because the page calls /.netlify/functions/claude.
const PROFILE_CONTEXT = require('./profile.js');

const ALLOWED_ORIGINS = [
  'https://emadroshandel.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000'
];
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 600;
const MODEL = 'gemini-2.5-flash';

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
    'Content-Type': 'application/json'
  };
}

function reply(statusCode, headers, text) {
  return { statusCode, headers, body: JSON.stringify({ reply: text }) };
}

// Only whole numbers in a sane range are accepted from the page, so this cannot carry instructions.
function statsLine(stats) {
  if (!stats || typeof stats !== 'object') return '';
  const pick = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : null);
  const c = pick(stats.citations), h = pick(stats.h_index), i = pick(stats.i10_index);
  if (c === null || h === null || i === null) return '';
  return `\n\nCURRENT GOOGLE SCHOLAR METRICS: ${c} total citations, h-index ${h}, i10-index ${i}.`;
}

exports.handler = async function (event) {
  const origin = (event.headers && (event.headers.origin || event.headers.Origin)) || '';
  const headers = corsHeaders(origin);

  // Preflight request from the browser
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return reply(405, headers, 'Method not allowed.');
  }
  // Refuse calls that do not come from the portfolio page
  if (!ALLOWED_ORIGINS.includes(origin)) {
    return reply(403, headers, 'This assistant only answers from emadroshandel.github.io.');
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch (err) {
    return reply(400, headers, 'Invalid request.');
  }

  const messages = Array.isArray(payload.messages) ? payload.messages.slice(-MAX_MESSAGES) : [];
  const valid = messages.length > 0 && messages.every(
    (m) => m && (m.role === 'user' || m.role === 'assistant') &&
      typeof m.content === 'string' && m.content.length > 0 && m.content.length <= MAX_MESSAGE_CHARS * 4
  ) && messages[messages.length - 1].role === 'user' &&
    messages[messages.length - 1].content.length <= MAX_MESSAGE_CHARS;
  if (!valid) {
    return reply(400, headers, 'Invalid request.');
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          // The system prompt is fixed here; anything named "system" in the request is ignored.
          system_instruction: { parts: [{ text: PROFILE_CONTEXT + statsLine(payload.stats) }] },
          contents: messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }]
          })),
          generationConfig: { maxOutputTokens: 600, temperature: 0.7 }
        })
      }
    );

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!response.ok || !text) {
      console.error('Gemini error', response.status, JSON.stringify(data.error || data).slice(0, 500));
      return reply(502, headers, 'The assistant is unavailable right now. Please try again later.');
    }
    return reply(200, headers, text);
  } catch (err) {
    console.error('Function error', err);
    return reply(500, headers, 'The assistant is unavailable right now. Please try again later.');
  }
};
