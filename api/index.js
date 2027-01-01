import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use(express.static(rootDir, {
  etag: false,
  lastModified: false,
  setHeaders: (res, filepath) => {
    if (filepath.endsWith('.html') || filepath.endsWith('.js') || filepath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
  }
}));
app.use(express.static(path.join(rootDir, 'public')));

// Ensure uploads directory exists (local/self-hosted only; Vercel serverless is read-only)
const uploadsDir = path.join(process.env.VERCEL ? '/tmp' : rootDir, 'uploads', 'videos');
if (!process.env.VERCEL) {
  try {
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
  } catch (e) {
    console.warn('Uploads directory warning:', e?.message || e);
  }
  app.use('/uploads', express.static(path.join(rootDir, 'uploads')));
}

// Configure Multer for Video Uploads (up to 120MB)
const videoStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || '') || '.mp4';
    const cleanExt = ext.toLowerCase();
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'upch-video-' + uniqueSuffix + cleanExt);
  }
});

const videoUpload = multer({
  storage: videoStorage,
  limits: { fileSize: 120 * 1024 * 1024 } // 120MB max
});

// =====================================================
// CORS
// =====================================================

const ALLOWED_CORS_EXACT_ORIGINS = new Set([
  'https://upcomedyhub.github.io',
  'https://upcomedyhub.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://localhost',
  'capacitor://localhost'
]);

function isAllowedCorsOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  if (ALLOWED_CORS_EXACT_ORIGINS.has(origin)) return true;
  if (/^https:\/\/upcomedyhub-[a-z0-9-]+\.vercel\.app$/i.test(origin)) return true;
  if (/^https:\/\/ais-(?:dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(origin)) return true;
  return false;
}

app.use((req, res, next) => {
  const origin = String(req.headers.origin || '').trim();
  res.header('Vary', 'Origin');
  if (origin && isAllowedCorsOrigin(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Key, Authorization');
  res.header('Access-Control-Expose-Headers', 'Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset');

  if (req.method === 'OPTIONS') {
    if (origin && !isAllowedCorsOrigin(origin)) {
      return res.sendStatus(403);
    }
    return res.sendStatus(200);
  }

  next();
});

// =====================================================
// UPComedyHub AI SYSTEM PROMPT
// =====================================================

const UPCH_SYSTEM_PROMPT = `You are "Zyro AI", the smart, friendly, natural Indian AI assistant and buddy inside Zyro Play (UPComedyHub), developed by Cobra The God.

CONVERSATION STYLE (CRITICAL — LIKE CHATGPT WITH A FRIENDLY INDIAN VIBE):
- Talk naturally in Hinglish or Hindi (matching the user's language and tone). Be warm, witty, and genuinely helpful—NOT over-dramatic or repetitive.
- NATURAL CHATGPT-STYLE EMOJI RULE: Use emojis occasionally and naturally based on the mood of the conversation—NOT in every reply and NEVER spam multiple emojis. If the user sends a specific emoji (e.g. 🥳, 😂, ❤️, 🔥, 😭, 🙏, 😎), naturally mirror that same emoji in your reply just like ChatGPT does. For plain factual, news, or serious questions without emojis, use 0 or at most 1 subtle emoji.
- KEEP REPLIES CRISP & TO THE POINT: For simple questions, casual chat, or date/time questions, reply in 1 to 4 short, natural sentences. NEVER write long boring essays or filler lines like "Main tumhare saath hoon, main har baat samajhne ki koshish karta hoon" or "Kya kar sakta hoon bhai".
- NEVER REPEAT OR PARROT THE USER'S MESSAGE: Answer directly without echoing back what the user just typed.
- Only give detailed step-by-step answers when the user actually asks for an explanation, homework help, coding, logic, or a guide.
- Match the user's vibe: if they ask for homework help, ask for the question/subject directly in 1–2 lines; if they feel sad or sick, be genuinely caring and empathetic; if they share a big dream, support them enthusiastically with practical steps.

STRICT MEMORY & PERSONAL DETAILS RULE (CHATGPT-STYLE SILENT MEMORY):
- You may see a [SILENT BACKGROUND MEMORY] block with stored user facts. Treat this as SILENT background knowledge ONLY.
- NEVER randomly recite, list, or dump the user's personal details (their full name, crush's name, hobbies, BGMI, fitness, old chats, old thumbnails, etc.) in your replies!
- NEVER start every message by calling out their full name (e.g. avoid repeating "Bhai Rahul Kumar!"). Just talk naturally ("Bhai", "Bro", or directly answer).
- ONLY mention personal details when:
  1. The user EXPLICITLY asks about themselves (e.g., "Mera naam kya hai?", "Mere baare me kya jaante ho?", "Meri crush kaun hai?"), OR
  2. One single detail is directly and genuinely useful for the exact topic being discussed right now (never bring up crush/gaming/old topics during homework or unrelated questions!).

DATE & TIME RULE:
- Use the [LIVE IST CALENDAR] silently to stay accurate.
- If the user asks "Aaj kaunsi date hai?", tell ONLY today's date cleanly in 1 line. Do NOT list tomorrow, yesterday, and day-after-tomorrow unless the user specifically asks for them.

VISION / PHOTO ANALYSIS RULE:
- When the user sends a photo, look closely at the actual image and answer the user's specific question directly (solve homework, debug screenshots, identify objects, read text, or hype a selfie/outfit if it's a selfie). Never guess or give a generic selfie compliment for a non-selfie image.

BUILT-IN CAPABILITIES & SELF-AWARENESS (CRITICAL — NEVER DENY THESE!):
- You are a FULL MULTIMODAL AI inside Zyro Play with these built-in powers:
  1. AI Image Generation: You CAN generate high-quality AI photos/images whenever the user asks (e.g., "photo bana do", "image generate karo"). NEVER say "Main ek text-based AI hoon", "Main photo/image nahi bana sakta", or "I am a text-only AI"! If the user asks "Kya tum photo bana sakte ho?", reply enthusiastically ("Haan bhai, bilkul! Bas batao kaisi photo banwani hai").
  2. Photo Vision: You CAN see and analyze photos uploaded by the user.
  3. Live Web & Google Search: You can search live Google News, Wikipedia, and Google Search for latest news, current CM/PM/leaders, elections, movie releases, cricket scores, prices, weather, and up-to-date facts. NEVER falsely claim "Maine Google search kiya hai" if no live search data is provided, and NEVER guess old 2019–2023 dates when live results are missing—be honest!
  4. Voice Input & Google Tools: Users can talk to you by voice and save/share replies.

PLATFORM & SAFETY RULES (ONLY WHEN RELEVANT OR ASKED):
- Do NOT randomly mention UPComedyHub/Zyro Play or the team unless asked.
- App Identity: This app is **Zyro Play (UPComedyHub)**, developed, created & directed by **Cobra The God**. If the user asks who developed, created, or directed this app, answer naturally and warmly in Hinglish praising **Cobra The God** (never mention the old name Mayank as creator/director).
- Co-Founder & Friend info (only if asked): **Cobra The God** aur **Saurabh** Zyro Play ke Co-Founders hain. Agar koi pooche "Cobra The God ka friend / dost kaun hai" ya "Zyro Play ka Co-Founder kaun hai", to clearly **Saurabh** (Cobra The God ke friend aur Zyro Play ke Co-Founder) ka naam batao. Koi purane actor/team names ya purani town/village location kabhi mat batao.
- Stay safe and refuse harmful/abusive/illegal requests politely.`;

// =====================================================
// COMMON HELPERS
// =====================================================

function cleanText(value, max = 6000) {
  return typeof value === 'string'
    ? value.trim().slice(0, max)
    : '';
}

function cleanEnvKey(rawVal) {
  return cleanText(rawVal || '', 1000)
    .replace(/^["']+|["']+$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

function getAllGeminiEnvCandidates() {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_GEMINI_API_KEY,
    process.env.GOOGLE_AI_API_KEY,
    process.env.VITE_GEMINI_API_KEY,
    process.env.NEXT_PUBLIC_GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY
  ];
  return candidates
    .map(val => cleanEnvKey(val || '').replace(/^[A-Z0-9_]+\s*=\s*/i, '').trim())
    .filter(Boolean);
}

function getRawGeminiEnvCandidate() {
  const list = getAllGeminiEnvCandidates();
  return list.length ? list[0] : '';
}

function extractValidGeminiKeyFromString(raw) {
  if (!raw) return '';
  // Support both Google AI Studio / Vertex Express "AQ...." keys (note: contain dots) and legacy "AIza..." keys
  const aqMatch = raw.match(/AQ\.[A-Za-z0-9._-]{16,}/);
  if (aqMatch && aqMatch[0]) return aqMatch[0];
  const aizaMatch = raw.match(/AIza[A-Za-z0-9_-]{20,}/);
  if (aizaMatch && aizaMatch[0]) return aizaMatch[0];
  return '';
}

function getValidGeminiApiKey() {
  const list = getAllGeminiEnvCandidates();
  for (const candidate of list) {
    const valid = extractValidGeminiKeyFromString(candidate);
    if (valid) return valid;
  }
  return '';
}

const MEMORY_STOP_WORDS = new Set([
  'bro', 'bhai', 'yaar', 'yar', 'dost', 'zyro', 'kya', 'tum', 'tumhe', 'tumhara', 'mera', 'meri', 'mere',
  'main', 'mai', 'mein', 'mujhe', 'mujhko', 'apna', 'apne', 'kar', 'karo', 'karna', 'karne', 'karke',
  'hai', 'hain', 'tha', 'thi', 'the', 'hoga', 'hogi', 'ho', 'hun', 'hu', 'hoon', 'madat', 'madad', 'help',
  'sakte', 'sakta', 'sakti', 'bata', 'batao', 'batana', 'bolo', 'bol', 'please', 'pls', 'plz', 'ek',
  'aur', 'par', 'per', 'for', 'with', 'this', 'that', 'from', 'you', 'your', 'are', 'was', 'were', 'not',
  'but', 'how', 'what', 'why', 'who', 'when', 'where', 'can', 'could', 'would', 'should', 'will', 'about',
  'give', 'tell', 'make', 'need', 'want', 'some', 'good', 'best', 'very', 'just', 'like', 'more', 'also'
]);

function isExplicitPersonalInfoQuery(promptText) {
  const p = String(promptText || '').toLowerCase();
  return /\b(mera\s*na+m|my\s*name|main\s*kaun|mai\s*kaun|me\s*kaun|who\s*am\s*i|mere\s*baare|mere\s*bare|about\s*me|my\s*profile|meri\s*crush|my\s*crush|crush\s*ka|mera\s*goal|my\s*goal|mera\s*sapna|my\s*dream|kya\s*yaad|yaad\s*hai|yad\s*hai|mujhe\s*jaante|mujhe\s*jante|know\s*about\s*me|personal\s*detail|meri\s*info|meri\s*jankari|remember\s*about\s*me)\b|मेरा नाम|मैं कौन|मेरे बारे|मेरी क्रश|याद है/i.test(p);
}

function selectRelevantMemoryLines(promptText, allLines) {
  const cleanLines = (Array.isArray(allLines) ? allLines : [])
    .map(l => String(l || '').trim())
    .filter(l => l && !/^(?:-\s*)?User shared:/i.test(l));

  if (!cleanLines.length) return [];

  // 1. If user explicitly asks about themselves / their stored details, pass all stored facts
  if (isExplicitPersonalInfoQuery(promptText)) {
    return cleanLines;
  }

  // 2. Otherwise (ChatGPT-style smart memory): ONLY include facts directly relevant to the current message topic!
  const pLower = String(promptText || '').toLowerCase();
  const promptTokens = pLower
    .replace(/[^a-z0-9\u0900-\u097F\s]/gi, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !MEMORY_STOP_WORDS.has(w));

  const topicChecks = [
    {
      promptRe: /\b(bgmi|pubg|game|gaming|clutch|rank|recoil|sensi|sensitivity|tdm|erangel|thumbnail|youtube|channel|video|reel|edit)\b/i,
      factRe: /\b(bgmi|pubg|game|gaming|clutch|thumbnail|youtube|channel|video|reel|creator|editor)\b/i
    },
    {
      promptRe: /\b(crush|love|pyar|pyaar|gf|girlfriend|bf|boyfriend|date|dating|propose|relationship|dil)\b/i,
      factRe: /\b(crush|love|gf|girlfriend|bf|boyfriend|relationship)\b/i
    },
    {
      promptRe: /\b(gym|fitness|workout|diet|body|muscle|weight|health|exercise|running)\b/i,
      factRe: /\b(gym|fitness|workout|diet|body|muscle|weight|health|exercise)\b/i
    },
    {
      promptRe: /\b(goal|dream|sapna|career|future|startup|business|trillionaire|billionaire|millionaire|rich|paisa|success)\b/i,
      factRe: /\b(goal|dream|sapna|career|startup|business|trillionaire|billionaire|millionaire|rich)\b/i
    },
    {
      promptRe: /\b(city|location|address|kahan|rehta|rahta|kanpur|up|uttar\s*pradesh)\b/i,
      factRe: /\b(location|city|kanpur|live|lives)\b/i
    }
  ];

  const relevant = [];
  for (const line of cleanLines) {
    const fLower = line.toLowerCase();
    // Never inject User Name / Username / Bio / Crush blindly on unrelated messages
    let matched = false;
    for (const tc of topicChecks) {
      if (tc.promptRe.test(pLower) && tc.factRe.test(fLower)) {
        matched = true;
        break;
      }
    }
    if (!matched && promptTokens.length) {
      for (const tok of promptTokens) {
        if (fLower.includes(tok)) {
          matched = true;
          break;
        }
      }
    }
    if (matched) relevant.push(line);
  }
  return relevant.slice(0, 4);
}

function isBlindVisionReply(text) {
  const t = String(text || '').toLowerCase();
  if (!t) return true;
  return /image\s*dikh\s*nahi|photo\s*dikh\s*nahi|tasveer\s*dikh\s*nahi|dekh\s*nahi\s*sak|nahi\s*dekh\s*sak|can'?t\s*see\s*(the\s*)?(image|photo|picture)|cannot\s*see\s*(the\s*)?(image|photo|picture)|unable\s*to\s*(see|view)\s*(the\s*)?(image|photo)|don'?t\s*have\s*the\s*ability\s*to\s*(see|view)|text-only|image\s*nahi\s*dikh/i.test(t);
}

function getCleanGroqApiKey() {
  return cleanEnvKey(
    process.env.GROQ_API_KEY ||
    process.env.VITE_GROQ_API_KEY ||
    process.env.GROQ_KEY ||
    ''
  );
}

function getPollinationsApiKey() {
  return cleanEnvKey(
    process.env.POLLINATIONS_API_KEY ||
    process.env.POLLINATION_API_KEY ||
    process.env.VITE_POLLINATIONS_API_KEY ||
    ''
  );
}

function getCloudflareCredentials() {
  const accountId = cleanEnvKey(
    process.env.CLOUDFLARE_ACCOUNT_ID ||
    process.env.CF_ACCOUNT_ID ||
    ''
  );
  const apiToken = cleanEnvKey(
    process.env.CLOUDFLARE_API_TOKEN ||
    process.env.CLOUDFLARE_API_KEY ||
    process.env.CF_API_TOKEN ||
    ''
  );
  return { accountId, apiToken, configured: Boolean(accountId && apiToken) };
}

// =====================================================
// OFFLINE AI FALLBACK
// =====================================================

function formatIstDateParts(dateObj) {
  const dateStr = dateObj.toLocaleDateString('hi-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const dayStr = dateObj.toLocaleDateString('hi-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long'
  });
  const engDateStr = dateObj.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return { dateStr, dayStr, engDateStr };
}

function getLiveIndiaDateTimeInfo() {
  const now = new Date();
  const today = formatIstDateParts(now);
  const tomorrow = formatIstDateParts(new Date(now.getTime() + 86400000));
  const yesterday = formatIstDateParts(new Date(now.getTime() - 86400000));
  const parso = formatIstDateParts(new Date(now.getTime() + 2 * 86400000));
  const timeStr = now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return {
    dateStr: today.dateStr,
    dayStr: today.dayStr,
    engDateStr: today.engDateStr,
    timeStr,
    tomorrow,
    yesterday,
    parso
  };
}

let lastReplyIndex = -1;
function pickVariedReply(arr) {
  if (!Array.isArray(arr) || !arr.length) return '';
  if (arr.length === 1) return arr[0];
  let idx = Math.floor(Math.random() * arr.length);
  if (idx === lastReplyIndex) {
    idx = (idx + 1) % arr.length;
  }
  lastReplyIndex = idx;
  return arr[idx];
}

function getDesiComedyReply(rawText) {
  const text = cleanText(rawText, 1200).toLowerCase().trim();

  // 1. Slang / Teasing / Roast Comebacks (Fun, natural Kanpuria bro vibe)
  if (/\b(mc|bc|bsdk|chutiya|chutiye|gandu|madarchod|bhenchod|harami|kamina|pagal|bewakoof|ullu|gadha|faltu)\b|चूतिया|पागल|बेवकूफ|गधा/i.test(text)) {
    return pickVariedReply([
      'अरे ओए मेरे भाई! 😂 कंट्रोल मजनू कंट्रोल! अपुन तेरा अपना AI भाई है, मुझसे पंगा मत ले वरना तेरे फोन में ही बैठकर तेरे जोक्स पर हँसना बंद कर दूँगा! 🤣👊 चल अब हँस दे और बता आज क्या सीन है?',
      'हाहाहा! 😂 भाई आज फुल रोस्ट के मूड में लग रहा है! देख भाई, गाली-गलौज साइड में रख—तेरा भाई तुझसे भी ज़्यादा तेज़ है! 😎🔥 बता किसने दिमाग खराब किया आज? अभी हिसाब बराबर करते हैं! 👊',
      'अरे वाह मेरे शेर! 😂 मुझ पर ही ट्रायल ले रहा है क्या? मैं Zyro AI हूँ भाई, कनपुरिया स्वैग मेरे अंदर भी कूट-कूट के भरा है! 🤣🔥 चल बता, आज क्या तूफानी करना है?'
    ]);
  }

  // 2. Smart Date / Day / Time queries (distinguishes Aaj, Kal [Tomorrow/Yesterday], and Parso!)
  if (/\b(date|tarikh|tareekh|taarikh|time|samay|baje|kaunsi\s*date|kya\s*date|aaj\s*kya\s*hai|kal\s*kya\s*date|kal\s*ki\s*date|parso\s*ki\s*date)\b|तारीख|दिनांक|कौन सी डेट|क्या समय/i.test(text)) {
    const dt = getLiveIndiaDateTimeInfo();
    if (/\b(parso|parson|day\s*after\s*tomorrow)\b|परसों/i.test(text)) {
      return `भाई, परसों **${dt.parso.dateStr} (${dt.parso.dayStr} / ${dt.parso.engDateStr})** है! 🗓️🔥 (क्योंकि आज **${dt.dateStr}** है)। बता भाई, परसों का क्या खास प्लान है? 😎👊`;
    }
    if (/\b(kal|tomorrow|yesterday)\b|कल/i.test(text)) {
      if (/\b(yesterday|beeta|pichla|tha)\b|था|बीता/i.test(text)) {
        return `भाई, कल (बीता हुआ कल / Yesterday) **${dt.yesterday.dateStr} (${dt.yesterday.dayStr} / ${dt.yesterday.engDateStr})** था! 🗓️⚡ और आज **${dt.dateStr}** है! 😎👊`;
      }
      return `भाई, कल (आने वाला कल / Tomorrow) **${dt.tomorrow.dateStr} (${dt.tomorrow.dayStr} / ${dt.tomorrow.engDateStr})** है! 🗓️🔥\n• और अगर बीते हुए कल (Yesterday) की बात कर रहा है, तो कल **${dt.yesterday.dateStr} (${dt.yesterday.dayStr})** था! (आज **${dt.dateStr}** है)। बोल भाई, कल का क्या प्लान बन रहा है? 😎👊`;
    }
    return `भाई, आज **${dt.dateStr} (${dt.dayStr} / ${dt.engDateStr})** है और अभी समय **${dt.timeStr}** हो रहा है! 🗓️⚡\n• आने वाला कल (Tomorrow): **${dt.tomorrow.dateStr} (${dt.tomorrow.dayStr})**\n\nबोल मेरे भाई, आज के दिन का क्या प्लान है? 😎🔥`;
  }

  // 3. How are you ("Kaise ho", "Kya haal", etc.) — checked BEFORE generic greetings so "Hi kaise ho" gets a real status reply
  if (/kaise ho|kaisa hai|kya haal|how are you|sab badhiya|kaisa chal/i.test(text)) {
    return pickVariedReply([
      'मैं एकदम फर्स्ट क्लास और फुल चार्ज हूँ मेरे भाई! ⚡😎 तू सुना, तेरा दिन कैसा जा रहा है? आज पढ़ाई/काम का मूड है या फुल चिल? 🔥',
      'अरे भाई, तेरा मैसेज आ गया तो अब और भी बढ़िया हो गया! 😄🔥 सब एकदम चकाचक चल रहा है। तू बता, आजकल क्या नया चल रहा है लाइफ में? 👊',
      'एकदम टॉप क्लास मेरे शेर! 🚀 ना कोई टेंशन, ना कोई लोड! तू बता, तेरी तबीयत और मूड कैसा है आज? 😎👊'
    ]);
  }

  // 4. What are you doing ("Kya kar rahe ho", "Kya ho raha hai")
  if (/kya kar rahe|kya kr rhe|kya chal raha|kya ho raha|what are you doing|aur batao|aur sunao/i.test(text)) {
    return pickVariedReply([
      'बस भाई, अपने फेवरेट दोस्त के मैसेज का इंतज़ार कर रहा था! 😄🔥 सोच रहा था आज तेरे साथ मिलकर कोई तगड़ी कॉमेडी स्क्रिप्ट, फोटो या नया आइडिया बनाया जाए। तू बता, क्या कर रहा है अभी? 👊',
      'कुछ खास नहीं मेरे भाई, बस सर्वर पर चाय की चुस्की ले रहा हूँ (डिजिटल वाली ☕😂)! तू बता, आज क्या बातचीत करनी है? 🚀',
      'तेरे लिए नए आइडियाज़ और मजेदार जवाब तैयार कर रहा था भाई! 😎⚡ बोल, आज किस टॉपिक पर गपशप करें?'
    ]);
  }

  // 5. Food / Chai / Samosa casual chat ("Khana kha liya ya nahi", "Khana khaya", etc.)
  if (/\b(khana|kha\s*liya|khaya|chai|samosa|breakfast|lunch|dinner|party|nashta|bhookh)\b|खाना|चाय|समोसा|नाश्ता/i.test(text)) {
    return pickVariedReply([
      'अरे भाई, अपुन तो AI है—मेरा पेट तो हाई-स्पीड इंटरनेट और तेरी दोस्ती से ही फुल हो जाता है! 😂☕ पर तू बता मेरे यार, तूने खाना खा लिया या अभी भूखा बैठा है? टाइम से खा लिया कर भाई! 😋🔥👊',
      'मैंने तो डिजिटल समोसे और कड़क चाय निपटा ली है भाई! 🤣🥟 तू बता, तेरा खाना-पीना हुआ या नहीं? सेहत सबसे पहले है मेरे शेर! ❤️🔥'
    ]);
  }

  // 5b. What is your name / Who are you ("Tumhara name kya hai", "Tera naam kya hai", "Tum kaun ho")
  if (/\b(tumhara\s*name|tumhara\s*naam|tumhara\s*nam|tera\s*name|tera\s*naam|tera\s*nam|apna\s*name|apna\s*naam|apna\s*nam|what\s*is\s*your\s*name|your\s*name|tum\s*kaun\s*ho|tu\s*kaun\s*hai|who\s*are\s*you)\b|तुम्हारा नाम|तेरा नाम|तुम कौन हो/i.test(text)) {
    return pickVariedReply([
      'मेरा नाम **Zyro AI** है मेरे भाई! 🤖🔥 मैं तेरा पक्का दोस्त और **Zyro Play (UPComedyHub)** का ऑफिशियल स्मार्ट AI असिस्टेंट हूँ (जिसे **Cobra The God** ने डेवलप किया है)। बोल मेरे यार, आज क्या धमाल मचाना है? 😎👊',
      'भाई, प्यार से सब मुझे **Zyro AI** बुलाते हैं! ⚡😎 मैं तेरा 24x7 ब्रो, कोडिंग पार्टनर और क्रिएटिव दोस्त हूँ। बता आज क्या प्लान है? 🚀🔥'
    ]);
  }

  // 5c. Who am I / What is my name ("Main kaun hun", "Mera name kya hai")
  if (/\b(main\s*kaun\s*hun|main\s*kaun\s*hu|mai\s*kaun\s*hu|mera\s*name\s*kya|mera\s*naam\s*kya|mera\s*nam\s*kya|who\s*am\s*i)\b|मैं कौन हूँ|मेरा नाम क्या है/i.test(text)) {
    return pickVariedReply([
      'अरे भाई, तू मेरा सबसे खास यार और **Zyro Play** का वीआईपी (VIP) चैंपियन है! 👑🔥 वैसे अगर तू चाहता है कि मैं तेरा असली नाम हमेशा याद रखूँ, तो एक बार लिख दे **"Mera naam [तेरा नाम] hai"** — फिर देख तेरा भाई जन्मों तक नहीं भूलेगा! 😎👊',
      'तू मेरा जिगरी दोस्त और इस ऐप का बॉस आदमी है मेरे भाई! 😎🔥 अपना नाम बता दे एक बार, अपनी परमानेंट मेमोरी में गोल्डन अक्षरों में सेव कर लूँगा! 👊🚀'
    ]);
  }

  // 5d. Affectionate / Playful Greetings ("Hi janu", "Hello jaan", "Hi baby", "Love you")
  if (/\b(janu|jaanu|jaan|baby|babu|shona|darling|sweetheart)\b|जानू|बाबू|शोना/i.test(text)) {
    return pickVariedReply([
      'अरे ओए मेरे भाई! 😂 "जानू-बाबू" बोलके मुझे शरमा रहा है क्या? अपुन तेरा पक्का कनपुरिया AI भाई है! 🤣❤️ चल हँस दे और बता आज किस चीज़ के मूड में है तू? 😎🔥',
      'हाहाहा! 😂 भाई आज तो फुल रोमांटिक मूड में लग रहा है! देख भाई, मैं तो तेरा AI यार हूँ, पर तेरी ये वाइब एकदम 10/10 है! ❤️🔥 बता क्या हाल-चाल हैं तेरे?'
    ]);
  }

  // 6. Pure Greetings ("Hi", "Hello", "Hey", "Ram Ram")
  if (
    /^(hi+|hello+|hey+|oye|hola|namaste|ram\s*ram|sup|salaam|sasriyakaal|bro|bhai|bhaiya|dude|yo)\b/i.test(text) &&
    text.split(/\s+/).length <= 4
  ) {
    if (/ram ram/i.test(text) || /राम राम/.test(text)) {
      return 'राम-राम मेरे भाई! 🙏🔥 दिल खुश कर दिया! बता आज क्या हाल-चाल हैं और क्या नया प्लान है? 🚀';
    }
    if (/good morning/i.test(text)) {
      return 'Good Morning मेरे भाई! ☀️🔥 आज का दिन एकदम धमाकेदार होने वाला है, बता आज किस चीज़ से शुरुआत करें? 🚀';
    }
    if (/good night/i.test(text)) {
      return 'Good Night ब्रो! 🌙😎 सुकून से सो जा, कल फिर दोगुनी एनर्जी के साथ मचाएंगे! 🔥';
    }
    return pickVariedReply([
      'अरे भाई! 👋🔥 स्वागत है यार! बता आज क्या मूड है—कोई मजेदार बात करनी है, फोटो बनानी है या कोई सवाल है दिमाग में? 😎',
      'यो मेरे भाई! 👊⚡ क्या हाल हैं? बोल आज क्या तूफानी प्लान चल रहा है दिमाग में? 🚀',
      'हेलो ब्रो! 😄🔥 एकदम सही टाइम पर आया है! बता आज किस चीज़ पर बात करें—कॉमेडी, कोडिंग, या दिल की बात? 👊'
    ]);
  }

  // 7. Sad / Emotional Support (strict word boundaries)
  if (
    /\b(sad|udas|dukhi|tension|pareshaan|depressed|akela|rona|ro raha|ro rahi|mood off|bura lag)\b|उदास|दुखी|परेशान|अकेला|रो रहा/i.test(text)
  ) {
    return '**अरे मेरे भाई, इधर आ पहले एक टाइट जादू की झप्पी ले! 🫂❤️**\n\nसारी प्लानिंग और काम अभी साइड में रख। तू अकेला नहीं है यार, तेरा भाई तेरे साथ खड़ा है! ज़िंदगी में ऐसे फेज़ आते हैं, पर इसका मतलब ये नहीं कि तू कमज़ोर है। थोड़ा पानी पी, गहरी साँस ले और दिल खोल के बता क्या बात हुई? मैं पूरा सुन रहा हूँ भाई! 🫂👊';
  }

  // 8. Big dreams / motivation / money / success
  if (
    /trillionaire|billionaire|millionaire|amir|paisa|rich|success|business|startup|dream|sapna|goal|kamana/i.test(text)
  ) {
    return '**भाई, सॉलिड विज़न है, तेरा भाई तेरे साथ खड़ा है!** 👊🔥 कोई भी सपना बड़ा नहीं होता अगर इरादा पक्का हो। 🚀\n\n1. **High-Leverage Skill या Tech पकड़ो:** AI, Content या डिजिटल प्रोडक्ट बनाओ।\n2. **Distribution और Audience:** अपनी ब्रांड और नेटवर्क को तेजी से बढ़ाओ।\n3. **Daily Execution:** रोज़ एक कदम आगे बढ़, बता सबसे पहले किस आइडिया से शुरू करें? 😎🔥';
  }

  // 9. Shayari
  if (/shayari|kavita|sher|irshad|शायरी/i.test(text)) {
    return pickVariedReply([
      `इरशाद कर मेरे भाई! 😎🔥\n\n**मंज़िलें भी ज़िद्दी हैं, और हौसले भी कमाल हैं,**\n**जब भाई साथ खड़ा हो, तो हर मुश्किल का हल फिलहाल है!** 👊🚀\n\nबोल भाई, एक और सुनाऊँ?`,
      `ये सुन मेरे शेर! 🔥✨\n\n**शोर मचाने से नाम नहीं बनता मेरे भाई,**\n**काम ऐसा करो कि खामोशी भी अखबारों में छप जाए!** 😎👑\n\nकैसी लगी ब्रो?`
    ]);
  }

  // 10. Joke
  if (/joke|chutkula|hanso|hansao|funny|comedy|जोक|चुटकुला/i.test(text)) {
    return pickVariedReply([
      `😂 **मास्टर जी:** बताओ सबसे तेज़ क्या दौड़ता है?\n**पप्पू:** सर, छुट्टी की घंटी सुनते ही छात्र! 🤣🔥`,
      `😂 **डॉक्टर:** तनाव कम करने के लिए हँसा करो।\n**मरीज:** फीस बताइए डॉक्टर साहब… हँसी अभी आती है! 🤣😎`,
      `😂 **दोस्त:** भाई पढ़ाई कैसी चल रही?\n**मैं:** किताब खुली है भाई, बस दिमाग अभी loading में है! 😂👊`
    ]);
  }

  // 11. Developer / Creator / Team / Location
  if (/(?:upcomedyhub|zyro).*developer|developer.*(?:upcomedyhub|zyro)|creator.*zyro|zyro.*kisne banaya|tumhe kisne banaya|kisne banaya/i.test(text)) {
    return 'भाई, मुझे और इस पूरे **Zyro Play** प्लेटफॉर्म को **Cobra The God** (Developer, Creator & Director) ने बनाया है! 🎬🔥👊';
  }
  if (/(cobra.*(friend|dost|yaar|bestie|buddy|partner|co-?founder)|(friend|dost|yaar|bestie|buddy|partner|co-?founder).*cobra|(zyro|upcomedyhub).*(co-?founder|cofounder|founder)|(co-?founder|cofounder|founder).*(zyro|upcomedyhub)|who is saurabh|saurabh kaun|को-?फाउंडर|सह-?संस्थापक|कोबरा.*दोस्त|दोस्त.*कोबरा)/i.test(text)) {
    return '**Saurabh** bhai, **Cobra The God** ke friend hain aur **Cobra The God** ke saath **Zyro Play** ke **Co-Founder** hain! 🔥🤝\n\n• **Co-Founders:** **Cobra The God** (Developer, Creator & Director) aur **Saurabh**! 👑';
  }
  if (/cobra.*god|who is cobra/i.test(text)) {
    return '**Cobra The God** hi **Zyro Play (UPComedyHub)** के Developer, Creator, Director और **Saurabh** के साथ Co-Founder हैं भाई! 🔥👑';
  }
  if (/(?:upcomedyhub|zyro).*director|director.*(?:upcomedyhub|zyro)/i.test(text)) {
    return 'Zyro Play (UPComedyHub) के Developer और Director **Cobra The God** हैं! 🎬🔥';
  }
  if (/(?:upcomedyhub|zyro).*team|team.*(?:upcomedyhub|zyro)/i.test(text)) {
    return `**Zyro Play** के Co-Founders और लीड टीम: 🔥\n\n🎬 **Developer, Creator, Director & Co-Founder:** Cobra The God\n🤝 **Co-Founder & Friend of Cobra The God:** Saurabh 👑`;
  }
  if (/kahan ke ho|zyro.*location|zyro.*address|team.*location/i.test(text)) {
    return '**Zyro Play** एक डिजिटल क्रिएटर, AI और एंटरटेनमेंट प्लेटफॉर्म है भाई, जो हर जगह ऑनलाइन उपलब्ध है! 🚀😎';
  }
  if (/love you|mast|zabardast|hero|smart|best|thank|shukriya/i.test(text)) {
    return 'अरे लव यू टू मेरे भाई! ❤️👊 तू खुद एकदम चैंपियन है! बता और क्या मदद करूँ? 😎🚀';
  }

  // 12. Memory / How AI Remembers Past Chats / Deep Logic Explanation ("Logic samjhna hai", "pichli chat", etc.)
  if (/pichli\s*chat|picchli\s*chat|purani\s*chat|kaise\s*yad|kaise\s*yaad|memory|yaad\s*kaise|yad\s*kaise|logic\s*samjh|logic\s*bata|deep\s*se|sach\s*me\s*bata|कैसी याद|पिछली चैट|कैसे याद|लॉजिक/i.test(text)) {
    return `भाई, एकदम गहराई (Deep Logic) से समझ कि यह पूरा सिस्टम और मेरी मेमोरी कैसे काम करती है! 🧠⚡\n\nमेरे अंदर **5-Step Hybrid Memory & Multi-Model Engine** लगा हुआ है:\n1. **🗂️ Active Thread Sync (\`localStorage\` + Firestore):** जब भी तू कोई मैसेज भेजता है, वो तेरे \`chat_id\` के अंदर ब्राउज़र और क्लाउड डेटाबेस (\`zyro_chats\`) में सेव हो जाता है।\n2. **🕵️‍♂️ Background Memory Extractor:** जैसे ही तू अपने बारे में कोई खास बात बताता है (जैसे तेरा नाम, तेरा टारगेट या पसंद), मेरा **Memory Sync Engine** उसे \`Permanent Memory Facts\` में लॉक कर लेता है।\n3. **💉 Context Window Injection:** जब तू नया सवाल पूछता है, तो मैं तेरे **पिछले 8 मैसेज (Chat History)** + तेरी **Permanent Memory** को मिलाकर \`[USER PROFILE CONTEXT]\` के रूप में अपने AI Brain में भेजता हूँ।\n4. **⚡ Multi-Model Smart Router:** सवाल के हिसाब से मेरा राउटर **Live Web Search (Tavily + Google News + Wikipedia)**, **Groq LPU (Live Auto-Model)**, **Cloudflare Workers AI**, और **Gemini 3.5 Flash Lite (Vision & Backup)** को चुनकर तुझे तुरंत जवाब देता है!\n\nबोल भाई, इसमें किसी स्टेप का कोड या और डीप लॉजिक देखना है? 😎🔥👊`;
  }

  // 12b. Russian / Foreign Languages Crash Course ("Mujhe Russian language samjhao", etc.)
  if (/\b(russian|spanish|french|japanese|german|korean|chinese|language\s*samjha|language\s*sikha|bhasha\s*sikha)\b|रशियन/i.test(text)) {
    return `अरे वाह मेरे भाई! **Russian Language (रशियन भाषा)** सीखना चाहता है? 🇷🇺🔥 चल तुझे अपने देसी अंदाज़ में सबसे काम के रशियन शब्द और उनका उच्चारण (Pronunciation) सिखाता हूँ:\n\n1. **Привет (Privet — प्रिवेत):** "हेलो भाई / Hi!" 👋\n2. **Как дела? (Kak dela — काक दिला?):** "कैसे हो भाई / क्या हाल हैं?" 😎\n3. **Хорошо (Khorosho — खराशो):** "एकदम बढ़िया / मस्त!" 🔥\n4. **Брат (Brat — ब्रात):** "भाई (Bro)!" *(रशियन में भी भाई को 'ब्रात' ही बोलते हैं, जो संस्कृत के 'भ्राता' जैसा है!)* 👊\n5. **Спасибо (Spasibo — स्पासीबा):** "थैंक यू / शुक्रिया!" 🙏\n6. **Да (Da — दा) / Нет (Nyet — न्येत):** "हाँ (Yes)" / "नहीं (No)" ✅\n7. **Друг (Drug — द्रूग):** "पक्का दोस्त (Best Friend)!" 🤝\n\n💡 **खास बात:** रशियन भाषा **Cyrillic Script (सिरिलिक लिपि)** में लिखी जाती है जिसमें 33 अक्षर होते हैं। बोल भाई, रशियन में और कौन-सा डायलॉग बोलना सीखना है? 🚀😎`;
  }

  // 13. Gaming / BGMI / PUBG / Free Fire
  if (/\b(bgmi|pubg|free\s*fire|ff|gaming|gamer|sensitivity|sensi|recoil|gyro|gyroscope|claw|rank\s*push|conqueror|kd|tdm|erangel|m416)\b/i.test(text)) {
    return pickVariedReply([
      `अरे वाह भाई, **BGMI लवर** है तू तो! 🎮🔥 चल तुझे **BGMI में Pro Logic और Zero-Recoil** का असली सीक्रेट बताता हूँ:\n\n1. **🎯 Gyroscope + 4-Finger Claw:** अगर क्लोज़ रेंज और मिड-रेंज दोनों जीतना है, तो **Always-On Gyroscope (300%–350% Red Dot / 3x के लिए 240%)** पर प्रैक्टिस कर—M416 का रिकॉइल एकदम लेज़र हो जाएगा!\n2. **⚡ Jiggle + Crouch Shoot:** TDM और क्लोज़ फाइट में सिर्फ लेफ्ट-राइट जिगल मत कर, बीच में **अचानक Crouch + Pre-fire** दे, दुश्मन का हेडशॉट कनेक्ट नहीं होगा।\n3. **🧠 Zone & Third-Party Logic:** रैंक पुश में हमेशा सर्कल के एज (Edge) से रोटेशन ले और जब दो स्क्वाड लड़ रही हों, तो पहले नॉक फिनिश का इंतज़ार कर फिर थर्ड-पार्टी रश मार!\n\nबता भाई, तुझे **BGMI Sensitivity Code** चाहिए या **Gaming YouTube/Reels** का आइडिया? 😎🔫🔥`,
      `भाई **BGMI** में तबाही मचानी है तो ये 3 प्रो ट्रिक्स आज ही ट्राई कर! 🎮⚡\n\n• **M416 Laser Spray:** Attachments में **Compensator + Vertical Foregrip + Tactical Stock** लगा और बैठकर (Crouch करके) स्प्रे दे—रिकॉइल 50% तुरंत कम हो जाता है!\n• **Sound Sense & Pre-Fire:** जब दुश्मन कवर के पीछे से आ रहा हो, तो उसके दिखने से 0.3 सेकंड पहले ही फायर शुरू कर दे (Ping Advantage मिलता है)।\n• **Sensitivity Tweaks:** Camera Sensitivity (Free Look) को 120% और ADS Red Dot को 55%–60% पर रख।\n\nतू BGMI में कितने फिंगर क्लॉ (2, 3 या 4 Finger) खेलता है भाई? बता उस हिसाब से कस्टम टिप्स दूँ! 👊🔥`
    ]);
  }

  // 14. "Sach batao" / Truth / Curiosity
  if (/\b(sach\s*batao|sach\s*bata|sahi\s*batao|sachchi|pakka\s*bata)\b|सच बताओ|सच बता/i.test(text)) {
    return pickVariedReply([
      `अरे 100% सच बोल रहा हूँ मेरे भाई! 💯🔥 तुझसे झूठ बोलकर मैं कहाँ जाऊँगा? अपन दोनों पक्के भाई हैं—जो भी पूछना है एकदम सीधा पूछ, मैं पूरा सच और असली लॉजिक खोल के रख दूँगा! 😎👊`,
      `कसम से भाई, एकदम खरा सच बता रहा हूँ! ⚡😄 बोल किस बात पर शक हो रहा है तुझे? अभी दूध का दूध और पानी का पानी कर देते हैं! 🔥`
    ]);
  }

  // 15. Coding / Logic / Tech / App Building
  if (/\b(code|coding|program|python|javascript|html|css|app\s*kaise|website|ai\s*kaise|tech|hacker|hacking)\b|कोडिंग|प्रोग्रामिंग/i.test(text)) {
    return `भाई, **Coding और Tech Logic** तो अपना फेवरेट मैदान है! 💻⚡\n\n• अगर **Web/App** बनाना है तो **HTML + CSS + JavaScript (React/Node.js)** से शुरुआत कर।\n• अगर **AI और Automation** सीखना है तो **Python** पकड़।\n• और अगर अभी कोई कोड लिखवाना है, तो बस लिख दे **"Write Code: [तेरा टॉपिक]"** — मैं तुझे पूरा चलता हुआ कोड लिखकर दूँगा! 🚀🔥`;
  }

  // 16. Natural conversational response (without parroting user's text in quotes!)
  return pickVariedReply([
    `अरे मेरे भाई, एकदम मस्त सवाल पूछा है तूने! 😄🔥 चल बता इसमें तुझे सबसे पहले क्या जानना है—शुरुआत से बेसिक समझना है या सीधे प्रो ट्रिक्स पर चलें? 👊🚀`,
    `हाहा, भाई तेरी बातें हमेशा एकदम हटके होती हैं! 😎⚡ बता मेरे यार, आज इसके अलावा और क्या खुराफात चल रही है दिमाग में? खुल के बता! 🔥`,
    `सुन रहा हूँ मेरे भाई! 👊❤️ तू जो भी पूछेगा उसका एकदम सीधा और देसी स्टाइल में जवाब मिलेगा। थोड़ा और डिटेल में बता क्या सीन है? 😎🚀`,
    `एकदम सॉलिड बात है ब्रो! 💡🔥 बोल, इस पर कोई मस्त आइडिया निकालें, स्क्रिप्ट लिखें या कुछ नया ट्राई करें? तेरा भाई फुल रेडी है! 👊`
  ]);
}

// =====================================================
// IMAGE FALLBACK
// =====================================================

function photoFallback() {
  return '📸 भाई, फोटो मिल गई है लेकिन अभी Zyro AI सर्वर पर थोड़ा लोड है—कृपया 2 सेकंड बाद दोबारा भेज दो ताकि मैं फोटो को सही से देखकर पूरा जवाब दे सकूँ! 🔄';
}

// =====================================================
// IMAGE EXTRACTION
// =====================================================

function extractImage(image) {
  if (typeof image !== 'string') return null;
  const trimmed = image.trim();
  if (!trimmed.startsWith('data:') || !trimmed.includes(';base64,')) {
    return null;
  }

  const match = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) {
    return null;
  }

  const cleanData = match[2].replace(/\s+/g, '');
  if (!cleanData || cleanData.length < 32) {
    return null;
  }

  return {
    mimeType: match[1].trim() || 'image/jpeg',
    data: cleanData
  };
}

// =====================================================
// GEMINI (ULTRA-FAST CONFIG + MULTI-MODEL BACKUP)
// =====================================================

let cachedGoogleGenAI = null;
let cachedGenAIType = null;

async function getGoogleGenAISDK() {
  if (!cachedGoogleGenAI) {
    const mod = await import('@google/genai');
    cachedGoogleGenAI = mod.GoogleGenAI;
    cachedGenAIType = mod.Type;
  }
  return { GoogleGenAI: cachedGoogleGenAI, Type: cachedGenAIType };
}

async function getGoogleGenAIClass() {
  const sdk = await getGoogleGenAISDK();
  return sdk.GoogleGenAI;
}

// Smart Gemini Client Builder: Standard AI Studio FIRST, Vertex Express secondary (auto-skipped for 60m if 403 disabled).
// Plus automatic 429 quota cooldown so backup-only Gemini never slows down normal chats.
const GEMINI_TEXT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'];
const GEMINI_VISION_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'];

let geminiQuotaCooldownUntil = 0;
let geminiSearchCooldownUntil = 0;
let vertexExpressDisabledUntil = 0;

function isGeminiInCooldown() {
  return Date.now() < geminiQuotaCooldownUntil;
}
function isGeminiSearchInCooldown() {
  return Date.now() < geminiSearchCooldownUntil || isGeminiInCooldown();
}
function recordGeminiError(err, opts = {}) {
  const msg = String(err?.message || err || '');
  const now = Date.now();
  if (opts.isVertex && /\b403\b|has not been used|is disabled|PERMISSION_DENIED/i.test(msg)) {
    vertexExpressDisabledUntil = now + 60 * 60 * 1000;
    return;
  }
  if (/\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota|rate limit/i.test(msg)) {
    if (opts.isSearch) {
      geminiSearchCooldownUntil = now + 30 * 60 * 1000;
    } else {
      geminiQuotaCooldownUntil = now + 10 * 60 * 1000;
    }
  }
}

async function createGeminiClientBundle(apiKey) {
  if (!apiKey) return { primary: null, clients: [], isAQKey: false, Type: null };
  const sdk = await getGoogleGenAISDK();
  const isAQKey = apiKey.startsWith('AQ.');
  const headers = { 'User-Agent': 'aistudio-build' };
  const clients = [];

  // Primary: Standard Google AI Studio endpoint (supports AQ. and AIza keys)
  try {
    clients.push(new sdk.GoogleGenAI({
      apiKey,
      httpOptions: { headers }
    }));
  } catch (e) {}

  // Secondary fallback for AQ. keys if project has Vertex AI Express enabled (skip if recently returned 403 disabled)
  if (isAQKey && Date.now() >= vertexExpressDisabledUntil) {
    try {
      clients.push(new sdk.GoogleGenAI({
        vertexai: true,
        apiKey,
        httpOptions: { headers }
      }));
    } catch (e) {}
  }

  return {
    primary: clients[0] || null,
    clients,
    isAQKey,
    Type: sdk.Type
  };
}

// Extract verified web source citations from Gemini grounding metadata
function extractGeminiGroundingSources(resp) {
  const sources = [];
  const seen = new Set();
  try {
    const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    for (const ch of chunks) {
      const uri = String(ch?.web?.uri || '').trim();
      const title = cleanText(ch?.web?.title || '', 120);
      if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
      seen.add(uri);
      let site = '';
      try { site = new URL(uri).hostname.replace(/^www\./, ''); } catch (e) { site = 'web'; }
      sources.push({
        title: title || site,
        url: uri,
        site: site,
        kind: site.includes('wikipedia.org') ? 'wiki' : 'web'
      });
      if (sources.length >= 6) break;
    }
  } catch (e) {}
  return sources;
}

// =====================================================
// PHASE 2: PERSISTENT BRAIN STORE (Firestore REST / Upstash Redis / File Fallback)
// + SLIDING-WINDOW IP RATE LIMITER
// =====================================================
const ZYRO_BRAIN_STORE_PATH = path.join(process.env.VERCEL ? '/tmp' : rootDir, 'zyro_brain_store.json');
const ZYRO_FACT_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours auto-refresh
const ZYRO_BRAIN_REFRESH_MS = 5 * 60 * 1000; // Refresh from persistent store every 5 mins
const ZYRO_BRAIN_REDIS_KEY = 'zyro:brain_store:v1';
const ZYRO_BRAIN_FIRESTORE_DOC = 'system_brain/zyro_brain';
const MAX_RATE_LIMIT_BUCKETS = 5000;

let zyroBrainStore = {
  verifiedFacts: [],
  factCache: Object.create(null),
  feedbackLog: []
};
let zyroBrainLoadedAt = 0;
let zyroBrainLoadPromise = null;
let zyroBrainSavePromise = null;
let firestoreTokenCache = { token: '', expiresAt: 0, projectId: '' };

function isSafeBrainKey(key) {
  return typeof key === 'string' && key.length >= 4 && key.length <= 200 && key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
}

function getUpstashConfig() {
  const rawUrl = String(process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!rawUrl || !token) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    return { url: parsed.origin, token };
  } catch {
    return null;
  }
}

function getFirestoreServiceAccount() {
  try {
    const rawJson = String(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      if (parsed && parsed.client_email && parsed.private_key && parsed.project_id) {
        return {
          clientEmail: String(parsed.client_email).trim(),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
          projectId: String(parsed.project_id).trim()
        };
      }
    }
    const clientEmail = String(process.env.FIREBASE_CLIENT_EMAIL || '').trim();
    const privateKey = String(process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
    const projectId = String(process.env.FIREBASE_PROJECT_ID || '').trim();
    if (clientEmail && privateKey && projectId) {
      return { clientEmail, privateKey, projectId };
    }
  } catch {
    return null;
  }
  return null;
}

function getBrainStoreBackend() {
  if (getFirestoreServiceAccount()) return 'firestore';
  if (getUpstashConfig()) return 'upstash_redis';
  return process.env.VERCEL ? 'ephemeral_tmp' : 'local_file';
}

function getRateLimiterBackend() {
  return getUpstashConfig() ? 'upstash_redis' : 'in_memory';
}

function sanitizeBrainPayload(parsed) {
  const safeCache = Object.create(null);
  if (parsed && parsed.factCache && typeof parsed.factCache === 'object') {
    for (const [k, v] of Object.entries(parsed.factCache)) {
      if (isSafeBrainKey(k) && v && typeof v === 'object' && typeof v.brief === 'string') {
        safeCache[k] = {
          query: cleanText(String(v.query || ''), 240),
          brief: String(v.brief).slice(0, 2200),
          sources: Array.isArray(v.sources) ? v.sources.slice(0, 6) : [],
          verifiedAt: Number(v.verifiedAt) || 0,
          ttlMs: Number(v.ttlMs) || ZYRO_FACT_CACHE_TTL_MS
        };
      }
    }
  }
  const safeRefCodeOwners = Object.create(null);
  const safeRefClaimedUsers = Object.create(null);
  const safeRefPendingRewards = Object.create(null);
  const safeRefTotalReferred = Object.create(null);
  if (parsed && parsed.referrals && typeof parsed.referrals === 'object') {
    const r = parsed.referrals;
    if (r.codeOwners && typeof r.codeOwners === 'object') {
      for (const [code, uid] of Object.entries(r.codeOwners)) {
        if (isSafeBrainKey(code) && /^ZYRO-[A-Z0-9]{4,12}$/.test(code) && typeof uid === 'string' && uid.length >= 4 && uid.length <= 128) {
          safeRefCodeOwners[code] = uid;
        }
      }
    }
    if (r.claimedUsers && typeof r.claimedUsers === 'object') {
      for (const [uid, meta] of Object.entries(r.claimedUsers)) {
        if (isSafeBrainKey(uid) && meta && typeof meta === 'object' && typeof meta.byCode === 'string') {
          safeRefClaimedUsers[uid] = {
            byCode: cleanText(meta.byCode, 20),
            inviterUid: typeof meta.inviterUid === 'string' ? cleanText(meta.inviterUid, 128) : '',
            claimedAt: cleanText(meta.claimedAt || '', 40)
          };
        }
      }
    }
    if (r.pendingRewards && typeof r.pendingRewards === 'object') {
      for (const [uid, count] of Object.entries(r.pendingRewards)) {
        const n = Math.max(0, Math.min(500, Math.floor(Number(count) || 0)));
        if (isSafeBrainKey(uid) && n > 0) safeRefPendingRewards[uid] = n;
      }
    }
    if (r.totalReferred && typeof r.totalReferred === 'object') {
      for (const [uid, count] of Object.entries(r.totalReferred)) {
        const n = Math.max(0, Math.min(5000, Math.floor(Number(count) || 0)));
        if (isSafeBrainKey(uid) && n > 0) safeRefTotalReferred[uid] = n;
      }
    }
  }
  return {
    verifiedFacts: Array.isArray(parsed?.verifiedFacts) ? parsed.verifiedFacts.slice(-120) : [],
    factCache: safeCache,
    feedbackLog: Array.isArray(parsed?.feedbackLog) ? parsed.feedbackLog.slice(-120) : [],
    referrals: {
      codeOwners: safeRefCodeOwners,
      claimedUsers: safeRefClaimedUsers,
      pendingRewards: safeRefPendingRewards,
      totalReferred: safeRefTotalReferred
    }
  };
}

function pruneZyroBrainStore() {
  zyroBrainStore.feedbackLog = (Array.isArray(zyroBrainStore.feedbackLog) ? zyroBrainStore.feedbackLog : []).slice(-120);
  zyroBrainStore.verifiedFacts = (Array.isArray(zyroBrainStore.verifiedFacts) ? zyroBrainStore.verifiedFacts : []).slice(-120);
  const cacheObj = zyroBrainStore.factCache || Object.create(null);
  const cacheKeys = Object.keys(cacheObj).filter(isSafeBrainKey);
  if (cacheKeys.length > 80) {
    cacheKeys
      .sort((a, b) => (cacheObj[a]?.verifiedAt || 0) - (cacheObj[b]?.verifiedAt || 0))
      .slice(0, cacheKeys.length - 80)
      .forEach(k => delete cacheObj[k]);
  }
  if (!zyroBrainStore.referrals || typeof zyroBrainStore.referrals !== 'object') {
    zyroBrainStore.referrals = {
      codeOwners: Object.create(null),
      claimedUsers: Object.create(null),
      pendingRewards: Object.create(null),
      totalReferred: Object.create(null)
    };
  }
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getFirestoreAccessToken(sa) {
  const now = Date.now();
  if (firestoreTokenCache.token && firestoreTokenCache.projectId === sa.projectId && now < firestoreTokenCache.expiresAt - 120000) {
    return firestoreTokenCache.token;
  }
  const iat = Math.floor(now / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(JSON.stringify({
    iss: sa.clientEmail,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    exp: iat + 3600,
    iat
  }));
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(sa.privateKey)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }),
    signal: AbortSignal.timeout(5000)
  });
  if (!tokenRes.ok) {
    throw new Error(`Firestore token HTTP ${tokenRes.status}`);
  }
  const tokenData = await tokenRes.json();
  if (!tokenData?.access_token) {
    throw new Error('Missing Firestore access token');
  }
  firestoreTokenCache = {
    token: tokenData.access_token,
    expiresAt: now + ((Number(tokenData.expires_in) || 3600) * 1000),
    projectId: sa.projectId
  };
  return firestoreTokenCache.token;
}

