# Contributing to Files

Thank you for your interest in contributing to **Files**!

## Getting Started

1. Fork the repository and clone it locally.
2. Run `npm install`.
3. Start the app in development mode with `npm run dev`.
4. Before opening a pull request, verify both TypeScript targets and the production build pass:
   ```bash
   npm run typecheck
   npm run build
   ```

## Guidelines

- Keep Electron security intact: never enable `nodeIntegration` or disable `contextIsolation`. All filesystem access belongs in `src/main/fsService.ts` and must be exposed through typed IPC in `src/preload/index.ts`.
- Follow the existing CSS token system in `src/renderer/styles/tokens.css` so both Dark and Light macOS appearances stay cohesive.
- Keep pull requests focused and include a short description of what changed and why.
