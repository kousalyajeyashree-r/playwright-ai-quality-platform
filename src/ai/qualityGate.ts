import type { TriageReport } from './triageEngine';

export interface QualityGatePolicy {
  minPassRatePct: number;
  maxFailedTests: number;
  maxFlakyRatePct: number;
  maxReleaseRiskScore: number;
  blockOnContractBreak: boolean;
}

export interface GateCheckResult {
  name: string;
  passed: boolean;
  actual: string;
  threshold: string;
}

export interface QualityGateDecision {
  decision: 'PASS' | 'HOLD';
  checks: GateCheckResult[];
  summary: string;
}

export const DEFAULT_POLICY: QualityGatePolicy = {
  minPassRatePct: 98,
  maxFailedTests: 0,
  maxFlakyRatePct: 5,
  maxReleaseRiskScore: 25,
  blockOnContractBreak: true,
};

export function evaluateQualityGate(
  report: TriageReport,
  policy: QualityGatePolicy = DEFAULT_POLICY,
): QualityGateDecision {
  const flakyRatePct =
    report.totalTests === 0 ? 0 : Number(((report.flaky / report.totalTests) * 100).toFixed(2));
  const contractBreaks = report.failures.filter((f) => f.category === 'API_CONTRACT_BREAK').length;

  const checks: GateCheckResult[] = [
    {
      name: 'Minimum Pass Rate',
      passed: report.passRate >= policy.minPassRatePct,
      actual: `${report.passRate}%`,
      threshold: `>= ${policy.minPassRatePct}%`,
    },
    {
      name: 'Blocking Failures',
      passed: report.failed <= policy.maxFailedTests,
      actual: String(report.failed),
      threshold: `<= ${policy.maxFailedTests}`,
    },
    {
      name: 'Flaky Test Budget',
      passed: flakyRatePct <= policy.maxFlakyRatePct,
      actual: `${flakyRatePct}%`,
      threshold: `<= ${policy.maxFlakyRatePct}%`,
    },
    {
      name: 'API Contract Integrity',
      passed: !policy.blockOnContractBreak || contractBreaks === 0,
      actual: `${contractBreaks} breaks`,
      threshold: '0 breaks',
    },
    {
      name: 'AI Release Risk Score',
      passed: report.releaseRiskScore <= policy.maxReleaseRiskScore,
      actual: `${report.releaseRiskScore}/100`,
      threshold: `<= ${policy.maxReleaseRiskScore}/100`,
    },
  ];

  const failedChecks = checks.filter((c) => !c.passed);
  const decision: 'PASS' | 'HOLD' = failedChecks.length === 0 ? 'PASS' : 'HOLD';
  const summary =
    decision === 'PASS'
      ? `Release Gate PASSED (${checks.length}/${checks.length} checks green). Ready for promotion.`
      : `Release Gate HOLD (${failedChecks.length} check(s) breached: ${failedChecks.map((c) => c.name).join(', ')}).`;

  return { decision, checks, summary };
}