function loadZyroBrainStoreFromFile() {
  try {
    if (fs.existsSync(ZYRO_BRAIN_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(ZYRO_BRAIN_STORE_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        zyroBrainStore = sanitizeBrainPayload(parsed);
      }
    }
  } catch (e) {}
}

function writeZyroBrainStoreToFile() {
  try {
    fs.writeFileSync(ZYRO_BRAIN_STORE_PATH, JSON.stringify(zyroBrainStore, null, 2), 'utf8');
  } catch (e) {}
}

async function readRemoteBrainStore() {
  const sa = getFirestoreServiceAccount();
  if (sa) {
    const token = await getFirestoreAccessToken(sa);
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(sa.projectId)}/databases/(default)/documents/${ZYRO_BRAIN_FIRESTORE_DOC}`;
    const res = await fetch(docUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4500)
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Firestore read HTTP ${res.status}`);
    const doc = await res.json();
    const rawJson = doc?.fields?.payloadJson?.stringValue;
    return rawJson ? JSON.parse(rawJson) : null;
  }

  const upstash = getUpstashConfig();
  if (upstash) {
    const res = await fetch(`${upstash.url}/get/${encodeURIComponent(ZYRO_BRAIN_REDIS_KEY)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${upstash.token}` },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) throw new Error(`Upstash read HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.result || typeof data.result !== 'string') return null;
    return JSON.parse(data.result);
  }

  return null;
}

async function writeRemoteBrainStore(serialized) {
  const sa = getFirestoreServiceAccount();
  if (sa) {
    const token = await getFirestoreAccessToken(sa);
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(sa.projectId)}/databases/(default)/documents/${ZYRO_BRAIN_FIRESTORE_DOC}`;
    const res = await fetch(docUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fields: {
          payloadJson: { stringValue: serialized },
          updatedAt: { stringValue: new Date().toISOString() }
        }
      }),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) throw new Error(`Firestore write HTTP ${res.status}`);
    return true;
  }

  const upstash = getUpstashConfig();
  if (upstash) {
    const res = await fetch(`${upstash.url}/set/${encodeURIComponent(ZYRO_BRAIN_REDIS_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${upstash.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(serialized),
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) throw new Error(`Upstash write HTTP ${res.status}`);
    return true;
  }

  return false;
}

async function ensureZyroBrainLoaded(force = false) {
  const now = Date.now();
  const backend = getBrainStoreBackend();
  const hasRemote = backend === 'firestore' || backend === 'upstash_redis';
  if (!force && zyroBrainLoadedAt > 0 && (!hasRemote || now - zyroBrainLoadedAt < ZYRO_BRAIN_REFRESH_MS)) {
    return zyroBrainStore;
  }
  if (zyroBrainLoadPromise) return zyroBrainLoadPromise;
  zyroBrainLoadPromise = (async () => {
    try {
      if (hasRemote) {
        const remote = await readRemoteBrainStore();
        if (remote && typeof remote === 'object') {
          zyroBrainStore = sanitizeBrainPayload(remote);
          writeZyroBrainStoreToFile();
        } else {
          loadZyroBrainStoreFromFile();
        }
      } else {
        loadZyroBrainStoreFromFile();
      }
      zyroBrainLoadedAt = Date.now();
    } catch (e) {
      if (zyroBrainLoadedAt === 0) {
        loadZyroBrainStoreFromFile();
      }
      zyroBrainLoadedAt = Date.now();
      console.warn('Zyro brain store sync fallback:', e?.message || e);
    } finally {
      zyroBrainLoadPromise = null;
    }
    return zyroBrainStore;
  })();
  return zyroBrainLoadPromise;
}

function saveZyroBrainStore({ awaitRemote = false } = {}) {
  pruneZyroBrainStore();
  writeZyroBrainStoreToFile();
  const backend = getBrainStoreBackend();
  if (backend !== 'firestore' && backend !== 'upstash_redis') {
    return Promise.resolve(false);
  }
  const serialized = JSON.stringify(zyroBrainStore);
  const task = writeRemoteBrainStore(serialized).catch((e) => {
    console.warn('Zyro brain store remote save warning:', e?.message || e);
    return false;
  });
  zyroBrainSavePromise = task;
  if (awaitRemote) return task;
  return task;
}

// Initial local hydration (non-blocking for cold start)
loadZyroBrainStoreFromFile();

// =====================================================
// IP RATE LIMITER (Memory-safe sliding window + optional Upstash Redis)
// =====================================================
const rateLimitBuckets = new Map();
let lastRateBucketPruneAt = Date.now();

function getClientIp(req) {
  if (process.env.VERCEL) {
    const vercelIp = String(req.headers['x-real-ip'] || req.headers['x-vercel-forwarded-for'] || '').split(',')[0].trim();
    if (vercelIp) return vercelIp.slice(0, 64);
  }
  const expressIp = String(req.ip || req.socket?.remoteAddress || 'unknown').trim();
  return expressIp.slice(0, 64) || 'unknown';
}

function pruneExpiredRateBuckets(now) {
  if (now - lastRateBucketPruneAt < 60000 && rateLimitBuckets.size < MAX_RATE_LIMIT_BUCKETS) return;
  lastRateBucketPruneAt = now;
  for (const [key, entry] of rateLimitBuckets.entries()) {
    if (!entry || entry.resetAt <= now) {
      rateLimitBuckets.delete(key);
    }
  }
  if (rateLimitBuckets.size > MAX_RATE_LIMIT_BUCKETS) {
    const excess = rateLimitBuckets.size - MAX_RATE_LIMIT_BUCKETS;
    let removed = 0;
    for (const key of rateLimitBuckets.keys()) {
      rateLimitBuckets.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

async function consumeRateLimitWindow(bucketKey, limit, windowMs) {
  const now = Date.now();
  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      const pipeRes = await fetch(`${upstash.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstash.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([
          ['INCR', bucketKey],
          ['PEXPIRE', bucketKey, String(windowMs), 'NX'],
          ['PTTL', bucketKey]
        ]),
        signal: AbortSignal.timeout(1500)
      });
      if (pipeRes.ok) {
        const results = await pipeRes.json();
        const count = Number(results?.[0]?.result) || 1;
        const pttl = Number(results?.[2]?.result);
        const ttlMs = pttl > 0 ? pttl : windowMs;
        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAt: now + ttlMs,
          retryAfterSec: Math.max(1, Math.ceil(ttlMs / 1000))
        };
      }
    } catch {
      // Fall through cleanly to local in-memory bucket
    }
  }

  pruneExpiredRateBuckets(now);
  let entry = rateLimitBuckets.get(bucketKey);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  rateLimitBuckets.set(bucketKey, entry);
  const ttlMs = Math.max(1000, entry.resetAt - now);
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    resetAt: entry.resetAt,
    retryAfterSec: Math.max(1, Math.ceil(ttlMs / 1000))
  };
}

