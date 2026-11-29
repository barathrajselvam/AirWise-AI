/**
 * Ask screen: chat with the assistant. Each answer shows its safety check, which engine answered,
 * the specialist agents that ran, and the evidence behind it.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { AgentTrace } from '../components/AgentTrace.tsx';
import { RecList } from '../components/RecList.tsx';
import { api, errorText } from '../lib/api.ts';
import { formatIst, tr } from '../lib/i18n.ts';
import { cityId, lang, profilePayload } from '../lib/store.ts';
import type { AssistantAnswer } from '../lib/types.ts';

interface Turn {
  id: number;
  question: string;
  answer: AssistantAnswer | null;
  error: string | null;
}

const EXAMPLES = {
  en: ['Can my children play outside this afternoon?', 'Should I open my windows?', 'How can I clean indoor air without a purifier?', 'What is the cleanest way to commute today?', 'What can our neighbourhood do this week?'],
  hi: ['क्या बच्चे आज दोपहर बाहर खेल सकते हैं?', 'क्या खिड़कियाँ खोलूँ?', 'बिना प्यूरीफ़ायर के घर की हवा कैसे साफ़ करें?', 'आज दफ़्तर जाने का सबसे साफ़ तरीका क्या है?', 'हमारा मोहल्ला इस हफ़्ते क्या कर सकता है?'],
};

export function Ask() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [turns]);

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    const id = nextId.current++;
    const history = turns
      .filter((t) => t.answer)
      .slice(-3)
      .flatMap((t) => [
        { role: 'user' as const, text: t.question },
        { role: 'assistant' as const, text: t.answer!.answer },
      ]);
    setTurns((all) => [...all, { id, question: q, answer: null, error: null }]);
    setText('');
    setBusy(true);
    try {
      const answer = await api<AssistantAnswer>('/assistant/chat', 'POST', { message: q, cityId: cityId.value, lang: lang.value, profile: profilePayload.value, history });
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, answer } : t)));
    } catch (e) {
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, error: errorText(e) } : t)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="page page-lg">
      <header class="page-head">
        <h1 tabIndex={-1}>{tr('ask_title')}</h1>
        <p>{tr('ask_intro')}</p>
      </header>

      {turns.length === 0 && (
        <section class="section" aria-labelledby="examples">
          <h2 id="examples" class="h-sub">
            {tr('ask_examples')}
          </h2>
          <div class="chips">
            {EXAMPLES[lang.value].map((q) => (
              <button key={q} type="button" class="chip" onClick={() => send(q)}>
                {q}
              </button>
            ))}
          </div>
        </section>
      )}

      <div class="chat" aria-live="polite">
        {turns.map((t) => (
          <div key={t.id} class="stack">
            <p class="msg msg-user">{t.question}</p>
            <div class="msg msg-ai">
              <AgentTrace steps={t.answer?.steps ?? null} pending={!t.answer && !t.error} />
              {!t.answer && !t.error && <p class="muted small">{tr('thinking')}…</p>}
              {t.error && (
                <p class="error" role="alert">
                  {t.error}
                </p>
              )}
              {t.answer && <AnswerBody a={t.answer} onFollowUp={send} />}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form
        class="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label for="ask-input" class="sr-only">
          {tr('ask_title')}
        </label>
        <input id="ask-input" type="text" maxLength={1000} value={text} placeholder={tr('ask_placeholder')} autoComplete="off" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        <button class="btn" type="submit" disabled={busy || !text.trim()}>
          {tr('send')}
        </button>
      </form>
    </div>
  );
}

function AnswerBody({ a, onFollowUp }: { a: AssistantAnswer; onFollowUp: (q: string) => void }) {
  return (
    <>
      <p class="answer">{a.answer}</p>
      {a.recommendations.length > 0 && <RecList items={a.recommendations.slice(0, 3)} />}
      <div class="row xs muted">
        <span class={`pill ${a.safety.status === 'passed' ? 'pill-ok' : 'pill-warn'}`}>{a.safety.status === 'passed' ? tr('safety_passed') : tr('safety_revised')}</span>
        <span>
          {tr('answered_by')}: {a.engine === 'gemini' ? 'Gemini' : lang.value === 'hi' ? 'सत्यापित नियम' : 'verified rules'}
        </span>
        <span>
          {tr('confidence')}: {a.dataConfidence === 'high' ? tr('conf_high') : a.dataConfidence === 'medium' ? tr('conf_medium') : tr('conf_low')}
        </span>
      </div>
      <details>
        <summary>{tr('evidence')}</summary>
        <ul class="evidence">
          {a.evidence.map((e, i) => (
            <li key={i}>
              <span>
                <strong>{e.label}:</strong> {e.value}
              </span>
              <span class="xs muted">
                {e.source}
                {e.observedAt ? `, ${formatIst(e.observedAt, true)} IST` : ''}
                {e.kind === 'forecast' ? (lang.value === 'hi' ? ' (पूर्वानुमान)' : ' (forecast)') : e.kind === 'model_estimate' ? (lang.value === 'hi' ? ' (मॉडल अनुमान)' : ' (model estimate)') : ''}
              </span>
            </li>
          ))}
          {a.limitations.map((l) => (
            <li key={l} class="muted">
              {l}
            </li>
          ))}
          {a.safety.notes.map((n) => (
            <li key={n} class="muted">
              {n}
            </li>
          ))}
        </ul>
      </details>
      {a.followUps.length > 0 && (
        <div class="chips">
          {a.followUps.map((q) => (
            <button key={q} type="button" class="chip" onClick={() => onFollowUp(q)}>
              {q}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
