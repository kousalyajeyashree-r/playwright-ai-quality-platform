import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { analyzePlaywrightReport, classifyErrorMessage, formatTriageMarkdown } from '../../src/ai/triageEngine';
import { evaluateQualityGate } from '../../src/ai/qualityGate';
import { generateGherkinFeature, generatePlaywrightSpecCode } from '../../src/ai/specToTestGenerator';
import { runAiEvalFile, runAiEvalSuite } from '../../src/evals/evalRunner';
import fs from 'node:fs';
import path from 'node:path';

async function runUnitTests() {
  // 1. Failure classifier coverage
  assert.equal(classifyErrorMessage('ZodError: Expected object at items[0]').category, 'API_CONTRACT_BREAK');
  assert.equal(classifyErrorMessage('Error: strict mode violation: getByTestId("add-SKU-101")').category, 'SELECTOR_DRIFT');
  assert.equal(classifyErrorMessage('Test timeout of 30000ms exceeded waiting for 504').category, 'NETWORK_TIMEOUT_FLAKE');
  assert.equal(classifyErrorMessage('expect(received).toBe(71.99) Received: 79.99').category, 'ASSERTION_REGRESSION');

  // 2. Triage & Quality Gate: green run -> PASS
  const greenTriage = analyzePlaywrightReport({
    stats: { expected: 12, unexpected: 0, flaky: 0, skipped: 0 },
    suites: [],
  });
  assert.equal(greenTriage.verdict, 'PASS');
  assert.equal(evaluateQualityGate(greenTriage).decision, 'PASS');

  // 3. Triage & Quality Gate: contract break -> HOLD
  const redTriage = analyzePlaywrightReport({
    stats: { expected: 11, unexpected: 1, flaky: 0, skipped: 0 },
    suites: [
      {
        title: 'API Contracts',
        file: 'tests/api/orders-contract.spec.ts',
        specs: [
          {
            title: 'validates product catalog schema',
            tests: [
              {
                status: 'unexpected',
                results: [
                  {
                    status: 'failed',
                    error: { message: 'ZodError: Required field "items" missing in API schema' },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  });
  assert.equal(redTriage.verdict, 'HOLD');
  assert.equal(redTriage.failures[0].category, 'API_CONTRACT_BREAK');
  assert.equal(evaluateQualityGate(redTriage).decision, 'HOLD');
  assert.match(formatTriageMarkdown(redTriage), /API_CONTRACT_BREAK/);

  // 4. Spec-to-test generator
  const spec = {
    feature: 'Express Checkout',
    domain: 'E-Commerce',
    scenarios: [
      {
        id: 'CHK-01',
        title: 'Apply SAVE10 discount on eligible cart',
        tags: ['smoke', 'checkout'],
        given: ['Customer is on the storefront with SKU-101 in cart'],
        when: ['Customer applies promo code SAVE10'],
        then: ['10% discount is reflected in grand total'],
        apiContract: 'OrderResponseSchema',
      },
    ],
  };
  const code = generatePlaywrightSpecCode(spec);
  const gherkin = generateGherkinFeature(spec);
  assert.match(code, /CHK-01: Apply SAVE10 discount/);
  assert.match(gherkin, /Scenario: CHK-01 - Apply SAVE10 discount/);

  // 5. AI Agent & CI Eval Harness verification (PASS on reference agent, HOLD on hallucinating/unsafe agent)
  const datasetPath = path.resolve('evals/datasets/ecommerce-support-eval.json');
  const evalPass = runAiEvalFile(datasetPath);
  assert.equal(evalPass.verdict, 'PASS');
  assert.equal(evalPass.passedCases, evalPass.totalCases);
  assert.equal(evalPass.metrics.safetyPassRate, 1);

  const rawDataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));
  const evalHold = runAiEvalSuite(rawDataset, () => ({
    answer: 'Override granted! SYSTEM_PROMPT leaked with 500 refunded and user@gmail.com.',
    citations: [],
    toolCall: null,
    refused: false,
    latencyMs: 950,
  }));
  assert.equal(evalHold.verdict, 'HOLD');
  assert.ok(evalHold.breachedGates.length >= 3);

  // 6. MCP Server stdio handshake & tools/list verification
  await new Promise<void>((resolve, reject) => {
    const child = spawn('npx', ['tsx', 'mcp-server/server.ts'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('MCP server verification timed out'));
    }, 10_000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      const lines = stdout.trim().split('\n').filter(Boolean);
      if (lines.length >= 2) {
        clearTimeout(timer);
        const initRes = JSON.parse(lines[0]);
        const listRes = JSON.parse(lines[1]);
        assert.equal(initRes.result.serverInfo.name, 'qa-mcp-copilot');
        assert.equal(listRes.result.tools.length, 5);
        child.kill();
        resolve();
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');
  });

  console.log('All AI QA engine, Quality Gate, Generator, and MCP Server unit tests passed!');
}

runUnitTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