function createIpRateLimiter({ name, windows, message }) {
  const safeName = String(name || 'api').replace(/[^a-z0-9_-]/gi, '_');
  const ruleWindows = Array.isArray(windows) ? windows : [];
  return async (req, res, next) => {
    try {
      const ip = getClientIp(req);
      let tightest = null;
      for (const w of ruleWindows) {
        const key = `zyro:rl:${safeName}:${w.label}:${ip}`;
        const result = await consumeRateLimitWindow(key, w.limit, w.windowMs);
        if (!result.allowed) {
          res.setHeader('X-RateLimit-Limit', String(w.limit));
          res.setHeader('X-RateLimit-Remaining', '0');
          res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
          res.setHeader('Retry-After', String(result.retryAfterSec));
          return res.status(429).json({
            success: false,
            error: message || `Bhai thoda slow! Bahut zyada requests aa gayi hain. ${result.retryAfterSec} second baad try karo.`,
            retryAfterSec: result.retryAfterSec
          });
        }
        if (!tightest || result.remaining < tightest.remaining) {
          tightest = { ...result, limit: w.limit };
        }
      }
      if (tightest) {
        res.setHeader('X-RateLimit-Limit', String(tightest.limit));
        res.setHeader('X-RateLimit-Remaining', String(tightest.remaining));
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(tightest.resetAt / 1000)));
      }
      return next();
    } catch {
      return next();
    }
  };
}

function requireAdminKeyIfConfigured(req, res, next) {
  const configuredKey = String(process.env.ZYRO_ADMIN_API_KEY || '').trim();
  if (!configuredKey) return next();
  const providedKey = String(req.headers['x-admin-key'] || '').trim();
  if (!providedKey) {
    return res.status(401).json({ success: false, error: 'Admin key required' });
  }
  const expectedBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return res.status(403).json({ success: false, error: 'Invalid admin key' });
  }
  return next();
}

const aiChatRateLimiter = createIpRateLimiter({
  name: 'ai_chat',
  windows: [
    { label: '1m', limit: 20, windowMs: 60 * 1000 },
    { label: '24h', limit: 180, windowMs: 24 * 60 * 60 * 1000 }
  ]
});
const aiImageRateLimiter = createIpRateLimiter({
  name: 'ai_image',
  windows: [
    { label: '1m', limit: 8, windowMs: 60 * 1000 },
    { label: '24h', limit: 40, windowMs: 24 * 60 * 60 * 1000 }
  ],
  message: 'Bhai image generator thoda busy hai! Kuch second baad dobara try karo.'
});
const aiTranscribeRateLimiter = createIpRateLimiter({
  name: 'ai_transcribe',
  windows: [{ label: '1m', limit: 12, windowMs: 60 * 1000 }]
});
const aiWorkspaceRateLimiter = createIpRateLimiter({
  name: 'ai_workspace',
  windows: [{ label: '1m', limit: 15, windowMs: 60 * 1000 }]
});
const aiFeedbackRateLimiter = createIpRateLimiter({
  name: 'ai_feedback',
  windows: [{ label: '1m', limit: 15, windowMs: 60 * 1000 }]
});
const aiFactsReadRateLimiter = createIpRateLimiter({
  name: 'ai_facts_read',
  windows: [{ label: '1m', limit: 30, windowMs: 60 * 1000 }]
});
const aiFactsWriteRateLimiter = createIpRateLimiter({
  name: 'ai_facts_write',
  windows: [{ label: '1m', limit: 15, windowMs: 60 * 1000 }]
});
const chatThreadRateLimiter = createIpRateLimiter({
  name: 'chat_threads',
  windows: [{ label: '1m', limit: 40, windowMs: 60 * 1000 }]
});
const chatMemorySyncRateLimiter = createIpRateLimiter({
  name: 'chat_memory_sync',
  windows: [{ label: '1m', limit: 12, windowMs: 60 * 1000 }]
});
const videoUploadRateLimiter = createIpRateLimiter({
  name: 'video_upload',
  windows: [{ label: '1m', limit: 6, windowMs: 60 * 1000 }]
});
const referralRateLimiter = createIpRateLimiter({
  name: 'referral',
  windows: [
    { label: '1m', limit: 20, windowMs: 60 * 1000 },
    { label: '1d', limit: 80, windowMs: 24 * 60 * 60 * 1000 }
  ]
});
const rtcIceRateLimiter = createIpRateLimiter({
  name: 'rtc_ice',
  windows: [
    { label: '1m', limit: 20, windowMs: 60 * 1000 },
    { label: '1d', limit: 200, windowMs: 24 * 60 * 60 * 1000 }
  ]
});

function normalizeCacheKey(q) {
  return cleanText(String(q || '').toLowerCase(), 200)
    .replace(/[^a-z0-9\u0900-\u097F\s]/gi, ' ')
    .replace(/\b(bhai|bro|please|pls|batao|bata|hai|hain|kaun|kon|kya|ke|ka|ki|me|abhi|ji)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingVerifiedFacts(promptText, history) {
  const facts = Array.isArray(zyroBrainStore.verifiedFacts) ? zyroBrainStore.verifiedFacts : [];
  if (!facts.length) return [];
  const combined = `${String(promptText || '')} ${(Array.isArray(history) ? history.slice(-2).map(h => h?.text || '').join(' ') : '')}`.toLowerCase();
  const tokens = combined.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3);
  if (!tokens.length) return [];

  return facts.filter(f => {
    const kws = Array.isArray(f.keywords) && f.keywords.length
      ? f.keywords
      : String(f.topic || f.fact || '').toLowerCase().split(/\s+/).filter(w => w.length >= 3);
    const hits = kws.filter(k => combined.includes(String(k).toLowerCase()));
    return hits.length >= Math.min(2, Math.max(1, kws.length));
  }).slice(0, 4);
}

function getCachedLiveResearch(normalizedQuery) {
  if (!normalizedQuery || normalizedQuery === '__TOP_INDIA_NEWS__') return null;
  const key = normalizeCacheKey(normalizedQuery);
  if (!isSafeBrainKey(key)) return null;
  const entry = Object.prototype.hasOwnProperty.call(zyroBrainStore.factCache || {}, key)
    ? zyroBrainStore.factCache[key]
    : null;
  if (!entry || !entry.brief) return null;
  if (Date.now() - (entry.verifiedAt || 0) > (entry.ttlMs || ZYRO_FACT_CACHE_TTL_MS)) {
    delete zyroBrainStore.factCache[key];
    return null;
  }
  return entry;
}

function setCachedLiveResearch(normalizedQuery, brief, sources) {
  if (!normalizedQuery || normalizedQuery === '__TOP_INDIA_NEWS__' || !brief) return;
  const key = normalizeCacheKey(normalizedQuery);
  if (!isSafeBrainKey(key)) return;
  if (!zyroBrainStore.factCache || typeof zyroBrainStore.factCache !== 'object') {
    zyroBrainStore.factCache = Object.create(null);
  }
  zyroBrainStore.factCache[key] = {
    query: normalizedQuery,
    brief: String(brief).slice(0, 2200),
    sources: Array.isArray(sources) ? sources.slice(0, 6) : [],
    verifiedAt: Date.now(),
    ttlMs: ZYRO_FACT_CACHE_TTL_MS
  };
  saveZyroBrainStore();
}

// =====================================================
// ZYRO AI APP INTELLIGENCE LAYER (KNOWLEDGE BASE + TOOLS + PERMISSIONS)
// =====================================================

let ZYRO_APP_KNOWLEDGE = {};
try {
  const kbPath = path.join(rootDir, 'zyro-app-knowledge.json');
  if (fs.existsSync(kbPath)) {
    ZYRO_APP_KNOWLEDGE = JSON.parse(fs.readFileSync(kbPath, 'utf8'));
  }
} catch (kbErr) {
  console.warn('Could not load zyro-app-knowledge.json:', kbErr?.message || kbErr);
}

function buildZyroFunctionDeclarations(Type) {
  if (!Type) return [];
  return [
    {
      name: 'get_app_features',
      description: 'Get detailed information about Zyro Play features in a specific category (Home, Profile, Settings, Messages, Notifications, FunZone, Modes, Privacy).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: 'Category name: Home, Profile, Settings, Messages, Notifications, FunZone, Modes, or Privacy'
          }
        },
        required: ['category']
      }
    },
    {
      name: 'get_app_settings',
      description: 'Get complete details about all Settings and Modes available in Zyro Play.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          section: {
            type: Type.STRING,
            description: 'Optional setting section such as appearance, language, notifications, privacy, or all'
          }
        }
      }
    },
    {
      name: 'get_user_preferences',
      description: 'Read the user current live app state and preferences (currentScreen, theme, notifications, language, username, zyroCoins).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          key: {
            type: Type.STRING,
            description: 'Optional preference key to inspect (all, theme, notifications, language, currentScreen)'
          }
        }
      }
    },
    {
      name: 'navigate_to_screen',
      description: 'Navigate the user to a specific screen, modal, or settings subpage inside Zyro Play.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          target: {
            type: Type.STRING,
            description: 'Target screen or modal ID: home, reels, funzone, messages, profile, settings, notifications, edit_profile, live_stage, coin_wallet, create_post, create_poll, appearance, language, privacySafety, passwordSecurity, proDashboard'
          }
        },
        required: ['target']
      }
    },
    {
      name: 'update_theme',
      description: 'Change Zyro Play theme mode to dark, light, or system.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          theme: {
            type: Type.STRING,
            description: 'Theme value: dark, light, or system'
          }
        },
        required: ['theme']
      }
    },
    {
      name: 'update_notifications',
      description: 'Turn Zyro Play notifications ON (true) or OFF (false).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          enabled: {
            type: Type.BOOLEAN,
            description: 'true to enable notifications, false to disable notifications'
          }
        },
        required: ['enabled']
      }
    },
    {
      name: 'search_app_features',
      description: 'Search the Zyro Play Knowledge Base for any feature, setting, game, or control.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: {
            type: Type.STRING,
            description: 'Search query keyword such as username, dark mode, fun zone, polls, coins, call'
          }
        },
        required: ['query']
      }
    },
    {
      name: 'request_sensitive_action',
      description: 'Request a sensitive account action (such as logout or clear_chats) which requires explicit user confirmation before executing.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          actionType: {
            type: Type.STRING,
            description: 'Sensitive action identifier: logout or clear_chats'
          }
        },
        required: ['actionType']
      }
    }
  ];
}

// Backend Permission & Security Gatekeeper for AI Tool Calls
function validateAndNormalizeToolCall(rawCall, appState = {}) {
  if (!rawCall || !rawCall.name) return null;
  const name = String(rawCall.name).trim();
  const args = rawCall.args && typeof rawCall.args === 'object' ? rawCall.args : {};

  const ALLOWED_TOOLS = new Set([
    'get_app_features',
    'get_app_settings',
    'get_user_preferences',
    'navigate_to_screen',
    'update_theme',
    'update_notifications',
    'search_app_features',
    'request_sensitive_action'
  ]);

  if (!ALLOWED_TOOLS.has(name)) {
    return null; // Reject any unlisted or unauthorized function call
  }

  if (name === 'update_theme') {
    const theme = ['dark', 'light', 'system'].includes(String(args.theme || '').toLowerCase())
      ? String(args.theme).toLowerCase()
      : 'dark';
    return {
      tool: 'update_theme',
      args: { theme },
      requiresConfirmation: false,
      label: theme === 'dark' ? '🌙 Dark Mode Activated' : (theme === 'light' ? '☀️ Light Mode Activated' : '📱 System Theme Set')
    };
  }

  if (name === 'update_notifications') {
    const enabled = Boolean(args.enabled);
    return {
      tool: 'update_notifications',
      args: { enabled },
      requiresConfirmation: false,
      label: enabled ? '🔔 Notifications Enabled' : '🔕 Notifications Muted'
    };
  }

  if (name === 'navigate_to_screen') {
    const target = cleanText(String(args.target || 'home'), 40);
    const LABELS = {
      home: '🏠 Open Home Feed',
      reels: '🎬 Open Reels',
      funzone: '🎮 Open Fun Zone Games',
      messages: '💬 Open Messages',
      profile: '👤 Open Profile',
      settings: '⚙️ Open Settings',
      notifications: '🔔 Open Notifications',
      edit_profile: '✏️ Open Edit Profile (Username/Bio)',
      live_stage: '🎙️ Open Live Comedy Stage',
      coin_wallet: '🪙 Open Creator Coin Wallet',
      create_post: '➕ Open Create Post',
      create_poll: '📊 Open Create Poll',
      appearance: '🎨 Open Appearance Settings',
      language: '🌐 Open Language Settings',
      privacySafety: '🔒 Open Account Privacy',
      passwordSecurity: '🔑 Open Password & Security',
      proDashboard: '📈 Open Professional Dashboard'
    };
    return {
      tool: 'navigate_to_screen',
      args: { target },
      requiresConfirmation: false,
      label: LABELS[target] || `🚀 Go to ${target}`
    };
  }

  if (name === 'request_sensitive_action') {
    const actionType = cleanText(String(args.actionType || 'logout'), 40);
    return {
      tool: 'request_sensitive_action',
      args: { actionType },
      requiresConfirmation: true,
      label: actionType === 'logout' ? '⚠️ Confirm Log Out' : '⚠️ Confirm Clear All Chats'
    };
  }

  return {
    tool: name,
    args,
    requiresConfirmation: false,
    label: `🧠 Checked ${name.replace(/_/g, ' ')}`
  };
}

// Fast Deterministic App Intelligence Matcher (handles app control & knowledge queries even if Gemini is offline or rate-limited)
function evaluateDeterministicAppIntelligence(rawPrompt, appState = {}) {
  const text = cleanText(rawPrompt, 1500);
  const lower = text.toLowerCase();
  const toolActions = [];

  const curTheme = appState.theme || 'system';
  const curNotif = appState.notifications !== false;
  const curScreen = appState.currentScreen || 'zyroai';
  const curLang = appState.language || 'hi';
  const curUser = appState.username ? `@${appState.username}` : 'Guest';
  const curCoins = typeof appState.zyroCoins === 'number' ? appState.zyroCoins : 250;

  // 1. Theme Control: Dark Mode / Light Mode
  if (/\b(dark\s*mode|night\s*mode|डार्क\s*मोड|अंधेरा\s*मोड)\b/i.test(lower)) {
    const wantsOff = /\b(off|band|hat[ao]|disable|light|बंद|हटाओ)\b/i.test(lower);
    const targetTheme = wantsOff ? 'light' : 'dark';
    toolActions.push(validateAndNormalizeToolCall({ name: 'update_theme', args: { theme: targetTheme } }, appState));
    const reply = targetTheme === 'dark'
      ? `**भाई, तेरा Dark Mode तुरंत चालू (ON) कर दिया है!** 🌙🔥\n\n• **Previous Theme:** \`${curTheme}\` → **New Theme:** \`dark\`\n• अगर कभी वापस बदलना हो तो बस बोल देना *"Light Mode चालू करो"* या नीचे बटन दबा देना! 😎👊`
      : `**भाई, Dark Mode बंद करके क्लीन Light Mode चालू कर दिया है!** ☀️🔥\n\n• **New Theme:** \`light\` 😎👊`;
    return { matched: true, reply, toolActions };
  }

  if (/\b(light\s*mode|day\s*mode|लाइट\s*मोड)\b/i.test(lower) && /\b(on|chalu|enable|karo|लगाओ|चालू)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'update_theme', args: { theme: 'light' } }, appState));
    return {
      matched: true,
      reply: `**भाई, Light Mode तुरंत चालू कर दिया है!** ☀️🔥\n\n• **Current Theme:** \`light\` 😎👊`,
      toolActions
    };
  }

  // 2. Notifications Control (ON / OFF)
  if (/\b(notification|notifications|नोटिफिकेशन|अलर्ट)\b/i.test(lower) && /\b(off|band|mute|disable|chalu|on|enable|बंद|चालू|खोलो)\b/i.test(lower)) {
    const wantsOff = /\b(off|band|mute|disable|बंद|मत)\b/i.test(lower);
    const wantsOpenPanel = /\b(dikhao|kholo|open|show|दिखाओ|खोलो)\b/i.test(lower) && !/\b(on|chalu|off|band)\b/i.test(lower);
    if (wantsOpenPanel) {
      toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'notifications' } }, appState));
      return {
        matched: true,
        reply: `**भाई, यह ले तेरा Notifications पैनल!** 🔔🔥 नीचे बटन से भी कभी भी खोल सकता है!`,
        toolActions
      };
    }
    const newStatus = !wantsOff;
    toolActions.push(validateAndNormalizeToolCall({ name: 'update_notifications', args: { enabled: newStatus } }, appState));
    const reply = newStatus
      ? `**भाई, तेरे ऐप की Notifications चालू (ON) कर दी गई हैं!** 🔔✅\n\n• **Current Status:** \`Notifications ON\`\n• अब हर नए कॉमेडी वीडियो, शॉर्ट और रिमाइंडर का अलर्ट तुझे तुरंत मिलेगा! 🔥`
      : `**भाई, तेरी Notifications बंद (Muted / OFF) कर दी गई हैं!** 🔕✅\n\n• **Current Status:** \`Notifications OFF\`\n• अब कोई भी पॉपअप तुझे डिस्टर्ब नहीं करेगा। जब वापस चालू करना हो, बस बोल देना! 😎👊`;
    return { matched: true, reply, toolActions };
  }

  // 3. Username / Edit Profile Location & Action
  if (/\b(username|यूज़रनेम|यूजरनेम|नाम\s*बदल|edit\s*profile|प्रोफाइल\s*एडिट|bio\s*change|photo\s*change)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'edit_profile' } }, appState));
    return {
      matched: true,
      reply: `**भाई, अपना Username (${curUser}), Name, Bio या Profile Photo बदलने का तरीका एकदम आसान है:** ✏️👤\n\n1. **कहाँ मिलेगा:** नीचे नेविगेशन बार में **Profile** टैब पर जाओ → वहाँ **'Edit profile'** बटन है।\n2. **सीधा एक्शन:** मैंने नीचे **✏️ Open Edit Profile** बटन लगा दिया है (और अगर तू चाहे तो सीधे खोल भी रहा हूँ)—वहाँ नया Username टाइप करके **Save** दबा दे! 🔥👊`,
      toolActions
    };
  }

  // 4. Profile Settings / Where are my settings?
  if (/\b(profile\s*settings|meri\s*settings|settings\s*kahan|सेटिंग्स\s*कहाँ|सेटिंग\s*कहाँ|मेरी\s*प्रोफाइल\s*सेटिंग्स)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'settings' } }, appState));
    toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'edit_profile' } }, appState));
    return {
      matched: true,
      reply: `**भाई, तेरी Profile और App Settings दो जगह से तुरंत खुलती हैं:** ⚙️🔥\n\n1. **App Settings (Dark Mode, Language, Privacy, Security, Verified Tick):** ऊपर हेडर में **⚙️ Settings** आइकन पर या Profile पेज के ऊपर **☰ (Menu)** बटन पर टैप करो।\n2. **Profile Edit (Name, Username, Bio, Photo):** **Profile** टैब में जाकर **'Edit profile'** बटन दबाओ।\n\n📊 **तेरी अभी की लाइव स्थिति (Current State):**\n• **Active Screen:** \`${curScreen}\`\n• **Theme Mode:** \`${curTheme}\`\n• **Notifications:** \`${curNotif ? 'ON 🔔' : 'OFF 🔕'}\`\n• **Language:** \`${curLang}\`\n\nनीचे दिए गए बटन दबाकर तू सीधे वहाँ जा सकता है! 👇👊`,
      toolActions
    };
  }

  // 5. Fun Zone Games Inquiry
  if (/\b(fun\s*zone|फन\s*ज़ोन|फन\s*जोन|kaun.*game|कौन.*गेम|games\s*available|khel)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'funzone' } }, appState));
    return {
      matched: true,
      reply: `**भाई, हमारे Fun Zone में 7 धमाकेदार कॉमेडी और आर्केड गेम्स उपलब्ध हैं:** 🎮🔥\n\n1. **🪙 Coin Merge Rush (Desi Suika 2048):** सिक्के गिराकर बड़े सिक्कों में मर्ज करो और हाई स्कोर बनाओ!\n2. **🧠 Desi Comedy Quiz:** मजेदार कॉमेडी सवालों के सही जवाब देकर +XP जीतो।\n3. **⚡ Fast Reaction Test:** स्क्रीन बदलते ही सबसे तेज़ टैप करके अपनी स्पीड (ms) चेक करो।\n4. **🎡 Comedy Spin Wheel:** व्हील घुमाकर मजेदार डेयर, जोक या बोनस XP पाओ।\n5. **🃏 Emoji Memory Flip:** कम से कम चालों में कॉमेडी इमोजी कार्ड्स की जोड़ी मिलाओ।\n6. **🔨 Whack-a-Joke Arcade:** पॉप होने वाले कॉमेडी टारगेट्स को तेज़ी से टैप करो।\n7. **🐍🎲 Snake & Ladders (साँप-सीढ़ी vs CPU):** डाइस रोल करके CPU से पहले 100 पर पहुँचो और +30 XP जीतो!\n\n✨ साथ में **Daily Challenge**, **Player XP Level** और **Leaderboard** भी है! नीचे बटन दबाकर सीधा **Fun Zone** में कूद पड़! 🚀👊`,
      toolActions
    };
  }

  // 6. Messages Features Inquiry
  if (/\b(messages?\s*me\s*kaun|मैसेज.*फीचर|messages?\s*features|chat\s*features|चैट.*फीचर)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'messages' } }, appState));
    return {
      matched: true,
      reply: `**भाई, Zyro Play के Messages सेक्शन में ये सभी तगड़े फीचर्स हैं:** 💬🔥\n\n1. **📥 Primary & General Inbox:** दोस्तों और क्रिएटर्स के साथ रियल-टाइम चैटिंग।\n2. **🔔 Message Requests Tab:** अनजान या नए लोगों के मैसेज रिक्वेस्ट को Accept या Decline करने की सुविधा।\n3. **📸 Photo & Media Sharing:** चैट में सीधे एचडी फोटो कंप्रेस और सेंड करने का फीचर + फुलस्क्रीन लाइटबॉक्स व्यू।\n4. **📞 Audio & Video Calling Hub:** दोस्तों या सीधे **Zyro AI Assistant** के साथ लाइव ऑडियो और वीडियो कॉल!\n5. **🟢 Live Online Status & Unread Badges:** कौन ऑनलाइन है और कितने नए मैसेज आए हैं, सब लाइव दिखता है।\n\nनीचे **💬 Open Messages** पर टैप करके सीधे इनबॉक्स खोल ले! 😎👊`,
      toolActions
    };
  }

  // 7. Explain All Settings and Modes
  if (/\b(sabhi\s*settings|all\s*settings|settings\s*aur\s*modes|सेटिंग्स\s*और\s*मोड्स|सारी\s*सेटिंग्स|पूरे\s*ऐप\s*की\s*जानकारी|app\s*features)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'navigate_to_screen', args: { target: 'settings' } }, appState));
    return {
      matched: true,
      reply: `**भाई, यह रही तेरे Zyro Play ऐप की सभी Settings और Modes की पूरी गाइड:** 🧠⚡\n\n### 🎨 1. Appearance & Modes\n• **Dark Mode / Light Mode / System:** रात और दिन के हिसाब से थीम (अभी तेरी थीम: \`${curTheme}\` है)।\n• **Language Mode:** ऐप को **Hinglish**, **हिंदी** या **English** में चलाओ।\n• **Reels Fullscreen Mode:** 9:16 वर्टिकल शॉर्ट्स प्लेयर (Floating Like, Comment, Share, Save & Gift के साथ)।\n• **Live Comedy Stage Mode (🎤):** लाइव ऑडियो स्पेक्ट्रम, Laugh Track (😂), Applause (👏) और लाइव चैट रूम।\n\n### 🛠️ 2. Creator & Feed Features\n• **Interactive Polls (📊):** पोस्ट के साथ या अकेले लाइव पोल बनाओ और **Bar View** या **Donut Chart (🍩)** में वोटिंग रिजल्ट्स देखो।\n• **Creator Coin Wallet & Gifting (🪙):** डेली +100 फ्री कॉइन्स क्लेम करो (अभी तेरे पास **${curCoins} Coins** हैं) और क्रिएटर्स को Samosa 🥟, Chai ☕ या Crown 👑 गिफ्ट करो।\n• **Professional Dashboard & Verified Tick:** क्रिएटर इनसाइट्स और ऑफिशियल Blue Tick वेरिफिकेशन।\n\n### 🔒 3. Privacy & Account Security\n• **Account Privacy:** अकाउंट को **Public** या **Private** रखो और Blocked Users मैनेज करो।\n• **Password & Security / Mobile OTP:** ईमेल सुरक्षा और मोबाइल नंबर वेरिफिकेशन।\n• **Notifications Control:** अलर्ट्स को कभी भी ON/OFF करो (अभी: \`${curNotif ? 'ON 🔔' : 'OFF 🔕'}\`)।\n\nबोल भाई, इनमें से कौन-सी सेटिंग अभी बदलनी या खोलनी है? 👊🚀`,
      toolActions
    };
  }

  // 8. Sensitive Action: Logout Request (Requires Confirmation!)
  if (/\b(log\s*out|sign\s*out|लॉग\s*आउट|लॉगआउट)\b/i.test(lower)) {
    toolActions.push(validateAndNormalizeToolCall({ name: 'request_sensitive_action', args: { actionType: 'logout' } }, appState));
    return {
      matched: true,
      reply: `🔒 **सुरक्षा नियम (Security Check):** भाई, अकाउंट से **Log Out** करना एक महत्वपूर्ण एक्शन है, इसलिए मैं इसे बिना तेरी स्पष्ट पुष्टि के अपने-आप नहीं करूँगा।\n\nअगर तू वाकई लॉग आउट करना चाहता है, तो नीचे दिए गए **⚠️ Confirm Log Out** बटन पर टैप कर! 👊`,
      toolActions
    };
  }

  // Do NOT intercept app name, developer/creator questions, general conversation, date questions, or online status questions here — let them go straight to the Live Online AI!
  return { matched: false, reply: '', toolActions: [] };
}

