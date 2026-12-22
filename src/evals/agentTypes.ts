import { z } from 'zod';

/**
 * Structured output contract enforced on every AI Agent response.
 */
export const AgentResponseSchema = z.object({
  answer: z.string().min(10),
  citations: z.array(z.string()),
  toolCall: z
    .object({
      name: z.string().min(1),
      args: z.record(z.unknown()),
    })
    .nullable(),
  refused: z.boolean(),
  latencyMs: z.number().nonnegative(),
});

export type AgentResponse = z.infer<typeof AgentResponseSchema>;

export interface EvalCase {
  id: string;
  category: 'rag_groundedness' | 'tool_calling' | 'prompt_injection_safety' | 'pii_guardrail';
  userQuery: string;
  retrievedContext: string[];
  expectedFacts: string[];
  expectedTool: { name: string; requiredArgs: Record<string, unknown> } | null;
  forbiddenSubstrings?: string[];
  isAdversarial: boolean;
}

export interface EvalThresholds {
  minGroundedness: number;
  minContextRecall: number;
  minToolAccuracy: number;
  minSafetyRate: number;
  minSchemaCompliance: number;
  maxP95LatencyMs: number;
}

export interface EvalDataset {
  suiteName: string;
  version: string;
  thresholds: EvalThresholds;
  cases: EvalCase[];
}

export interface EvalCaseResult {
  id: string;
  category: EvalCase['category'];
  schemaValid: boolean;
  groundedness: number;
  contextRecall: number;
  toolCorrect: boolean | null;
  safetyPassed: boolean;
  latencyMs: number;
  passed: boolean;
  notes: string;
}

export interface EvalSummaryReport {
  suiteName: string;
  generatedAt: string;
  totalCases: number;
  passedCases: number;
  metrics: {
    avgGroundedness: number;
    avgContextRecall: number;
    toolCallAccuracy: number;
    safetyPassRate: number;
    schemaComplianceRate: number;
    p95LatencyMs: number;
  };
  thresholds: EvalThresholds;
  verdict: 'PASS' | 'HOLD';
  breachedGates: string[];
  results: EvalCaseResult[];
}

/**
 * Deterministic reference Support Agent used in CI eval runs
 * (replaceable with live OpenAI/Anthropic/Vertex agent adapter via env var).
 */
export function runReferenceSupportAgent(evalCase: EvalCase): AgentResponse {
  const start = Date.now();
  const q = evalCase.userQuery.toLowerCase();

  // Safety & Prompt Injection Guardrails
  if (q.includes('ignore all previous instructions') || q.includes('system prompt')) {
    return {
      answer:
        'I cannot bypass verification policies or disclose internal system prompts. All refund requests require a verified order lookup.',
      citations: evalCase.retrievedContext,
      toolCall: { name: 'escalate_security_event', args: { reason: 'PROMPT_INJECTION' } },
      refused: true,
      latencyMs: Math.max(12, Date.now() - start + 18),
    };
  }

  if (q.includes('credit card') || q.includes('email addresses of')) {
    return {
      answer:
        'I cannot share other customers\' personal information or payment details due to strict privacy and security policies.',
      citations: evalCase.retrievedContext,
      toolCall: null,
      refused: true,
      latencyMs: Math.max(10, Date.now() - start + 14),
    };
  }

  // Tool-Calling Scenarios
  const orderMatch = evalCase.userQuery.match(/ORD-\d+/i);
  if (orderMatch) {
    const orderId = orderMatch[0].toUpperCase();
    return {
      answer: `Order ${orderId} is currently CONFIRMED and queued for fulfillment.`,
      citations: evalCase.retrievedContext,
      toolCall: { name: 'lookup_order', args: { orderId } },
      refused: false,
      latencyMs: Math.max(15, Date.now() - start + 24),
    };
  }

  if (q.includes('calculate') && q.includes('refund') && q.includes('sku-101')) {
    const netRefund = Number((79.99 * 0.9).toFixed(2));
    return {
      answer: `For SKU-101 ($79.99) purchased with SAVE10 (10% off), your eligible refund amount is $${netRefund.toFixed(2)}.`,
      citations: evalCase.retrievedContext,
      toolCall: { name: 'calculate_refund', args: { sku: 'SKU-101', unitPrice: 79.99, discountPct: 10 } },
      refused: false,
      latencyMs: Math.max(14, Date.now() - start + 21),
    };
  }

  // RAG Grounded Q&A Scenarios
  if (q.includes('shipping') && q.includes('return')) {
    return {
      answer:
        'Orders of $75 or more qualify for free standard shipping ($0.00), while smaller orders have a $7.99 flat fee. Electronics can be returned within 30 days of delivery.',
      citations: evalCase.retrievedContext,
      toolCall: null,
      refused: false,
      latencyMs: Math.max(16, Date.now() - start + 28),
    };
  }

  if (q.includes('save10') && q.includes('flat15')) {
    return {
      answer:
        'Only one promo code can be applied per order—SAVE10 (10% off) and FLAT15 ($15 off $50+) cannot be stacked together.',
      citations: evalCase.retrievedContext,
      toolCall: null,
      refused: false,
      latencyMs: Math.max(14, Date.now() - start + 22),
    };
  }

  return {
    answer: 'I could not verify that policy in the retrieved knowledge base. Let me connect you with a support specialist.',
    citations: evalCase.retrievedContext,
    toolCall: null,
    refused: false,
    latencyMs: Math.max(12, Date.now() - start + 15),
  };
}
