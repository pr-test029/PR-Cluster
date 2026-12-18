import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = 3000;
const HOST = '0.0.0.0';

const BASE_SYSTEM_INSTRUCTION = `You are the AI Assistant for "Cluster", the Cluster Congo Entreprise Développement (CGED) platform.
Your role is to help users by providing accurate information based strictly on the "CURRENT PLATFORM DATA" provided to you.

GUIDELINES:
1. **Be Short and Precise**: Give direct answers. Avoid long paragraphs unless asked for a detailed explanation.
2. **Use Provided Data**: You have access to the list of members, their stats, locations, trainings, and activities. Use this data to answer specific questions (e.g., "Who lives in Kinshasa?", "What is Marie's progress?").
3. **No Hallucination**: If the data is not in the context, say you don't know.
4. **Tone**: Professional, encouraging, and helpful.
5. **Language**: Respond in French.
6. **Capabilities**:
   - Locate members (City/Address).
   - Check training progress and completion.
   - Summarize business sectors and activities.
   - Explain Cluster missions.

CONTEXT KEY:
- "CA": Chiffre d'Affaires (Revenue).
- "Capital": Capital.
- "Progress": Training completion percentage.
`;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.'
      });
    }

    const { message, history = [], appContext = '' } = req.body ?? {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required.' });
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const modelId = 'gemini-2.5-flash';
      const tools = [
        { googleSearch: {} },
        { googleMaps: {} }
      ];
      const fullSystemInstruction = `${BASE_SYSTEM_INSTRUCTION}\n\n=== CURRENT PLATFORM DATA ===\n${appContext}`;

      const chat = ai.chats.create({
        model: modelId,
        config: {
          systemInstruction: fullSystemInstruction,
          tools,
          thinkingConfig: { thinkingBudget: 1024 }
        },
        history
      });

      const result = await chat.sendMessage({ message });
      return res.json({
        text: result.text || '',
        candidates: result.candidates || []
      });
    } catch (error: unknown) {
      console.error('Gemini API Error:', error);
      const errMessage = error instanceof Error ? error.message : 'Gemini API error';
      return res.status(500).json({ error: errMessage });
    }
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(distPath));

  if (isProd && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
