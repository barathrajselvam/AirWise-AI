/**
 * Assistant analytics: number of questions, average latency, how many Gemini answered and how many
 * the safety check revised, questions by intent, and plan feedback. Only counts and timings are
 * stored; conversation text never is.
 */

import { useLoad } from './useLoad.ts';

export function Agents() {
  const [d] = useLoad<{
    window: string;
    totals: { runs: number; avgLatencyMs: number; llmRuns: number; revised: number };
    byIntent: Array<{ intent: string; n: number; avgMs: number }>;
    feedback: Array<{ action: string; n: number }>;
  }>('/admin/agents/metrics');
  if (!d) return <div class="skeleton skeleton-card" />;
  const max = Math.max(1, ...d.byIntent.map((i) => i.n));
  return (
    <div class="stack">
      <div class="panel">
        <div class="stats">
          <div class="stat">
            <strong>{d.totals.runs}</strong>
            <span class="small muted">Questions ({d.window})</span>
          </div>
          <div class="stat">
            <strong>{d.totals.avgLatencyMs} ms</strong>
            <span class="small muted">Average response</span>
          </div>
          <div class="stat">
            <strong>{d.totals.llmRuns}</strong>
            <span class="small muted">Answered by Gemini</span>
          </div>
          <div class="stat">
            <strong>{d.totals.revised}</strong>
            <span class="small muted">Drafts replaced by safety check</span>
          </div>
        </div>
      </div>
      <div class="panel">
        <h2>Questions by intent</h2>
        {d.byIntent.map((i) => (
          <div class="meter" key={i.intent}>
            <span class="row row-between">
              <span>{i.intent.replace('_', ' ')}</span>
              <span>
                {i.n}, {i.avgMs} ms
              </span>
            </span>
            <span class="meter-track" aria-hidden="true">
              <span class="meter-fill grow-x" style={{ display: 'block', '--pct': `${(i.n / max) * 100}%` }} />
            </span>
          </div>
        ))}
        {d.feedback.length > 0 && (
          <p class="small">
            Recommendation feedback: {d.feedback.map((f) => `${f.action.replace('recommendation.', '')} ${f.n}`).join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}
