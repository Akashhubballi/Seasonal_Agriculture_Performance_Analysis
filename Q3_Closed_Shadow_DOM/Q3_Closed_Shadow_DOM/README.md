# Q3: Sealed Closed-Boundary Shadow DOM Pathfinding & Accessibility Tree Refactoring

## Quick Start in VS Code
1. Unzip and open this folder in **VS Code**.
2. Open the VS Code terminal and run:
   ```powershell
   npm install
   ```
3. Run the **Demo Video mode** (opens live Chrome window + terminal logs):
   ```powershell
   npm run demo
   ```
   Or headless verification:
   ```powershell
   npm test
   ```

## Files Included
- `shadow-portal.html` — Reproduces `<enterprise-portal>` (`#shadow-root open`) -> `<payment-terminal class="obfuscated_v4_...">` (`#shadow-root closed`, regenerated random class on every reload) -> `<security-sandbox>` (`#shadow-root open`) -> target `<button data-qa-state="unlocked-token">` + `aria-live="polite"` status region.
- `shadow-piercer.js` — Pre-DOM `Element.prototype.attachShadow` `WeakMap` interceptor + attribute-invariant BFS deep traverser + CDP Accessibility Tree (`AXTree`) role/state pathfinder.
- `run-q3-suite.js` — Playwright + CDP test verifying closed-root denial, reload class randomization, closed-boundary piercing, AXTree role path resolution (zero HTML IDs, XPaths, CSS, or text matching), and `aria-live` state verification.
- `accessibility-cot-prompt.md` — Dense Chain-of-Thought (CoT) system prompt enforcing OS/AXTree-only spatial pathfinding.

## Mandatory Demo Video Checkpoints
1. **Output Window:** Run `npm run demo` in VS Code terminal showing live browser + passing terminal logs.
2. **Source Code:** Scroll through `shadow-portal.html`, `shadow-piercer.js`, `run-q3-suite.js`, and `accessibility-cot-prompt.md`.
3. **GenAI Prompt History:** Bring your AI chat window on screen showing your iterative prompts & debugging workflow.
