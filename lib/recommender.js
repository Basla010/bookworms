// The Bookworms shop bot. It answers simple questions about the books in the shop, recommends books
// from what a customer likes (genres, moods, books they read, movies or shows they watched),
// compares two books and respects a budget. No AI service is needed: it only uses the shop's own
// books and their genre tags, so it can never invent a book that is not on the shelf.
const db = require('../db/database');
const { norm, tagBook } = require('./genres');
const { TOPICS, MEDIA, AR, STOP } = require('./botdata');

const MORE_STOP = new Set(
  'interesting find finds found suited suit enjoy enjoyed recommendations recommendation watch watching reading looked ' +
  'thing things kind sort type tell show think thought thoughts opinion'.split(' ')
);
const isStop = (w) => STOP.has(w) || MORE_STOP.has(w);

/* ---------- Books ---------- */

const COLUMNS = 'id, title, author, category, description, price, stock, cover_color, cover_image, cover_alt, genres';

let IDF = new Map();

function loadBooks() {
  const list = db.prepare(`SELECT ${COLUMNS} FROM books`).all().map((b) => {
    const tags = b.genres ? b.genres.split(',').map((t) => t.trim()).filter(Boolean) : tagBook(b);
    const d = String(b.description || '');
    const rated = d.match(/Rated ([\d.]+) out of 5 by (?:more than )?([\d,]+)/);
    const mainTitle = b.title.split(/[:(]/)[0].trim();
    return {
      ...b,
      tags,
      tagSet: new Set(tags.map((t) => t.toLowerCase())),
      mainTitle,
      titleN: norm(mainTitle),
      authorN: norm(b.author.split(',')[0]),
      rating: rated ? Number(rated[1]) : 0,
      count: rated ? Number(rated[2].replace(/,/g, '')) : 0,
      year: (d.match(/First published in (\d{4})/) || [])[1] || '',
      custom: rated || /^تقييم/.test(d) ? '' : d,
      hay: norm(`${b.title} ${b.author} ${d} ${tags.join(' ')}`),
    };
  });
  const df = new Map();
  for (const b of list) for (const t of b.tagSet) df.set(t, (df.get(t) || 0) + 1);
  IDF = new Map([...df].map(([t, c]) => [t, Math.log(list.length / c)]));
  return list;
}

const publicBook = (b, why = '') => ({
  id: b.id, title: b.title, author: b.author, category: b.category, price: b.price, stock: b.stock,
  cover_color: b.cover_color, cover_image: b.cover_image, cover_alt: b.cover_alt, genres: b.tags.slice(0, 4), why,
});

/* ---------- Understanding the customer's message ---------- */

const isArabic = (t) => (t.match(/[\u0600-\u06FF]/g) || []).length > (t.match(/[a-z]/gi) || []).length;
const titleCase = (t) => t.replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

// Every word of the message, plus its form without a plural "s" or an Arabic prefix (ال، لل، ب، ل، و)
function wordSet(text) {
  const set = new Set();
  for (const t of norm(text).split(' ')) {
    if (!t) continue;
    set.add(t);
    if (/[a-z]/.test(t) && t.endsWith('s')) set.add(t.slice(0, -1));
    if (/[\u0600-\u06FF]/.test(t)) for (const pre of ['ال', 'لل', 'وال', 'بال', 'ب', 'ل', 'و']) if (t.startsWith(pre) && t.length - pre.length >= 2) set.add(t.slice(pre.length));
  }
  return set;
}

const RX = {
  greet: /^(hi|hello|hey|hola|hiya|salam|assalam|good morning|good evening|مرحبا|اهلا|سلام|هاي|هلا|صباح|مساء|ازيك|ازاي)( |$)/,
  thanks: /(^| )(thanks|thank you|thx|شكرا|تسلم|ميرسي)( |$)/,
  help: /(^| )(help|what can you do|how do you work|مساعده|تعمل ايه|تقدر)( |$)/,
  follow: /(^| )(another|more|else|different|other|again|next|تاني|غيره|غيرها|كمان|مختلف)( |$)/,
  like: /(^| )(liked|loved|enjoyed|read|watched|finished|saw|played|fan of|similar to|like|مثل|زي|شبه|قريت|قرات|شفت|شاهدت|حبيت|عجبني|عجبتني|استمتعت)( |$)/,
  info: /(^| )(about|tell me|what is|what s|summary|worth|is it good|how is|review|think of|thoughts on|opinion|عن|ايه|ما هو|ما هي|احكيلي|حدثني|ملخص|تقييم)( |$)/,
  compare: /( vs |versus| or |which one|which is better|better|ايهما|افضل|ولا| او )/,
  popular: /(^| )(popular|best|top|bestseller|bestsellers|best seller|best rated|highest rated|famous|trending|gift|present|مشهور|احسن|افضل|هديه|الاكثر)( |$)/,
  links: /(link|links|buy|purchase|add it to|رابط|لينك|روابط|اشتري|اشتريه)|(^| )(show|send)( me)?( the)?( books| them| covers)( please)?( |$)|وريني (الكتب|الروابط)/,
  modifier: /(^| )(lighter|darker|shorter|اخف|اغمق|اقصر)( |$)/,
  cheap: /(^| )(cheap|cheaper|affordable|budget|inexpensive|رخيص|ارخص|اقتصادي|اوفر)( |$)/,
  arabic: /(^| )(arabic|عربي|عربيه|بالعربي|بالعربيه)( |$)/,
  english: /(^| )(english|انجليزي|انجليزيه|بالانجليزي|بالانجليزيه)( |$)/,
};

function parse(text, books, vocab) {
  const raw = String(text).toLowerCase().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  const n = norm(text);
  const msg = ` ${n} `;
  const words = wordSet(text);
  const msgWords = n.split(' ');
  const p = { tags: new Map(), liked: [], named: [], media: [], authors: new Set(), priceMax: null, lang: null,
    popular: RX.popular.test(n), modifier: RX.modifier.test(n), cheap: RX.cheap.test(n), like: RX.like.test(n), info: RX.info.test(n), words: [] };
  const addTag = (tag, w) => p.tags.set(tag.toLowerCase(), Math.max(p.tags.get(tag.toLowerCase()) || 0, w));

  // Budget: "under 15", "less than $10", "20 dollars"
  const price = raw.match(/(?:under|below|less than|up to|max(?:imum)?|within|cheaper than|أقل من|اقل من|تحت|أقصى)\s*(?:\$|usd|dollars?|دولار)?\s*(\d+(?:\.\d+)?)/) ||
    raw.match(/(\d+(?:\.\d+)?)\s*(?:\$|usd|dollars?|دولار)/) || raw.match(/\$\s*(\d+(?:\.\d+)?)/);
  if (price) p.priceMax = Number(price[1]);
  if (RX.arabic.test(n)) p.lang = 'ar';
  else if (RX.english.test(n)) p.lang = 'en';

  // Books named in the message
  const cued = (key) => [...msg.matchAll(new RegExp(`(?: )(?:${RX.like.source.slice(7, -7)}|about|tell me about|عن) ${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} `, 'g'))].length > 0;
  for (const b of books) {
    const keys = [b.titleN, b.titleN.replace(/^(the|a|an) /, '')];
    const and = b.titleN.split(' and ')[0];
    if (!/^(the|a|an) /.test(and) && and.split(' ').length >= 2 && and !== b.titleN) keys.push(and);
    for (const key of new Set(keys)) {
      if (key.length < 3) continue;
      const multi = key.includes(' ');
      const arabic = /[\u0600-\u06FF]/.test(key);
      const typedCapital = !arabic && new RegExp(`(?<!^)\\b${b.mainTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text);
      const ok = (msg.includes(` ${key} `) && (multi || (arabic && key.length >= 5) || n === key || typedCapital || cued(key) ||
        RX.info.test(n) || RX.compare.test(msg) || /(^| )(is|are)( |$)/.test(n))) || (multi && !arabic && fuzzyHas(msgWords, key.split(' ')));
      if (ok) { p.named.push(b); break; }
    }
  }
  const seenTitle = new Set();
  p.named = p.named.filter((b) => !seenTitle.has(b.titleN) && seenTitle.add(b.titleN));

  // Authors named in the message
  for (const b of books) {
    const last = b.authorN.split(' ').pop();
    if (msg.includes(` ${b.authorN} `) || (last.length >= 5 && !isStop(last) && words.has(last))) p.authors.add(b.author.split(',')[0]);
  }

  // Movies, shows, games, anime
  for (const [names, tags] of MEDIA) {
    const hit = names.find((name) => msg.includes(` ${name} `));
    if (hit) { p.media.push(titleCase(hit)); tags.forEach((t, i) => addTag(t, i === 0 ? 3 : 2.2)); }
  }

  // Genres, moods and topics
  for (const [tags, keys] of TOPICS) {
    if (keys.some((k) => (k.includes(' ') ? msg.includes(` ${k} `) : words.has(k)))) tags.forEach((t, i) => addTag(t, i === 0 ? 4 : 3));
  }
  for (const [t, label] of vocab) if (label.length >= 4 && (label.includes(' ') ? msg.includes(` ${label} `) : words.has(label))) addTag(t, 3);

  p.liked = p.named;
  p.words = [...words].filter((w) => w.length >= (/[\u0600-\u06FF]/.test(w) ? 3 : 4) && !isStop(w));
  return p;
}

const hasSignal = (p) => p.tags.size || p.liked.length || p.authors.size || p.media.length;

function merge(prev, cur) {
  const tags = new Map([...prev.tags, ...cur.tags]);
  return { ...prev, ...cur, tags, liked: cur.liked.length ? cur.liked : prev.liked, media: cur.media.length ? cur.media : prev.media,
    authors: cur.authors.size ? cur.authors : prev.authors, priceMax: cur.priceMax ?? prev.priceMax, cheap: cur.cheap || prev.cheap,
    lang: cur.lang || prev.lang, popular: cur.popular || prev.popular, words: [...new Set([...prev.words, ...cur.words])] };
}

// True when two words differ by one letter (a typo)
const edit1 = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
};

// Does the message contain these title words in a row, allowing a typo or a plural ("harry poter", "steven job")?
const sameWord = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && edit1(a, b)) || a + 's' === b || b + 's' === a;
function fuzzyHas(msgWords, keyWords) {
  for (let i = 0; i + keyWords.length <= msgWords.length; i++) {
    if (keyWords.every((k, j) => sameWord(msgWords[i + j], k))) return true;
  }
  return false;
}

/* ---------- Choosing books ---------- */

const tagLabel = (tag, lang) => (lang === 'ar' ? AR[tag] || '' : tag);
const labels = (tags, lang, n) => tags.map((t) => tagLabel(t, lang)).filter(Boolean).slice(0, n);
const prettyTag = (b, lowerTag) => b.tags.find((t) => t.toLowerCase() === lowerTag) || lowerTag;

// Why a book is recommended, as a sentence fragment
function reasonText(x, lang) {
  const a = x.b.author.split(',')[0];
  const ar = lang === 'ar';
  const tags = labels(x.hit.length ? x.hit : x.b.tags, lang, 2).join(ar ? ' و' : ' and ').toLowerCase();
  if (x.sameAuthor) return ar ? `لأنه من تأليف ${a} صاحب "${x.sameAuthor.mainTitle}"` : `it's by ${a}, who also wrote “${x.sameAuthor.mainTitle}”`;
  if (x.likedBy) return ar ? `لأن فيه نفس أجواء "${x.likedBy.mainTitle}"${tags ? ` (${tags})` : ''}` : `it has the same ${tags || 'feel'} vibe as “${x.likedBy.mainTitle}”`;
  if (tags) return ar ? `كتاب ${tags} ممتاز` : `it's a great ${tags} read`;
  return ar ? 'من الكتب المحبوبة عندنا' : "it's one of our reader favourites";
}

function rank(p, pool, lang, limit) {
  const scored = pool.map((b) => {
    let s = 0;
    const hit = [];
    for (const [t, w] of p.tags) if (b.tagSet.has(t)) { s += w; hit.push(prettyTag(b, t)); }
    let likedBy = null;
    let sameAuthor = null;
    for (const l of p.liked) {
      let shared = 0;
      let weight = 0;
      for (const t of b.tagSet) if (l.tagSet.has(t)) { shared++; weight += IDF.get(t) || 1; }
      s += Math.min(weight, 12) * 0.7;
      if (l.author === b.author) { s += 4; sameAuthor = sameAuthor || l; }
      if (l.category === b.category && b.category !== 'Fiction') s += 1;
      if (shared >= 2 && !likedBy) likedBy = l;
    }
    if (p.authors.has(b.author.split(',')[0])) s += 6;
    s += Math.min(p.words.filter((w) => b.hay.includes(w)).length, 3) * 1.5;
    if (p.lang === 'ar' || (lang === 'ar' && !p.lang)) s += b.category === 'Arabic Books' ? (p.lang ? 0 : 1.5) : 0;
    const pop = b.rating ? (b.rating - 3) * 0.5 + Math.min(Math.log10(b.count || 1) / 6, 1) : 0;
    s += pop * (p.popular ? 4 : 1) + Math.random() * 0.5;
    return { b, s, hit, likedBy, sameAuthor };
  });
  const wants = hasSignal(p);
  let best = scored.filter((x) => x.s >= (wants ? 3 : 0)).sort((a, z) => z.s - a.s);
  if (wants && best.length < 2) best = scored.filter((x) => x.s >= 1.6).sort((a, z) => z.s - a.s);
  return best.slice(0, limit).map((x) => {
    const parts = [];
    if (x.sameAuthor) parts.push(lang === 'ar' ? 'من نفس المؤلف' : `More by ${x.b.author.split(',')[0]}`);
    else if (x.likedBy) parts.push(lang === 'ar' ? `مشابه لـ ${x.likedBy.mainTitle}` : `Similar to ${x.likedBy.mainTitle}`);
    const tags = labels(x.hit.length ? x.hit : x.b.tags, lang, parts.length ? 2 : 3);
    if (tags.length) parts.push(tags.join(' · '));
    if (x.b.rating) parts.push(`★ ${x.b.rating.toFixed(1)}`);
    const book = publicBook(x.b, parts.join(' • ').slice(0, 160));
    book.reason = reasonText(x, lang);
    book.rating = x.b.rating;
    return book;
  });
}

/* ---------- Words the bot says ---------- */

const T = {
  en: {
    greet: "Hi! I'm the Bookworms assistant 📚 Tell me a genre, a mood, or a book, movie or show you enjoyed, and I'll find your next read.",
    thanks: "You're welcome! Want me to look for anything else?",
    help: 'I can suggest books by genre or mood, find books like the ones you read or the shows you watched, tell you a little about a book, compare two books, and stick to your budget (try “thrillers under $15”).',
    ask: 'What are you in the mood for? Pick one below, or tell me a book, movie or show you loved.',
    none: "I couldn't find a good match for that. Try a genre, a mood, or a book you liked.",
    liked: (n) => `Since you enjoyed ${n}, you might like these:`,
    tags: (t) => `Here are my ${t} picks for you:`,
    author: (a) => `Here's what we have by ${a}:`,
    popular: 'These are our most loved books right now:',
    cheap: (m) => `Good picks under $${m}:`,
    more: 'Here are some more ideas:',
    cart: 'These go well with what is in your cart:',
    plain: 'Here are some books you might enjoy:',
    follow: 'Want something different?',
    chips: ['Show me the books', 'Show me more', 'Something cheaper', 'Something lighter'],
    top: (t, r, why) => `My top pick is “${t}”: ${why}${r}.`,
    also: (t, r, why) => `I'd also try “${t}”: ${why}${r}.`,
    rated: (r) => `, and readers rate it ${r}/5`,
    askLinks: 'Want me to show these books with their links?',
    here: 'Here they are:',
    nolinks: 'Tell me what you like first and I will find books, then I can show them with their links.',
    moods: ['Something exciting', 'Make me laugh', 'A good cry', 'Learn something new', 'Arabic books', 'For kids'],
    and: ' and ',
  },
  ar: {
    greet: 'أهلاً! أنا مساعد Bookworms 📚 قولي بتحب إيه، نوع كتب أو مزاج، أو كتاب أو فيلم أو مسلسل عجبك، وأنا أرشحلك قراءتك الجاية.',
    thanks: 'العفو! تحب أدورلك على حاجة تانية؟',
    help: 'أقدر أرشحلك كتب حسب النوع أو المزاج، أو شبه كتب قرأتها أو أفلام شفتها، وأحكيلك عن كتاب، وأقارن بين كتابين، وأراعي ميزانيتك (جرب "كتب تشويق أقل من 15").',
    ask: 'مزاجك إيه النهاردة؟ اختار من تحت، أو قولي كتاب أو فيلم أو مسلسل عجبك.',
    none: 'ملقيتش حاجة مناسبة. جرب نوع كتب أو مزاج أو كتاب عجبك.',
    liked: (n) => `بما إنك استمتعت بـ ${n}، ممكن يعجبك:`,
    tags: (t) => `دي ترشيحاتي في ${t}:`,
    author: (a) => `الكتب اللي عندنا لـ ${a}:`,
    popular: 'دي أكتر الكتب اللي الناس بتحبها:',
    cheap: (m) => `اختيارات أقل من $${m}:`,
    more: 'دي أفكار تانية:',
    cart: 'دي كتب بتتماشى مع اللي في عربيتك:',
    plain: 'دي كتب ممكن تعجبك:',
    follow: 'عايز حاجة مختلفة؟',
    chips: ['وريني الكتب', 'وريني كمان', 'حاجة أرخص', 'حاجة أخف'],
    top: (t, r, why) => `أرشحلك أولاً "${t}": ${why}${r}.`,
    also: (t, r, why) => `وجرب كمان "${t}": ${why}${r}.`,
    rated: (r) => ` والقراء بيقيّموه ${r} من 5`,
    askLinks: 'تحب أوريك الكتب بالروابط؟',
    here: 'اتفضل:',
    nolinks: 'قولي بتحب إيه الأول وأنا أرشحلك كتب، وبعدين أوريك الروابط.',
    moods: ['حاجة مشوقة', 'عايز أضحك', 'رواية حزينة', 'أتعلم حاجة جديدة', 'كتب عربي', 'للأطفال'],
    and: ' و',
  },
};

/* ---------- Answers ---------- */

function aboutBook(b, others, lang, pool, p) {
  const tags = labels(b.tags, lang, 3);
  const price = `$${b.price.toFixed(2)}`;
  let text;
  if (lang === 'ar') {
    text = `${b.mainTitle} للكاتب ${b.author.split(',')[0]}${b.year ? ` (نُشر ${b.year})` : ''}.${tags.length ? ` التصنيف: ${tags.join('، ')}.` : ''}` +
      `${b.rating ? ` تقييم القراء ${b.rating.toFixed(1)} من 5.` : ''}${b.custom ? ` ${b.custom.slice(0, 220)}` : ''} السعر ${price}${b.stock > 0 ? '' : ' (غير متوفر حالياً)'}.`;
  } else {
    text = `${b.mainTitle} by ${b.author.split(',')[0]}${b.year ? ` (first published ${b.year})` : ''}. Genres: ${tags.join(', ')}.` +
      `${b.rating ? ` Readers rate it ${b.rating.toFixed(1)} out of 5.` : ''}${b.custom ? ` ${b.custom.slice(0, 220)}` : ''} It costs ${price}${b.stock > 0 ? (b.stock <= 5 ? ` and only ${b.stock} are left.` : '.') : ' and is out of stock right now.'}`;
  }
  const similar = rank({ ...p, liked: [b], tags: new Map(), named: [] }, pool.filter((x) => x.id !== b.id), lang, 3);
  const names = similar.slice(0, 2).map((x) => `“${x.title}”`).join(lang === 'ar' ? ' و' : ' and ');
  const advice = b.rating >= 4
    ? (lang === 'ar' ? 'أنا فعلاً أرشحه، القراء بيحبوه.' : "I'd happily recommend it, readers really like it.")
    : (lang === 'ar' ? 'اختيار كويس لو بتحب النوع ده.' : "It's a solid pick if you enjoy this kind of book.");
  const lead = lang === 'ar' ? `ولو عجبك ممكن تحب كمان ${names}.` : `If you like it, you may also enjoy ${names}.`;
  return { reply: [text, advice, similar.length ? lead : ''].filter(Boolean).join('\n'), books: [publicBook(b, tags.join(' · ')), ...similar] };
}

function compareBooks(a, b, lang, p) {
  const uniq = (x, y) => labels(x.tags.filter((t) => !y.tagSet.has(t.toLowerCase())), lang, 2).join(lang === 'ar' ? ' و' : ' and ').toLowerCase();
  const ua = uniq(a, b) || a.category;
  const ub = uniq(b, a) || b.category;
  let text = lang === 'ar'
    ? `لو عايز ${ua} اختار "${a.mainTitle}"، ولو بتفضل ${ub} اختار "${b.mainTitle}".`
    : `Pick “${a.mainTitle}” if you want ${ua}; go for “${b.mainTitle}” if you prefer ${ub}.`;
  if (a.rating && b.rating && Math.abs(a.rating - b.rating) >= 0.1) {
    const hi = a.rating > b.rating ? a : b;
    text += lang === 'ar' ? ` القراء بيقيّموا "${hi.mainTitle}" أعلى شوية (${a.rating.toFixed(1)} مقابل ${b.rating.toFixed(1)}).`
      : ` Readers rate “${hi.mainTitle}” a bit higher (${a.rating.toFixed(1)} vs ${b.rating.toFixed(1)}).`;
  }
  if (a.price !== b.price) {
    const lo = a.price < b.price ? a : b;
    text += lang === 'ar' ? ` "${lo.mainTitle}" أرخص ($${lo.price.toFixed(2)}).` : ` “${lo.mainTitle}” is cheaper ($${lo.price.toFixed(2)}).`;
  }
  return { reply: text, books: [publicBook(a, ua), publicBook(b, ub)] };
}

function recommend({ cartIds = [], message = '', history = [], seen = [], last = [] }) {
  const books = loadBooks();
  const byId = new Map(books.map((b) => [b.id, b]));
  const vocab = [...new Set(books.flatMap((b) => b.tags))].map((t) => [t.toLowerCase(), norm(t)]);
  const cart = cartIds.map((id) => byId.get(id)).filter(Boolean);
  const text = String(message).trim();
  const lang = isArabic(text || history[history.length - 1] || '') ? 'ar' : 'en';
  const L = T[lang];
  // The books are sent along (so the chat can show them when asked) but they are only displayed on request
  const done = (reply, picks = [], suggestions = [], showCards = false) => ({
    reply, books: picks.map(({ reason, rating, ...book }) => book), suggestions, showCards, ai: false });
  const spoken = (intro, picks) => {
    const lines = picks.slice(0, 3).map((x, i) => {
      const r = x.rating ? L.rated(x.rating.toFixed(1)) : '';
      return (i === 0 ? L.top : L.also)(x.title, r, x.reason);
    });
    return [intro, ...lines, L.askLinks].join('\n');
  };
  const out = (reply, picks) => done(picks.length ? spoken(reply, picks) : reply, picks, picks.length ? [...L.chips] : [...L.moods]);

  // Prices and stock decide what can be offered
  const inStock = books.filter((b) => b.stock > 0);
  const sorted = inStock.map((b) => b.price).sort((a, z) => a - z);
  const cheapLimit = sorted[Math.floor(sorted.length * 0.35)] || 10;
  const poolFor = (p, extra = []) => {
    const skip = new Set([...cartIds, ...seen, ...extra]);
    const max = p.priceMax ?? (p.cheap ? Math.ceil(cheapLimit) : null);
    return inStock.filter((b) => !skip.has(b.id) && (max === null || b.price <= max) &&
      (p.lang === 'ar' ? b.category === 'Arabic Books' : p.lang === 'en' ? b.category !== 'Arabic Books' : true));
  };

  // No message: books that go with the cart (the "You might also like" rows)
  if (!norm(text)) {
    const p = { tags: new Map(), liked: cart, media: [], authors: new Set(), words: [] };
    return done(L.cart, rank(p, poolFor(p), lang, 5), [], true);
  }

  const n = norm(text);
  let p = parse(text, books, vocab);

  // Short chat messages
  if (!hasSignal(p) && !p.popular && !p.cheap && p.priceMax === null && !p.lang) {
    if (RX.thanks.test(n)) return done(L.thanks, [], [...L.moods]);
    if (RX.help.test(n)) return done(L.help, [], [...L.moods]);
    if (RX.greet.test(n) && n.split(' ').length <= 4) return done(L.greet, [], [...L.moods]);
  }

  // Links and covers are only shown when the customer asks for them
  if (RX.links.test(n) && !hasSignal(p)) {
    const shown = (p.named.length ? p.named : last.map((id) => byId.get(id)).filter(Boolean)).slice(0, 4);
    if (!shown.length) return done(L.nolinks, [], [...L.moods]);
    return done(L.here, shown.map((b) => publicBook(b, labels(b.tags, lang, 3).join(' · '))), [...L.chips], true);
  }
  if (RX.links.test(n) && p.named.length) {
    return done(L.here, p.named.slice(0, 4).map((b) => publicBook(b, labels(b.tags, lang, 3).join(' · '))), [...L.chips], true);
  }

  // A follow-up ("more", "cheaper", "something lighter") builds on what was asked before
  const follow = RX.follow.test(n) || p.modifier || (!hasSignal(p) && (p.cheap || p.priceMax !== null || p.lang));
  if (follow && history.length) {
    for (let i = history.length - 1; i >= 0; i--) {
      const before = parse(history[i], books, vocab);
      if (hasSignal(before)) { p = merge(before, p); break; }
    }
  }

  // Two books named with "or" / "vs": compare them
  if (p.named.length === 2 && RX.compare.test(` ${n} `)) {
    const r = compareBooks(p.named[0], p.named[1], lang, p);
    return done(r.reply, r.books, [...L.chips]);
  }
  // One book named with "about" / "tell me": a short summary and similar books
  if (p.named.length >= 1 && p.info && !p.like) {
    const r = aboutBook(p.named[0], [], lang, poolFor(p, p.named.map((b) => b.id)), p);
    return done(r.reply, r.books, [...L.chips]);
  }
  // A book on its own ("Dune"): the same summary
  if (p.named.length === 1 && !p.like && p.tags.size === 0 && p.words.length <= 4 && !p.media.length && !follow) {
    const r = aboutBook(p.named[0], [], lang, poolFor(p, [p.named[0].id]), p);
    return done(r.reply, r.books, [...L.chips]);
  }

  // Nothing to go on yet: ask what the customer is in the mood for
  if (!hasSignal(p) && !p.popular && !p.cheap && p.priceMax === null && !p.lang) {
    const top = rank({ tags: new Map(), liked: [], media: [], authors: new Set(), words: [], popular: true }, poolFor(p), lang, 3);
    const loved = top.map((x) => `“${x.title}”`).join(', ');
    return done(top.length ? `${L.ask}\n${lang === 'ar' ? 'وبالمناسبة الناس بتحب:' : 'Meanwhile, readers love'} ${loved}.` : L.ask, top, [...L.moods]);
  }

  let pool = poolFor(p, p.named.map((b) => b.id));
  if (p.authors.size && !p.tags.size && !p.liked.length) pool = pool.filter((b) => p.authors.has(b.author.split(',')[0]));
  const picks = rank(p, pool, lang, 3);
  if (!picks.length) return done(L.none, [], [...L.moods]);

  let intro = L.plain;
  const likedNames = [];
  for (const b of p.liked) if (likedNames.length < 2 && !likedNames.some((x) => x.split(' ')[0] === b.mainTitle.split(' ')[0])) likedNames.push(b.mainTitle);
  const mediaNames = p.media.filter((m) => !p.liked.some((b) => b.titleN.includes(norm(m)))).slice(0, 1);
  const topTags = [...p.tags].sort((x, y) => y[1] - x[1]).map(([t]) => prettyTag({ tags: books.find((b) => b.tagSet.has(t))?.tags || [t] }, t));
  if (likedNames.length || mediaNames.length) intro = L.liked([...likedNames, ...mediaNames].join(L.and));
  else if (p.priceMax !== null || p.cheap) intro = L.cheap(p.priceMax ?? Math.ceil(cheapLimit));
  else if (follow && history.length && RX.follow.test(n)) intro = L.more;
  else if (p.authors.size && !p.tags.size) intro = L.author([...p.authors][0]);
  else if (labels(topTags, lang, 2).length) intro = L.tags(labels(topTags, lang, 2).join(L.and).toLowerCase());
  else if (p.popular) intro = L.popular;
  return out(intro, picks);
}

// Books the AI may talk about for this message: the ones named, the last ones shown, and the best matches
function candidates({ cartIds = [], message = '', history = [], seen = [], last = [] }, n = 14) {
  const books = loadBooks();
  const byId = new Map(books.map((b) => [b.id, b]));
  const vocab = [...new Set(books.flatMap((b) => b.tags))].map((t) => [t.toLowerCase(), norm(t)]);
  let p = parse(message, books, vocab);
  if (!hasSignal(p)) {
    for (let i = history.length - 1; i >= 0; i--) {
      const before = parse(history[i], books, vocab);
      if (hasSignal(before)) { p = merge(before, p); break; }
    }
  }
  const skip = new Set(cartIds);
  const pool = books.filter((b) => b.stock > 0 && !skip.has(b.id));
  const lang = isArabic(message) ? 'ar' : 'en';
  let ranked = rank({ ...p, popular: p.popular || !hasSignal(p) }, pool, lang, n);
  if (ranked.length < 6) ranked = ranked.concat(rank({ tags: new Map(), liked: [], media: [], authors: new Set(), words: [], popular: true }, pool, lang, 8));
  const list = [...p.named, ...last.map((id) => byId.get(id)), ...ranked.map((r) => byId.get(r.id))].filter(Boolean);
  const unique = [...new Map(list.map((b) => [b.id, b])).values()].slice(0, n + 4);
  return { books: unique, shop: { total: books.length, inStock: pool.length, categories: [...new Set(books.map((b) => b.category))] }, cheapLimit: pool.map((b) => b.price).sort((a, z) => a - z)[Math.floor(pool.length * 0.35)] || 10 };
}

module.exports = { recommend, candidates, isArabic, wantsLinks: (text) => RX.links.test(norm(text)), norm };