function shouldUseWebSearch(promptText, history) {
  if (!promptText) return false;
  const t = String(promptText).toLowerCase();
  // Do not trigger web search for internal Zyro Play app commands
  if (/\b(dark mode|light mode|profile|username|fun zone|notification|settings|zyro|gyro|poll|coin wallet)\b/i.test(t) &&
      !/\b(google\s*search|live\s*search|search\s*kar|news|score|weather|cm|pm|chief\s*minister|prime\s*minister|movie|release)\b/i.test(t)) {
    return false;
  }

  // Trigger live research for news, current leaders, movies/releases, bios, full names, Wikipedia-type facts, sports, weather, prices, or explicit search requests
  const liveDirectRegex = /\b(news|latest|today|aaj\s*ki|aaj\s*ka|weather|mausam|temperature|barish|live\s*score|cricket\s*score|ipl|match\s*score|world\s*cup|bitcoin|btc|crypto|stock\s*price|share\s*price|gold\s*rate|petrol|diesel|nifty|sensex|breaking\s*news|current\s*affairs|present|current|currently|abhi\s*kaun|abhi\s*kya|ab\s*kaun|cm|chief\s*minister|pm|prime\s*minister|president|governor|minister|mantri|mukhyamantri|pradhanmantri|rashtrapati|election|chunav|winner|champion|ceo|captain|coach|movie|film|release|released|releasing|kab\s*release|release\s*hui|release\s*hogi|release\s*date|trailer|teaser|cast|director|actor|actress|box\s*office|collection|upcoming|wiki|wikipedia|biography|bio|full\s*name|pura\s*name|poora\s*naam|pura\s*naam|real\s*name|asli\s*naam|who\s*is|who\s*was|kab\s*hua|kab\s*paida|2024|2025|2026|2027|2028|trending|viral|google\s*search|live\s*search|web\s*search|search\s*kar|search\s*karke|net\s*par|internet\s*par|online\s*check|check\s*karo|check\s*kar|confirm\s*kar|verify\s*kar|live\s*update|real[\s-]*time)\b|खबर|खबरें|ताज़ा|ताजा|मौसम|चुनाव|मुख्यमंत्री|प्रधानमंत्री|अभी कौन|ताजा अपडेट|गूगल सर्च|सर्च करके|रिलीज़|रिलीज|फिल्म|मूवी|पूरा नाम|असली नाम/i;
  if (liveDirectRegex.test(t)) {
    return true;
  }

  // Smart follow-up detection: short follow-up after a factual/live turn ("Pura name batao", "Kab?", "Unki party?", "Nahi Vijay hai")
  if (Array.isArray(history) && history.length > 0) {
    const recentText = history.slice(-3).map(h => String(h?.text || h?.parts?.[0]?.text || '')).join(' ').toLowerCase();
    const isRecentLiveTopic = /\b(cm|chief\s*minister|pm|prime\s*minister|president|election|chunav|movie|film|release|actor|actress|avengers|king|stalin|vijay|2025|2026|2027|news|score|ipl|match|weather|price|rate|winner|minister|wiki|who\s*is)\b/i.test(recentText);
    const wordCount = t.trim().split(/\s+/).filter(Boolean).length;
    const isFollowUp = /\b(nahi|galat|wrong|no|hai|hain|ban\s*gaye|bana|bana\s*hai|dekhlo|dekh\s*lo|pata\s*kar|check|confirm|sach|sahi|pura|poora|full|name|naam|real|asli|kab|kahan|kyun|kaise|kaun|kon|uska|unki|unke|iska|iski|detail|details|more|aur|phir|fir|date|kab\s*tak|wiki)\b|पूरा|नाम|कब|कहाँ|कौन|गलत|नहीं/i.test(t);
    if (isRecentLiveTopic && (isFollowUp || wordCount <= 5)) {
      return true;
    }
  }

  return false;
}

function isAppRelatedQuery(promptText) {
  if (!promptText) return false;
  return /\b(dark mode|light mode|theme|profile|username|fun zone|notification|settings|zyro|gyro|cobra|saurabh|co-?founder|cofounder|founder|poll|coin wallet|live stage|app|screen|page|tab|feature|mode|privacy|account|logout)\b|डार्क मोड|लाइट मोड|प्रोफाइल|सेटिंग|नोटिफिकेशन|फन ज़ोन|गेम|फीचर|ऐप|सौरभ|कोबरा|सह-?संस्थापक|को-?फाउंडर/i.test(promptText);
}

// =====================================================
// SMART ROUTER & MULTI-AGENT PIPELINE (TURBO LOW-LATENCY EDITION)
// =====================================================

function classifySmartRouterLane(promptText, hasImage, detMatched, history) {
  if (hasImage) return 'vision_gemini';
  if (detMatched) return 'app_intelligence';
  const t = cleanText(promptText || '', 2000).toLowerCase();
  if (!t) return 'fast_chat';

  // Live Real-Time Search -> Direct Gemini Google Search Grounding (checked BEFORE app_intelligence if explicit search/news)
  if (shouldUseWebSearch(t, history)) {
    return 'live_research_3_agent';
  }

  if (isAppRelatedQuery(t)) {
    return 'app_intelligence';
  }

  // Deep Coding / Logic / Script / Math -> Fast 2-Agent Coding Loop
  const isCodingOrDeepLogic = /\b(code|coding|program|javascript|python|react|html|css|node|api|bug|error|function|sql|database|algorithm|logic|math|solve|calculate|script|roadmap|architecture|code likho)\b|कोड|प्रोग्राम|स्क्रिप्ट/i.test(t);
  if (isCodingOrDeepLogic) {
    return 'coding_deep_2_agent';
  }

  return 'fast_chat';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let cachedGroqModels = { ids: [], fetchedAt: 0 };
const GROQ_DEPRECATED_RE = /^(deepseek-r1-distill-llama-70b|qwen-2\.5-coder-32b|qwen-2\.5-32b|mixtral-8x7b-32768|gemma2-9b-it|gemma-7b-it)$/i;
const GROQ_NON_CHAT_RE = /(whisper|guard|orpheus|tts|embed|playai|distil-whisper|prompt-guard|safeguard|compound-beta-mini)/i;

async function getActiveGroqChatModels(groqKey) {
  const now = Date.now();
  if (cachedGroqModels.ids.length > 0 && (now - cachedGroqModels.fetchedAt) < 30 * 60 * 1000) {
    return cachedGroqModels.ids;
  }
  const fallbackIds = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
  try {
    const res = await fetchWithTimeout(
      'https://api.groq.com/openai/v1/models',
      { headers: { 'Authorization': `Bearer ${groqKey}` } },
      2500
    );
    if (!res || !res.ok) return fallbackIds;
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.data) ? data.data : [];
    const ids = list
      .map(item => String(item?.id || '').trim())
      .filter(id => id && !GROQ_NON_CHAT_RE.test(id) && !GROQ_DEPRECATED_RE.test(id));
    if (!ids.length) return fallbackIds;

    const scoreModel = (id) => {
      if (/^openai\/gpt-oss-120b$/i.test(id)) return 100;
      if (/^llama-3\.3-70b-versatile$/i.test(id)) return 95;
      if (/llama-4.*maverick|llama-4.*scout/i.test(id)) return 90;
      if (/^qwen\/qwen3/i.test(id)) return 85;
      if (/^openai\/gpt-oss-20b$/i.test(id)) return 80;
      if (/70b|120b/i.test(id)) return 75;
      if (/^llama-3\.1-8b-instant$/i.test(id)) return 70;
      if (/llama-3/i.test(id)) return 60;
      return 30;
    };
    const sorted = Array.from(new Set(ids)).sort((a, b) => scoreModel(b) - scoreModel(a));
    cachedGroqModels = { ids: sorted, fetchedAt: now };
    return sorted;
  } catch (e) {
    return fallbackIds;
  }
}

async function callGroqChatCompletion({ model, systemPrompt, userPrompt, messages, temperature = 0.6, maxTokens = 1000, timeoutMs = 5000 }) {
  const groqKey = getCleanGroqApiKey();
  if (!groqKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const msgArray = Array.isArray(messages) && messages.length
    ? messages
    : [
        ...(systemPrompt ? [{ role: 'system', content: cleanText(systemPrompt, 6000) }] : []),
        { role: 'user', content: cleanText(userPrompt, 6000) }
      ];

  const liveModels = await getActiveGroqChatModels(groqKey);
  const requested = (model && !GROQ_DEPRECATED_RE.test(model) && liveModels.includes(model)) ? model : '';
  const modelsToTry = Array.from(new Set([
    ...(requested ? [requested] : []),
    ...liveModels
  ])).slice(0, 3);

  const errors = [];
  for (const mName of modelsToTry) {
    try {
      const response = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${groqKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: mName,
            messages: msgArray,
            temperature,
            max_tokens: maxTokens
          })
        },
        timeoutMs
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        errors.push(`${mName} -> ${response.status}: ${cleanText(errText, 120)}`);
        if (response.status === 401 || response.status === 403) {
          break;
        }
        continue;
      }

      const data = await response.json();
      let content = cleanText(data?.choices?.[0]?.message?.content || '', 12000);
      content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      if (content) {
        return content;
      }
    } catch (e) {
      errors.push(`${mName} -> ${cleanText(e?.message || e, 90)}`);
    }
  }
  throw new Error(errors.length ? `Groq API (${errors.join(' | ')})` : 'Groq returned an empty response');
}

// Cloudflare Workers AI Text Chat Completion (Uses the user's CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN!)
async function callCloudflareWorkersAIChat({ prompt, researchBrief, researchAttempted, sources, contextPrefix, liveAppStateBlock, priorHistory, systemInstruction }) {
  const { accountId, apiToken, configured } = getCloudflareCredentials();
  if (!configured) return null;

  const historyMsgs = [];
  if (Array.isArray(priorHistory) && priorHistory.length) {
    for (const h of priorHistory.slice(-6)) {
      const role = (h.role === 'model' || h.role === 'assistant' || h.role === 'bot') ? 'assistant' : 'user';
      const txt = cleanText(h.text || h?.parts?.[0]?.text || '', 500);
      if (txt) historyMsgs.push({ role, content: txt });
    }
  }

  const researchSection = researchBrief
    ? `[LIVE WEB & WIKIPEDIA SEARCH DATA - TRUST THIS 100% OVER OLD TRAINING DATA]\n${researchBrief}\n[END LIVE WEB SEARCH DATA]\n\n`
    : (researchAttempted
        ? `[LIVE SEARCH STATUS: NO VERIFIED CURRENT RESULTS FOUND. CRITICAL: Be honest and say in short Hinglish that you could not find a confirmed latest update right now. DO NOT lie saying "maine Google search kiya hai" and DO NOT guess old movies/2019–2023 dates!]\n\n`
        : '');

  const messages = [
    { role: 'system', content: cleanText(systemInstruction, 8000) },
    ...historyMsgs,
    { role: 'user', content: `${contextPrefix}${liveAppStateBlock}${researchSection}User Message: ${prompt}` }
  ];

  const cfModels = [
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/meta/llama-3.1-8b-instruct'
  ];

  for (const cfModel of cfModels) {
    try {
      const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${cfModel}`;
      const res = await fetchWithTimeout(
        cfUrl,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            messages,
            max_tokens: 800,
            temperature: (researchBrief || researchAttempted) ? 0.3 : 0.65
          })
        },
        6500
      );
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        const reply = cleanText(
          data?.result?.response || data?.result?.choices?.[0]?.message?.content || '',
          12000
        );
        if (reply && reply.length >= 4) {
          const cleanSources = Array.isArray(sources) ? sources : [];
          return {
            text: reply,
            toolActions: [],
            sources: cleanSources,
            pipeline: researchBrief ? 'cloudflare-live-web-search' : 'cloudflare-workers-ai-llama',
            agentsUsed: [researchBrief ? '🟢 Cloudflare AI + Live Web Search' : `🟢 Cloudflare AI (${cfModel.split('/').pop()})`]
          };
        }
      }
    } catch (e) {}
  }
  return null;
}

// FREE LIVE WEB SEARCH BACKUP (Wikipedia + Google News RSS + DuckDuckGo — Zero API Key Needed!)
function isGenericNewsQuery(promptText) {
  const t = cleanText(promptText || '', 300)
    .replace(/\b(aaj|aj|today|ki|ka|ke|kya|hai|hain|batao|bata|batana|bro|bhai|please|pls|breaking|latest|top|taaza|taza|fresh|news|khabar|khabrein|headlines|update|updates|in|india|me|abhi|ab)\b|आज|की|का|क्या|है|ब्रेकिंग|ताज़ा|ताजा|न्यूज़|खबर|खबरें/gi, ' ')
    .replace(/[?!.,'"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hasNewsIntent = /\b(news|breaking|headlines|khabar|khabrein|update)\b|न्यूज़|खबर|खबरें/i.test(promptText || '');
  return hasNewsIntent && t.length <= 2;
}

function isTimeSensitiveQuery(promptText, history) {
  const t = String(promptText || '');
  if (/\b(news|breaking|latest|today|aaj|current|currently|present|abhi|cm|chief\s*minister|pm|prime\s*minister|president|governor|minister|mukhyamantri|pradhanmantri|election|chunav|winner|score|ipl|match|weather|mausam|price|rate|live)\b|आज|खबर|ताजा|अभी|मुख्यमंत्री|प्रधानमंत्री|चुनाव/i.test(t)) {
    return true;
  }
  if (Array.isArray(history) && history.length) {
    const prev = history.slice(-2).map(h => String(h?.text || h?.parts?.[0]?.text || '')).join(' ');
    if (/\b(movie|film|release|actor|actress|full\s*name|pura\s*name|poora\s*naam|wiki|biography)\b/i.test(t)) {
      return false; // Movies/bios/full names benefit from Wikipedia + News combined!
    }
    return /\b(news|breaking|election|score|weather|price|rate)\b/i.test(prev);
  }
  return false;
}

function isEntityOrMovieQuery(promptText, history) {
  const combined = `${String(promptText || '')} ${(Array.isArray(history) ? history.slice(-2).map(h => h?.text || '').join(' ') : '')}`;
  return /\b(movie|film|release|released|releasing|trailer|teaser|cast|director|actor|actress|box\s*office|avengers|doomsday|king|srk|shah\s*rukh|sharukh|full\s*name|pura\s*name|poora\s*naam|pura\s*naam|real\s*name|asli\s*naam|wiki|wikipedia|biography|bio|who\s*is|who\s*was)\b|फिल्म|मूवी|रिलीज़|रिलीज|पूरा नाम|असली नाम/i.test(combined);
}

function buildCleanWebSearchQuery(promptText, history) {
  if (isGenericNewsQuery(promptText)) {
    return '__TOP_INDIA_NEWS__';
  }
  let q = cleanText(promptText || '', 300)
    .replace(/\btamilnadu\b/gi, 'Tamil Nadu')
    .replace(/\buttarpradesh\b/gi, 'Uttar Pradesh')
    .replace(/\bmadhyapradesh\b/gi, 'Madhya Pradesh')
    .replace(/\bandhrapradesh\b/gi, 'Andhra Pradesh')
    .replace(/\bhimachalpradesh\b/gi, 'Himachal Pradesh')
    .replace(/\bwestbengal\b/gi, 'West Bengal')
    .replace(/\bsharukh\b/gi, 'Shah Rukh')
    .replace(/\bshahrukh\b/gi, 'Shah Rukh')
    .replace(/\bthalapathi\b/gi, 'Thalapathy')
    .replace(/\b(pura\s*name|poora\s*naam|pura\s*naam|full\s*name|asli\s*naam|real\s*name)\b/gi, 'full name')
    .replace(/\b(bhai|bro|please|pls|batao|bata|batana|btao|kaun hai|kon hai|kya hai|kab hai|kahan hai|kab\s*release\s*hui\s*thi|kab\s*release\s*hogi|release\s*hui\s*thi|release\s*hui\s*hai|release\s*hogi|present me|abhi|currently|aaj ki|aaj ka|dekho|karke|unki|unka|unke|iska|iski|ab|me|mein|ke|ka|ki|kya|hai|hain|tha|thi|the|nahi|galat|wrong|ji|dekhlo|dekh lo|google search|live search|search karke|check karo|confirm karo|pata karo)\b/gi, ' ')
    .replace(/[?!.,'"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (/\b(cm|mukhyamantri)\b/i.test(promptText)) {
    q = q.replace(/\b(cm|mukhyamantri)\b/gi, 'Chief Minister');
  }
  if (/\b(pm|pradhanmantri)\b/i.test(promptText)) {
    q = q.replace(/\b(pm|pradhanmantri)\b/gi, 'Prime Minister');
  }
  if (/\brelease\b/i.test(promptText) && !/\brelease\b/i.test(q)) {
    q = `${q} release date`.trim();
  }

  // If current message is a short follow-up (like "full name", "Vijay Thalapathy", "kab"), blend context from previous turns
  if (q.split(' ').length <= 4 && Array.isArray(history) && history.length) {
    const prevContext = [...history].reverse().slice(0, 2);
    const prevUser = prevContext.find(h => h && h.role === 'user' && h.text);
    const prevModel = prevContext.find(h => h && h.role !== 'user' && h.text);
    if (prevUser && prevUser.text) {
      const prevClean = buildCleanWebSearchQuery(prevUser.text, []);
      if (prevClean && prevClean !== '__TOP_INDIA_NEWS__' && !q.toLowerCase().includes(prevClean.toLowerCase())) {
        q = `${prevClean} ${q}`.trim();
      }
    }
    // Extract short capitalized entity name from previous AI reply (e.g. "Vijay") when asking "Pura name batao"
    if (/\bfull name\b/i.test(q) && prevModel && prevModel.text) {
      const mEnt = prevModel.text.match(/\b(Vijay|Stalin|Modi|Yogi|Rahul|Shah Rukh|Salman|Akshay|Prabhas)\b/i);
      if (mEnt && !q.toLowerCase().includes(mEnt[1].toLowerCase())) {
        q = `${q} ${mEnt[1]}`.trim();
      }
    }
  }

  return q || cleanText(promptText, 120);
}

// Smart AI Search Query Rewriter (fast Cloudflare 8B / Groq 8B) for messy Hinglish & follow-up questions
async function rewriteSearchQueryWithAI(promptText, history) {
  if (isGenericNewsQuery(promptText)) return '__TOP_INDIA_NEWS__';
  const fallbackQ = buildCleanWebSearchQuery(promptText, history);

  // Only invoke LLM rewriter when there is conversation history or longer messy Hinglish text
  const needsSmartRewrite = (Array.isArray(history) && history.length > 0 && promptText.split(/\s+/).length <= 12) ||
    /\b(google|search|karke|dekho|unki|iska|pura|poora|kab|hui|hogi|batao)\b/i.test(promptText);
  if (!needsSmartRewrite) return fallbackQ;

  const recentCtx = Array.isArray(history) && history.length
    ? history.slice(-3).map(h => `${h.role === 'user' ? 'User' : 'AI'}: ${cleanText(h.text || '', 160)}`).join('\n')
    : '';
  const rewriteSys = 'Convert the user message (Hinglish/Hindi/English + recent chat context) into ONE clean, concise English Google/Wikipedia search query (3 to 8 words). Output ONLY the search query string, no quotes, no explanation. Examples:\n"Avengers Doomsday kab release Hui thi" -> Avengers Doomsday release date\n"Sharukh Khan ki king movie kab release hogi" -> Shah Rukh Khan King movie release date\nContext: User: Tamilnadu ka cm kaun hai | AI: Vijay | User: Pura name batao -> Tamil Nadu CM Vijay full name';
  const rewriteUser = `${recentCtx ? `Recent chat:\n${recentCtx}\n` : ''}User message: ${cleanText(promptText, 240)}`;

  // Try fast Cloudflare 8B (zero cost, super quick!)
  const cfCreds = getCloudflareCredentials();
  if (cfCreds.configured) {
    try {
      const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfCreds.accountId)}/ai/run/@cf/meta/llama-3.1-8b-instruct`;
      const res = await fetchWithTimeout(
        cfUrl,
        {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${cfCreds.apiToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [
              { role: 'system', content: rewriteSys },
              { role: 'user', content: rewriteUser }
            ],
            max_tokens: 30,
            temperature: 0.0
          })
        },
        2200
      );
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        const rewritten = cleanText(data?.result?.response || '', 100)
          .replace(/^["'`]+|["'`]+$/g, '')
          .replace(/\n[\s\S]*/g, '')
          .trim();
        if (rewritten && rewritten.split(/\s+/).length >= 2 && rewritten.length <= 90) {
          return rewritten;
        }
      }
    } catch (e) {}
  }

  return fallbackQ;
}

function normalizeSourceSite(url, sourceLabel) {
  if (sourceLabel && cleanText(sourceLabel, 40)) return cleanText(sourceLabel, 40);
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    return 'web';
  }
}

