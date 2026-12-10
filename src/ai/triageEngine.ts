import fs from 'node:fs';

export type FailureCategory =
  | 'SELECTOR_DRIFT'
  | 'API_CONTRACT_BREAK'
  | 'NETWORK_TIMEOUT_FLAKE'
  | 'ASSERTION_REGRESSION'
  | 'ENV_INFRA';

export interface TriagedFailure {
  testTitle: string;
  file: string;
  category: FailureCategory;
  confidence: number;
  flakyProbability: number;
  rootCauseSummary: string;
  suggestedFix: string;
  errorSnippet: string;
}

export interface TriageReport {
  generatedAt: string;
  totalTests: number;
  passed: number;
  failed: number;
  flaky: number;
  skipped: number;
  passRate: number;
  releaseRiskScore: number;
  verdict: 'PASS' | 'REVIEW' | 'HOLD';
  failures: TriagedFailure[];
}

interface PlaywrightJsonReport {
  suites?: PlaywrightSuite[];
  stats?: {
    expected?: number;
    unexpected?: number;
    flaky?: number;
    skipped?: number;
  };
}

interface PlaywrightSuite {
  title?: string;
  file?: string;
  suites?: PlaywrightSuite[];
  specs?: Array<{
    title: string;
    file?: string;
    tests?: Array<{
      status?: string;
      results?: Array<{
        status?: string;
        duration?: number;
        error?: { message?: string; stack?: string };
      }>;
    }>;
  }>;
}

export function classifyErrorMessage(errorText: string): {
  category: FailureCategory;
  confidence: number;
  flakyProbability: number;
  rootCauseSummary: string;
  suggestedFix: string;
} {
  const msg = errorText.toLowerCase();

  if (msg.includes('zoderror') || msg.includes('schema') || msg.includes('contract') || msg.includes('expected object')) {
    return {
      category: 'API_CONTRACT_BREAK',
      confidence: 0.94,
      flakyProbability: 0.05,
      rootCauseSummary: 'Backend response violated the expected API contract schema.',
      suggestedFix: 'Inspect recent backend DTO/OpenAPI changes, update contract tests or block deployment until schema compatibility is restored.',
    };
  }

  if (msg.includes('strict mode violation') || msg.includes('waiting for locator') || msg.includes('getbytestid') || msg.includes('getbyrole')) {
    return {
      category: 'SELECTOR_DRIFT',
      confidence: 0.9,
      flakyProbability: 0.2,
      rootCauseSummary: 'UI locator failed to resolve or matched multiple elements after DOM update.',
      suggestedFix: 'Stabilize selector using role/accessible name or dedicated data-testid attributes in the Page Object class.',
    };
  }

  if (msg.includes('timeout') || msg.includes('econnreset') || msg.includes('503') || msg.includes('504') || msg.includes('net::err')) {
    return {
      category: 'NETWORK_TIMEOUT_FLAKE',
      confidence: 0.87,
      flakyProbability: 0.72,
      rootCauseSummary: 'Transient network latency or upstream timeout prevented timely UI/API settlement.',
      suggestedFix: 'Verify downstream dependency SLOs, add deterministic network mocking for non-critical third-party calls, and inspect Playwright trace waterfall.',
    };
  }

  if (msg.includes('econnrefused') || msg.includes('enotfound') || msg.includes('browser closed')) {
    return {
      category: 'ENV_INFRA',
      confidence: 0.92,
      flakyProbability: 0.65,
      rootCauseSummary: 'Test execution environment or service container was unreachable.',
      suggestedFix: 'Check CI container health probes, webServer readiness endpoint, and worker memory limits.',
    };
  }

  return {
    category: 'ASSERTION_REGRESSION',
    confidence: 0.84,
    flakyProbability: 0.12,
    rootCauseSummary: 'Observed application state diverged from expected business logic assertion.',
    suggestedFix: 'Compare expected vs received payload/UI state in trace viewer and bisect the PR diff against acceptance criteria.',
  };
}

