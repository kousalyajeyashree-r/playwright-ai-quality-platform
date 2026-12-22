import fs from 'node:fs';
import path from 'node:path';
import { formatEvalMarkdown, runAiEvalFile } from './evalRunner';

const datasetArg = process.argv[2] || 'evals/datasets/ecommerce-support-eval.json';
const datasetPath = path.resolve(datasetArg);

const report = runAiEvalFile(datasetPath);
const md = formatEvalMarkdown(report);
console.log(md);

fs.mkdirSync(path.resolve('test-results'), { recursive: true });
fs.writeFileSync(path.resolve('test-results/ai-eval-scorecard.md'), md);
fs.writeFileSync(path.resolve('test-results/ai-eval-report.json'), JSON.stringify(report, null, 2));

if (report.verdict === 'HOLD') {
  console.error('AI Eval CI Gate HOLD:', report.breachedGates.join('; '));
  process.exit(2);
}
