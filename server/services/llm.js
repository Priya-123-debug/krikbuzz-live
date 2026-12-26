// A client for any OpenAI-compatible LLM. Returns null instead of throwing, because
// every caller has a non-AI fallback: the match must go on when the AI is down or used up.
export function createLlm({ apiKey, baseUrl, model, dailyLimit, perMinuteLimit }, fetchFn = fetch) {
  const usage = { day: '', today: 0, minute: 0, thisMinute: 0 };

  // Commentary is optional, so it may use only part of the budget. The rest is kept for fans.
  function takeFromBudget(share) {
    const day = new Date().toISOString().slice(0, 10);
    const minute = Math.floor(Date.now() / 60_000);
    if (usage.day !== day) Object.assign(usage, { day, today: 0 });
    if (usage.minute !== minute) Object.assign(usage, { minute, thisMinute: 0 });
    if (usage.today >= dailyLimit * share || usage.thisMinute >= perMinuteLimit * share) return false;
    usage.today += 1;
    usage.thisMinute += 1;
    return true;
  }

  return {
    enabled: Boolean(apiKey),

    async complete({ system, user, maxTokens = 400, timeoutMs = 8000, budgetShare = 1 }) {
      if (!apiKey || !takeFromBudget(budgetShare)) return null;
      try {
        const res = await fetchFn(`${baseUrl}/chat/completions`, {
          method: 'POST',
          signal: AbortSignal.timeout(timeoutMs),
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            ...(model.includes('gpt-oss') && { reasoning_effort: 'low' }),
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return data.choices?.[0]?.message?.content?.trim() || null;
      } catch (err) {
        console.warn('[llm] using fallback:', err.message);
        return null;
      }
    },
  };
}
