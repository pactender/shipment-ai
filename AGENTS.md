# Shipment AI: project rules
Dual-mode AI engineering showcase, NOT a logistics product (state this plainly on the landing screen):
- **Glass Box Lab (`/chat`)**: A small language model trained from scratch on `karpathy/nanochat` (MIT), showing exact token probabilities, entropy, temperature, and reply branching. **No third-party model may generate answers in Lab Mode.**
- **Research & STEM Assistant (`/assistant`)**: Clearly badged free-tier BYO-key API adapter (Gemini/Groq via env vars) paired with safe **SymPy** math/physics verification, chunked **up to 100 MB** file RAG (BM25 + citations), and SSRF-safe URL reading. Always label the active provider plainly; never claim Assistant Mode outputs come from our trained weights.

## Rules
- Base the training pipeline on karpathy/nanochat (MIT). Keep its license and credit it.
- Plan first. One phase at a time. Stop at each gate and show real output.
- Never invent metrics, APIs or dataset licenses. Never train on eval data.
- Lab Mode uses strictly our own trained checkpoint (zero third-party LLMs). Assistant Mode must badge any external free-tier API clearly and work transparently in zero-key mode (SymPy + cited RAG excerpts).
- Never start or resize a paid GPU without my approval. Every run has a cost cap, checkpoints and auto-shutdown.
- Secrets in env vars. Escape model output. Block SSRF in URL fetching.
- State model limits plainly in the UI.

## UI
- Surfaces and text: ink #171426, paper #f6f3ea.
- Brand palette: navy #24235a, blue #3f7ee8 (actions only), purple #8a3db8 and teal #3bb0c4 (logo and data display). No amber.
- Meet WCAG AA across light and dark (darken blue for text or buttons where needed, e.g. #2d63c4 on light / white text; #186b7a for teal text on light; #b67ce0 for purple text on dark).
- Typography: Space Grotesk and JetBrains Mono.
- Motion explains state only, 150-250 ms, transform and opacity, honors reduced motion.
- No gradients, sparkles, emoji or template hero. WCAG AA, 360 px up, light and dark.
- Logos live in `assets/` (`assets/shipment-ai-logo.svg`, `assets/shipment-ai-mark.svg`). Replaced with minimal geometric SVG crest per user override ("override logo rule"). Show them on a light surface.
