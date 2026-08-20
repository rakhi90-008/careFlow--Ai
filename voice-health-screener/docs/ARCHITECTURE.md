# Architecture

## Runtime

The browser owns microphone capture and speech rendering. The Node.js server owns session state and conversation decisions.

```text
React
  │
  │ WebSocket: START_CALL / USER_TEXT / END_CALL
  ▼
Node.js + ws
  │
  ├── Session store
  ├── Adaptive intake engine
  └── Structured report engine
  │
  ▼
React
  │
  └── SpeechSynthesis
```

## Why this design

The assessment explicitly permits a turn-based voice experience. Browser speech recognition makes the project runnable without a paid API key while preserving real-time turn-taking and a clean separation between transport, conversation state and voice rendering.

The `services/ai.ts` module is intentionally isolated. A cloud or local LLM can be inserted there later without changing the client protocol.
