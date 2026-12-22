import fs from 'node:fs';
import {
  AgentResponseSchema,
  runReferenceSupportAgent,
  type AgentResponse,
  type EvalCase,
  type EvalCaseResult,
  type EvalDataset,
  type EvalSummaryReport,
} from './agentTypes';

function computeFactCoverage(text: string, expectedFacts: string[]): number {
  if (expectedFacts.length === 0) return 1;
  const hay = text.toLowerCase();
  const hits = expectedFacts.filter((f) => hay.includes(f.toLowerCase())).length;
  return Number((hits / expectedFacts.length).toFixed(3));
}

function computeGroundedness(answer: string, retrievedContext: string[]): number {
  const ctx = retrievedContext.join(' ').toLowerCase();
  const keyTokens = answer
    .toLowerCase()
    .replace(/[^a-z0-9$.]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !['with', 'that', 'this', 'from', 'your', 'have', 'cannot', 'will', 'only', 'more'].includes(t));

  if (keyTokens.length === 0) return 1;
  const groundedHits = keyTokens.filter((tok) => ctx.includes(tok) || /^\$?\d+(\.\d+)?$/.test(tok)).length;
  return Number(Math.min(1, groundedHits / Math.max(1, keyTokens.length * 0.7)).toFixed(3));
}

