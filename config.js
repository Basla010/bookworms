// Loads the .env file if it exists (built into Node 20.12+, no extra library needed)
try {
  process.loadEnvFile();
} catch {
  // no .env file, fall back to real environment variables
}

const isProduction = process.env.NODE_ENV === 'production';

if (!process.env.JWT_SECRET) {
  if (isProduction) {
    throw new Error('JWT_SECRET is not set. Refusing to start without it.');
  }
  console.warn('Warning: JWT_SECRET is not set, using an insecure development secret.');
}

// The shop is called Bookworms (an old STORE_NAME=Bookstore in .env is ignored)
const STORE_NAME = !process.env.STORE_NAME || process.env.STORE_NAME === 'Bookstore' ? 'Bookworms' : process.env.STORE_NAME;

module.exports = {
  JWT_SECRET: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  JWT_EXPIRES_IN: '7d',
  PORT: process.env.PORT || 3000,
  STORE_NAME,

  // Free AI for the shop bot (optional). Without a key the bot works offline from the shop's own books.
  // Get a free key (no credit card) from Groq: console.groq.com/keys  or Google Gemini: aistudio.google.com/apikey
  AI: (() => {
    const provider = (process.env.LLM_PROVIDER || (process.env.GEMINI_API_KEY && !process.env.GROQ_API_KEY && !process.env.LLM_API_KEY ? 'gemini' : 'groq')).toLowerCase();
    const presets = {
      groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', key: process.env.GROQ_API_KEY },
      gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.6-flash', key: process.env.GEMINI_API_KEY },
      openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-oss-120b:free', key: process.env.OPENROUTER_API_KEY },
    };
    const preset = presets[provider] || presets.groq;
    return {
      provider,
      apiKey: process.env.LLM_API_KEY || preset.key || '',
      baseUrl: (process.env.LLM_BASE_URL || preset.baseUrl).replace(/\/$/, ''),
      model: process.env.LLM_MODEL || preset.model,
      timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 9000,
    };
  })(),

  // Visa / card payments through Paymob (Egypt). Card is switched off until all five are set.
  PAYMOB: {
    secretKey: process.env.PAYMOB_SECRET_KEY || '',
    publicKey: process.env.PAYMOB_PUBLIC_KEY || '',
    integrationId: Number(process.env.PAYMOB_INTEGRATION_ID) || 0,
    hmacSecret: process.env.PAYMOB_HMAC_SECRET || '',
    // Your prices are in dollars, Paymob charges Egyptian pounds: how many EGP is 1 dollar
    egpPerUsd: Number(process.env.PAYMOB_EGP_PER_USD) || 0,
    // The public address of your site, e.g. https://mybookstore.com (Paymob must be able to reach it)
    siteUrl: (process.env.SITE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, ''),
  },

  // Email. Leave SMTP_HOST empty and emails are printed in the terminal instead.
  MAIL: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || `${STORE_NAME} <no-reply@localhost>`,
  },
};
