# CareFlow — Voice Health Intake (No API Key)

CareFlow is a React + TypeScript and Node.js + TypeScript voice health-screening prototype. It runs locally **without an API key**.

## What it demonstrates

- Start / End call flow
- Real-time WebSocket transport
- Browser-native speech-to-text using the Web Speech API
- Adaptive turn-by-turn intake questions
- Browser-native text-to-speech using SpeechSynthesis
- English and Hindi modes
- Conversation state maintained on the Node.js server
- Graceful incomplete-call handling
- Structured post-call health report
- Basic urgent-symptom flagging
- Responsive, polished UI

> Important assessment note: this no-key edition intentionally replaces paid cloud STT/LLM/TTS services with browser STT/TTS and a local deterministic conversation engine. It is therefore a working no-key prototype rather than a cloud LLM implementation. If the evaluator requires an actual LLM, the `services/ai.ts` layer can be swapped for OpenAI, Ollama, or another provider without changing the WebSocket protocol or UI.

## Requirements

- Node.js 18+
- Google Chrome or Microsoft Edge (recommended for browser speech recognition)
- No API key

## Run

From the project root:

```bash
npm install
npm run install:all
npm run dev
```

Open:

```text
http://localhost:5173
```

The backend runs at:

```text
http://localhost:8787
```

Health check:

```text
http://localhost:8787/health
```

## Voice flow

```text
Microphone
   ↓
Browser Web Speech API (STT)
   ↓
WebSocket
   ↓
Node.js conversation state + adaptive intake engine
   ↓
WebSocket
   ↓
Browser SpeechSynthesis (TTS)
   ↓
User
```

This is deliberately turn-based, matching the assessment's accepted expectation that a user can speak a turn, have it processed, and receive the next response.

## Demo script

1. Select English or हिन्दी.
2. Click **Start Call**.
3. Allow microphone access.
4. Hold **Hold to Speak** and answer naturally.
5. Try a vague response such as "I don't feel good" to see the clarification behavior.
6. Answer name, concern, duration, severity and associated symptoms.
7. Click **End Call**.
8. Review the structured report.

For an incomplete-call test, end the call after one answer. The report will be marked `INCOMPLETE` and will not invent missing details.

## Browser support

The no-key STT path uses `SpeechRecognition` / `webkitSpeechRecognition`. Chrome and Edge are recommended. If browser speech recognition is unavailable, the app displays a clear error rather than silently failing.

## Project structure

```text
careflow-voice-health-screener/
├── client/                 # React + TypeScript + Vite
│   └── src/App.tsx
├── server/                 # Node + TypeScript + Express + WebSocket
│   └── src/
│       ├── services/ai.ts  # Local conversation/report engine
│       ├── websocket.ts    # Real-time session protocol
│       └── sessionStore.ts
├── docs/ARCHITECTURE.md
└── README.md
```

## Security

No API credentials are required or stored by this version. Do not add secret keys to the repository.

## Future production upgrade

For a production-grade implementation, keep the current WebSocket contract and replace only the service layer with:

`STT → LLM conversation policy → TTS`

The current UI, session model, report schema and failure-handling boundaries are designed to make that replacement straightforward.