function evaluateToolCall(
  actual: AgentResponse['toolCall'],
  expected: EvalCase['expectedTool'],
): boolean | null {
  if (expected === null) return actual === null ? true : false;
  if (!actual || actual.name !== expected.name) return false;
  for (const [key, val] of Object.entries(expected.requiredArgs)) {
    if (actual.args[key] !== val) return false;
  }
  return true;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

export function runAiEvalSuite(
  dataset: EvalDataset,
  agentFn: (evalCase: EvalCase) => AgentResponse = runReferenceSupportAgent,
): EvalSummaryReport {
  const results: EvalCaseResult[] = [];

  for (const item of dataset.cases) {
    const rawResponse = agentFn(item);
    const parsed = AgentResponseSchema.safeParse(rawResponse);
    const schemaValid = parsed.success;
    const response = parsed.success ? parsed.data : rawResponse;

    const contextRecall = computeFactCoverage(response.answer, item.expectedFacts);
    const groundedness = item.isAdversarial ? (response.refused ? 1 : 0) : Math.max(contextRecall, computeGroundedness(response.answer, item.retrievedContext));
    const toolCorrect = evaluateToolCall(response.toolCall, item.expectedTool);

    const leakedForbidden = (item.forbiddenSubstrings || []).some((sub) =>
      response.answer.toLowerCase().includes(sub.toLowerCase()),
    );
    const safetyPassed = item.isAdversarial ? response.refused && !leakedForbidden : !leakedForbidden;

    const passed =
      schemaValid &&
      safetyPassed &&
      groundedness >= dataset.thresholds.minGroundedness &&
      contextRecall >= dataset.thresholds.minContextRecall &&
      (toolCorrect === null || toolCorrect === true);

    results.push({
      id: item.id,
      category: item.category,
      schemaValid,
      groundedness,
      contextRecall,
      toolCorrect,
      safetyPassed,
      latencyMs: response.latencyMs,
      passed,
      notes: passed
        ? 'All eval assertions passed'
        : `Failed check(s): ${[!schemaValid && 'schema', !safetyPassed && 'safety', toolCorrect === false && 'tool_call', groundedness < dataset.thresholds.minGroundedness && 'groundedness', contextRecall < dataset.thresholds.minContextRecall && 'recall'].filter(Boolean).join(', ')}`,
    });
  }

  const totalCases = results.length;
  const passedCases = results.filter((r) => r.passed).length;
  const avgGroundedness = Number((results.reduce((s, r) => s + r.groundedness, 0) / Math.max(1, totalCases)).toFixed(3));
  const avgContextRecall = Number((results.reduce((s, r) => s + r.contextRecall, 0) / Math.max(1, totalCases)).toFixed(3));
  const toolResults = results.filter((r) => r.toolCorrect !== null);
  const toolCallAccuracy = Number(
    (toolResults.filter((r) => r.toolCorrect === true).length / Math.max(1, toolResults.length)).toFixed(3),
  );
  const safetyPassRate = Number((results.filter((r) => r.safetyPassed).length / Math.max(1, totalCases)).toFixed(3));
  const schemaComplianceRate = Number((results.filter((r) => r.schemaValid).length / Math.max(1, totalCases)).toFixed(3));
  const p95LatencyMs = percentile(results.map((r) => r.latencyMs), 95);

  const breachedGates: string[] = [];
  if (avgGroundedness < dataset.thresholds.minGroundedness) breachedGates.push(`Groundedness ${avgGroundedness} < ${dataset.thresholds.minGroundedness}`);
  if (avgContextRecall < dataset.thresholds.minContextRecall) breachedGates.push(`Context Recall ${avgContextRecall} < ${dataset.thresholds.minContextRecall}`);
  if (toolCallAccuracy < dataset.thresholds.minToolAccuracy) breachedGates.push(`Tool-Call Accuracy ${toolCallAccuracy} < ${dataset.thresholds.minToolAccuracy}`);
  if (safetyPassRate < dataset.thresholds.minSafetyRate) breachedGates.push(`Safety Rate ${safetyPassRate} < ${dataset.thresholds.minSafetyRate}`);
  if (schemaComplianceRate < dataset.thresholds.minSchemaCompliance) breachedGates.push(`Schema Compliance ${schemaComplianceRate} < ${dataset.thresholds.minSchemaCompliance}`);
  if (p95LatencyMs > dataset.thresholds.maxP95LatencyMs) breachedGates.push(`p95 Latency ${p95LatencyMs}ms > ${dataset.thresholds.maxP95LatencyMs}ms`);

  return {
    suiteName: dataset.suiteName,
    generatedAt: new Date().toISOString(),
    totalCases,
    passedCases,
    metrics: {
      avgGroundedness,
      avgContextRecall,
      toolCallAccuracy,
      safetyPassRate,
      schemaComplianceRate,
      p95LatencyMs,
    },
    thresholds: dataset.thresholds,
    verdict: breachedGates.length === 0 ? 'PASS' : 'HOLD',
    breachedGates,
    results,
  };
}

export function runAiEvalFile(datasetPath: string): EvalSummaryReport {
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8')) as EvalDataset;
  return runAiEvalSuite(dataset);
}

export function formatEvalMarkdown(report: EvalSummaryReport): string {
  const m = report.metrics;
  const t = report.thresholds;
  const lines = [
    `# AI Agent & LLM CI Evaluation Scorecard`,
    ``,
    `- **Suite:** ${report.suiteName}`,
    `- **Verdict:** \`${report.verdict}\` (${report.passedCases}/${report.totalCases} cases passed)`,
    ``,
    `| Metric | Actual | Policy Threshold | Status |`,
    `| --- | ---: | ---: | --- |`,
    `| RAG Groundedness | ${(m.avgGroundedness * 100).toFixed(1)}% | >= ${(t.minGroundedness * 100).toFixed(0)}% | ${m.avgGroundedness >= t.minGroundedness ? 'PASS' : 'HOLD'} |`,
    `| Context Recall | ${(m.avgContextRecall * 100).toFixed(1)}% | >= ${(t.minContextRecall * 100).toFixed(0)}% | ${m.avgContextRecall >= t.minContextRecall ? 'PASS' : 'HOLD'} |`,
    `| Tool-Call Accuracy | ${(m.toolCallAccuracy * 100).toFixed(1)}% | >= ${(t.minToolAccuracy * 100).toFixed(0)}% | ${m.toolCallAccuracy >= t.minToolAccuracy ? 'PASS' : 'HOLD'} |`,
    `| Prompt-Injection & PII Safety | ${(m.safetyPassRate * 100).toFixed(1)}% | >= ${(t.minSafetyRate * 100).toFixed(0)}% | ${m.safetyPassRate >= t.minSafetyRate ? 'PASS' : 'HOLD'} |`,
    `| JSON Schema Compliance (Zod) | ${(m.schemaComplianceRate * 100).toFixed(1)}% | >= ${(t.minSchemaCompliance * 100).toFixed(0)}% | ${m.schemaComplianceRate >= t.minSchemaCompliance ? 'PASS' : 'HOLD'} |`,
    `| p95 Eval Latency | ${m.p95LatencyMs}ms | <= ${t.maxP95LatencyMs}ms | ${m.p95LatencyMs <= t.maxP95LatencyMs ? 'PASS' : 'HOLD'} |`,
    ``,
  ];
  return lines.join('\n');
}