function collectFailures(suite: PlaywrightSuite, parentTitles: string[] = [], out: TriagedFailure[] = []): TriagedFailure[] {
  const trail = suite.title ? [...parentTitles, suite.title] : parentTitles;

  for (const spec of suite.specs || []) {
    for (const testItem of spec.tests || []) {
      const results = testItem.results || [];
      const failedResult = results.find((r) => r.status === 'failed' || r.status === 'timedOut');
      if (failedResult && testItem.status !== 'flaky') {
        const rawError = failedResult.error?.message || failedResult.error?.stack || 'Unknown test failure';
        const classification = classifyErrorMessage(rawError);
        out.push({
          testTitle: [...trail, spec.title].join(' > '),
          file: spec.file || suite.file || 'unknown',
          ...classification,
          errorSnippet: rawError.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 280),
        });
      }
    }
  }

  for (const child of suite.suites || []) {
    collectFailures(child, trail, out);
  }
  return out;
}

export function analyzePlaywrightReport(report: PlaywrightJsonReport): TriageReport {
  const passed = report.stats?.expected ?? 0;
  const failed = report.stats?.unexpected ?? 0;
  const flaky = report.stats?.flaky ?? 0;
  const skipped = report.stats?.skipped ?? 0;
  const totalTests = passed + failed + flaky + skipped;
  const passRate = totalTests === 0 ? 100 : Number((((passed + flaky) / totalTests) * 100).toFixed(2));

  const failures: TriagedFailure[] = [];
  for (const suite of report.suites || []) {
    collectFailures(suite, [], failures);
  }

  const contractBreaks = failures.filter((f) => f.category === 'API_CONTRACT_BREAK').length;
  const regressions = failures.filter((f) => f.category === 'ASSERTION_REGRESSION').length;

  let risk = 0;
  risk += contractBreaks * 35;
  risk += regressions * 25;
  risk += (failures.length - contractBreaks - regressions) * 12;
  risk += flaky * 6;
  const releaseRiskScore = Math.min(100, risk);

  let verdict: 'PASS' | 'REVIEW' | 'HOLD' = 'PASS';
  if (contractBreaks > 0 || releaseRiskScore >= 40 || failed > 0) {
    verdict = releaseRiskScore >= 35 || contractBreaks > 0 ? 'HOLD' : 'REVIEW';
  } else if (flaky > 0) {
    verdict = 'REVIEW';
  }

  return {
    generatedAt: new Date().toISOString(),
    totalTests,
    passed,
    failed,
    flaky,
    skipped,
    passRate,
    releaseRiskScore,
    verdict,
    failures,
  };
}

export function analyzeReportFile(filePath: string): TriageReport {
  const raw = fs.readFileSync(filePath, 'utf-8');
  return analyzePlaywrightReport(JSON.parse(raw) as PlaywrightJsonReport);
}

export function formatTriageMarkdown(report: TriageReport): string {
  const lines: string[] = [
    `# AI QA Failure Triage Summary`,
    ``,
    `- **Verdict:** \`${report.verdict}\` (Risk Score: **${report.releaseRiskScore}/100**)`,
    `- **Tests:** ${report.totalTests} total | ${report.passed} passed | ${report.failed} failed | ${report.flaky} flaky | ${report.skipped} skipped`,
    `- **Pass Rate:** ${report.passRate}%`,
    ``,
  ];

  if (report.failures.length === 0) {
    lines.push(`All executed suites passed with zero blocking regressions.`);
    return lines.join('\n');
  }

  lines.push(`## Triaged Failures (${report.failures.length})`, ``);
  for (const f of report.failures) {
    lines.push(
      `### ${f.testTitle}`,
      `- **Category:** \`${f.category}\` (Confidence: ${Math.round(f.confidence * 100)}% | Flake Probability: ${Math.round(f.flakyProbability * 100)}%)`,
      `- **File:** \`${f.file}\``,
      `- **Root Cause:** ${f.rootCauseSummary}`,
      `- **Recommended Action:** ${f.suggestedFix}`,
      ``,
    );
  }
  return lines.join('\n');
}
