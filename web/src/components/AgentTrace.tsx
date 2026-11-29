/** Shows which specialist agents handled a question, in order, with their status and timing. */
import { useEffect, useState } from 'preact/hooks';
import { lang } from '../lib/store.ts';
import type { AssistantStep } from '../lib/types.ts';

const NAMES: Record<AssistantStep['agent'], { en: string; hi: string }> = {
  router: { en: 'Understand question', hi: 'प्रश्न समझना' },
  environmental: { en: 'Air data', hi: 'वायु डेटा' },
  forecast: { en: 'Forecast', hi: 'पूर्वानुमान' },
  exposure: { en: 'Exposure', hi: 'संपर्क' },
  lifestyle: { en: 'Your household', hi: 'आपका परिवार' },
  mobility: { en: 'Travel', hi: 'सफ़र' },
  indoor: { en: 'Indoor air', hi: 'घर की हवा' },
  sustainability: { en: 'Sustainability', hi: 'स्थिरता' },
  impact: { en: 'Impact', hi: 'प्रभाव' },
  community: { en: 'Community', hi: 'समुदाय' },
  composer: { en: 'Write answer', hi: 'जवाब लिखना' },
  safety: { en: 'Safety check', hi: 'सुरक्षा जाँच' },
};

/**
 * Shows which specialists handled a question. While waiting, nodes pulse; once the
 * answer arrives they light up in the order they actually ran.
 */
export function AgentTrace({ steps, pending }: { steps: AssistantStep[] | null; pending: boolean }) {
  const [lit, setLit] = useState(0);
  const order: AssistantStep[] = steps ?? [
    { agent: 'router', status: 'success', ms: 0 },
    { agent: 'environmental', status: 'success', ms: 0 },
    { agent: 'composer', status: 'success', ms: 0 },
    { agent: 'safety', status: 'passed', ms: 0 },
  ];

  useEffect(() => {
    if (!steps) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setLit(steps.length);
      return;
    }
    setLit(0);
    const id = setInterval(() => setLit((n) => (n >= steps.length ? (clearInterval(id), n) : n + 1)), 160);
    return () => clearInterval(id);
  }, [steps]);

  return (
    <div class="trace" aria-label={lang.value === 'hi' ? 'उपयोग किए गए विशेषज्ञ' : 'Specialists used'}>
      {order.map((s, i) => {
        const state = pending ? 'running' : i < lit ? (s.status === 'revised' ? 'revised' : 'done') : 'idle';
        return (
          <span key={`${s.agent}-${i}`} class="contents">
            {i > 0 && <span class="trace-link" aria-hidden="true" />}
            <span class="trace-node" data-state={state}>
              {NAMES[s.agent][lang.value]}
            </span>
          </span>
        );
      })}
    </div>
  );
}
