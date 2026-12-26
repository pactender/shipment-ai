# Shipment AI build prompts
Put AGENTS.md in the repo root. Send one at a time.

## 1. Plan
Read AGENTS.md. Study the current nanochat README and scripts. Plan training, evaluation, serving and UI, with cost per step and risks. No code.

## 2. Tiny run
Run the whole pipeline at tiny scale on one cheap GPU: tokenizer, pretrain, chat fine-tune, eval, inference. Test checkpoint resume.
Gate: end-to-end logs and a measured cost projection.

## 3. Data and evals
Document source and license of every dataset. Add identity and refusal examples for Shipment AI. Freeze held-out evals before the full run.
Gate: I approve data, evals and budget.

## 4. Full run
Launch the speedrun config with the approved cost cap. Report loss, CORE, chat evals and actual cost. Shut down the GPU.
Gate: model card with failures listed.

## 5. Serving
FastAPI streaming endpoint returning each token with its top-5 probabilities. Add queue, rate limits, token cap, timeout and cancel.
Gate: load test with p95 time to first token.

## 6. Glass Box UI
Next.js chat. Tokens ink in as they stream. Tap a token to see the alternatives and probabilities; branch the reply from any of them. Temperature control shows its effect. Design empty, loading, queued, error and stopped states.
Gate: screenshots at 360 px and desktop, 60 fps on a throttled mid-range profile, accessibility pass.

## 7. Ship
Deploy. Test with 5 users and fix what blocks them. README with architecture, real metrics, cost, limits and nanochat credit.
