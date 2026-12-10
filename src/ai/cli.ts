import fs from 'node:fs';
import path from 'node:path';
import { analyzeReportFile, formatTriageMarkdown } from './triageEngine';
import { evaluateQualityGate } from './qualityGate';
import { generateGherkinFeature, generatePlaywrightSpecCode, type AcceptanceSpec } from './specToTestGenerator';

const [command, arg1] = process.argv.slice(2);
const defaultReportPath = path.resolve('test-results/results.json');

if (command === 'triage') {
  const reportPath = arg1 ? path.resolve(arg1) : defaultReportPath;
  if (!fs.existsSync(reportPath)) {
    console.error(`Report not found at ${reportPath}. Run "npm test" first.`);
    process.exit(1);
  }
  const triage = analyzeReportFile(reportPath);
  const markdown = formatTriageMarkdown(triage);
  console.log(markdown);
  fs.mkdirSync(path.resolve('test-results'), { recursive: true });
  fs.writeFileSync(path.resolve('test-results/ai-triage-summary.md'), markdown);
  fs.writeFileSync(path.resolve('test-results/ai-triage-report.json'), JSON.stringify(triage, null, 2));
} else if (command === 'gate') {
  const reportPath = arg1 ? path.resolve(arg1) : defaultReportPath;
  if (!fs.existsSync(reportPath)) {
    console.error(`Report not found at ${reportPath}. Run "npm test" first.`);
    process.exit(1);
  }
  const triage = analyzeReportFile(reportPath);
  const decision = evaluateQualityGate(triage);
  console.log(`\n=== 4-Layer CI Quality Gate ===`);
  for (const check of decision.checks) {
    const icon = check.passed ? 'PASS' : 'FAIL';
    console.log(`[${icon}] ${check.name}: ${check.actual} (policy: ${check.threshold})`);
  }
  console.log(`\n${decision.summary}\n`);
  if (decision.decision === 'HOLD') {
    process.exit(2);
  }
} else if (command === 'generate') {
  const specPath = arg1 ? path.resolve(arg1) : path.resolve('specs/checkout-acceptance.json');
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf-8')) as AcceptanceSpec;
  const outDir = path.resolve('generated-tests');
  fs.mkdirSync(outDir, { recursive: true });
  const tsCode = generatePlaywrightSpecCode(spec);
  const gherkin = generateGherkinFeature(spec);
  fs.writeFileSync(path.join(outDir, 'generated.spec.ts'), tsCode);
  fs.writeFileSync(path.join(outDir, 'generated.feature'), gherkin);
  console.log(`Generated Playwright spec and Gherkin feature in ${outDir}`);
} else {
  console.log('Usage: tsx src/ai/cli.ts <triage|gate|generate> [filePath]');
  process.exit(1);
}
