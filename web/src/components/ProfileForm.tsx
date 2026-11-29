/**
 * Household routine form (who lives there, commute, schedule, budget, cooking fuel, heating) used to
 * personalise plans and answers. Asks only whether someone is sensitive to smog, never for diagnoses.
 */
import { useState } from 'preact/hooks';
import { L, modeLabel, tr } from '../lib/i18n.ts';
import type { Profile } from '../lib/types.ts';

interface Props {
  value: Profile;
  onSave: (p: Profile) => Promise<void> | void;
  readOnly?: boolean;
}

/** Household routine and constraints. No medical questions: sensitivity is optional and general. */
export function ProfileForm({ value, onSave, readOnly }: Props) {
  const [p, setP] = useState<Profile>(value);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setSaved(false);
    setP({ ...p, [k]: v });
  };

  return (
    <form
      class="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        await onSave(p);
        setSaved(true);
      }}
    >
      <fieldset disabled={readOnly} class="stack">
        <legend class="sr-only">{tr('plan_profile')}</legend>
        <div class="grid-2">
          <div class="field">
            <label for="pf-size">{L('People at home', 'घर में लोग')}</label>
            <input id="pf-size" type="number" min={1} max={20} value={p.householdSize} onInput={(e) => set('householdSize', Number((e.target as HTMLInputElement).value) || 1)} />
          </div>
          <div class="field">
            <label for="pf-mode">{L('Usual commute', 'आमतौर पर आना-जाना')}</label>
            <select id="pf-mode" value={p.commuteMode} onChange={(e) => set('commuteMode', (e.target as HTMLSelectElement).value as Profile['commuteMode'])}>
              {(['car', 'two_wheeler', 'auto', 'bus', 'metro', 'walk', 'cycle', 'none'] as const).map((m) => (
                <option key={m} value={m}>
                  {modeLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <div class="field">
            <label for="pf-km">{L('One-way distance (km)', 'एक तरफ़ की दूरी (किमी)')}</label>
            <input id="pf-km" type="number" min={0} max={200} step={0.5} value={p.commuteKm} onInput={(e) => set('commuteKm', Number((e.target as HTMLInputElement).value) || 0)} />
          </div>
          <div class="field">
            <label for="pf-start">{L('Leave for work at', 'काम के लिए निकलने का समय')}</label>
            <input id="pf-start" type="time" value={p.workStart} onInput={(e) => set('workStart', (e.target as HTMLInputElement).value || '09:30')} />
          </div>
          <div class="field">
            <label for="pf-end">{L('Head home at', 'घर लौटने का समय')}</label>
            <input id="pf-end" type="time" value={p.workEnd} onInput={(e) => set('workEnd', (e.target as HTMLInputElement).value || '18:00')} />
          </div>
          <div class="field">
            <label for="pf-budget">{L('Budget for clean-air items', 'साफ़ हवा के सामान का बजट')}</label>
            <select id="pf-budget" value={p.budget} onChange={(e) => set('budget', (e.target as HTMLSelectElement).value as Profile['budget'])}>
              <option value="none">{L('Nothing extra', 'कोई अतिरिक्त नहीं')}</option>
              <option value="low">{L('Under ₹2,000', '₹2,000 से कम')}</option>
              <option value="medium">{L('₹2,000–10,000', '₹2,000–10,000')}</option>
              <option value="high">{L('Over ₹10,000', '₹10,000 से ज़्यादा')}</option>
            </select>
          </div>
          <div class="field">
            <label for="pf-fuel">{L('Cooking fuel', 'खाना पकाने का ईंधन')}</label>
            <select id="pf-fuel" value={p.cookingFuel} onChange={(e) => set('cookingFuel', (e.target as HTMLSelectElement).value as Profile['cookingFuel'])}>
              <option value="lpg">LPG</option>
              <option value="png">{L('Piped gas (PNG)', 'पाइप गैस (PNG)')}</option>
              <option value="induction">{L('Induction / electric', 'इंडक्शन / बिजली')}</option>
              <option value="biomass">{L('Wood, dung or crop waste', 'लकड़ी, उपले या फसल अवशेष')}</option>
              <option value="kerosene">{L('Kerosene', 'केरोसिन')}</option>
            </select>
          </div>
          <div class="field">
            <label for="pf-heat">{L('Winter heating', 'सर्दियों में गर्मी')}</label>
            <select id="pf-heat" value={p.heating} onChange={(e) => set('heating', (e.target as HTMLSelectElement).value as Profile['heating'])}>
              <option value="none">{L('None', 'कोई नहीं')}</option>
              <option value="electric">{L('Electric heater', 'बिजली का हीटर')}</option>
              <option value="gas">{L('Gas heater', 'गैस हीटर')}</option>
              <option value="coal_wood">{L('Angithi, coal or wood', 'अंगीठी, कोयला या लकड़ी')}</option>
            </select>
          </div>
        </div>
        <div class="grid-2">
          <label class="check">
            <input type="checkbox" checked={p.hasChildren} onChange={(e) => set('hasChildren', (e.target as HTMLInputElement).checked)} />
            {L('Children at home', 'घर में बच्चे')}
          </label>
          <label class="check">
            <input type="checkbox" checked={p.schoolRun} onChange={(e) => set('schoolRun', (e.target as HTMLInputElement).checked)} />
            {L('Morning school run', 'सुबह स्कूल छोड़ना')}
          </label>
          <label class="check">
            <input type="checkbox" checked={p.hasOlderAdults} onChange={(e) => set('hasOlderAdults', (e.target as HTMLInputElement).checked)} />
            {L('Older adults at home', 'घर में बुज़ुर्ग')}
          </label>
          <label class="check">
            <input type="checkbox" checked={p.hasSensitiveMember} onChange={(e) => set('hasSensitiveMember', (e.target as HTMLInputElement).checked)} />
            {L('Someone is sensitive to smoke or smog (optional)', 'कोई धुएँ या स्मॉग से संवेदनशील है (वैकल्पिक)')}
          </label>
          <label class="check">
            <input type="checkbox" checked={p.hasPurifier} onChange={(e) => set('hasPurifier', (e.target as HTMLInputElement).checked)} />
            {L('We have an air purifier', 'हमारे पास एयर प्यूरीफ़ायर है')}
          </label>
        </div>
      </fieldset>
      {!readOnly && (
        <div class="row">
          <button class="btn" type="submit">
            {tr('save')}
          </button>
          {saved && <span role="status" class="small muted">{tr('saved')}</span>}
        </div>
      )}
    </form>
  );
}
