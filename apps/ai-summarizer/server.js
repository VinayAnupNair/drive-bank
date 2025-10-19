import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import OpenAI from 'openai';

const app = express();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// --- Middleware setup ---
app.use(express.json({ limit: '1mb' }));
app.use(helmet());
app.use(morgan('dev'));
app.use(cors({
  origin: (origin, cb) => {
    const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim());
    if (!origin || allowed.includes(origin)) return cb(null, true);
    cb(new Error('Not allowed by CORS'));
  }
}));
app.use(rateLimit({ windowMs: 60_000, max: 60 }));

// --- Request body validation ---
const ExplainBody = z.object({
  car: z.string().min(1),
  facts: z.object({
    price: z.number(),
    mpg: z.number(),
    seats: z.number(),
    drivetrain: z.string(),
    hybrid: z.boolean(),
    user: z.object({
      max_price: z.number().optional(),
      min_seats: z.number().optional(),
      pref_drive: z.string().optional(),
      wants_hybrid: z.boolean().optional()
    }).optional(),
    reasons: z.array(z.string()).optional()
  })
});

// --- Health route ---
app.get('/health', (_, res) => res.json({ ok: true }));

// --- Main AI route ---
app.post('/explain', async (req, res) => {
  try {
    const { car, facts } = ExplainBody.parse(req.body);

    // Build prompt for OpenAI
    const messages = [
      {
        role: 'system',
        content: `You write brief, factual explanations for car recommendations.
Only use provided facts and reasons. Keep it to 2–3 sentences.`
      },
      {
        role: 'user',
        content: `Car: ${car}\nFacts: ${JSON.stringify(facts)}`
      }
    ];

    // Generate explanation from OpenAI
    const out = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      max_tokens: 120,
      messages
    });

    const explanation = out.choices[0]?.message?.content?.trim() || '';
    res.json({ explanation });
  } catch (err) {
    console.error(err);
    // fallback if error or OpenAI fails
    res.json({
      explanation: 'Recommended because it fits your budget and preferences (price, MPG, drivetrain, hybrid).',
      note: err?.message
    });
  }
});

// --- Start server ---
const port = process.env.PORT || 8080;
app.listen(port, () => console.log(`✅ AI summarizer running on port ${port}`));
