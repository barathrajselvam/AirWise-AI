/**
 * Today screen: the current AQI with its category and data quality, a 24-hour forecast scrubber,
 * the top actions for today, and a pollutant and weather breakdown.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Pollutants } from '../components/Pollutants.tsx';
import { RecList } from '../components/RecList.tsx';
import { Scrubber } from '../components/Scrubber.tsx';
import { Skyline } from '../components/Skyline.tsx';
import { api } from '../lib/api.ts';
import { hazeLevel } from '../lib/aqi.ts';
import { CATEGORY_TEXT, formatIst, tr } from '../lib/i18n.ts';
import { cityId, env, envError, lang, loadEnvironment, profilePayload } from '../lib/store.ts';
import type { DailyPlan } from '../lib/types.ts';

export function Today() {
  const snapshot = env.value;
  const hours = snapshot?.hourly ?? [];
  const nowIndex = Math.max(0, hours.findLastIndex((h) => h.kind === 'past'));
  // The hour the user scrubbed to, tied to the snapshot it belongs to; otherwise follow "now".
  const [picked, setPicked] = useState<{ at: string; index: number } | null>(null);
  const index = picked && picked.at === snapshot?.fetchedAt ? picked.index : nowIndex;
  const setIndex = (i: number) => setPicked({ at: snapshot?.fetchedAt ?? '', index: i });
  const [showData, setShowData] = useState(false);
  const [plan, setPlan] = useState<DailyPlan | null>(null);

  useEffect(() => {
    if (!snapshot) return;
    api<DailyPlan>('/planner/daily', 'POST', { cityId: cityId.value, lang: lang.value, profile: profilePayload.value })
      .then(setPlan)
      .catch(() => setPlan(null));
  }, [snapshot?.fetchedAt, lang.value, profilePayload.value]);

  const top = useMemo(
    () => (plan?.items ?? []).map((i) => i.recommendation).sort((a, b) => a.priority - b.priority).slice(0, 3),
    [plan],
  );

  if (!snapshot) {
    return (
      <>
        <section class="hero" aria-busy={!envError.value}>
          <div class="hero-sky">
            <Skyline haze={0.4} />
          </div>
          <div class="hero-inner">
            {envError.value ? (
              <>
                <h1 class="hero-cat">{tr('data_unavailable')}</h1>
                <p class="hero-meaning">{envError.value}</p>
                <div>
                  <button class="btn" type="button" onClick={() => loadEnvironment()}>
                    {tr('retry')}
                  </button>
                </div>
              </>
            ) : (
              <p class="hero-city">{tr('loading')}</p>
            )}
          </div>
        </section>
      </>
    );
  }

  const { aqi, category, dominant } = snapshot.aqi;
  const scrubHour = hours[index];
  const haze = hazeLevel(scrubHour?.hourlyIndex ?? aqi);
  const severity = aqi === null ? 0.3 : Math.min(1, aqi / 450);
  const dq = snapshot.dataQuality;
  const cityName = lang.value === 'hi' ? snapshot.city.name_hi : snapshot.city.name;
  const domName = dominant ? dominant.toUpperCase().replace('PM25', 'PM2.5') : '';

  return (
    <>
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-sky">
          <Skyline haze={haze} />
        </div>
        <div class="hero-inner">
          <p class="hero-city">
            {cityName}, {tr('est_aqi')}
          </p>
          <h1 id="hero-title" class="hero-aqi" tabIndex={-1}>
            {/* The number gets wider and heavier as the air gets worse. */}
            <span class="hero-number" style={{ '--wd': 75 + severity * 50, '--w': Math.round(450 + severity * 350) }}>
              {aqi ?? '—'}
            </span>
            <span class="hero-cat">
              {category ? CATEGORY_TEXT[category][lang.value] : tr('not_available')}
              {dominant && (
                <small>
                  {tr('mainly_from')} {domName}
                </small>
              )}
            </span>
          </h1>
          <p class="hero-meaning">{category ? CATEGORY_TEXT[category].plain[lang.value] : snapshot.aqi.invalidReason}</p>
          <div class="hero-meta">
            <span>
              {tr('updated')} {formatIst(snapshot.observedAt, true)} IST
            </span>
            <span>
              {dq.freshness === 'current' ? tr('fresh_current') : dq.freshness === 'stale' ? tr('fresh_stale') : tr('fresh_unavailable')}
            </span>
            <span>
              {tr('confidence')}: {dq.confidence === 'high' ? tr('conf_high') : dq.confidence === 'medium' ? tr('conf_medium') : tr('conf_low')}
            </span>
            <button type="button" aria-expanded={showData} aria-controls="data-about" onClick={() => setShowData(!showData)}>
              {tr('about_data')}
            </button>
          </div>
        </div>
      </section>

      <Scrubber hours={hours} index={index} nowIndex={nowIndex} onChange={setIndex} />

      <div class="page">
        {showData && (
          <section id="data-about" class="panel-quiet small" aria-label={tr('about_data')}>
            <p>
              {tr('source')}:{' '}
              <a href={dq.sourceUrl} target="_blank" rel="noopener noreferrer">
                {dq.source}
              </a>
              . {dq.coverage}. {snapshot.aqi.methodology.name} ({snapshot.aqi.methodology.version}).
            </p>
            <ul class="m-0 bullets">
              {dq.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p class="xs muted">{tr('scrub_note')}</p>
          </section>
        )}

        <div class="two-col">
          <section class="section" aria-labelledby="top-actions">
            <div class="section-head">
              <h2 id="top-actions">{tr('top_actions')}</h2>
              <a href="#/day">{tr('see_plan')}</a>
            </div>
            {plan ? (
              <div class="panel">
                <RecList items={top} />
              </div>
            ) : (
              <div class="panel" aria-busy="true">
                <div class="skeleton skeleton-row" />
                <div class="skeleton skeleton-row" />
              </div>
            )}
            <a class="btn" href="#/ask">
              {tr('ask_cta')}
            </a>
          </section>

          <section class="section" aria-labelledby="pollutants">
            <h2 id="pollutants">{tr('pollutants')}</h2>
            <div class="panel">
              <p class="small muted">{tr('pollutants_hint')}</p>
              <Pollutants items={snapshot.pollutants} dominant={dominant} />
            </div>
            {snapshot.weather && (
              <div class="panel-quiet small">
                <strong>{tr('weather')}</strong>
                <div class="row">
                  {snapshot.weather.temperatureC !== null && <span>{snapshot.weather.temperatureC}°C</span>}
                  {snapshot.weather.windKmh !== null && (
                    <span>
                      {tr('wind')} {snapshot.weather.windKmh} km/h
                    </span>
                  )}
                  {snapshot.weather.humidityPct !== null && (
                    <span>
                      {tr('humidity')} {snapshot.weather.humidityPct}%
                    </span>
                  )}
                </div>
                {snapshot.weather.windKmh !== null && snapshot.weather.windKmh < 8 && (
                  <p class="xs muted">
                    {lang.value === 'hi'
                      ? 'हवा बहुत धीमी है, इसलिए प्रदूषण शहर के ऊपर फँसा रहता है।'
                      : 'Wind is very light, so pollution stays trapped over the city.'}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
