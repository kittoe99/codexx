import express from 'express';
import cors from 'cors';
import { runAgentWorkflow } from './agent.js';
import { config } from './config.js';
import { readLargeFile, writeLargeFile } from './github.js';
// R2 storage integration removed

const app = express();
const PORT = config.server.port;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Store conversation histories per session (in-memory)
const sessions = new Map();

app.post('/api/chat', async (req, res) => {
  try {
    const { message, sessionId = 'default', stream = false } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const conversationHistory = sessions.get(sessionId) || [];

    // Handle streaming
    if (stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      try {
        const result = await runAgentWorkflow(message, conversationHistory);
        sessions.set(sessionId, result.conversationHistory);

        // Stream the response word by word
        const words = result.output.split(' ');
        for (let i = 0; i < words.length; i++) {
          const chunk = words[i] + (i < words.length - 1 ? ' ' : '');
          res.write(`data: ${JSON.stringify({ chunk, done: false })}\n\n`);
          // Small delay to simulate streaming
          await new Promise(resolve => setTimeout(resolve, 30));
        }

        res.write(`data: ${JSON.stringify({ chunk: '', done: true, sessionId })}\n\n`);
        res.end();
      } catch (error) {
        res.write(`data: ${JSON.stringify({ error: error.message, done: true })}\n\n`);
        res.end();
      }
    } else {
      // Non-streaming response
      const result = await runAgentWorkflow(message, conversationHistory);
      sessions.set(sessionId, result.conversationHistory);

      res.json({
        response: result.output,
        sessionId
      });
    }
  } catch (error) {
    console.error('Error processing chat:', error);
    res.status(500).json({ 
      error: 'Failed to process message',
      details: error.message 
    });
  }
});

app.post('/api/reset', (req, res) => {
  const { sessionId = 'default' } = req.body;
  sessions.delete(sessionId);
  res.json({ message: 'Session reset successfully' });
});

// Read large GitHub file (streams raw or falls back to blob API)
app.post('/api/github/read', async (req, res) => {
  try {
    const { owner, repo, path, ref = 'main' } = req.body || {};
    if (!owner || !repo || !path) {
      return res.status(400).json({ error: 'owner, repo, and path are required' });
    }
    const content = await readLargeFile(owner, repo, path, ref);
    res.json({ content });
  } catch (error) {
    console.error('Error reading GitHub file:', error);
    res.status(500).json({ error: 'Failed to read file', details: error.message });
  }
});

// Write large GitHub file using Git Data API
app.post('/api/github/write', async (req, res) => {
  try {
    const { owner, repo, branch = 'main', path, message, contentText } = req.body || {};
    if (!owner || !repo || !path || !message || typeof contentText !== 'string') {
      return res.status(400).json({ error: 'owner, repo, path, message, and contentText are required' });
    }
    const result = await writeLargeFile({ owner, repo, branch, path, message, contentText });
    res.json({ commitSha: result.sha });
  } catch (error) {
    console.error('Error writing GitHub file:', error);
    res.status(500).json({ error: 'Failed to write file', details: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Codex Web Designer running on http://localhost:${PORT}`);
});
