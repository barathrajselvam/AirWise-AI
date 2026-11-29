/** List of recommendations, each with why it helps, its trade-off, and estimated impact pills. */
import { Icon, type IconName } from './Icon.tsx';
import type { LocalisedRecommendation } from '../lib/types.ts';
import type { ComponentChildren } from 'preact';

const CATEGORY_ICON: Record<LocalisedRecommendation['category'], IconName> = {
  outdoor: 'sun',
  indoor: 'window',
  travel: 'route',
  sustainability: 'leaf',
  community: 'people',
  safety: 'alert',
};

export function ImpactPills({ rec }: { rec: LocalisedRecommendation }) {
  const i = rec.impact;
  if (!i || i.co2eKg === null) return null;
  return (
    <div class="rec-impact">
      <span class="pill pill-ok">≈ {i.co2eKg} kg CO₂e</span>
      {i.savingsInr !== null && i.savingsInr > 0 && <span class="pill">≈ ₹{i.savingsInr}</span>}
      <span class="pill">± {Math.round(i.uncertainty * 100)}%</span>
    </div>
  );
}

export function RecList({ items, children }: { items: LocalisedRecommendation[]; children?: (rec: LocalisedRecommendation) => ComponentChildren }) {
  return (
    <ul class="recs">
      {items.map((rec) => (
        <li class="rec" key={rec.id} data-category={rec.category}>
          <span class="rec-mark">
            <Icon name={CATEGORY_ICON[rec.category]} />
          </span>
          <div>
            <p class="rec-title">{rec.title}</p>
            <p class="rec-why">{rec.why}</p>
            {rec.tradeoff && <p class="rec-trade">{rec.tradeoff}</p>}
            <ImpactPills rec={rec} />
            {children?.(rec)}
          </div>
        </li>
      ))}
    </ul>
  );
}
