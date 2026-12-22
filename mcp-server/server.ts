#!/usr/bin/env node
/**
 * Model Context Protocol (MCP) Server for Playwright & API Quality Engineering.
 * Compatible with Claude Code, Cursor, and Windsurf over stdio JSON-RPC 2.0.
 */
import readline from 'node:readline';
import fs from 'node:fs';
import { analyzePlaywrightReport, analyzeReportFile, formatTriageMarkdown } from '../src/ai/triageEngine';
import { evaluateQualityGate } from '../src/ai/qualityGate';
import { generateGherkinFeature, generatePlaywrightSpecCode, type AcceptanceSpec } from '../src/ai/specToTestGenerator';
import { formatEvalMarkdown, runAiEvalFile } from '../src/evals/evalRunner';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: 'triage_playwright_failures',
    description:
      'Analyze a Playwright JSON test report, classify failures (selector drift, API contract break, timeout flake, regression), and return root-cause recommendations.',
    inputSchema: {
      type: 'object',
      properties: {
        reportPath: { type: 'string', description: 'Path to Playwright JSON report (e.g. test-results/results.json)' },
      },
      required: ['reportPath'],
    },
  },
  {
    name: 'evaluate_release_gate',
    description:
      'Evaluate threshold-based CI release quality gates (pass rate, blocking failures, flaky budget, contract integrity, AI risk score) and return PASS or HOLD.',
    inputSchema: {
      type: 'object',
      properties: {
        reportPath: { type: 'string', description: 'Path to Playwright JSON report' },
        minPassRatePct: { type: 'number', description: 'Minimum pass rate percentage (default 98)' },
      },
      required: ['reportPath'],
    },
  },
  {
    name: 'generate_playwright_tests',
    description:
      'Convert an acceptance criteria JSON specification into runnable Playwright TypeScript tests and Gherkin BDD scenarios.',
    inputSchema: {
      type: 'object',
      properties: {
        specPath: { type: 'string', description: 'Path to acceptance criteria JSON spec' },
      },
      required: ['specPath'],
    },
  },
  {
    name: 'audit_test_flakiness',
    description:
      'Inspect a Playwright JSON report payload directly to surface flaky specs and calculate release risk.',
    inputSchema: {
      type: 'object',
      properties: {
        reportJson: { type: 'object', description: 'Raw Playwright JSON report object' },
      },
      required: ['reportJson'],
    },
  },
  {
    name: 'run_ai_agent_evals',
    description:
      'Run the AI Agent & RAG CI Evaluation Harness (groundedness, context recall, tool-call accuracy, prompt-injection/PII safety, Zod schema compliance, and p95 latency gate).',
    inputSchema: {
      type: 'object',
      properties: {
        datasetPath: {
          type: 'string',
          description: 'Path to eval dataset JSON (default: evals/datasets/ecommerce-support-eval.json)',
        },
      },
    },
  },
];

function send(message: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
}

function handleToolCall(name: string, args: Record<string, unknown>): { content: Array<{ type: 'text'; text: string }> } {
  if (name === 'triage_playwright_failures') {
    const reportPath = String(args.reportPath || '');
    const triage = analyzeReportFile(reportPath);
    return {
      content: [{ type: 'text', text: formatTriageMarkdown(triage) }],
    };
  }

  if (name === 'evaluate_release_gate') {
    const reportPath = String(args.reportPath || '');
    const triage = analyzeReportFile(reportPath);
    const minPassRatePct = typeof args.minPassRatePct === 'number' ? args.minPassRatePct : 98;
    const gate = evaluateQualityGate(triage, {
      minPassRatePct,
      maxFailedTests: 0,
      maxFlakyRatePct: 5,
      maxReleaseRiskScore: 25,
      blockOnContractBreak: true,
    });
    return {
      content: [{ type: 'text', text: JSON.stringify(gate, null, 2) }],
    };
  }

  if (name === 'generate_playwright_tests') {
    const specPath = String(args.specPath || '');
    const spec = JSON.parse(fs.readFileSync(specPath, 'utf-8')) as AcceptanceSpec;
    const playwrightSpec = generatePlaywrightSpecCode(spec);
    const gherkin = generateGherkinFeature(spec);
    return {
      content: [
        {
          type: 'text',
          text: `### Generated Playwright Spec\n\`\`\`ts\n${playwrightSpec}\`\`\`\n\n### Generated Gherkin Feature\n\`\`\`gherkin\n${gherkin}\`\`\``,
        },
      ],
    };
  }

  if (name === 'audit_test_flakiness') {
    const triage = analyzePlaywrightReport((args.reportJson || {}) as Record<string, unknown>);
    return {
      content: [{ type: 'text', text: JSON.stringify(triage, null, 2) }],
    };
  }

  if (name === 'run_ai_agent_evals') {
    const datasetPath = String(args.datasetPath || 'evals/datasets/ecommerce-support-eval.json');
    const report = runAiEvalFile(datasetPath);
    return {
      content: [{ type: 'text', text: formatEvalMarkdown(report) }],
    };
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', (line) => {
  if (!line.trim()) return;
  let req: JsonRpcRequest;
  try {
    req = JSON.parse(line) as JsonRpcRequest;
  } catch {
    return;
  }

  const id = req.id ?? null;

  try {
    if (req.method === 'initialize') {
      send({
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'qa-mcp-copilot', version: '1.0.0' },
        },
      });
    } else if (req.method === 'notifications/initialized') {
      // No response required for notifications
    } else if (req.method === 'tools/list') {
      send({ id, result: { tools: TOOLS } });
    } else if (req.method === 'tools/call') {
      const toolName = String(req.params?.name || '');
      const toolArgs = (req.params?.arguments || {}) as Record<string, unknown>;
      const result = handleToolCall(toolName, toolArgs);
      send({ id, result });
    } else if (id !== null) {
      send({ id, error: { code: -32601, message: `Method not found: ${req.method}` } });
    }
  } catch (error) {
    if (id !== null) {
      send({
        id,
        error: {
          code: -32000,
          message: error instanceof Error ? error.message : 'Internal MCP server error',
        },
      });
    }
  }
});