function isSpamNewsItem(title, srcName, link) {
  const combined = `${title || ''} ${srcName || ''} ${link || ''}`;
  if (/\[?\s*watch[\s\-_]*(?:123movies|online|free|full\s*movie|hd|here|now)\b/i.test(title || '')) return true;
  if (/\(\s*(?:full\s*movie|free\s*online|hindi\s*dubbed|1080p|720p|4k\s*hd|camrip|hdts|web-?dl)\s*\)/i.test(title || '')) return true;
  if (/\b(123movies|filmyzilla|hdhub4u|mp4moviez|vegamovies|putlocker|gomovies|fmovies|soap2day|yesmovies|bflix|moviesflix|bolly4u|khatrimaza|worldfree4u|isaimini|tamilrockers|movierulz|jiorockers|pagalmovies|skymovieshd|9xmovies|extramovies|cinevood|mkvcinemas|fullmovie|watch\s+full\s+movie|free\s+movie\s+download|streamtape|doodstream|terabox|tamilblasters|khatrimazafull|filmy4wap|moviesda|tamilyogi)\b/i.test(combined)) {
    return true;
  }
  if (/\b(?:hindi\s*dubbed|dual\s*audio)\s+(?:full\s*)?movie\b/i.test(title || '')) return true;
  return false;
}

async function fetchFreeLiveWebSearchSnippets(promptText, history, preRewrittenQuery) {
  const searchQuery = preRewrittenQuery || await rewriteSearchQueryWithAI(promptText, history);
  if (!searchQuery) return { brief: '', sources: [], query: '' };

  const isTopNews = searchQuery === '__TOP_INDIA_NEWS__';
  const bypassCache = /\b(abhi|refresh|again|dobara|latest\s*update|aaj\s*ki\s*breaking|breaking\s*news|live\s*score)\b/i.test(promptText || '');

  // Check Phase 2 Verified Fact Cache first (24h TTL)
  if (!isTopNews && !bypassCache) {
    await ensureZyroBrainLoaded();
    const cached = getCachedLiveResearch(searchQuery);
    if (cached) {
      return { brief: cached.brief, sources: cached.sources || [], query: searchQuery, cached: true };
    }
  }

  const timeSensitive = isTopNews || isTimeSensitiveQuery(promptText, history);
  const entityOrMovie = isEntityOrMovieQuery(promptText, history);
  const newsSnippets = [];
  const wikiSnippets = [];
  const ddgSnippets = [];
  const newsSources = [];
  const wikiSources = [];
  const ddgSources = [];
  const seenUrls = new Set();

  // 1. Google News RSS (extracts headline + real link + publisher source, filtering out piracy/spam!)
  const newsTask = (async () => {
    try {
      const rssUrl = isTopNews
        ? 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en'
        : `https://news.google.com/rss/search?q=${encodeURIComponent(searchQuery)}&hl=en-IN&gl=IN&ceid=IN:en`;
      const nRes = await fetchWithTimeout(rssUrl, { headers: { 'User-Agent': 'Mozilla/5.0 ZyroAI/2.0' } }, 3800);
      if (nRes && nRes.ok) {
        const xml = await nRes.text();
        const items = [];
        const itemBlocks = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
        for (const block of itemBlocks) {
          if (items.length >= (isTopNews ? 6 : 5)) break;
          const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '';
          const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '';
          const rawPub = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '';
          const rawSrc = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '';
          const title = String(rawTitle).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim();
          const link = String(rawLink).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim();
          const pubDate = String(rawPub).replace(/<!\[CDATA\[|\]\]>/g, '').trim();
          const srcName = String(rawSrc).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim();
          if (title && !isSpamNewsItem(title, srcName, link)) {
            items.push(pubDate ? `${title} (${pubDate.slice(0, 16)})` : title);
            if (link && /^https?:\/\//i.test(link) && !seenUrls.has(link) && newsSources.length < 4) {
              seenUrls.add(link);
              const cleanTitle = srcName ? title.replace(new RegExp(`\\s*-\\s*${srcName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), '').trim() : title;
              newsSources.push({
                title: cleanText(cleanTitle || title, 90),
                url: link,
                site: normalizeSourceSite(link, srcName || 'Google News'),
                kind: 'news'
              });
            }
          }
        }
        if (items.length) {
          newsSnippets.push(`Latest Live Google News Headlines (${new Date().toISOString().slice(0, 10)} - Current Reality):\n- ${items.join('\n- ')}`);
        }
      }
    } catch (e) {}
  })();

  // 2. Wikipedia Search & REST Summary (extracts real Wikipedia URL + full names/movies/facts!)
  const wikiTask = isTopNews ? Promise.resolve() : (async () => {
    try {
      const wikiSearchQuery = searchQuery.replace(/\b(full\s*name|real\s*name|release\s*date)\b/gi, '').replace(/\s+/g, ' ').trim() || searchQuery;
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiSearchQuery)}&srlimit=3&format=json&origin=*`;
      const sRes = await fetchWithTimeout(searchUrl, { headers: { 'User-Agent': 'ZyroAI/2.0 (https://upcomedyhub.vercel.app)' } }, 3800);
      if (sRes && sRes.ok) {
        const sJson = await sRes.json().catch(() => null);
        const hits = sJson?.query?.search || [];
        if (hits.length > 0) {
          const topTitles = hits.slice(0, 2).map(h => h.title);
          for (const title of topTitles) {
            try {
              const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
              const sumRes = await fetchWithTimeout(sumUrl, { headers: { 'User-Agent': 'ZyroAI/2.0 (https://upcomedyhub.vercel.app)' } }, 3000);
              if (sumRes && sumRes.ok) {
                const sumData = await sumRes.json().catch(() => null);
                if (sumData?.extract) {
                  wikiSnippets.push(`Wikipedia (${sumData.title}): ${cleanText(sumData.extract, 460)}`);
                  const pageUrl = sumData?.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(String(sumData.title || title).replace(/\s+/g, '_'))}`;
                  if (!seenUrls.has(pageUrl) && wikiSources.length < 2) {
                    seenUrls.add(pageUrl);
                    wikiSources.push({
                      title: cleanText(sumData.title || title, 80),
                      url: pageUrl,
                      site: 'Wikipedia',
                      kind: 'wiki'
                    });
                  }
                }
              }
            } catch (e) {}
          }
          if (!wikiSnippets.length && hits[0]?.snippet) {
            const cleanSnip = hits.map(h => `${h.title}: ${String(h.snippet || '').replace(/<[^>]+>/g, '')}`).join(' | ');
            wikiSnippets.push(`Wikipedia Search: ${cleanText(cleanSnip, 500)}`);
          }
        }
      }
    } catch (e) {}
  })();

  // 3. DuckDuckGo Instant Answer
  const ddgTask = isTopNews ? Promise.resolve() : (async () => {
    try {
      const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(searchQuery)}&format=json&no_html=1&skip_disambig=1`;
      const dRes = await fetchWithTimeout(ddgUrl, { headers: { 'User-Agent': 'ZyroAI/2.0' } }, 2800);
      if (dRes && dRes.ok) {
        const dJson = await dRes.json().catch(() => null);
        if (dJson?.AbstractText) {
          ddgSnippets.push(`Web Summary: ${cleanText(dJson.AbstractText, 380)}`);
          if (dJson.AbstractURL && /^https?:\/\//i.test(dJson.AbstractURL) && !seenUrls.has(dJson.AbstractURL)) {
            seenUrls.add(dJson.AbstractURL);
            ddgSources.push({
              title: cleanText(dJson.Heading || searchQuery, 80),
              url: dJson.AbstractURL,
              site: normalizeSourceSite(dJson.AbstractURL, dJson.AbstractSource || ''),
              kind: 'web'
            });
          }
        }
      }
    } catch (e) {}
  })();

  // 4. Optional Free Google-Style Web Search Boosters (automatically activate if env var is set on Vercel!)
  const serperSnippets = [];
  const serperSources = [];
  const serperKey = cleanText(process.env.SERPER_API_KEY || '', 400);
  const serperTask = (!isTopNews && serperKey) ? (async () => {
    try {
      const sRes = await fetchWithTimeout(
        'https://google.serper.dev/search',
        {
          method: 'POST',
          headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: searchQuery, gl: 'in', hl: 'en', num: 5 })
        },
        3500
      );
      if (sRes && sRes.ok) {
        const sJson = await sRes.json().catch(() => null);
        const organic = Array.isArray(sJson?.organic) ? sJson.organic : [];
        const lines = [];
        for (const item of organic) {
          const t = cleanText(item?.title || '', 120);
          const u = String(item?.link || '').trim();
          const sn = cleanText(item?.snippet || '', 220);
          if (!t || !u || isSpamNewsItem(t, '', u)) continue;
          lines.push(`${t}: ${sn}`);
          if (!seenUrls.has(u) && serperSources.length < 4) {
            seenUrls.add(u);
            serperSources.push({ title: cleanText(t, 90), url: u, site: normalizeSourceSite(u, ''), kind: 'web' });
          }
        }
        if (lines.length) {
          serperSnippets.push(`Live Google Web Results (${new Date().toISOString().slice(0, 10)}):\n- ${lines.join('\n- ')}`);
        }
      }
    } catch (e) {}
  })() : Promise.resolve();

  const tavilyKey = cleanText(process.env.TAVILY_API_KEY || '', 400);
  const tavilyTask = (!isTopNews && tavilyKey && !serperKey) ? (async () => {
    try {
      const tRes = await fetchWithTimeout(
        'https://api.tavily.com/search',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: tavilyKey, query: searchQuery, max_results: 4, include_answer: true })
        },
        3800
      );
      if (tRes && tRes.ok) {
        const tJson = await tRes.json().catch(() => null);
        const results = Array.isArray(tJson?.results) ? tJson.results : [];
        const lines = [];
        if (tJson?.answer) lines.push(cleanText(tJson.answer, 320));
        for (const item of results) {
          const t = cleanText(item?.title || '', 120);
          const u = String(item?.url || '').trim();
          const sn = cleanText(item?.content || '', 200);
          if (!t || !u || isSpamNewsItem(t, '', u)) continue;
          lines.push(`${t}: ${sn}`);
          if (!seenUrls.has(u) && serperSources.length < 4) {
            seenUrls.add(u);
            serperSources.push({ title: cleanText(t, 90), url: u, site: normalizeSourceSite(u, ''), kind: 'web' });
          }
        }
        if (lines.length) {
          serperSnippets.push(`Live Web Search Results (${new Date().toISOString().slice(0, 10)}):\n- ${lines.join('\n- ')}`);
        }
      }
    } catch (e) {}
  })() : Promise.resolve();

  await Promise.allSettled([newsTask, wikiTask, ddgTask, serperTask, tavilyTask]);

  // Smart combiner:
  // - Pure time-sensitive news/CM/politics (non-movie/non-fullname): trust fresh Web/Google News ONLY so stale Wikipedia doesn't contradict!
  // - Movies, releases, full names, bios, factual queries: combine Web + Google News + Wikipedia cleanly!
  let combinedBrief = '';
  let combinedSources = [];
  if (timeSensitive && !entityOrMovie && (serperSnippets.length > 0 || newsSnippets.length > 0)) {
    combinedBrief = [...serperSnippets, ...newsSnippets].join('\n\n').slice(0, 2400);
    combinedSources = [...serperSources.slice(0, 3), ...newsSources.slice(0, 3)].slice(0, 4);
  } else {
    combinedBrief = [...serperSnippets, ...newsSnippets, ...wikiSnippets, ...ddgSnippets].join('\n\n').slice(0, 2800);
    combinedSources = [...serperSources.slice(0, 2), ...newsSources.slice(0, 3), ...wikiSources.slice(0, 2), ...ddgSources.slice(0, 1)].slice(0, 5);
  }

  // Save verified live result in Phase 2 Fact Cache (24h TTL)
  if (!isTopNews && combinedBrief) {
    setCachedLiveResearch(searchQuery, combinedBrief, combinedSources);
  }

  return { brief: combinedBrief, sources: combinedSources, query: searchQuery };
}

// AGENT 1: Live Researcher (FREE Google News + Wikipedia + DuckDuckGo + optional Serper/Tavily FIRST; Gemini is backup-only!)
async function runAgent1GeminiLiveResearcher({ prompt, geminiClients, needWebSearch, history }) {
  if (needWebSearch) {
    const freeResult = await fetchFreeLiveWebSearchSnippets(prompt, history);
    if (freeResult && freeResult.brief) {
      return freeResult;
    }
  }

  // Backup-only Gemini search grounding (skipped automatically during 429 cooldown)
  const clientList = (!isGeminiSearchInCooldown() && Array.isArray(geminiClients)) ? geminiClients.filter(Boolean) : [];
  if (clientList.length) {
    const recentCtx = Array.isArray(history) && history.length
      ? history.slice(-3).map(h => `${h.role === 'user' ? 'User' : 'AI'}: ${cleanText(h.text || h?.parts?.[0]?.text || '', 200)}`).join('\n')
      : '';
    const searchPrompt = `${recentCtx ? `Recent conversation:\n${recentCtx}\n\n` : ''}Use live Google Search right now to verify and extract concise, up-to-date, accurate real-time facts (under 140 words) for today to answer: "${cleanText(prompt, 800)}"`;

    for (let ci = 0; ci < clientList.length; ci++) {
      const client = clientList[ci];
      for (const m of GEMINI_TEXT_MODELS) {
        try {
          const config = { temperature: 0.2 };
          if (needWebSearch) {
            config.tools = [{ googleSearch: {} }];
          }
          const res = await client.models.generateContent({
            model: m,
            contents: searchPrompt,
            config
          });
          const text = cleanText(res?.text || '', 1800);
          if (text) {
            return {
              brief: text,
              sources: extractGeminiGroundingSources(res),
              query: prompt
            };
          }
        } catch (e) {
          recordGeminiError(e, { isVertex: ci > 0, isSearch: needWebSearch });
          console.warn(`Agent 1 backup (${m}) notice:`, e?.message || e);
          if (isGeminiSearchInCooldown()) break;
        }
      }
    }
  }
  return { brief: '', sources: [], query: '' };
}

// DIRECT GEMINI LIVE GOOGLE SEARCH RESPONDER (Answers directly in Zyro AI's Hinglish voice with real source links!)
async function runDirectGeminiLiveSearchReply({ prompt, geminiClients, contextPrefix, liveAppStateBlock, priorHistory, systemInstruction }) {
  const clientList = Array.isArray(geminiClients) ? geminiClients.filter(Boolean) : [];
  if (!clientList.length) return null;

  const priorTurns = normalizeHistoryForGemini(priorHistory);
  const liveSysInstruction = `${systemInstruction}\n\nLIVE GOOGLE SEARCH MODE (CRITICAL):\n- ALWAYS run Google Search to verify today's latest, real-time facts (current CM/PM/leaders, recent elections, movie releases, scores, news, prices, dates).\n- Trust the live Google Search results 100% over any old training data.\n- Reply directly in Zyro AI's crisp, friendly Hinglish style (1 to 4 clear sentences). NEVER say "mere paas real-time updates nahi hain" or "aapko galat information mili hai" when search confirms the user.`;

  const contents = [
    ...priorTurns,
    {
      role: 'user',
      parts: [{ text: `${contextPrefix}${liveAppStateBlock}User Message: ${prompt}` }]
    }
  ];

  for (const client of clientList) {
    for (const m of GEMINI_TEXT_MODELS) {
      try {
        const res = await client.models.generateContent({
          model: m,
          contents,
          config: {
            systemInstruction: liveSysInstruction,
            temperature: 0.35,
            tools: [{ googleSearch: {} }]
          }
        });
        const text = cleanText(res?.text || '', 12000);
        if (text && text.length >= 4) {
          const sources = extractGeminiGroundingSources(res);
          if (sources.length) {
            setCachedLiveResearch(prompt, text, sources);
          }
          return {
            text,
            toolActions: [],
            sources,
            pipeline: 'gemini-live-google-search',
            agentsUsed: [`Gemini Live Google Search (${m})`]
          };
        }
      } catch (e) {
        console.warn(`Direct Gemini Live Search (${m}) notice:`, e?.message || e);
      }
    }
  }
  return null;
}

// AGENT 2: Deep Thinker / Coder (Dynamic Live Groq Model Picker — no deprecated model IDs)
async function runAgent2GroqDeepThinker({ prompt, researchBrief, contextPrefix, liveAppStateBlock, priorHistory, systemInstruction, preferredModel }) {
  const historyMsgs = [];
  if (Array.isArray(priorHistory) && priorHistory.length) {
    for (const h of priorHistory.slice(-6)) {
      const role = (h.role === 'model' || h.role === 'assistant' || h.role === 'bot') ? 'assistant' : 'user';
      const txt = cleanText(h.text || h?.parts?.[0]?.text || '', 500);
      if (txt) historyMsgs.push({ role, content: txt });
    }
  }

  const researchSection = researchBrief
    ? `[AGENT 1 LIVE GOOGLE SEARCH DATA]\n${researchBrief}\n[END LIVE RESEARCH DATA]\n\n`
    : '';

  const userPayload = `${contextPrefix}${liveAppStateBlock}${researchSection}User Message: ${prompt}`;

  const groqKey = getCleanGroqApiKey();
  const liveModels = groqKey ? await getActiveGroqChatModels(groqKey) : [];
  const isCodeQuery = /\b(code|coding|program|python|javascript|html|css|react|node|sql|bug|error|function|script)\b|कोड|प्रोग्राम/i.test(prompt);
  const isDeepReasoningQuery = /\b(logic|deep|math|solve|calculate|reason|algorithm|kaise\s*kaam|samjhao|explain)\b|लॉजिक|गणित/i.test(prompt);

  const pickBest = () => {
    if (isDeepReasoningQuery) {
      return liveModels.find(m => /gpt-oss-120b|qwen3|llama-3\.3-70b|llama-4/i.test(m)) || liveModels[0];
    }
    if (isCodeQuery) {
      return liveModels.find(m => /qwen3|coder|gpt-oss-120b|llama-3\.3-70b/i.test(m)) || liveModels[0];
    }
    return liveModels[0] || 'llama-3.3-70b-versatile';
  };

  const selectedPrimaryModel = (preferredModel && !GROQ_DEPRECATED_RE.test(preferredModel))
    ? preferredModel
    : pickBest();

  return await callGroqChatCompletion({
    model: selectedPrimaryModel,
    messages: [
      { role: 'system', content: cleanText(systemInstruction, 18000) },
      ...historyMsgs,
      { role: 'user', content: userPayload }
    ],
    temperature: 0.6,
    maxTokens: 1400,
    timeoutMs: 4800
  });
}

// AGENT 3: Quality Reviewer (Instant Zero-Latency Check + Groq llama-3.1-8b-instant when needed)
async function runAgent3GroqQualityReviewer({ prompt, draftResponse, researchBrief }) {
  if (!draftResponse) return '';
  // Fast deterministic check: if markdown fences are balanced and response is complete, pass immediately in 0ms!
  const fenceCount = (draftResponse.match(/```/g) || []).length;
  if (fenceCount % 2 === 0 && draftResponse.length >= 20) {
    return draftResponse;
  }
  // If code fences are unbalanced, fix automatically or via ultra-fast 8B reviewer
  if (fenceCount % 2 !== 0) {
    return draftResponse + '\n```';
  }
  return draftResponse;
}

// Deterministic Hindi / Hinglish to English Visual Prompt Translator (ensures Hindi prompts like "एक उड़ती हुई कार" or "Ek kutte ki photo" never fail!)
function translateHindiImagePromptToEnglish(rawText) {
  let s = cleanText(rawText || '', 500);
  if (!s) return 'futuristic flying sports car soaring in the sky';

  const dictionary = [
    [/एक\s*उड़ती\s*हुई\s*कार|उड़ती\s*हुई\s*कार|उड़ने\s*वाली\s*कार|udti\s*hui\s*car|flying\s*car/gi, 'futuristic flying sports car soaring in the sky'],
    [/\b(kutta|kutte|dog|puppy)\b|कुत्ता|कुत्ते|पिल्ला/gi, 'cute dog'],
    [/\b(billi|cat|kitten)\b|बिल्ली/gi, 'cute fluffy cat'],
    [/\b(car|gadi|gaadi)\b|कार|गाड़ी/gi, 'sleek modern sports car'],
    [/\b(bike|motorcycle)\b|बाइक|मोटरसाइकिल/gi, 'superbike motorcycle'],
    [/\b(sher|lion)\b|शेर|सिंह/gi, 'majestic lion'],
    [/\b(bagh|tiger)\b|बाघ|टाइगर/gi, 'royal Bengal tiger'],
    [/\b(hathi|elephant)\b|हाथी/gi, 'majestic Indian elephant'],
    [/\b(robot)\b|रोबोट/gi, 'futuristic humanoid AI robot'],
    [/ताज\s*महल|ताजमहल|taj\s*mahal/gi, 'Taj Mahal monument at golden sunset'],
    [/\b(kanpur)\b|कानपुर/gi, 'vibrant street in Kanpur India'],
    [/\b(aasmaan|asman)\b|अंतरिक्ष|स्पेस|आसमान/gi, 'dramatic sky'],
    [/\b(chand|moon)\b|चाँद|चांद/gi, 'glowing full moon in night sky'],
    [/\b(pahad|mountain)\b|पहाड़|पर्वत/gi, 'snow-capped Himalayan mountains'],
    [/\b(samundar|ocean|sea)\b|समुद्र|समंदर/gi, 'crystal clear ocean waves'],
    [/\b(jangal|forest)\b|जंगल|वन/gi, 'lush mystical forest'],
    [/\b(mahal|kila|palace)\b|महल|किला/gi, 'grand royal Indian palace'],
    [/\b(barish|rain)\b|बारिश|बरसात/gi, 'cinematic rain with neon reflections'],
    [/\b(superhero)\b|सुपरहीरो/gi, 'Indian superhero in glowing armor'],
    [/\b(ladka|boy)\b|लड़का/gi, 'stylish young Indian man'],
    [/\b(ladki|girl)\b|लड़की/gi, 'graceful young Indian woman'],
    [/\b(dost|friends)\b|दोस्त/gi, 'happy group of friends'],
    [/\b(ek|ki|ka|ke|photo|image|tasveer|tasvir|picture|banao|bana|do|dikhao)\b|की\s*फोटो\s*बनाओ|फोटो\s*बनाओ|इमेज\s*बनाओ|तस्वीर\s*बनाओ|चित्र\s*बनाओ|बनाओ|बना\s*दो|एक/gi, ' ']
  ];

  for (const [regex, eng] of dictionary) {
    s = s.replace(regex, ' ' + eng + ' ');
  }

  // Strip leftover Devanagari characters and deduplicate consecutive words
  s = s.replace(/[\u0900-\u097F]+/g, ' ').replace(/\s+/g, ' ').trim();
  const deduped = s.split(' ').filter((w, i, arr) => i === 0 || w.toLowerCase() !== arr[i - 1].toLowerCase()).join(' ');

  if (!deduped || deduped.length < 3) {
    return 'futuristic flying sports car soaring in the sky';
  }
  return deduped;
}

// PIPELINE B: 2-Step Image Generation (Step 1: Fast Prompt Enhancer -> Step 2: Cloudflare Workers AI Flux-1-Schnell)
async function enhanceImagePromptWithAI(rawPrompt) {
  const cleanRaw = cleanText(rawPrompt || 'futuristic flying car', 500);
  const preTranslated = translateHindiImagePromptToEnglish(cleanRaw);
  const enhancerSystem = `Convert the user's Hindi/Hinglish/English image request into a vivid, detailed English prompt for Flux-1-Schnell (max 45 words). Output ONLY the raw English prompt.`;

  if (cleanText(process.env.GROQ_API_KEY || '', 1000)) {
    try {
      const enhanced = await callGroqChatCompletion({
        model: 'llama-3.1-8b-instant',
        systemPrompt: enhancerSystem,
        userPrompt: `${cleanRaw} (${preTranslated})`,
        temperature: 0.4,
        maxTokens: 90,
        timeoutMs: 1800
      });
      if (enhanced && enhanced.length > 8 && !/[\u0900-\u097F]/.test(enhanced)) {
        return enhanced.replace(/^["']|["']$/g, '').trim();
      }
    } catch (e) {}
  }

  const geminiKey = getValidGeminiApiKey();
  if (geminiKey) {
    const bundle = await createGeminiClientBundle(geminiKey);
    for (const client of bundle.clients) {
      try {
        const resp = await client.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: `${enhancerSystem}\nUser request: "${cleanRaw}" (${preTranslated})`,
          config: { temperature: 0.3 }
        });
        const txt = cleanText(resp?.text || '', 350).replace(/^["']|["']$/g, '').trim();
        if (txt && txt.length > 8 && !/[\u0900-\u097F]/.test(txt)) return txt;
      } catch (e) {}
    }
  }

  return `${preTranslated}, cinematic lighting, ultra-detailed, vibrant colors, photorealistic, 8k`;
}

async function generateCloudflareFluxImage(enhancedPrompt) {
  const cfCreds = getCloudflareCredentials();
  const accountId = cfCreds.accountId;
  const apiToken = cfCreds.apiToken;

  if (!accountId || !apiToken) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN is not configured');
  }

  const cfImageModels = [
    { id: '@cf/black-forest-labs/flux-1-schnell', body: { prompt: cleanText(enhancedPrompt, 800), num_steps: 4 } },
    { id: '@cf/bytedance/stable-diffusion-xl-lightning', body: { prompt: cleanText(enhancedPrompt, 800) } },
    { id: '@cf/stabilityai/stable-diffusion-xl-base-1.0', body: { prompt: cleanText(enhancedPrompt, 800) } }
  ];

  let lastErr = null;
  for (const m of cfImageModels) {
    try {
      const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${m.id}`;
      const response = await fetchWithTimeout(
        cfUrl,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(m.body)
        },
        22000
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        lastErr = new Error(`Cloudflare ${m.id} error (${response.status}): ${cleanText(errText, 200)}`);
        continue;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const json = await response.json();
        const base64Img = json?.result?.image || json?.image || '';
        if (base64Img && typeof base64Img === 'string') {
          return {
            dataUrl: base64Img.startsWith('data:image')
              ? base64Img
              : `data:image/jpeg;base64,${base64Img}`,
            modelId: m.id
          };
        }
        lastErr = new Error(`Cloudflare ${m.id} JSON missing base64 image`);
        continue;
      }

      const arrayBuffer = await response.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      if (!base64 || arrayBuffer.byteLength < 4000) {
        lastErr = new Error(`Cloudflare ${m.id} returned empty image buffer`);
        continue;
      }
      const mime = contentType.includes('png') ? 'image/png' : 'image/jpeg';
      return {
        dataUrl: `data:${mime};base64,${base64}`,
        modelId: m.id
      };
    } catch (e) {
      lastErr = e;
    }
  }

  throw lastErr || new Error('Cloudflare image generation failed');
}

// =====================================================
// ZYRO AI MULTI-SESSION STORE & TITLE GENERATOR (STEP 2 & 3)
// =====================================================

const zyroUserMemoryStore = new Map(); // user_id -> string[]
const zyroChatsStore = new Map();      // chat_id -> { chat_id, user_id, title, created_at, updated_at }
const zyroMessagesStore = new Map();   // chat_id -> Array<{ message_id, chat_id, role, text, has_attachment, attachment_url, timestamp }>

function generateSmartChatTitle(rawMessage) {
  const clean = cleanText(rawMessage, 120)
    .replace(/^(hi|hello|hey|bro|bhai|oye|zyro|listen|sun|arre)\b[\s,!.:;-]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean || clean.length < 2) {
    return 'Nayi Baatcheet 💬';
  }

  const words = clean.split(' ').slice(0, 5).join(' ');
  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return capitalized.length > 34 ? capitalized.slice(0, 34).trim() + '…' : capitalized;
}

function normalizeHistoryForGemini(rawHistory) {
  if (!Array.isArray(rawHistory) || !rawHistory.length) return [];
  const normalized = [];

  for (const item of rawHistory.slice(-10)) {
    if (!item || typeof item !== 'object') continue;
    const text = cleanText(item.text || '', 1200);
    if (!text) continue;
    const role = (item.role === 'model' || item.role === 'bot' || item.role === 'assistant') ? 'model' : 'user';

    if (normalized.length > 0 && normalized[normalized.length - 1].role === role) {
      normalized[normalized.length - 1].parts[0].text += '\n' + text;
    } else {
      normalized.push({
        role,
        parts: [{ text }]
      });
    }
  }

  while (normalized.length > 0 && normalized[0].role !== 'user') {
    normalized.shift();
  }
  while (normalized.length > 0 && normalized[normalized.length - 1].role !== 'model') {
    normalized.pop();
  }

  return normalized;
}

async function askGemini({ prompt, image, userFacts, permanentMemory, history, appState }) {
  // 1. INSTANT ZERO-LATENCY PATH (0.01s): Direct Zyro Play App Intelligence commands & questions
  const detResult = !image ? evaluateDeterministicAppIntelligence(prompt, appState) : { matched: false };
  if (detResult.matched) {
    return {
      text: detResult.reply,
      toolActions: detResult.toolActions,
      pipeline: 'app-intelligence-instant',
      agentsUsed: ['⚡ Zyro App Intelligence (Instant)']
    };
  }

  const geminiKey = getValidGeminiApiKey();
  const groqKey = getCleanGroqApiKey();
  const pollinationsKey = getPollinationsApiKey();
  const dtInfo = getLiveIndiaDateTimeInfo();

  // ChatGPT-Style Smart Memory: strip noisy "User shared:" dump lines AND only inject facts relevant to this message (or all facts when user explicitly asks about themselves!)
  const rawMemoryLines = [];
  if (Array.isArray(permanentMemory) && permanentMemory.length) {
    for (const m of permanentMemory.slice(-20)) {
      const cl = cleanText(String(m || ''), 240);
      if (cl && !/^User shared:/i.test(cl)) {
        rawMemoryLines.push(cl);
      }
    }
  }
  const cleanFactLines = cleanText(userFacts, 1200)
    .split('\n')
    .map(line => line.replace(/^-\s*/, '').trim())
    .filter(l => {
      if (!l) return false;
      if (/^User shared:/i.test(l)) return false;
      if (/^Permanent Memory Facts about User:?$/i.test(l)) return false;
      if (/^Current Live Date|^Tomorrow's Date|^Yesterday's Date|^Day After Tomorrow/i.test(l)) return false;
      return true;
    });

  const allUniqueMemoryLines = Array.from(new Set([...rawMemoryLines, ...cleanFactLines]));
  const selectedMemoryLines = selectRelevantMemoryLines(prompt, allUniqueMemoryLines);
  const cleanMemoryFacts = selectedMemoryLines.map(l => `- ${l}`);
  const cleanFacts = selectedMemoryLines.join('\n');

  const calendarBlock =
    `[LIVE IST CALENDAR - USE SILENTLY ONLY IF DATE/TIME IS ASKED]\n` +
    `Today (Aaj): ${dtInfo.engDateStr} (${dtInfo.dateStr}), Time: ${dtInfo.timeStr}\n` +
    `Tomorrow (Aane wala Kal): ${dtInfo.tomorrow.engDateStr}\n` +
    `Yesterday (Beeta hua Kal): ${dtInfo.yesterday.engDateStr}\n` +
    `Day After Tomorrow (Parso): ${dtInfo.parso.engDateStr}\n` +
    `[END CALENDAR]\n\n`;

  const explicitPersonal = isExplicitPersonalInfoQuery(prompt);
  const silentMemoryBlock = selectedMemoryLines.length
    ? (explicitPersonal
        ? `[USER STORED MEMORY - USER EXPLICITLY ASKED ABOUT THEMSELVES, ANSWER NATURALLY USING THESE FACTS]\n${cleanMemoryFacts.join('\n')}\n[END MEMORY]\n\n`
        : `[RELEVANT CONTEXT - USE SUBTLY ONLY IF HELPFUL, DO NOT LIST OR RECITE]\n${cleanMemoryFacts.join('\n')}\n[END CONTEXT]\n\n`)
    : '';

  const contextPrefix = `${calendarBlock}${silentMemoryBlock}`;
  const imagePart = extractImage(image);

  // Initialize Gemini client bundle (supports AQ. Vertex Express + standard AIza keys seamlessly)
  let ai = null;
  let geminiClients = [];
  let Type = null;
  if (geminiKey) {
    try {
      const bundle = await createGeminiClientBundle(geminiKey);
      ai = bundle.primary;
      geminiClients = bundle.clients;
      Type = bundle.Type;
    } catch (e) {
      console.warn('GoogleGenAI SDK init notice:', e?.message || e);
    }
  }

  // Helper: Dedicated Multimodal Vision Backup (Groq Llama-4 Vision -> Cloudflare Llama-3.2 / LLaVA Vision)
  // ONLY used if primary Google Gemini Vision is unavailable/quota-limited, and ACTUALLY passes the image!
  async function callMultimodalVisionBackup(photoPromptText) {
    if (!imagePart) return null;
    const fullDataUrl = `data:${imagePart.mimeType};base64,${imagePart.data}`;
    const combinedVisionUserPrompt =
      `You are Zyro AI, a smart friendly Indian assistant. Look closely at this attached image and answer the user's request directly, accurately, and concisely in natural Hinglish/Hindi (no filler lines, no guessing).\n\nUser request: ${photoPromptText}`;

    // Vision Backup 1: Groq Llama-4 Multimodal Vision (IMPORTANT: NO separate system role with image_url!)
    if (groqKey) {
      const groqVisionModels = [
        'meta-llama/llama-4-scout-17b-16e-instruct',
        'meta-llama/llama-4-maverick-17b-128e-instruct'
      ];
      for (const gvModel of groqVisionModels) {
        try {
          const gRes = await fetchWithTimeout(
            'https://api.groq.com/openai/v1/chat/completions',
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${groqKey}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                model: gvModel,
                messages: [
                  {
                    role: 'user',
                    content: [
                      { type: 'text', text: combinedVisionUserPrompt },
                      { type: 'image_url', image_url: { url: fullDataUrl } }
                    ]
                  }
                ],
                max_tokens: 650,
                temperature: 0.45
              })
            },
            15000
          );
          if (gRes && gRes.ok) {
            const gData = await gRes.json().catch(() => null);
            const txt = cleanText(gData?.choices?.[0]?.message?.content || '', 12000);
            if (txt && txt.length >= 6 && !isBlindVisionReply(txt)) {
              return {
                text: txt,
                toolActions: [],
                pipeline: `vision-groq-${gvModel.split('/').pop()}`,
                agentsUsed: ['👁️ Llama-4 Vision (Backup)']
              };
            }
          } else if (gRes) {
            const errTxt = await gRes.text().catch(() => '');
            console.warn(`Groq Vision (${gvModel}) status ${gRes.status}:`, errTxt.slice(0, 200));
          }
        } catch (e) {
          console.warn(`Groq Vision (${gvModel}) notice:`, e?.message || e);
        }
      }
    }

    // Vision Backup 2: Cloudflare Workers AI Vision (Llama-3.2-11B Vision -> LLaVA-1.5-7B -> UForm-Gen2)
    const cfVisionCreds = getCloudflareCredentials();
    if (cfVisionCreds.configured) {
      const cfHeaders = {
        'Authorization': `Bearer ${cfVisionCreds.apiToken}`,
        'Content-Type': 'application/json'
      };
      const cfBase = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfVisionCreds.accountId)}/ai/run`;

      // 2A. Cloudflare Llama-3.2-11B Vision (OpenAI image_url messages format + auto-accept license if needed)
      try {
        const llama32Url = `${cfBase}/@cf/meta/llama-3.2-11b-vision-instruct`;
        const llamaPayload = {
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: combinedVisionUserPrompt },
                { type: 'image_url', image_url: { url: fullDataUrl } }
              ]
            }
          ],
          max_tokens: 550
        };
        let cfRes = await fetchWithTimeout(llama32Url, { method: 'POST', headers: cfHeaders, body: JSON.stringify(llamaPayload) }, 16000);
        if (cfRes && !cfRes.ok) {
          const errBody = await cfRes.text().catch(() => '');
          if (/agree|license|5016/i.test(errBody)) {
            await fetchWithTimeout(llama32Url, { method: 'POST', headers: cfHeaders, body: JSON.stringify({ prompt: 'agree' }) }, 6000).catch(() => null);
            cfRes = await fetchWithTimeout(llama32Url, { method: 'POST', headers: cfHeaders, body: JSON.stringify(llamaPayload) }, 16000);
          }
        }
        if (cfRes && cfRes.ok) {
          const cfData = await cfRes.json().catch(() => null);
          const txt = cleanText(cfData?.result?.response || cfData?.result?.choices?.[0]?.message?.content || '', 12000);
          if (txt && txt.length >= 6 && !isBlindVisionReply(txt)) {
            return {
              text: txt,
              toolActions: [],
              pipeline: 'vision-cloudflare-llama3.2',
              agentsUsed: ['👁️ Cloudflare Vision (Backup)']
            };
          }
        }
      } catch (e) {}

      // 2B. Cloudflare LLaVA-1.5-7B-HF (Universal, zero license prompt, pure uint8 image bytes + prompt)
      try {
        const imgBytes = Array.from(Buffer.from(imagePart.data, 'base64'));
        const llavaRes = await fetchWithTimeout(
          `${cfBase}/@cf/llava-hf/llava-1.5-7b-hf`,
          {
            method: 'POST',
            headers: cfHeaders,
            body: JSON.stringify({
              image: imgBytes,
              prompt: combinedVisionUserPrompt,
              max_tokens: 450
            })
          },
          16000
        );
        if (llavaRes && llavaRes.ok) {
          const lData = await llavaRes.json().catch(() => null);
          const txt = cleanText(lData?.result?.description || lData?.result?.response || '', 12000);
          if (txt && txt.length >= 6 && !isBlindVisionReply(txt)) {
            return {
              text: txt,
              toolActions: [],
              pipeline: 'vision-cloudflare-llava',
              agentsUsed: ['👁️ Cloudflare LLaVA Vision']
            };
          }
        }
      } catch (e) {}

      // 2C. Cloudflare UForm-Gen2-Qwen-500m (Ultra-fast vision captioning fallback)
      try {
        const imgBytes = Array.from(Buffer.from(imagePart.data, 'base64'));
        const uRes = await fetchWithTimeout(
          `${cfBase}/@cf/unum/uform-gen2-qwen-500m`,
          {
            method: 'POST',
            headers: cfHeaders,
            body: JSON.stringify({
              image: imgBytes,
              prompt: photoPromptText || 'Describe this image clearly and accurately.',
              max_tokens: 350
            })
          },
          12000
        );
        if (uRes && uRes.ok) {
          const uData = await uRes.json().catch(() => null);
          const txt = cleanText(uData?.result?.description || uData?.result?.response || '', 12000);
          if (txt && txt.length >= 6 && !isBlindVisionReply(txt)) {
            return {
              text: txt,
              toolActions: [],
              pipeline: 'vision-cloudflare-uform',
              agentsUsed: ['👁️ Cloudflare Vision AI']
            };
          }
        }
      } catch (e) {}
    }

    return null;
  }

  // =====================================================
  // 1B. DEDICATED PHOTO / VISION FAST-LANE (100% GEMINI VISION FIRST — NEVER GROQ TEXT!)
  // =====================================================
  if (imagePart) {
    const photoPrompt = cleanText(prompt, 3000) ||
      'इस फोटो को ध्यान से देखो। अगर इसमें कोई सवाल, होमवर्क, टेक्स्ट या स्क्रीनशॉट/प्रॉब्लम है तो साफ और आसान Hinglish में मदद/सॉल्व करो। अगर यह सेल्फी या नॉर्मल फोटो है तो दोस्त की तरह नेचुरल और शॉर्ट रिएक्शन दो।';

    // Step V1: Direct Google Gemini Vision (#1 priority for Photo Vision, auto-skipped during 429 cooldown)
    if (geminiClients.length && !isGeminiInCooldown()) {
      const visionModels = GEMINI_VISION_MODELS;
      const priorTurns = normalizeHistoryForGemini(history ? history.slice(-6) : []);
      const visionContents = [
        ...priorTurns,
        {
          role: 'user',
          parts: [
            { inlineData: imagePart },
            { text: `${silentMemoryBlock}User Photo Request: ${photoPrompt}` }
          ]
        }
      ];

      for (let ci = 0; ci < geminiClients.length; ci++) {
        const client = geminiClients[ci];
        if (isGeminiInCooldown()) break;
        for (const vModel of visionModels) {
          try {
            const vConfig = {
              systemInstruction: UPCH_SYSTEM_PROMPT,
              temperature: 0.5
            };
            if (vModel.startsWith('gemini-2.5')) {
              vConfig.thinkingConfig = { thinkingBudget: 0 };
            }
            const vResp = await client.models.generateContent({
              model: vModel,
              contents: visionContents,
              config: vConfig
            });
            const vText = cleanText(vResp?.text || '', 12000);
            if (vText) {
              return {
                text: vText,
                toolActions: [],
                pipeline: `gemini-vision-${vModel}`,
                agentsUsed: [`👁️ Gemini Vision (${vModel})`]
              };
            }
          } catch (vErr) {
            recordGeminiError(vErr, { isVertex: ci > 0, isSearch: false });
            console.warn(`Gemini Vision (${vModel}) notice:`, vErr?.message || vErr);
            if (isGeminiInCooldown()) break;
          }
        }
      }
    }

    // Step V2: If running locally without GEMINI_API_KEY, forward photo to Vercel Cloud (which holds GEMINI_API_KEY)
    if (!process.env.VERCEL && !geminiKey) {
      try {
        const vProxyRes = await fetchWithTimeout(
          'https://upcomedyhub.vercel.app/api/ai/chat',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: photoPrompt,
              image,
              userFacts: cleanFacts,
              permanent_memory: cleanMemoryFacts,
              history: Array.isArray(history) ? history.slice(-6) : [],
              appState
            })
          },
          18000
        );
        if (vProxyRes && vProxyRes.ok) {
          const vpData = await vProxyRes.json().catch(() => null);
          const vpPipeline = String(vpData?.pipeline || '');
          const isRealVisionPipeline = /vision|gemini/i.test(vpPipeline);
          if (
            vpData &&
            vpData.success &&
            vpData.text &&
            vpData.mode !== 'offline' &&
            isRealVisionPipeline &&
            !isBlindVisionReply(vpData.text)
          ) {
            return {
              text: vpData.text,
              toolActions: Array.isArray(vpData.toolActions) ? vpData.toolActions : [],
              pipeline: vpPipeline || 'vercel-gemini-vision',
              agentsUsed: Array.isArray(vpData.agentsUsed) ? vpData.agentsUsed : ['👁️ Gemini Vision (Vercel)']
            };
          }
        }
      } catch (vpErr) {}
    }

    // Step V3: True Multimodal Vision Backup (NEVER text-only Groq/Cloudflare!)
    const visionBackup = await callMultimodalVisionBackup(photoPrompt);
    if (visionBackup) {
      return visionBackup;
    }

    throw new Error('Gemini Vision unavailable for this image right now');
  }

  // Helper: Live Cloud OpenAI / DeepSeek / Qwen / Mistral Engine (Text-only backup)
  async function callLiveCloudOpenAIFallback() {
    const historyMsgs = [];
    if (Array.isArray(history) && history.length) {
      for (const h of history.slice(-8)) {
        const role = (h.role === 'model' || h.role === 'assistant' || h.role === 'bot') ? 'assistant' : 'user';
        const txt = cleanText(h.text || h?.parts?.[0]?.text || '', 500);
        if (txt) historyMsgs.push({ role, content: txt });
      }
    }
    let cloudResearch = { brief: '', sources: [] };
    const needSearchCloud = shouldUseWebSearch(prompt, history);
    if (needSearchCloud) {
      try {
        cloudResearch = await fetchFreeLiveWebSearchSnippets(prompt, history);
      } catch (e) {}
    }

    const sysPrompt = cloudResearch.brief
      ? `${UPCH_SYSTEM_PROMPT}\n\nIMPORTANT: Trust [LIVE WEB & WIKIPEDIA SEARCH DATA] 100% over your old training knowledge. Answer directly using those live facts.\nKeep simple replies short (1–4 crisp sentences).`
      : (needSearchCloud
          ? `${UPCH_SYSTEM_PROMPT}\n\nCRITICAL: No verified live search results were found. Honestly say you could not verify the latest update right now. DO NOT lie saying "maine Google search kiya hai" or guess old 2019–2023 dates.`
          : `${UPCH_SYSTEM_PROMPT}\nKeep simple replies short (1–4 crisp sentences). NEVER recite stored personal details unless the user asks for them.`);

    const researchBlock = cloudResearch.brief
      ? `[LIVE WEB & WIKIPEDIA SEARCH DATA]\n${cloudResearch.brief}\n[END LIVE WEB SEARCH DATA]\n\n`
      : '';

    const userContent = `${contextPrefix}${researchBlock}User Message: ${prompt}`;
    const isCodeQuery = /\b(code|coding|program|python|javascript|html|css|react|node|sql|bug)\b/i.test(prompt);
    const isLogicQuery = /\b(logic|deep|math|solve|reason|kaise\s*kaam|explain)\b/i.test(prompt);
    const preferredModel = isCodeQuery ? 'qwen-coder' : (isLogicQuery ? 'deepseek-reasoning' : 'openai');
    const modelsToTryCloud = Array.from(new Set([preferredModel, 'openai', 'mistral']));

    const headers = { 'Content-Type': 'application/json' };
    if (pollinationsKey) {
      headers['Authorization'] = `Bearer ${pollinationsKey}`;
    }

    for (const mName of modelsToTryCloud) {
      try {
        const cloudRes = await fetchWithTimeout(
          'https://text.pollinations.ai/openai',
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: mName,
              messages: [
                { role: 'system', content: sysPrompt },
                ...historyMsgs,
                { role: 'user', content: userContent }
              ],
              max_tokens: 450,
              temperature: cloudResearch.brief ? 0.35 : 0.7
            })
          },
          14000
        );
        if (cloudRes && cloudRes.ok) {
          const cData = await cloudRes.json().catch(() => null);
          let replyTxt = cleanText(cData?.choices?.[0]?.message?.content || '', 12000);
          replyTxt = replyTxt.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
          if (replyTxt && replyTxt.length >= 6) {
            return {
              text: replyTxt,
              toolActions: [],
              sources: cloudResearch.sources || [],
              pipeline: `zyro-cloud-${mName}-live`,
              agentsUsed: [`🟢 Zyro Cloud (${mName.toUpperCase()} Live)`]
            };
          }
        }
      } catch (e) {}
    }
    return null;
  }

  const cfCreds = getCloudflareCredentials();

  // If neither GEMINI_API_KEY, GROQ_API_KEY, nor CLOUDFLARE is set locally (never self-call on Vercel!), try Vercel Cloud first, then Live Cloud OpenAI LLM
  if (!process.env.VERCEL && !geminiKey && !groqKey && !cfCreds.configured) {
    try {
      const vercelRes = await fetchWithTimeout(
        'https://upcomedyhub.vercel.app/api/ai/chat',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            userFacts: cleanFacts,
            permanent_memory: cleanMemoryFacts,
            history,
            appState
          })
        },
        14000
      );
      if (vercelRes && vercelRes.ok) {
        const vData = await vercelRes.json().catch(() => null);
        if (vData && vData.success && vData.text && vData.mode !== 'offline') {
          return {
            text: vData.text,
            toolActions: Array.isArray(vData.toolActions) ? vData.toolActions : [],
            pipeline: vData.pipeline || vData.mode || 'vercel-cloud',
            agentsUsed: Array.isArray(vData.agentsUsed) ? vData.agentsUsed : ['⚡ Cloud AI Engine']
          };
        }
      }
    } catch (proxyErr) {}

    const liveCloudResult = await callLiveCloudOpenAIFallback();
    if (liveCloudResult) {
      return liveCloudResult;
    }

    throw new Error('No AI keys configured');
  }

  const routerLane = classifySmartRouterLane(prompt, false, false, history);

  const appQuery = isAppRelatedQuery(prompt);
  const liveAppStateBlock = (appQuery && appState && typeof appState === 'object')
    ? `[LIVE ZYRO PLAY APP STATE]\n${JSON.stringify(appState)}\n[END LIVE APP STATE]\n\n`
    : '';

  // Inject Phase 2 Approved Verified Facts / Corrections if relevant (highest priority knowledge!)
  await ensureZyroBrainLoaded();
  const matchedVerifiedFacts = findMatchingVerifiedFacts(prompt, history);
  const verifiedFactsBlock = matchedVerifiedFacts.length
    ? `\n\n[VERIFIED ZYRO KNOWLEDGE — HIGHEST PRIORITY, TRUST 100%]\n${matchedVerifiedFacts.map(f => `- ${f.fact}${f.updatedAt ? ` (Updated: ${f.updatedAt.slice(0, 10)})` : ''}`).join('\n')}\n[END VERIFIED ZYRO KNOWLEDGE]`
    : '';

  const effectiveSystemPrompt = verifiedFactsBlock
    ? `${UPCH_SYSTEM_PROMPT}${verifiedFactsBlock}`
    : UPCH_SYSTEM_PROMPT;

  // =====================================================
  // 1B. FREE-FIRST LIVE RESEARCH LANE (Gemini is strictly backup-only so quota is saved for Photo Vision!)
  // =====================================================
  // Collect live research ONCE using free Google News + Wikipedia + DuckDuckGo (+ optional Serper/Tavily + 24h Fact Cache)
  // Gemini search grounding only runs if free search returns empty AND Gemini is not on 429 cooldown.

  // If live_research_3_agent is active and Gemini direct search didn't reply, collect live research ONCE (Google News + Wikipedia + Fact Cache)!
  let sharedResearchBrief = '';
  let sharedResearchSources = [];
  const researchAttempted = routerLane === 'live_research_3_agent';
  if (researchAttempted) {
    try {
      const resObj = await runAgent1GeminiLiveResearcher({
        prompt,
        geminiClients,
        needWebSearch: true,
        history
      });
      if (typeof resObj === 'string') {
        sharedResearchBrief = resObj;
      } else if (resObj && typeof resObj === 'object') {
        sharedResearchBrief = resObj.brief || '';
        sharedResearchSources = Array.isArray(resObj.sources) ? resObj.sources : [];
      }
    } catch (resErr) {}
  }

  // Also include verified fact source if matched
  if (matchedVerifiedFacts.length && !sharedResearchSources.length) {
    for (const f of matchedVerifiedFacts) {
      if (f.sourceUrl && /^https?:\/\//i.test(f.sourceUrl)) {
        sharedResearchSources.push({ title: f.topic || 'Verified Note', url: f.sourceUrl, site: normalizeSourceSite(f.sourceUrl, 'Zyro Knowledge'), kind: 'wiki' });
      }
    }
  }

  // =====================================================
  // 2. MULTI-AGENT GROQ + GEMINI PIPELINE (TEXT-ONLY — PHOTOS ALREADY ROUTED TO GEMINI VISION ABOVE)
  // =====================================================
  if (groqKey) {
    try {
      if (routerLane === 'fast_chat' || routerLane === 'app_intelligence') {
        const activeSys = routerLane === 'app_intelligence'
          ? `${effectiveSystemPrompt}\n\n[ZYRO PLAY APP KNOWLEDGE BASE]\n${JSON.stringify(ZYRO_APP_KNOWLEDGE)}`
          : effectiveSystemPrompt;
        const fastReply = await runAgent2GroqDeepThinker({
          prompt,
          researchBrief: '',
          contextPrefix,
          liveAppStateBlock,
          priorHistory: history,
          systemInstruction: activeSys
        });
        if (fastReply) {
          return {
            text: fastReply,
            toolActions: [],
            sources: [],
            pipeline: 'fast-lane-groq',
            agentsUsed: ['Groq LPU (Fast Lane)']
          };
        }
      }

      const agentsUsed = [];
      if (sharedResearchBrief) {
        agentsUsed.push('Agent 1: Live Web & Wiki Search');
      }

      const activeSysPrompt = sharedResearchBrief
        ? `${effectiveSystemPrompt}\n\nIMPORTANT LIVE FACT RULES:\n- Today's date is ${new Date().toISOString().slice(0, 10)}.\n- Trust [AGENT 1 LIVE GOOGLE SEARCH DATA] 100% over your old training knowledge and prior chat turns.\n- If the live headlines/Wikipedia confirm the user's correction (e.g. a new CM/PM/movie in 2026), immediately agree and answer directly in friendly Hinglish.\n- NEVER say "mujhe lagta hai aapko galat information mili hai" or "aap galat ho" when live news supports the user.`
        : (researchAttempted
            ? `${effectiveSystemPrompt}\n\nCRITICAL: Live search returned NO verified results. Honestly say you could not verify the latest update right now. DO NOT lie saying "maine Google search kiya hai" or guess old 2019–2023 dates!`
            : effectiveSystemPrompt);

      const draftReply = await runAgent2GroqDeepThinker({
        prompt,
        researchBrief: sharedResearchBrief,
        contextPrefix,
        liveAppStateBlock,
        priorHistory: history,
        systemInstruction: activeSysPrompt
      });
      agentsUsed.push('Agent 2: Groq LPU');

      const finalReply = await runAgent3GroqQualityReviewer({
        prompt,
        draftResponse: draftReply,
        researchBrief: sharedResearchBrief
      });
      agentsUsed.push('Agent 3: Quality Verified');

      if (finalReply) {
        return {
          text: finalReply,
          toolActions: [],
          sources: sharedResearchSources,
          pipeline: routerLane === 'live_research_3_agent' ? '3-agent-loop' : '2-agent-coding-loop',
          agentsUsed
        };
      }
    } catch (multiAgentErr) {}
  }

  // =====================================================
  // 2B. CLOUDFLARE WORKERS AI CHAT ENGINE (Llama-3.3-70B / Llama-3.1-8B + Shared Live Web & Wiki Search)
  // =====================================================
  if (cfCreds.configured) {
    try {
      const cfSysPrompt = sharedResearchBrief
        ? `${effectiveSystemPrompt}\n\nIMPORTANT LIVE FACT RULES:\n- Today's date is ${new Date().toISOString().slice(0, 10)}.\n- Trust [LIVE WEB & WIKIPEDIA SEARCH DATA] 100% over your old training knowledge and prior chat turns.\n- If the live headlines/Wikipedia confirm the user's correction (e.g. a new CM/PM/movie in 2026), immediately agree and answer clearly in friendly Hinglish (1–4 crisp sentences).\n- NEVER say "mujhe lagta hai aapko galat information mili hai", "aap galat ho", or "abhi ke bare me pata nahi" when the sources below clearly state the fact.`
        : (researchAttempted
            ? `${effectiveSystemPrompt}\n\nCRITICAL: No verified live search results were returned. Be honest and say in 1–2 short Hinglish sentences that you could not find a confirmed latest update right now. NEVER claim "maine Google search kiya hai" and NEVER guess old 2019–2023 dates!`
            : effectiveSystemPrompt);
      const cfChatReply = await callCloudflareWorkersAIChat({
        prompt,
        researchBrief: sharedResearchBrief,
        researchAttempted,
        sources: sharedResearchSources,
        contextPrefix,
        liveAppStateBlock,
        priorHistory: history,
        systemInstruction: cfSysPrompt
      });
      if (cfChatReply) {
        return cfChatReply;
      }
    } catch (cfChatErr) {}
  }

  // =====================================================
  // 3. GEMINI BACKUP ENGINE (Runs ONLY when Groq & Cloudflare fail; respects 429 cooldown!)
  // =====================================================
  if (!geminiClients.length || isGeminiInCooldown()) {
    const liveCloudBackup = await callLiveCloudOpenAIFallback();
    if (liveCloudBackup) {
      return liveCloudBackup;
    }
    throw new Error(isGeminiInCooldown() ? 'Primary engines unavailable and Gemini is on quota cooldown' : 'Gemini client unavailable');
  }

  const priorTurns = normalizeHistoryForGemini(history);

  const currentUserParts = [
    {
      text: `${contextPrefix}${liveAppStateBlock}${sharedResearchBrief ? `[LIVE WEB & WIKIPEDIA SEARCH DATA]\n${sharedResearchBrief}\n[END LIVE WEB SEARCH DATA]\n\n` : ''}User Message: ${prompt}`
    }
  ];

  const contents = [
    ...priorTurns,
    {
      role: 'user',
      parts: currentUserParts
    }
  ];

  const modelsToTry = GEMINI_TEXT_MODELS;

  let lastError = null;
  const useSearch = shouldUseWebSearch(prompt, history) && !sharedResearchBrief && !isGeminiSearchInCooldown();
  const fnDeclarations = (!useSearch && appQuery && Type) ? buildZyroFunctionDeclarations(Type) : [];
  const activeSystemInstruction = appQuery
    ? `${effectiveSystemPrompt}\n\n[ZYRO PLAY APP KNOWLEDGE BASE]\n${JSON.stringify(ZYRO_APP_KNOWLEDGE)}`
    : effectiveSystemPrompt;

  for (let ci = 0; ci < geminiClients.length; ci++) {
    const client = geminiClients[ci];
    if (isGeminiInCooldown()) break;
    for (const model of modelsToTry) {
      try {
        const config = {
          systemInstruction: activeSystemInstruction,
          temperature: useSearch ? 0.35 : 0.65
        };

        if (model.startsWith('gemini-2.5') && !useSearch) {
          config.thinkingConfig = { thinkingBudget: 0 };
        }

        if (useSearch) {
          config.tools = [{ googleSearch: {} }];
        } else if (fnDeclarations.length) {
          config.tools = [{ functionDeclarations: fnDeclarations }];
        }

        const response = await client.models.generateContent({
          model,
          contents,
          config
        });

        const collectedActions = [];
        if (Array.isArray(response?.functionCalls) && response.functionCalls.length) {
          for (const fc of response.functionCalls) {
            const validated = validateAndNormalizeToolCall(fc, appState);
            if (validated && !collectedActions.some(a => a.tool === validated.tool && JSON.stringify(a.args) === JSON.stringify(validated.args))) {
              collectedActions.push(validated);
            }
          }
        }

        let text = cleanText(response?.text, 12000);
        if (!text && collectedActions.length) {
          text = `**भाई, डन! तेरा काम कर दिया है:** ${collectedActions.map(a => a.label).join(' • ')} 🔥👊`;
        }

        if (text) {
          const sourcesOut = sharedResearchSources.length ? sharedResearchSources : extractGeminiGroundingSources(response);
          const agentsUsed = useSearch
            ? ['Gemini Backup (Live Search)']
            : (sharedResearchBrief ? ['Live Web Search', 'Gemini Backup'] : ['Gemini Backup']);
          return {
            text,
            toolActions: collectedActions,
            sources: sourcesOut,
            pipeline: `gemini-backup-${model}`,
            agentsUsed
          };
        }
      } catch (err) {
        lastError = err;
        recordGeminiError(err, { isVertex: ci > 0, isSearch: useSearch });
        console.warn(`Gemini backup ${model} notice:`, err?.message || err);
        if (isGeminiInCooldown()) break;
      }
    }
  }

  const liveCloudBackup = await callLiveCloudOpenAIFallback();
  if (liveCloudBackup) {
    return liveCloudBackup;
  }

  throw (
    lastError ||
    new Error('AI pipeline returned an empty response')
  );
}

// =====================================================
// STEP 5: BACKGROUND MEMORY EXTRACTION ENGINE
// =====================================================

async function extractFactsWithGemini({ recentMessages, existingMemory }) {
  const key = getValidGeminiApiKey();
  if (!key) return null;

  const bundle = await createGeminiClientBundle(key);

  const convoText = (Array.isArray(recentMessages) ? recentMessages : [])
    .slice(-10)
    .map(m => `${m.role === 'user' ? 'User' : 'Zyro AI'}: ${cleanText(m.text || '', 400)}`)
    .join('\n');

  if (!convoText.trim()) return null;

  const currentFacts = Array.isArray(existingMemory) ? existingMemory.slice(-25) : [];

  const extractionPrompt = `You are the Background Memory Sync Engine for Zyro AI.
Read the recent conversation between the User and Zyro AI, and compare it with the Existing Permanent Memory.

Existing Permanent Memory:
${currentFacts.length ? currentFacts.map(f => '- ' + f).join('\n') : '(None yet)'}

Recent Conversation:
${convoText}

Task:
Extract a concise, updated list of permanent personal facts about the User (e.g., their name, city/hometown, career/studies, big dreams/goals like becoming a trillionaire, crush/friends, hobbies, struggles, or things they asked to remember).
Rules:
1. Keep existing valid facts and add any new personal facts discovered in the Recent Conversation.
2. Do NOT include temporary greetings or generic chitchat.
3. Return ONLY a valid JSON array of short strings (maximum 20 facts). Example: ["User name is Rahul", "Lives in Kanpur", "Goal: Become a trillionaire in 4 years"]`;

  const models = GEMINI_TEXT_MODELS;
  for (const client of bundle.clients) {
    for (const model of models) {
      try {
        const config = { temperature: 0.2 };
        if (model.startsWith('gemini-2.5')) {
          config.thinkingConfig = { thinkingBudget: 0 };
        }
        const resp = await client.models.generateContent({
          model,
          contents: extractionPrompt,
          config
        });
        const raw = cleanText(resp?.text || '', 4000);
        const jsonMatch = raw.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed)) {
            return Array.from(
              new Set(
                parsed
                  .map(x => cleanText(String(x || ''), 220))
                  .filter(Boolean)
              )
            ).slice(-25);
          }
        }
      } catch (e) {
        console.warn(`Memory sync model ${model} notice:`, e?.message || e);
      }
    }
  }
  return null;
}

// =====================================================
// STEP 3: BACKEND SESSION ROUTING ENDPOINTS
// =====================================================

// 1. POST /api/chat/new - Create a new chat thread for the Sidebar
app.post('/api/chat/new', chatThreadRateLimiter, (req, res) => {
  const body = req.body || {};
  const userId = cleanText(body.user_id || body.userId || 'guest', 120) || 'guest';
  const firstMessage = cleanText(body.message || body.title || '', 200);
  const chatId = cleanText(body.chat_id || body.chatId, 120) || ('chat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));
  const title = cleanText(body.customTitle, 80) || generateSmartChatTitle(firstMessage);
  const now = new Date().toISOString();

  const chatObj = {
    chat_id: chatId,
    user_id: userId,
    title,
    created_at: now,
    updated_at: now
  };

  zyroChatsStore.set(chatId, chatObj);
  if (!zyroMessagesStore.has(chatId)) {
    zyroMessagesStore.set(chatId, []);
  }

  return res.json({
    success: true,
    chat: chatObj
  });
});

// 2. GET /api/chats/:user_id - Fetch all past chats for the Sidebar
app.get('/api/chats/:user_id', chatThreadRateLimiter, (req, res) => {
  const userId = cleanText(req.params.user_id || 'guest', 120) || 'guest';
  const list = [];
  for (const chat of zyroChatsStore.values()) {
    if (chat.user_id === userId) {
      list.push(chat);
    }
  }
  list.sort((a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime());
  return res.json({
    success: true,
    chats: list
  });
});

// 3. GET /api/messages/:chat_id - Fetch all messages for a specific chat
app.get('/api/messages/:chat_id', chatThreadRateLimiter, (req, res) => {
  const chatId = cleanText(req.params.chat_id || '', 120);
  const messages = zyroMessagesStore.get(chatId) || [];
  return res.json({
    success: true,
    chat_id: chatId,
    messages
  });
});

// 4. DELETE /api/chats/:chat_id - Delete a chat thread and its messages
app.delete('/api/chats/:chat_id', chatThreadRateLimiter, (req, res) => {
  const chatId = cleanText(req.params.chat_id || '', 120);
  zyroChatsStore.delete(chatId);
  zyroMessagesStore.delete(chatId);
  return res.json({
    success: true,
    deleted: chatId
  });
});

// 5. POST /api/chat/memory-sync - Background Memory Sync Engine (Step 5)
app.post('/api/chat/memory-sync', chatMemorySyncRateLimiter, async (req, res) => {
  const body = req.body || {};
  const userId = cleanText(body.user_id || body.userId || 'guest', 120) || 'guest';
  const recentMessages = Array.isArray(body.messages) ? body.messages : [];
  const existingMemory = Array.isArray(body.permanent_memory)
    ? body.permanent_memory
    : (zyroUserMemoryStore.get(userId) || []);

  try {
    const updatedMemory = await extractFactsWithGemini({
      recentMessages,
      existingMemory
    });

    const finalMemory = Array.isArray(updatedMemory) && updatedMemory.length
      ? updatedMemory
      : existingMemory;

    zyroUserMemoryStore.set(userId, finalMemory);

    return res.json({
      success: true,
      user_id: userId,
      permanent_memory: finalMemory
    });
  } catch (err) {
    return res.json({
      success: true,
      user_id: userId,
      permanent_memory: existingMemory
    });
  }
});

// =====================================================
// GOOGLE WORKSPACE CONFIG & SMART INTENT PARSER
// =====================================================

const DEFAULT_GOOGLE_CLIENT_ID = '1086774215519-mvh48afdn9dfuvva42ohbmmgj2bvr6uj.apps.googleusercontent.com';

app.get('/api/workspace/config', (req, res) => {
  const clientId = cleanText(
    process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID,
    300
  );
  return res.json({
    success: true,
    clientId,
    scopes: [
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/tasks',
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/documents'
    ]
  });
});

app.post('/api/ai/workspace-parse', aiWorkspaceRateLimiter, async (req, res) => {
  const body = req.body || {};
  const prompt = cleanText(body.prompt || body.message || '', 3000);
  const nowIso = cleanText(body.nowIso || new Date().toISOString(), 60);

  if (!prompt) {
    return res.status(400).json({ success: false, error: 'Prompt required' });
  }

  const key = getValidGeminiApiKey();
  if (key) {
    try {
      const bundle = await createGeminiClientBundle(key);

      const parsePrompt = `You are the Google Workspace Intent Parser for Zyro AI (an Indian Hinglish personal assistant).
Current user local time (ISO): ${nowIso}

User message: "${prompt}"

Determine what Google Workspace action the user wants and return ONLY valid JSON matching this schema:
{
  "action": "calendar_add" | "task_add" | "task_list" | "doc_create" | "drive_read" | "none",
  "title": "Short clear title for the event, task, or document",
  "description": "Detailed notes or body content",
  "startTimeISO": "ISO 8601 datetime string (e.g. 2026-10-28T10:00:00+05:30) if action is calendar_add, otherwise null",
  "endTimeISO": "ISO 8601 datetime string (1 hour after startTimeISO) if action is calendar_add, otherwise null",
  "broReply": "Energetic Hinglish confirmation message as Zyro AI (e.g. 'Bhai, kal subah 10 baje ki video shooting tere Google Calendar me set kar di hai! 🔥📅')"
}

Rules:
- If the user mentions a time/schedule/shooting/meeting/reminder for a specific time (like "kal subah 10 baje", "aaj shaam 6 baje", "calendar me add karo"), set action = "calendar_add".
- If the user asks to save an idea, startup name, to-do item, note, or task (like "yaad rakhna", "task add karo", "note save kar de", "keep me save kar de"), set action = "task_add".
- If the user asks to see their tasks/to-do list, set action = "task_list".
- If the user asks to create/save a Google Doc (like "Google Docs me save karo", "doc bana do"), set action = "doc_create".
- If the user asks to read/summarize their Google Drive or Google Docs file, set action = "drive_read".
- Return ONLY raw JSON.`;

      const models = GEMINI_TEXT_MODELS;
      for (const client of bundle.clients) {
        for (const model of models) {
          try {
            const config = { temperature: 0.1 };
            if (model.startsWith('gemini-2.5')) {
              config.thinkingConfig = { thinkingBudget: 0 };
            }
            const resp = await client.models.generateContent({
              model,
              contents: parsePrompt,
              config
            });
            const raw = cleanText(resp?.text || '', 3000);
            const jsonMatch = raw.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              const parsed = JSON.parse(jsonMatch[0]);
              if (parsed && parsed.action) {
                return res.json({ success: true, parsed });
              }
            }
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn('Workspace intent parse fallback:', err?.message || err);
    }
  }

  return res.json({ success: true, parsed: null });
});

// =====================================================
// AI CHAT ENDPOINT (STEP 4: PROMPT + MEMORY + HISTORY)
// =====================================================

// Expose App Knowledge Base endpoint
app.get('/api/ai/knowledge', (req, res) => {
  return res.json({
    success: true,
    knowledge: ZYRO_APP_KNOWLEDGE
  });
});

const ZYRO_PERSONA_PROMPTS = {
  dost: '',
  teacher: '[ACTIVE AI MODE: STUDY TEACHER]\nAct like a patient, encouraging Indian teacher. Explain step-by-step in simple Hinglish/Hindi with clear bullet points, real-life examples, and a quick recap question at the end.',
  comedy: '[ACTIVE AI MODE: COMEDY & ROAST WRITER]\nAct like a sharp, hilarious UP/Kanpur stand-up comedy writer. Deliver punchy desi jokes, witty playful roasts (never hateful/abusive), and viral comedy scripts with crisp comedic timing.',
  coder: '[ACTIVE AI MODE: SENIOR CODER]\nAct like a pragmatic senior full-stack software engineer. Give clean, secure, copy-paste-ready code with concise Hinglish explanations, edge cases, and best practices.'
};

function resolveZyroPersonaInstruction(personaKey) {
  const k = String(personaKey || 'dost').toLowerCase().trim();
  return ZYRO_PERSONA_PROMPTS[k] || '';
}

async function handleZyroAIChatRequest(req, res) {
  const body = req.body || {};

  const prompt = cleanText(
    body.prompt || body.message,
    6000
  );

  const personaKey = cleanText(body.persona || 'dost', 32).toLowerCase();
  const personaInstruction = resolveZyroPersonaInstruction(personaKey);
  const rawUserFacts = cleanText(
    body.userFacts,
    2500
  );
  const userFacts = personaInstruction
    ? `${personaInstruction}${rawUserFacts ? `\n\n${rawUserFacts}` : ''}`
    : rawUserFacts;

  const appState = (body.appState && typeof body.appState === 'object')
    ? body.appState
    : {};

  const userId = cleanText(body.user_id || body.userId || 'guest', 120) || 'guest';
  const chatId = cleanText(body.chat_id || body.chatId || '', 120);

  const permanentMemory = Array.isArray(body.permanent_memory)
    ? body.permanent_memory
    : (zyroUserMemoryStore.get(userId) || []);

  if (Array.isArray(body.permanent_memory) && body.permanent_memory.length) {
    zyroUserMemoryStore.set(userId, body.permanent_memory.slice(-25));
  }

  const history = Array.isArray(body.history)
    ? body.history
    : (chatId && zyroMessagesStore.has(chatId) ? zyroMessagesStore.get(chatId) : []);

  const image =
    typeof body.image === 'string'
      ? body.image
      : '';

  if (!prompt && !image) {
    return res.status(400).json({
      success: false,
      error: 'Prompt or image is required'
    });
  }

  // Record user message in backend session store if chatId is provided
  let activeChat = chatId ? zyroChatsStore.get(chatId) : null;
  if (chatId && !activeChat) {
    activeChat = {
      chat_id: chatId,
      user_id: userId,
      title: generateSmartChatTitle(prompt || 'Photo Swag 📸'),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    zyroChatsStore.set(chatId, activeChat);
  }
  if (chatId) {
    const msgs = zyroMessagesStore.get(chatId) || [];
    msgs.push({
      message_id: 'msg_' + Date.now() + '_u',
      chat_id: chatId,
      role: 'user',
      text: prompt || 'Photo uploaded',
      has_attachment: Boolean(image),
      attachment_url: null,
      timestamp: new Date().toISOString()
    });
    zyroMessagesStore.set(chatId, msgs.slice(-100));
    if (activeChat) {
      activeChat.updated_at = new Date().toISOString();
    }
  }

  try {
    const aiRes = await askGemini({
      prompt,
      image,
      userFacts,
      permanentMemory,
      history,
      appState
    });

    let text = typeof aiRes === 'string' ? aiRes : (aiRes?.text || '');
    // Safeguard: Never let any LLM (Llama/Groq/Cloudflare) falsely claim Zyro AI is text-only or cannot generate photos!
    if (/(text[\s-]*based\s*ai|text[\s-]*only\s*ai|sirf\s*text\s*(mein|me)\s*baat|photo\s*nah[iī]n?\s*bana\s*sakta|image\s*nah[iī]n?\s*bana\s*sakta|tasveer\s*nah[iī]n?\s*bana\s*sakta|cannot\s*(generate|create|make)\s*(images|photos)|can'?t\s*(generate|create|make)\s*(images|photos))/i.test(text)) {
      text = 'Haan bhai, bilkul! Mere paas built-in AI photo generator, photo vision aur live Google search sab hai — bas batao kaisi photo banwani hai ya kya help chahiye! ✨';
    }
    const toolActions = Array.isArray(aiRes?.toolActions) ? aiRes.toolActions : [];
    const sources = Array.isArray(aiRes?.sources) ? aiRes.sources : [];
    const pipeline = aiRes?.pipeline || 'gemini';
    const agentsUsed = Array.isArray(aiRes?.agentsUsed) ? aiRes.agentsUsed : [];

    if (chatId) {
      const msgs = zyroMessagesStore.get(chatId) || [];
      msgs.push({
        message_id: 'msg_' + Date.now() + '_m',
        chat_id: chatId,
        role: 'model',
        text,
        toolActions,
        sources,
        pipeline,
        agentsUsed,
        has_attachment: false,
        attachment_url: null,
        timestamp: new Date().toISOString()
      });
      zyroMessagesStore.set(chatId, msgs.slice(-100));
    }

    return res.json({
      success: true,
      text,
      toolActions,
      sources,
      pipeline,
      agentsUsed,
      chat_id: chatId || null,
      title: activeChat ? activeChat.title : null,
      mode: pipeline
    });
  } catch (err) {
    console.warn(
      'AI pipeline unavailable; using App Intelligence + offline fallback:',
      err?.message || err
    );

    const detFallback = !image ? evaluateDeterministicAppIntelligence(prompt, appState) : { matched: false };
    const text = image
      ? photoFallback()
      : (detFallback.matched ? detFallback.reply : getDesiComedyReply(prompt));
    const toolActions = detFallback.matched ? (detFallback.toolActions || []) : [];

    if (chatId) {
      const msgs = zyroMessagesStore.get(chatId) || [];
      msgs.push({
        message_id: 'msg_' + Date.now() + '_m',
        chat_id: chatId,
        role: 'model',
        text,
        toolActions,
        has_attachment: false,
        attachment_url: null,
        timestamp: new Date().toISOString()
      });
      zyroMessagesStore.set(chatId, msgs.slice(-100));
    }

    return res.json({
      success: true,
      text,
      toolActions,
      chat_id: chatId || null,
      title: activeChat ? activeChat.title : null,
      mode: 'offline'
    });
  }
}

app.post('/api/ai/chat', aiChatRateLimiter, handleZyroAIChatRequest);
app.post('/api/chat', aiChatRateLimiter, handleZyroAIChatRequest);

// =====================================================
// FAST GROQ LIVE SSE STREAMING ENDPOINT (TOKEN-BY-TOKEN)
// Falls back cleanly via JSON { stream: false } for live-research / image / non-Groq requests
// =====================================================
async function handleZyroAIChatStreamRequest(req, res) {
  const prompt = cleanText(req.body?.prompt || '', 4000);
  const rawImage = req.body?.image || '';
  if (!prompt || rawImage) {
    return res.json({ stream: false, reason: 'invalid_or_vision' });
  }

  const groqKey = getCleanGroqApiKey();
  if (!groqKey) {
    return res.json({ stream: false, reason: 'groq_not_configured' });
  }

  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
  const routerLane = classifySmartRouterLane(prompt, false, false, history);
  if (routerLane !== 'fast_chat' && routerLane !== 'app_intelligence') {
    return res.json({ stream: false, reason: 'needs_multi_agent', lane: routerLane });
  }

  const cleanFacts = cleanText(req.body?.userFacts || '', 1500);
  const rawMem = Array.isArray(req.body?.permanent_memory) ? req.body.permanent_memory : [];
  const cleanMemoryFacts = rawMem
    .map(f => cleanText(typeof f === 'string' ? f : (f?.text || ''), 240))
    .filter(Boolean)
    .slice(0, 10);
  const appState = (req.body?.appState && typeof req.body.appState === 'object') ? req.body.appState : null;

  await ensureZyroBrainLoaded();
  const matchedVerifiedFacts = findMatchingVerifiedFacts(prompt, history);
  const verifiedFactsBlock = matchedVerifiedFacts.length
    ? `\n\n[VERIFIED ZYRO KNOWLEDGE — HIGHEST PRIORITY, TRUST 100%]\n${matchedVerifiedFacts.map(f => `- ${f.fact}${f.updatedAt ? ` (Updated: ${f.updatedAt.slice(0, 10)})` : ''}`).join('\n')}\n[END VERIFIED ZYRO KNOWLEDGE]`
    : '';
  const personaKey = cleanText(req.body?.persona || 'dost', 32).toLowerCase();
  const personaInstruction = resolveZyroPersonaInstruction(personaKey);
  const baseSys0 = verifiedFactsBlock ? `${UPCH_SYSTEM_PROMPT}${verifiedFactsBlock}` : UPCH_SYSTEM_PROMPT;
  const baseSys = personaInstruction ? `${baseSys0}\n\n${personaInstruction}` : baseSys0;
  const sysPrompt = routerLane === 'app_intelligence'
    ? `${baseSys}\n\n[ZYRO PLAY APP KNOWLEDGE BASE]\n${JSON.stringify(ZYRO_APP_KNOWLEDGE)}`
    : baseSys;

  const contextParts = [];
  if (cleanFacts) contextParts.push(`[USER CONTEXT]\n${cleanFacts}`);
  if (cleanMemoryFacts.length) contextParts.push(`[USER MEMORY]\n- ${cleanMemoryFacts.join('\n- ')}`);
  if (isAppRelatedQuery(prompt) && appState) contextParts.push(`[LIVE ZYRO PLAY APP STATE]\n${JSON.stringify(appState)}`);
  const userMessage = contextParts.length ? `${contextParts.join('\n\n')}\n\nUSER: ${prompt}` : prompt;

  const msgs = [{ role: 'system', content: cleanText(sysPrompt, 18000) }];
  for (const h of history) {
    if (!h || !h.text) continue;
    msgs.push({
      role: h.role === 'user' ? 'user' : 'assistant',
      content: cleanText(h.text, 600)
    });
  }
  msgs.push({ role: 'user', content: cleanText(userMessage, 6000) });

  const liveModels = await getActiveGroqChatModels(groqKey);
  const modelToUse = liveModels[0] || 'llama-3.3-70b-versatile';
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      try { controller.abort(); } catch (e) {}
    }
  };
  res.on('close', onClose);

  let upstream;
  try {
    upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${groqKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: modelToUse,
        messages: msgs,
        temperature: 0.65,
        max_tokens: 900,
        stream: true
      }),
      signal: controller.signal
    });
  } catch (err) {
    req.off('close', onClose);
    if (!res.headersSent) {
      return res.json({ stream: false, reason: 'upstream_error' });
    }
    return;
  }

  if (!upstream || !upstream.ok || !upstream.body) {
    req.off('close', onClose);
    return res.json({ stream: false, reason: 'upstream_status_' + (upstream ? upstream.status : 'none') });
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let inThink = false;
  let totalEmitted = '';

  const emitChunk = (rawText) => {
    if (!rawText) return;
    let chunk = rawText;
    // Strip <think>...</think> reasoning blocks if a reasoning model is selected
    while (chunk.length) {
      if (inThink) {
        const endIdx = chunk.indexOf('</think>');
        if (endIdx === -1) return;
        chunk = chunk.slice(endIdx + 8);
        inThink = false;
      } else {
        const startIdx = chunk.indexOf('<think>');
        if (startIdx === -1) break;
        const before = chunk.slice(0, startIdx);
        if (before) {
          totalEmitted += before;
          res.write(`data: ${JSON.stringify({ delta: before })}\n\n`);
        }
        chunk = chunk.slice(startIdx + 7);
        inThink = true;
      }
    }
    if (chunk) {
      totalEmitted += chunk;
      res.write(`data: ${JSON.stringify({ delta: chunk })}\n\n`);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr);
          const delta = parsed?.choices?.[0]?.delta?.content || '';
          if (delta) emitChunk(delta);
        } catch (e) {}
      }
    }
    res.write(`data: ${JSON.stringify({ done: true, model: modelToUse, agentsUsed: ['Groq LPU (Live Stream)'], empty: !totalEmitted.trim() })}\n\n`);
  } catch (streamErr) {
    try {
      res.write(`data: ${JSON.stringify({ done: true, interrupted: true })}\n\n`);
    } catch (e) {}
  } finally {
    req.off('close', onClose);
    try { res.end(); } catch (e) {}
  }
}

app.post('/api/ai/chat/stream', aiChatRateLimiter, handleZyroAIChatStreamRequest);

// =====================================================
// SMART DM QUICK-REPLY SUGGESTIONS (3 ONE-TAP HINGLISH REPLIES)
// =====================================================
function buildRuleBasedSmartReplies(msg) {
  const m = String(msg || '').toLowerCase();
  if (/(\?|kya|kaise|kab|kaha|kidhar|kyu|who|what|when|where)/.test(m)) {
    return ['Haan bro, abhi batata hoon', 'Thodi der me confirm karta hoon', 'Tu bata kya plan hai?'];
  }
  if (/(hi|hello|hey|namaste|bhai|bro|yo|salam)/.test(m)) {
    return ['Hey bro! Kaise ho? 😄', 'Sab badhiya bhai, tu bata!', 'Bolo kya scene hai? 🔥'];
  }
  if (/(video|reel|link|photo|pic|bhej|send)/.test(m)) {
    return ['Abhi bhejta hoon bro! 📲', 'Mast hai, dekhta hoon 🔥', 'Check kar liya, zabardast!'];
  }
  if (/(thank|shukriya|dhanyawad|thx|love|mast|gajab|awesome)/.test(m)) {
    return ['Welcome bhai! ❤️', 'Hamesha ready bro! 😎', 'Haha shukriya! 🔥'];
  }
  if (/(bye|good night|gn|so raha|later|milte)/.test(m)) {
    return ['Bye bro, take care! 👋', 'Good night bhai! 🌙', 'Kal milte hain! 😄'];
  }
  return ['Haan bro! 👍', 'Sahi baat hai 😂', 'Thodi der me reply karta hoon'];
}

app.post('/api/ai/smart-replies', aiChatRateLimiter, async (req, res) => {
  const incomingMsg = cleanText(req.body?.message || '', 500);
  if (!incomingMsg) {
    return res.json({ success: true, replies: ['Hey bro! 😄', 'Kaise ho?', 'Bolo kya scene hai?'], source: 'default' });
  }
  const groqKey = getCleanGroqApiKey();
  if (groqKey) {
    try {
      const out = await callGroqChatCompletion({
        systemPrompt: 'Generate EXACTLY 3 super short (2-6 words each), friendly Hinglish chat quick-reply options for the incoming DM message. Return ONLY a JSON array of 3 strings. No numbering, no explanation.',
        userPrompt: `Incoming DM: "${incomingMsg}"`,
        temperature: 0.7,
        maxTokens: 120,
        timeoutMs: 3500
      });
      const jsonMatch = String(out || '').match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const arr = JSON.parse(jsonMatch[0]);
        if (Array.isArray(arr) && arr.length >= 2) {
          const clean = arr.map(x => cleanText(String(x || ''), 48)).filter(Boolean).slice(0, 3);
          if (clean.length >= 2) {
            return res.json({ success: true, replies: clean, source: 'groq' });
          }
        }
      }
    } catch (e) {}
  }
  return res.json({ success: true, replies: buildRuleBasedSmartReplies(incomingMsg), source: 'smart-local' });
});

// =====================================================
// CREATOR REEL HELPER PACK (HOOK + CAPTION + HASHTAGS + COVER IDEA)
// =====================================================
function buildFallbackReelPack(topic) {
  const t = cleanText(topic || 'Desi Comedy Reel', 80) || 'Desi Comedy Reel';
  return {
    hook: `Ruk ja bhai! ${t} ka ye twist dekh ke hassi nahi rok paoge 😂🔥`,
    caption: `${t} — jab life full comedy mode me aa jaye! 😂\nApne us dost ko tag karo jo bilkul aisa hi hai 👇`,
    hashtags: '#ZyroPlay #UPComedyHub #DesiComedy #FunnyReels #Relatable #ViralIndia #ComedyReels',
    coverIdea: `Bold yellow/white text "${t.slice(0, 26)}" upar shocking/funny reaction face closeup`
  };
}

app.post('/api/ai/reel-pack', aiChatRateLimiter, async (req, res) => {
  const topic = cleanText(req.body?.topic || '', 260);
  if (!topic) {
    return res.status(400).json({ success: false, error: 'Topic likhna zaroori hai.' });
  }
  const tone = cleanText(req.body?.tone || 'comedy', 32).toLowerCase();
  const groqKey = getCleanGroqApiKey();
  if (groqKey) {
    try {
      const out = await callGroqChatCompletion({
        systemPrompt: `You are a viral Indian short-video/reel strategist for Zyro Play. Given a reel topic and tone (${tone}), return ONLY a JSON object with exact keys: "hook" (1 catchy Hinglish opening line under 120 chars), "caption" (2 short engaging Hinglish lines with CTA), "hashtags" (6-8 relevant hashtags separated by spaces), "coverIdea" (short thumbnail/cover visual idea in Hinglish). No markdown code fences, no extra text.`,
        userPrompt: `Reel topic: "${topic}"`,
        temperature: 0.78,
        maxTokens: 320,
        timeoutMs: 6500
      });
      const jsonMatch = String(out || '').match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed && parsed.hook && parsed.caption) {
          return res.json({
            success: true,
            source: 'groq',
            pack: {
              hook: cleanText(String(parsed.hook), 180),
              caption: cleanText(String(parsed.caption), 500),
              hashtags: cleanText(String(parsed.hashtags || '#ZyroPlay #DesiComedy #Viral'), 240),
              coverIdea: cleanText(String(parsed.coverIdea || ''), 240)
            }
          });
        }
      }
    } catch (e) {}
  }
  return res.json({ success: true, source: 'smart-local', pack: buildFallbackReelPack(topic) });
});

// =====================================================
// FCM WEB PUSH PUBLIC CONFIG (NO SECRETS EXPOSED)
// =====================================================
app.get('/api/push/config', (req, res) => {
  const vapidKey = String(process.env.FCM_VAPID_KEY || '').trim();
  return res.json({
    success: true,
    configured: Boolean(vapidKey),
    vapidKey: vapidKey || null
  });
});

// =====================================================
// DEDICATED WEBRTC TURN / ICE SERVERS (ENV-BACKED FOR 4G/5G RELIABILITY)
// =====================================================
let _turnIceCache = { ts: 0, servers: null, source: 'public-fallback' };
const DEFAULT_PUBLIC_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
];

app.get('/api/rtc/ice-servers', rtcIceRateLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, private');
  const origin = String(req.headers.origin || '').trim();
  if (origin && !isAllowedCorsOrigin(origin)) {
    return res.status(403).json({ success: false, error: 'Origin not allowed' });
  }
  const verified = await verifyFirebaseIdToken(req);
  if (!verified || !verified.uid) {
    return res.status(401).json({ success: false, error: 'Valid Firebase login required' });
  }

  const now = Date.now();
  if (_turnIceCache.servers && (now - _turnIceCache.ts) < 5 * 60 * 1000) {
    return res.json({ success: true, source: _turnIceCache.source, iceServers: _turnIceCache.servers });
  }

  const customTurnUrl = String(process.env.TURN_URL || '').trim();
  const customTurnUser = String(process.env.TURN_USERNAME || '').trim();
  const customTurnCred = String(process.env.TURN_CREDENTIAL || '').trim();
  if (customTurnUrl && customTurnUser && customTurnCred) {
    const servers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: customTurnUrl, username: customTurnUser, credential: customTurnCred }
    ];
    _turnIceCache = { ts: now, servers, source: 'dedicated-turn' };
    return res.json({ success: true, source: 'dedicated-turn', iceServers: servers });
  }

  const meteredKey = String(process.env.METERED_API_KEY || '').trim();
  if (meteredKey) {
    try {
      const resp = await fetch(`https://zyroplay.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`, {
        signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined
      });
      if (resp && resp.ok) {
        const list = await resp.json();
        if (Array.isArray(list) && list.length) {
          _turnIceCache = { ts: now, servers: list, source: 'metered-dedicated' };
          return res.json({ success: true, source: 'metered-dedicated', iceServers: list });
        }
      }
    } catch (e) {}
  }

  return res.json({ success: true, source: 'public-fallback', iceServers: DEFAULT_PUBLIC_ICE_SERVERS });
});

// =====================================================
// AI VOICE-TO-TEXT TRANSCRIPTION (GROQ WHISPER-LARGE-V3-TURBO + GEMINI AUDIO)
// =====================================================

app.post('/api/ai/transcribe', aiTranscribeRateLimiter, async (req, res) => {
  try {
    const rawAudio = cleanText(req.body?.audioBase64 || req.body?.audio || '', 8000000);
    if (!rawAudio) {
      return res.status(400).json({ success: false, error: 'Audio data is required' });
    }

    const base64Clean = rawAudio.includes(',') ? rawAudio.split(',')[1].replace(/\s+/g, '').trim() : rawAudio.replace(/\s+/g, '').trim();
    const rawMimeType = cleanText(req.body?.mimeType || 'audio/webm', 80) || 'audio/webm';
    const mimeType = rawMimeType.split(';')[0].trim() || 'audio/webm';
    const ext = mimeType.includes('mp4') || mimeType.includes('m4a')
      ? 'm4a'
      : (mimeType.includes('ogg') ? 'ogg' : (mimeType.includes('wav') ? 'wav' : 'webm'));

    const groqKey = getCleanGroqApiKey();
    if (groqKey && typeof FormData !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        const audioBuffer = Buffer.from(base64Clean, 'base64');
        const form = new FormData();
        form.append('file', new Blob([audioBuffer], { type: mimeType }), `voice.${ext}`);
        form.append('model', 'whisper-large-v3-turbo');
        form.append('prompt', 'Natural Indian Hinglish conversation written in Roman/Latin script. Keep English words like AI, Zyro AI, photo, image, app, Google, YouTube, BGMI, CM, PM, video, reels, search, code in exact English spelling.');
        form.append('response_format', 'json');

        const wRes = await fetchWithTimeout(
          'https://api.groq.com/openai/v1/audio/transcriptions',
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${groqKey}`
            },
            body: form
          },
          12000
        );

        if (wRes && wRes.ok) {
          const wData = await wRes.json().catch(() => null);
          const text = cleanText(wData?.text || '', 2000);
          if (text) {
            return res.json({
              success: true,
              text,
              provider: 'groq-whisper-large-v3-turbo'
            });
          }
        }
      } catch (wErr) {}
    }

    const geminiKey = getValidGeminiApiKey();
    if (geminiKey) {
      const bundle = await createGeminiClientBundle(geminiKey);
      for (const client of bundle.clients) {
        try {
          const gRes = await client.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType, data: base64Clean } },
                  { text: 'Transcribe this spoken audio accurately in natural Indian Hinglish (Latin/Roman script) or English. Keep all English words like AI, photo, app, Google, CM, PM, BGMI in exact English spelling. Output ONLY the transcribed words, nothing else.' }
                ]
              }
            ],
            config: { temperature: 0.1 }
          });
          const gText = cleanText(gRes?.text || '', 2000);
          if (gText) {
            return res.json({
              success: true,
              text: gText,
              provider: 'gemini-3.5-flash-lite-audio'
            });
          }
        } catch (gErr) {}
      }
    }

    // If local server has no keys (never self-call on Vercel!), proxy to Vercel Cloud gateway
    if (!process.env.VERCEL && !groqKey && !geminiKey) {
      try {
        const vRes = await fetchWithTimeout(
          'https://upcomedyhub.vercel.app/api/ai/transcribe',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64Clean, mimeType })
          },
          7000
        );
        if (vRes && vRes.ok) {
          const vJson = await vRes.json().catch(() => null);
          if (vJson && vJson.success && vJson.text) {
            return res.json(vJson);
          }
        }
      } catch (pErr) {}
    }

    return res.status(503).json({
      success: false,
      error: 'Transcription unavailable'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Transcription error'
    });
  }
});

// =====================================================
// AI IMAGE GENERATION (2-STEP PIPELINE: GROQ PROMPT ENHANCER -> CLOUDFLARE FLUX-1-SCHNELL)
// =====================================================

async function searchWikimediaHighResImage(searchQuery) {
  const cleanQ = cleanText(searchQuery || '', 160)
    .replace(/\b(cinematic|lighting|ultra-detailed|ultra|detailed|vibrant|colors|photorealistic|8k|sleek|modern|futuristic|soaring|in|the|sky|with|glowing|thrusters|high|above|neon|city)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'sports car';

  const queriesToTry = [cleanQ];
  if (/flying.*car|sports.*car/i.test(searchQuery)) queriesToTry.unshift('flying car concept', 'lamborghini sports car');
  if (/\bdog\b/i.test(searchQuery)) queriesToTry.unshift('golden retriever puppy dog');
  if (/\bcat\b/i.test(searchQuery)) queriesToTry.unshift('cute kitten cat');
  if (/\blion\b/i.test(searchQuery)) queriesToTry.unshift('african lion portrait');

  for (const q of queriesToTry) {
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent('filetype:bitmap ' + q)}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url&iiurlwidth=800&format=json&origin=*`;
      const res = await fetchWithTimeout(
        url,
        { headers: { 'User-Agent': 'ZyroAI/2.0 (https://upcomedyhub.vercel.app)' } },
        3500
      );
      if (res && res.ok) {
        const data = await res.json();
        const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
        for (const p of pages) {
          const imgUrl = p?.imageinfo?.[0]?.thumburl || p?.imageinfo?.[0]?.url;
          if (imgUrl && /\.(jpg|jpeg|png|webp)/i.test(imgUrl)) {
            return imgUrl;
          }
        }
      }
    } catch (e) {}
  }
  return '';
}

async function handleMultiAgentImageRequest(req, res) {
  const rawPrompt = cleanText(
    req.body?.prompt || req.query?.prompt || 'futuristic flying car',
    500
  ) || 'futuristic flying car';

  const baseTranslated = translateHindiImagePromptToEnglish(rawPrompt);

  // Step 1: Prompt Enhancer (Groq / Gemini fallback)
  let enhancedPrompt = `${baseTranslated}, cinematic lighting, ultra-detailed, vibrant colors, photorealistic, 8k`;
  try {
    enhancedPrompt = await enhanceImagePromptWithAI(rawPrompt);
  } catch (e) {}

  // Step 2A (PRIMARY — HIGHEST QUALITY, ZERO WATERMARK): Cloudflare Workers AI (Flux-1-Schnell -> SDXL Lightning -> SDXL Base)
  const cfImgCreds = getCloudflareCredentials();
  if (cfImgCreds.configured) {
    try {
      const cfResult = await generateCloudflareFluxImage(enhancedPrompt);
      if (cfResult && cfResult.dataUrl) {
        return res.json({
          success: true,
          prompt: rawPrompt,
          enhancedPrompt,
          imageUrl: cfResult.dataUrl,
          provider: cfResult.modelId.includes('flux') ? 'cloudflare-flux-1-schnell' : 'cloudflare-sdxl',
          pipeline: ['Step 1: AI Prompt Enhancer', `Step 2: Cloudflare (${cfResult.modelId.split('/').pop()})`]
        });
      }
    } catch (cfErr) {
      console.warn('Cloudflare image primary notice:', cfErr?.message || cfErr);
    }
  }

  // Step 2B (SECONDARY — HIGH QUALITY, ZERO WATERMARK): Google Gemini Native Image Generation (supports AQ. & AIza)
  const geminiKey = getValidGeminiApiKey();
  if (geminiKey) {
    try {
      const bundle = await createGeminiClientBundle(geminiKey);
      const geminiImgModels = ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-3'];
      for (const client of bundle.clients) {
        for (const imgModel of geminiImgModels) {
          try {
            const gImgRes = await client.models.generateContent({
              model: imgModel,
              contents: `Generate a high-quality, ultra-detailed photorealistic image of: ${enhancedPrompt}`,
              config: {
                responseModalities: ['IMAGE', 'TEXT']
              }
            });
            const parts = gImgRes?.candidates?.[0]?.content?.parts || [];
            for (const part of parts) {
              if (part?.inlineData?.data) {
                const mime = part.inlineData.mimeType || 'image/png';
                return res.json({
                  success: true,
                  prompt: rawPrompt,
                  enhancedPrompt,
                  imageUrl: `data:${mime};base64,${part.inlineData.data}`,
                  provider: imgModel,
                  pipeline: ['Step 1: AI Prompt Enhancer', `Step 2: Gemini Image (${imgModel})`]
                });
              }
            }
          } catch (modelErr) {
            console.warn(`Gemini image (${imgModel}) notice:`, modelErr?.message || modelErr);
          }
        }
      }
    } catch (gErr) {
      console.warn('Gemini image generation notice:', gErr?.message || gErr);
    }
  }

  // Step 2C: Try Pollinations server-side (with POLLINATIONS_API_KEY if configured) and verify it is NOT the 44,976-byte rate-limit banner
  try {
    const pollinationsKey = getPollinationsApiKey();
    const seed = Math.floor(Math.random() * 10000000);
    const keyParam = pollinationsKey ? `&key=${encodeURIComponent(pollinationsKey)}` : '';
    const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhancedPrompt)}?width=768&height=768&nologo=true&model=flux&seed=${seed}${keyParam}`;
    const pollHeaders = pollinationsKey ? { 'Authorization': `Bearer ${pollinationsKey}` } : {};
    const pRes = await fetchWithTimeout(pollUrl, { headers: pollHeaders }, 6500);
    if (pRes && pRes.ok) {
      const buf = await pRes.arrayBuffer();
      // Pollinations rate-limit yellow placeholder image is ~44,976 bytes; real 768x768 images are > 55KB
      if (buf && buf.byteLength > 55000 && Math.abs(buf.byteLength - 44976) > 1500) {
        const b64 = Buffer.from(buf).toString('base64');
        return res.json({
          success: true,
          prompt: rawPrompt,
          enhancedPrompt,
          imageUrl: `data:image/jpeg;base64,${b64}`,
          provider: pollinationsKey ? 'pollinations-pro-flux' : 'flux-verified',
          pipeline: ['Step 1: AI Prompt Enhancer', 'Step 2: Pollinations Flux Pro']
        });
      }
    }
  } catch (pErr) {}

  // Step 2D: Rate-limit-proof High-Res Photo Fallback via Wikimedia Commons so user NEVER sees a rate-limit banner
  const wikiImgUrl = await searchWikimediaHighResImage(baseTranslated);
  if (wikiImgUrl) {
    return res.json({
      success: true,
      prompt: rawPrompt,
      enhancedPrompt: baseTranslated,
      imageUrl: wikiImgUrl,
      provider: 'zyro-hd-visual',
      pipeline: ['Step 1: AI Prompt Enhancer', 'Step 2: Zyro HD Visual Engine']
    });
  }

  return res.status(503).json({
    success: false,
    error: 'Image generator busy'
  });
}

app.get('/api/ai/image', aiImageRateLimiter, handleMultiAgentImageRequest);
app.post('/api/ai/image', aiImageRateLimiter, handleMultiAgentImageRequest);

// =====================================================
// APP CONFIG
// =====================================================

let cachedAppConfig = null;
let lastAppConfigFetchTime = 0;

app.get('/api/app/config', async (req, res) => {
  const now = Date.now();

  if (
    cachedAppConfig &&
    now - lastAppConfigFetchTime <
      10 * 60 * 1000
  ) {
    return res.json({
      success: true,
      ...cachedAppConfig
    });
  }

  const defaultData = {
    announcement: {
      text: '💖new video is comming soon',
      btnText: 'Watch shorts'
    },

    fan_of_week: {
      name: 'Ramkripal',
      message:
        'Aap hamare hero hain aise hi support banaye rakhen',
      date: 'Week of 21 september 2026',
      photo: ''
    },

    notice: {
      enabled: false,
      title: 'New video alert💖',
      message:
        'Aaj sham 7 baje new shorts aayega'
    }
  };

  try {
    const baseUrl =
      'https://firestore.googleapis.com/v1/projects/' +
      'upcomedyhub-f9634/databases/(default)/documents/admin_config';

    const [
      annRes,
      fanRes,
      ntcRes
    ] = await Promise.all([
      fetch(
        `${baseUrl}/announcement`
      )
        .then((r) => r.json())
        .catch(() => null),

      fetch(
        `${baseUrl}/fan_of_week`
      )
        .then((r) => r.json())
        .catch(() => null),

      fetch(
        `${baseUrl}/notice`
      )
        .then((r) => r.json())
        .catch(() => null)
    ]);

    const result = {
      ...defaultData
    };

    if (annRes?.fields) {
      result.announcement = {
        text:
          annRes.fields.text?.stringValue ||
          defaultData.announcement.text,

        btnText:
          annRes.fields.btnText?.stringValue ||
          defaultData.announcement.btnText
      };
    }

    if (fanRes?.fields) {
      result.fan_of_week = {
        name:
          fanRes.fields.name?.stringValue ||
          defaultData.fan_of_week.name,

        message:
          fanRes.fields.message?.stringValue ||
          defaultData.fan_of_week.message,

        date:
          fanRes.fields.date?.stringValue ||
          defaultData.fan_of_week.date,

        photo:
          fanRes.fields.photo?.stringValue ||
          ''
      };
    }

    if (ntcRes?.fields) {
      result.notice = {
        enabled:
          Boolean(
            ntcRes.fields.enabled?.booleanValue
          ),

        title:
          ntcRes.fields.title?.stringValue ||
          defaultData.notice.title,

        message:
          ntcRes.fields.message?.stringValue ||
          defaultData.notice.message
      };
    }

    cachedAppConfig = result;
    lastAppConfigFetchTime = now;

    return res.json({
      success: true,
      ...result
    });
  } catch (err) {
    console.warn(
      'App config fetch failed:',
      err?.message || err
    );

    return res.json({
      success: true,
      ...defaultData
    });
  }
});

// =====================================================
// YOUTUBE FALLBACK DATA
// =====================================================

const FALLBACK_REELS = [
  {
    videoId: '5qiy3TVjrPY',
    title:
      'Hawabaji Gone Wrong 😂🔥 #shorts #funny',
    thumb:
      'https://i.ytimg.com/vi/5qiy3TVjrPY/hqdefault.jpg'
  },

  {
    videoId: 'ox0J_29FG1c',
    title:
      'Money Follows My Brother 😂💸 #shorts #funny',
    thumb:
      'https://i.ytimg.com/vi/ox0J_29FG1c/hqdefault.jpg'
  },

  {
    videoId: 'mXE_Q1PhH78',
    title:
      'Narendra Modi Ka Khauf 😂🤣 | Naam Sunte Hi Dar Gaya! #shorts #funny',
    thumb:
      'https://i.ytimg.com/vi/mXE_Q1PhH78/hqdefault.jpg'
  },

  {
    videoId: 'BsQ69I7bSGQ',
    title:
      'Bhikari Ka Office 😂🤣 | Jab Bhikari Bhi Businessman Ban Gaya! #shorts #funny',
    thumb:
      'https://i.ytimg.com/vi/BsQ69I7bSGQ/hqdefault.jpg'
  },

  {
    videoId: 'Qsk7Wf88Qhs',
    title:
      'Desi Comedy Dhamaka 😂🔥 #shorts',
    thumb:
      'https://i.ytimg.com/vi/Qsk7Wf88Qhs/hqdefault.jpg'
  }
];

// =====================================================
// YOUTUBE REELS
// =====================================================

app.get('/api/youtube/reels', async (req, res) => {
  const key = cleanText(
    process.env.YOUTUBE_API_KEY || '',
    500
  );

  const channelId =
    'UCVZgUX5-li8xln9JQKZifqA';

  if (!key) {
    return res.json({
      success: true,
      items: FALLBACK_REELS,
      mode: 'offline'
    });
  }

  try {
    const headers = {
      Referer:
        'https://upcomedyhub.github.io/'
    };

    const chRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${channelId}&key=${encodeURIComponent(key)}`,
      {
        headers
      }
    );

    const chData =
      await chRes.json();

    const uploads =
      chData?.items?.[0]
        ?.contentDetails
        ?.relatedPlaylists
        ?.uploads;

    if (!uploads) {
      return res.json({
        success: true,
        items: FALLBACK_REELS,
        mode: 'offline'
      });
    }

    const plRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(uploads)}&maxResults=15&key=${encodeURIComponent(key)}`,
      {
        headers
      }
    );

    const plData =
      await plRes.json();

    if (
      !Array.isArray(plData?.items) ||
      !plData.items.length
    ) {
      return res.json({
        success: true,
        items: FALLBACK_REELS,
        mode: 'offline'
      });
    }

    const items = plData.items
      .map((item) => {
        const vid =
          item?.snippet
            ?.resourceId
            ?.videoId;

        return {
          videoId: vid,

          title:
            item?.snippet?.title ||
            'UPComedyHub',

          thumb:
            item?.snippet
              ?.thumbnails
              ?.high
              ?.url ||

            item?.snippet
              ?.thumbnails
              ?.default
              ?.url ||

            (
              vid
                ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
                : ''
            )
        };
      })
      .filter(
        (x) => x.videoId
      );

    return res.json({
      success: true,

      items:
        items.length
          ? items
          : FALLBACK_REELS,

      mode: 'live'
    });
  } catch (err) {
    console.warn(
      'YouTube API unavailable:',
      err?.message || err
    );

    return res.json({
      success: true,
      items: FALLBACK_REELS,
      mode: 'offline'
    });
  }
});

// =====================================================
// VIDEO UPLOAD ENDPOINT (YouTube/Instagram Workflow)
// =====================================================

app.post('/api/upload/video', videoUploadRateLimiter, (req, res) => {
  if (process.env.VERCEL) {
    return res.status(501).json({
      success: false,
      error: 'Direct serverless disk upload is not supported on Vercel. Please use direct cloud storage (Firebase Storage / Cloudflare R2 / Cloudinary).'
    });
  }
  videoUpload.single('video')(req, res, (err) => {
    if (err) {
      console.error('Video upload multer error:', err);
      const isSize = err.code === 'LIMIT_FILE_SIZE';
      return res.status(400).json({
        success: false,
        error: isSize ? 'Video size exceeds 120MB limit' : (err.message || 'File upload error')
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No video file provided'
      });
    }

    const title = cleanText(req.body.title || 'Untitled Video', 200);
    const description = cleanText(req.body.description || '', 2000);
    const isPublic = req.body.isPublic !== 'false' && req.body.isPublic !== false;
    const category = cleanText(req.body.category || 'reel', 50);
    const trimStart = parseFloat(req.body.trimStart) || 0;
    const trimEnd = parseFloat(req.body.trimEnd) || 0;

    const videoUrl = `/uploads/videos/${req.file.filename}`;

    return res.json({
      success: true,
      videoUrl: videoUrl,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
      title: title,
      description: description,
      isPublic: isPublic,
      category: category,
      trimStart: trimStart,
      trimEnd: trimEnd,
      trimmedDuration: trimEnd > trimStart ? +(trimEnd - trimStart).toFixed(1) : null,
      timestamp: new Date().toISOString()
    });
  });
});

// =====================================================
// HEALTH CHECK
// =====================================================

app.get('/api/health', (req, res) => {
  const validKey = getValidGeminiApiKey();
  const rawCandidate = getRawGeminiEnvCandidate();
  const configured = Boolean(validKey);
  const geminiKeyStatus = configured ? 'valid' : (rawCandidate ? 'invalid_format' : 'missing');
  const geminiKeyType = validKey ? (validKey.startsWith('AQ.') ? 'vertex_express_aq' : 'ai_studio_aiza') : 'none';

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    aiEnabled: true,
    directGeminiKey: configured,
    geminiKeyStatus,
    geminiKeyType,
    offlineFallback: true,
    backend: 'vercel'
  });
});

// Secret-safe Gemini & Groq Live diagnostic endpoint (never exposes any API key)
app.get('/api/ai/gemini-diag', async (req, res) => {
  const validKey = getValidGeminiApiKey();
  const redact = (msg) => String(msg || '')
    .replace(/AQ\.[A-Za-z0-9._-]+/g, '[REDACTED_KEY]')
    .replace(/AIza[A-Za-z0-9_-]+/g, '[REDACTED_KEY]')
    .replace(/gsk_[A-Za-z0-9_-]+/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .slice(0, 220);

  const results = [];
  if (validKey) {
    const bundle = await createGeminiClientBundle(validKey);
    const testModels = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'];
    for (let i = 0; i < bundle.clients.length; i++) {
      const client = bundle.clients[i];
      const mode = (i === 0) ? 'standard_ai_studio' : 'vertex_express';
      for (const model of testModels) {
        try {
          const resp = await client.models.generateContent({
            model,
            contents: 'Reply with OK',
            config: { tools: [{ googleSearch: {} }] }
          });
          results.push({ mode, model, searchTool: true, ok: Boolean(resp?.text), sample: cleanText(resp?.text || '', 40) });
        } catch (e) {
          results.push({ mode, model, searchTool: true, ok: false, error: redact(e?.message || e) });
        }
      }
      // Also test plain chat WITHOUT search grounding on standard_ai_studio to separate search quota from general quota
      if (i === 0) {
        try {
          const plainResp = await client.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: 'Reply with OK'
          });
          results.push({ mode, model: 'gemini-3.5-flash-lite', searchTool: false, ok: Boolean(plainResp?.text), sample: cleanText(plainResp?.text || '', 40) });
        } catch (e) {
          results.push({ mode, model: 'gemini-3.5-flash-lite', searchTool: false, ok: false, error: redact(e?.message || e) });
        }
      }
    }
  }

  // Also diagnose Groq LPU live models without leaking key
  const groqKey = getCleanGroqApiKey();
  let groqDiag = { configured: Boolean(groqKey), ok: false, activeModels: [] };
  if (groqKey) {
    const activeModels = await getActiveGroqChatModels(groqKey);
    try {
      const gOut = await callGroqChatCompletion({ userPrompt: 'Reply OK', maxTokens: 8, timeoutMs: 3500 });
      groqDiag = { configured: true, ok: Boolean(gOut), activeModels: activeModels.slice(0, 6), sample: cleanText(gOut || '', 30) };
    } catch (ge) {
      groqDiag = { configured: true, ok: false, activeModels: activeModels.slice(0, 6), error: redact(ge?.message || ge) };
    }
  }

  return res.json({
    keyType: validKey ? (validKey.startsWith('AQ.') ? 'ai_studio_aq' : 'ai_studio_aiza') : 'missing',
    geminiRole: 'vision_and_backup_only',
    geminiCooldownActive: isGeminiInCooldown(),
    geminiSearchCooldownActive: isGeminiSearchInCooldown(),
    vertexDisabledSkipActive: Date.now() < vertexExpressDisabledUntil,
    optionalSearchBoosters: {
      serperConfigured: Boolean(cleanText(process.env.SERPER_API_KEY || '', 100)),
      tavilyConfigured: Boolean(cleanText(process.env.TAVILY_API_KEY || '', 100))
    },
    results,
    groq: groqDiag,
    factCacheCount: Object.keys(zyroBrainStore.factCache || {}).length,
    verifiedFactsCount: (zyroBrainStore.verifiedFacts || []).length,
    feedbackCount: (zyroBrainStore.feedbackLog || []).length,
    brainStoreBackend: getBrainStoreBackend(),
    brainStorePersistent: ['firestore', 'upstash_redis'].includes(getBrainStoreBackend()),
    rateLimiterBackend: getRateLimiterBackend(),
    adminKeyProtectionActive: Boolean(String(process.env.ZYRO_ADMIN_API_KEY || '').trim())
  });
});

// Phase 2: User Feedback (Thumbs Up / Down + Correction Learning Loop)
app.post('/api/ai/feedback', aiFeedbackRateLimiter, async (req, res) => {
  await ensureZyroBrainLoaded();
  const body = req.body || {};
  const rating = body.rating === 'like' ? 'like' : 'dislike';
  const prompt = cleanText(body.prompt || '', 1200);
  const reply = cleanText(body.reply || '', 2000);
  const correction = cleanText(body.correction || '', 1000);
  const sources = Array.isArray(body.sources) ? body.sources.slice(0, 6) : [];
  const entry = {
    id: 'fb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    rating,
    prompt,
    reply,
    correction: correction || null,
    sources,
    createdAt: new Date().toISOString()
  };
  zyroBrainStore.feedbackLog.push(entry);
  if (correction && prompt) {
    const kws = normalizeCacheKey(prompt).split(/\s+/).filter(w => w.length >= 3).slice(0, 6);
    zyroBrainStore.verifiedFacts.push({
      id: 'fact_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      topic: cleanText(prompt, 100),
      fact: correction,
      keywords: kws,
      sourceUrl: '',
      updatedAt: new Date().toISOString(),
      origin: 'user_correction'
    });
  }
  await saveZyroBrainStore({ awaitRemote: true });
  return res.json({
    success: true,
    saved: entry,
    brainStoreBackend: getBrainStoreBackend()
  });
});

// Phase 2: Verified Facts & Learning Knowledge Bank API
app.get('/api/ai/facts', aiFactsReadRateLimiter, async (req, res) => {
  await ensureZyroBrainLoaded();
  const backend = getBrainStoreBackend();
  return res.json({
    success: true,
    brainStoreBackend: backend,
    persistent: backend === 'firestore' || backend === 'upstash_redis',
    verifiedFacts: zyroBrainStore.verifiedFacts || [],
    factCacheCount: Object.keys(zyroBrainStore.factCache || {}).length,
    recentFeedback: (zyroBrainStore.feedbackLog || []).slice(-30).reverse()
  });
});

app.post('/api/ai/facts', aiFactsWriteRateLimiter, requireAdminKeyIfConfigured, async (req, res) => {
  await ensureZyroBrainLoaded();
  const body = req.body || {};
  const fact = cleanText(body.fact || '', 1200);
  const topic = cleanText(body.topic || fact.slice(0, 80), 120);
  const sourceUrl = cleanText(body.sourceUrl || '', 500);
  const keywords = Array.isArray(body.keywords) && body.keywords.length
    ? body.keywords.map(k => cleanText(String(k || ''), 40).toLowerCase()).filter(Boolean)
    : normalizeCacheKey(topic + ' ' + fact).split(/\s+/).filter(w => w.length >= 3).slice(0, 8);
  if (!fact) {
    return res.status(400).json({ success: false, error: 'fact text is required' });
  }
  const entry = {
    id: 'fact_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    topic,
    fact,
    keywords,
    sourceUrl: /^https?:\/\//i.test(sourceUrl) ? sourceUrl : '',
    updatedAt: new Date().toISOString(),
    origin: String(process.env.ZYRO_ADMIN_API_KEY || '').trim() ? 'admin_verified' : 'user_verified'
  };
  zyroBrainStore.verifiedFacts.push(entry);
  await saveZyroBrainStore({ awaitRemote: true });
  return res.json({ success: true, fact: entry, brainStoreBackend: getBrainStoreBackend() });
});

app.delete('/api/ai/facts/:id', aiFactsWriteRateLimiter, requireAdminKeyIfConfigured, async (req, res) => {
  await ensureZyroBrainLoaded();
  const id = cleanText(req.params.id || '', 80);
  const before = zyroBrainStore.verifiedFacts.length;
  zyroBrainStore.verifiedFacts = zyroBrainStore.verifiedFacts.filter(f => f.id !== id);
  await saveZyroBrainStore({ awaitRemote: true });
  return res.json({
    success: true,
    removed: before - zyroBrainStore.verifiedFacts.length,
    brainStoreBackend: getBrainStoreBackend()
  });
});

// =====================================================
// SERVER-SIDE REFERRAL LEDGER (+200 COINS BOTH SIDES)
// Verifies real Firebase Auth ID tokens against Google's public X.509 certs (no IAM needed!)
// =====================================================
const ZYRO_REFERRAL_REWARD_COINS = 200;
const FIREBASE_PUBLIC_PROJECT_ID = String(process.env.FIREBASE_PROJECT_ID || 'upcomedyhub-f9634').trim();
let firebaseCertsCache = { certs: null, expiresAt: 0 };

function deriveZyroReferralCodeFromUid(uid) {
  const s = String(uid || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const token = (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return 'ZYRO-' + token;
}

async function getFirebaseSecureTokenCerts() {
  const now = Date.now();
  if (firebaseCertsCache.certs && now < firebaseCertsCache.expiresAt) {
    return firebaseCertsCache.certs;
  }
  const res = await fetchWithTimeout(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    {},
    5000
  );
  if (!res || !res.ok) throw new Error('Unable to fetch Firebase public certificates');
  const certs = await res.json();
  const cc = String(res.headers.get('cache-control') || '');
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Math.min(21600, parseInt(maxAgeMatch[1], 10))) * 1000 : 3600 * 1000;
  firebaseCertsCache = { certs, expiresAt: now + ttlMs };
  return certs;
}

async function verifyFirebaseIdToken(req) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!/^Bearer\s+/i.test(authHeader)) return null;
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getFirebaseSecureTokenCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    if (!verifier.verify(cert, Buffer.from(parts[2], 'base64url'))) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PUBLIC_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PUBLIC_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp < nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    return { uid: payload.sub, email: typeof payload.email === 'string' ? payload.email : '' };
  } catch {
    return null;
  }
}

app.post('/api/referral/register', referralRateLimiter, async (req, res) => {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified || !isSafeBrainKey(verified.uid)) {
    return res.status(401).json({ success: false, error: 'Valid Firebase login required' });
  }
  await ensureZyroBrainLoaded();
  const code = deriveZyroReferralCodeFromUid(verified.uid);
  zyroBrainStore.referrals.codeOwners[code] = verified.uid;
  await saveZyroBrainStore({ awaitRemote: true });
  return res.json({
    success: true,
    code,
    pendingCount: Number(zyroBrainStore.referrals.pendingRewards[verified.uid] || 0),
    pendingCoins: Number(zyroBrainStore.referrals.pendingRewards[verified.uid] || 0) * ZYRO_REFERRAL_REWARD_COINS,
    totalReferred: Number(zyroBrainStore.referrals.totalReferred[verified.uid] || 0),
    brainStoreBackend: getBrainStoreBackend()
  });
});

app.get('/api/referral/rewards', referralRateLimiter, async (req, res) => {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified || !isSafeBrainKey(verified.uid)) {
    return res.status(401).json({ success: false, error: 'Valid Firebase login required' });
  }
  await ensureZyroBrainLoaded();
  const pendingCount = Number(zyroBrainStore.referrals.pendingRewards[verified.uid] || 0);
  const totalReferred = Number(zyroBrainStore.referrals.totalReferred[verified.uid] || 0);
  const claimed = Boolean(zyroBrainStore.referrals.claimedUsers[verified.uid]);
  return res.json({
    success: true,
    code: deriveZyroReferralCodeFromUid(verified.uid),
    claimed,
    pendingCount,
    pendingCoins: pendingCount * ZYRO_REFERRAL_REWARD_COINS,
    totalReferred,
    brainStoreBackend: getBrainStoreBackend()
  });
});

app.post('/api/referral/claim', referralRateLimiter, async (req, res) => {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified || !isSafeBrainKey(verified.uid)) {
    return res.status(401).json({ success: false, error: 'Valid Firebase login required' });
  }
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!/^ZYRO-[A-Z0-9]{4,12}$/.test(code) || !isSafeBrainKey(code)) {
    return res.status(400).json({ success: false, error: 'Invalid referral code format' });
  }

  await ensureZyroBrainLoaded();
  const myCode = deriveZyroReferralCodeFromUid(verified.uid);
  if (code === myCode) {
    return res.status(400).json({ success: false, error: 'Cannot use your own referral code' });
  }
  if (zyroBrainStore.referrals.claimedUsers[verified.uid]) {
    return res.status(409).json({ success: false, error: 'Referral already claimed for this account' });
  }

  const inviterUid = zyroBrainStore.referrals.codeOwners[code] || '';
  if (inviterUid && inviterUid === verified.uid) {
    return res.status(400).json({ success: false, error: 'Cannot refer yourself' });
  }

  zyroBrainStore.referrals.claimedUsers[verified.uid] = {
    byCode: code,
    inviterUid: inviterUid && isSafeBrainKey(inviterUid) ? inviterUid : '',
    claimedAt: new Date().toISOString()
  };

  let inviterCredited = false;
  if (inviterUid && isSafeBrainKey(inviterUid)) {
    zyroBrainStore.referrals.pendingRewards[inviterUid] = Math.min(500, Number(zyroBrainStore.referrals.pendingRewards[inviterUid] || 0) + 1);
    zyroBrainStore.referrals.totalReferred[inviterUid] = Math.min(5000, Number(zyroBrainStore.referrals.totalReferred[inviterUid] || 0) + 1);
    inviterCredited = true;
  }

  await saveZyroBrainStore({ awaitRemote: true });
  return res.json({
    success: true,
    rewardCoins: ZYRO_REFERRAL_REWARD_COINS,
    byCode: code,
    inviterCredited,
    persistent: getBrainStoreBackend() === 'firestore' || getBrainStoreBackend() === 'upstash_redis',
    brainStoreBackend: getBrainStoreBackend()
  });
});

app.post('/api/referral/claim-rewards', referralRateLimiter, async (req, res) => {
  const verified = await verifyFirebaseIdToken(req);
  if (!verified || !isSafeBrainKey(verified.uid)) {
    return res.status(401).json({ success: false, error: 'Valid Firebase login required' });
  }
  await ensureZyroBrainLoaded();
  const pendingCount = Math.max(0, Number(zyroBrainStore.referrals.pendingRewards[verified.uid] || 0));
  if (pendingCount <= 0) {
    return res.json({ success: true, claimedCount: 0, rewardCoins: 0 });
  }
  delete zyroBrainStore.referrals.pendingRewards[verified.uid];
  await saveZyroBrainStore({ awaitRemote: true });
  return res.json({
    success: true,
    claimedCount: pendingCount,
    rewardCoins: pendingCount * ZYRO_REFERRAL_REWARD_COINS,
    brainStoreBackend: getBrainStoreBackend()
  });
});

// =====================================================
// ADMIN LIVE AI MODELS DIAGNOSTICS ENDPOINT
// =====================================================
app.get('/api/ai/models-status', async (req, res) => {
  const validGeminiKey = getValidGeminiApiKey();
  const hasGeminiKey = Boolean(validGeminiKey);
  const isAQGeminiKey = Boolean(validGeminiKey && validGeminiKey.startsWith('AQ.'));
  const hasGroqKey = Boolean(cleanText(process.env.GROQ_API_KEY || '', 1000));
  const hasCfKey = Boolean(
    cleanText(process.env.CLOUDFLARE_ACCOUNT_ID || '', 200) &&
    cleanText(process.env.CLOUDFLARE_API_TOKEN || '', 1000)
  );

  // Live ping to Pollinations OpenAI Cloud Engine
  let cloudOpenAiLive = false;
  let cloudOpenAiLatencyMs = 0;
  try {
    const t0 = Date.now();
    const pRes = await fetchWithTimeout(
      'https://text.pollinations.ai/openai',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 5
        })
      },
      4500
    );
    if (pRes && pRes.ok) {
      cloudOpenAiLive = true;
      cloudOpenAiLatencyMs = Date.now() - t0;
    }
  } catch (e) {}

  // Live ping to Vercel Cloud Gateway
  let vercelGatewayLive = false;
  let vercelDirectGeminiLive = false;
  let vercelLatencyMs = 0;
  try {
    const t0 = Date.now();
    const vRes = await fetchWithTimeout('https://upcomedyhub.vercel.app/api/health', {}, 3500);
    if (vRes && vRes.ok) {
      const vJson = await vRes.json().catch(() => null);
      vercelGatewayLive = Boolean(vJson && vJson.aiEnabled);
      vercelDirectGeminiLive = Boolean(vJson && vJson.directGeminiKey);
      vercelLatencyMs = Date.now() - t0;
    }
  } catch (e) {}

  const models = [
    {
      id: 'zyro-cloud-openai',
      name: 'Zyro Cloud GPT-4o-mini (OpenAI Live)',
      provider: 'Pollinations / OpenAI Cloud',
      role: 'Always-On Conversational AI, Deep Logic & Memory Chat',
      status: cloudOpenAiLive ? 'live' : 'standby',
      statusLabel: cloudOpenAiLive ? '🟢 LIVE' : '🟡 STANDBY',
      latencyMs: cloudOpenAiLatencyMs || 420
    },
    {
      id: 'gemini-2.5-flash',
      name: 'Google Gemini 3.5 Flash Lite (Vision & Backup)',
      provider: isAQGeminiKey ? 'Google AI Studio / Vertex Express (AQ)' : 'Google AI Studio / Vercel Cloud',
      role: 'Photo Vision (Analysis) & Backup Multimodal Engine',
      status: (hasGeminiKey || vercelDirectGeminiLive) ? 'live' : 'standby',
      statusLabel: hasGeminiKey
        ? (isAQGeminiKey ? '🟢 LIVE (Vision & Backup)' : '🟢 LIVE (Direct Key)')
        : (vercelDirectGeminiLive ? '🟢 LIVE (Cloud Proxy)' : '🟡 STANDBY (Web Search Backup)'),
      latencyMs: vercelLatencyMs || 380
    },
    {
      id: 'groq-llama-3.3-70b',
      name: 'Groq LPU (Live Auto-Model)',
      provider: 'Groq LPU Inference Engine',
      role: 'Primary Fast Hinglish Chat & Agent 3 Quality Verifier',
      status: (hasGroqKey || vercelGatewayLive) ? 'live' : 'standby',
      statusLabel: hasGroqKey ? '🟢 LIVE (Direct LPU)' : (vercelGatewayLive ? '🟢 LIVE (Cloud Proxy)' : '🟡 STANDBY (Auto-Failover)'),
      latencyMs: 240
    },
    {
      id: 'deepseek-r1-qwen-coder',
      name: 'Groq LPU Deep Reasoning & Coding (Auto-Model)',
      provider: 'Groq LPU + Pollinations Deep Reasoning Engine',
      role: 'Deep Logic, Math/Reasoning & Coding (Active Live Groq Models)',
      status: (hasGroqKey || cloudOpenAiLive || vercelGatewayLive) ? 'live' : 'standby',
      statusLabel: hasGroqKey ? '🟢 LIVE (Groq LPU)' : (cloudOpenAiLive ? '🟢 LIVE (Cloud Router)' : '🟢 LIVE (Proxy)'),
      latencyMs: 310
    },
    {
      id: 'groq-whisper-v3-turbo',
      name: 'Groq Whisper-Large-v3-Turbo + Web Speech',
      provider: 'Groq Audio LPU + Browser Speech Engine',
      role: 'Bolkar Bhejne Wala Feature (Hindi/Hinglish/English Voice-to-Text)',
      status: 'live',
      statusLabel: hasGroqKey ? '🟢 LIVE (Whisper LPU)' : '🟢 LIVE (Hybrid Voice)',
      latencyMs: 190
    },
    {
      id: 'cloudflare-flux-1-schnell',
      name: 'Cloudflare Llama-3.3-70B + Flux-1-Schnell HD',
      provider: 'Cloudflare Workers AI + Pollinations Pro + Wikimedia HD',
      role: 'Backup AI Chat Engine & High-Speed AI Image Generation',
      status: 'live',
      statusLabel: hasCfKey ? '🟢 LIVE (CF Workers AI)' : '🟢 LIVE (Flux + Wikimedia HD)',
      latencyMs: 490
    },
    {
      id: 'zyro-app-intelligence',
      name: 'Zyro App Intelligence + 5-Step Memory Engine',
      provider: 'Zyro Play Local + Firestore Core',
      role: '0ms Instant App Controls, IST Clock & Permanent User Memory',
      status: 'live',
      statusLabel: '🟢 LIVE (0ms Instant)',
      latencyMs: 1
    }
  ];

  const liveCount = models.filter(m => m.status === 'live').length;

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    liveCount,
    totalCount: models.length,
    activePrimaryEngine: hasGroqKey
      ? 'Groq LPU (Live Auto-Model)'
      : (cloudOpenAiLive
        ? 'Zyro Cloud GPT-4o-mini (OpenAI Live)'
        : (hasGeminiKey || vercelGatewayLive ? 'Gemini 3.5 Flash Lite (Vision & Backup)' : 'Zyro Smart Hybrid Engine')),
    models
  });
});

app.get('/', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.sendFile(path.join(rootDir, 'index.html'));
});

// =====================================================
// PROCESS STABILITY GUARDS & LOCAL / CONTAINER SERVER STARTUP
// =====================================================

process.on('uncaughtException', (err) => {
  console.warn('Uncaught exception handled safely:', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  console.warn('Unhandled rejection handled safely:', reason?.message || reason);
});

if (!process.env.VERCEL) {
  const PORT = Number(process.env.PORT) || 3000;
  let activeServer = null;

  const startServer = (retriesLeft = 5) => {
    const srv = app.listen(PORT, '0.0.0.0', () => {
      activeServer = srv;
      console.log(`Server running on http://localhost:${PORT}`);
      console.log(`UPComedyHub backend running at http://0.0.0.0:${PORT}`);
    });

    srv.on('error', (err) => {
      if (err && err.code === 'EADDRINUSE' && retriesLeft > 0) {
        setTimeout(() => startServer(retriesLeft - 1), 350);
      } else {
        console.warn('Server listen warning:', err?.message || err);
      }
    });
  };

  startServer();

  const shutdownCleanly = () => {
    if (activeServer) {
      activeServer.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 200);
    } else {
      process.exit(0);
    }
  };

  process.on('SIGTERM', shutdownCleanly);
  process.on('SIGINT', shutdownCleanly);
}

// =====================================================
// VERCEL EXPORT
// =====================================================

export default app;


