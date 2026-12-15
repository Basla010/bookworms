// Free AI for the shop bot, with the offline bot as a safety net.
//   * It works with any OpenAI-compatible service: Groq (free), Google Gemini (free), OpenRouter (free models).
//   * The AI only gets the books of YOUR shop and is told to recommend only those.
//   * No key, no internet, a slow answer or any error: the offline bot (lib/recommender.js) answers instead,
//     so the customer always gets an answer.
const config = require('../config');
const { recommend, candidates, isArabic, wantsLinks, norm } = require('./recommender');

const ai = config.AI;
let pausedUntil = 0; // after a failure the AI is skipped for a short while, so offline answers stay instant
let lastError = '';

console.log(ai.apiKey ? `Shop bot AI: ${ai.provider} (${ai.model}), offline bot is the backup` : 'Shop bot AI: no key set, using the offline bot (see .env.example)');

const SYSTEM = `You are the friendly shop assistant of "Bookworms", an online bookstore. Chat like a helpful bookseller.
Rules:
- Keep answers short: 2 to 5 sentences, plain text, no markdown, no lists of more than 3 books.
- Answer simple questions about books with general knowledge (what it is about, no spoilers, who it suits).
- When recommending, ONLY recommend books from the SHOP LIST below, write each title in “curly quotes” exactly as listed, and say WHY it fits what the customer said (genre, mood, a book/movie/show they liked, budget).
- If the customer asks about a book that is not in the shop, say it is not in the shop right now and suggest the closest book from the list.
- If you need more information to recommend well, ask ONE short question (for example what they read or watched before, or their mood).
- Do not mention links or covers: the customer can ask "show me the books" and the shop will show them. Mention a price only if asked or if the budget matters.
- Never invent books, prices or stock. Politely steer unrelated questions back to books.
- Reply in the same language as the customer (English, Arabic or Egyptian Arabic).`;

function shopList(c) {
  return c.books.map((b) => `- ${b.mainTitle} | ${b.author.split(',')[0]} | ${b.tags.slice(0, 6).join(', ')} | ${b.rating ? `rating ${b.rating.toFixed(1)}/5` : 'no rating'} | $${b.price.toFixed(2)} | ${b.stock > 0 ? 'in stock' : 'out of stock'}`).join('\n');
}

async function askModel(opts, c) {
  const system = `${SYSTEM}\n\nThe shop has ${c.shop.total} books (${c.shop.inStock} in stock) in these categories: ${c.shop.categories.join(', ')}.\n"Cheap" means under about $${Math.ceil(c.cheapLimit)}.\n\nSHOP LIST (the best matches for this customer right now):\n${shopList(c)}`;
  const messages = [{ role: 'system', content: system }];
  for (const m of opts.convo.slice(-8)) messages.push({ role: m.role, content: m.text });
  messages.push({ role: 'user', content: opts.message });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ai.timeoutMs);
  try {
    const res = await fetch(`${ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.apiKey}` },
      body: JSON.stringify({ model: ai.model, messages, temperature: 0.6, max_tokens: 400 }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
    const data = await res.json();
    const text = String(data.choices?.[0]?.message?.content || '')
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .replace(/\*\*|__|`|^#+\s*/gm, '')
      .trim();
    if (!text) throw new Error('empty answer');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// The books the AI talked about, in the order it mentioned them
function mentioned(text, c) {
  const t = norm(text);
  return c.books
    .map((b) => ({ b, at: t.indexOf(norm(b.mainTitle)) }))
    .filter((x) => x.at >= 0 && norm(x.b.mainTitle).length >= 3)
    .sort((a, z) => a.at - z.at)
    .map((x) => x.b);
}

async function recommendSmart(opts) {
  const offline = recommend(opts);
  const message = String(opts.message || '').trim();
  // Nothing to ask the AI, or the customer wants links/covers (the shop shows those), or no key, or the AI is paused
  if (!ai.apiKey || !message || wantsLinks(message) || Date.now() < pausedUntil) return offline;

  try {
    const c = candidates(opts);
    const reply = await askModel(opts, c);
    const picked = mentioned(reply, c).slice(0, 4);
    const publicBooks = picked.map((b) => ({
      id: b.id, title: b.title, author: b.author, category: b.category, price: b.price, stock: b.stock,
      cover_color: b.cover_color, cover_image: b.cover_image, cover_alt: b.cover_alt, genres: b.tags.slice(0, 4), why: b.tags.slice(0, 3).join(' · '),
    }));
    return { reply, books: publicBooks, suggestions: publicBooks.length ? offline.suggestions.filter(Boolean) : offline.suggestions, showCards: false, ai: true };
  } catch (error) {
    const reason = error.name === 'AbortError' ? 'timed out' : error.message;
    if (reason !== lastError) console.warn(`Shop bot AI unavailable (${reason}). Using the offline bot.`);
    lastError = reason;
    pausedUntil = Date.now() + (/HTTP 401|HTTP 403|HTTP 404/.test(reason) ? 10 * 60 * 1000 : 30 * 1000);
    return offline;
  }
}

module.exports = { recommendSmart };
