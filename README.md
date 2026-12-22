# Playwright + AI Quality Platform

A production-grade **Playwright + TypeScript** automation framework paired with **4-layer CI quality gates**, **API contract validation**, **network fault injection**, and an **AI / Model Context Protocol (MCP) QA Copilot** designed for Claude Code, Cursor, and Windsurf.

> Built by **[Jeyashree Kousalya Saravanan](https://kousalyajeyashree-r.github.io/sdet-portfolio/)** — Senior SDET (7+ years across E-Commerce, Banking, Finance & Insurance).

---

## Architecture Overview

```mermaid
flowchart LR
  PR["Pull Request / Acceptance Spec"] --> L1["Layer 1: Static Types & AI Unit Tests"]
  L1 --> L2["Layer 2: API & Zod Contract Suite"]
  L2 --> L3["Layer 3: Sharded Playwright UI + Fault Injection"]
  L3 --> AI["AI Triage Engine & MCP Copilot"]
  L1 --> EV["Layer 4: AI Agent & RAG CI Eval Gate"]
  AI --> GATE["Threshold Release Gate (PASS / HOLD)"]
  EV --> GATE
  GATE --> CI["GitHub Actions / CircleCI / Docker"]
```

## Key Capabilities

| Capability | Implementation |
| --- | --- |
| **Playwright + TypeScript POM & Fixtures** | Modular Page Objects (`src/pages/`) + custom fixtures (`src/fixtures/testFixtures.ts`) for UI E2E, console error capture, and network fault injection. |
| **Hybrid UI + API Validation** | End-to-end Search → PLP → Cart → Promo → Checkout journeys cross-verified against live REST order persistence (`tests/ui/`, `tests/api/`). |
| **Contract & Schema Enforcement** | Strict `Zod` contract schemas (`src/contracts/schemas.ts`) that catch breaking backend DTO / OpenAPI schema drift before merge. |
| **AI Failure Triage Engine** | Parses Playwright JSON artifacts (`src/ai/triageEngine.ts`), classifies failures (`API_CONTRACT_BREAK`, `SELECTOR_DRIFT`, `NETWORK_TIMEOUT_FLAKE`, `ASSERTION_REGRESSION`, `ENV_INFRA`), estimates flake probability, and computes a release risk score. |
| **Spec-to-Test Generator** | Converts structured acceptance specs (`specs/checkout-acceptance.json`) into Playwright TypeScript specs and Gherkin BDD features (`src/ai/specToTestGenerator.ts`). |
| **AI Agent & RAG CI Eval Harness** | Golden eval dataset (`evals/datasets/ecommerce-support-eval.json`) + deterministic eval runner (`src/evals/evalRunner.ts`) scoring RAG groundedness, context recall, tool-call accuracy, prompt-injection & PII safety, Zod structured-output compliance, and p95 latency as a merge-blocking CI gate. |
| **MCP Server for AI Coding Agents** | Native JSON-RPC 2.0 stdio **MCP Server** (`mcp-server/server.ts`) exposing 5 QA & Eval tools directly to **Claude Code**, **Cursor**, and **Windsurf**. |
| **4-Layer CI Quality Gates** | Threshold-based release gate (`src/ai/qualityGate.ts`) integrated into both **GitHub Actions** (`.github/workflows/ci-quality-gates.yml`) and **CircleCI** (`.circleci/config.yml`), plus **Docker** and a **JMeter** performance test plan (`perf/checkout-load-test.jmx`). |

---

## Quick Start

```bash
# 1. Install dependencies & Chromium
npm ci
npx playwright install chromium

# 2. Run typecheck + AI & MCP unit tests
npm run typecheck
npm run test:ai

# 3. Run full Playwright UI + API contract suite (auto-starts local demo storefront & API)
npm test

# 4. Run AI Failure Triage & Threshold Quality Gate on the test results
npm run ai:triage
npm run ai:gate

# 5. Run AI Agent & RAG CI Eval Gate
npm run eval:ci

# 6. Generate Playwright spec & Gherkin feature from an acceptance spec
npm run ai:generate
```

---

## Connecting the QA MCP Server to Claude Code / Cursor / Windsurf

Add the server definition from [`mcp-server/mcp-config.example.json`](./mcp-server/mcp-config.example.json) to your MCP client config:

```json
{
  "mcpServers": {
    "qa-mcp-copilot": {
      "command": "npx",
      "args": ["tsx", "mcp-server/server.ts"],
      "cwd": "/path/to/playwright-ai-quality-platform"
    }
  }
}
```

### Exposed MCP Tools
1. `triage_playwright_failures` — Classifies Playwright JSON report failures and proposes root-cause actions.
2. `evaluate_release_gate` — Evaluates pass rate, blocking failures, flaky budget, contract integrity, and AI risk score (`PASS` / `HOLD`).
3. `generate_playwright_tests` — Scaffolds Playwright TypeScript tests and Gherkin BDD scenarios from an acceptance spec.
4. `audit_test_flakiness` — Inspects raw run payloads to surface unstable specs and calculate release risk.
5. `run_ai_agent_evals` — Executes the AI Agent & RAG CI Evaluation Harness (groundedness, recall, tool-calling accuracy, prompt-injection/PII safety, Zod schema compliance, p95 latency) and returns a Markdown scorecard.

---

## Repository Structure

```text
├── demo-app/                  # Self-contained E-Commerce storefront & fault-injectable REST API
├── features/                  # Gherkin BDD acceptance scenarios
├── mcp-server/                # Stdio MCP server for Claude Code, Cursor & Windsurf
├── perf/                      # JMeter distributed load plan with SLA assertions
├── specs/                     # Machine-readable acceptance specs for AI test generation
├── src/
│   ├── ai/                    # Failure triage engine, quality gate evaluator, spec generator & CLI
│   ├── contracts/             # Zod API contract schemas
│   ├── fixtures/              # Custom Playwright fixtures & network fault injector
│   └── pages/                 # Page Object Model classes
├── tests/
│   ├── api/                   # REST API, auth, pagination, latency SLA & contract tests
│   ├── ui/                    # Search, PLP, Cart, Promo, Checkout & resilience E2E tests
│   └── unit/                  # AI engine, Quality Gate & MCP protocol tests
├── .circleci/config.yml       # Parallel CircleCI pipeline with quality gates
├── .github/workflows/         # 4-layer sharded GitHub Actions CI workflow
└── Dockerfile                 # Containerized CI test runner
```

---

## Author

**Jeyashree Kousalya Saravanan** — Senior SDET | Playwright, TypeScript, API/Contract Testing, Distributed Performance & AI-Assisted Quality Engineering  
- Portfolio: [kousalyajeyashree-r.github.io/sdet-portfolio](https://kousalyajeyashree-r.github.io/sdet-portfolio/)  
- LinkedIn: [linkedin.com/in/jeyashree-saravanan-31044a236](https://www.linkedin.com/in/jeyashree-saravanan-31044a236)  
- Email: `kousalya.jeyashree@gmail.com`
