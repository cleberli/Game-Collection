export type ModerationDecision = {
  ok: boolean;
  action: 'allow' | 'review' | 'block' | 'skip' | 'error';
  reason?: string;
};

function enabled(): boolean {
  const raw = (process.env.MODERATION_ENABLED ?? '1').trim().toLowerCase();
  return raw !== '0' && raw !== 'false' && raw !== 'off' && raw !== 'no';
}

function failOpen(): boolean {
  const raw = (process.env.MODERATION_FAIL_OPEN ?? '1').trim().toLowerCase();
  return raw !== '0' && raw !== 'false' && raw !== 'off' && raw !== 'no';
}

function baseUrl(): string {
  return (process.env.MODERATION_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
}

/** 调本地文字审核。关闭开关或服务不可达（默认 fail-open）时放行，方便随时停用。 */
export async function moderateText(input: {
  itemId: string;
  content: string;
  source?: string;
}): Promise<ModerationDecision> {
  if (!enabled()) return { ok: true, action: 'skip' };

  const content = input.content.trim();
  if (!content) return { ok: true, action: 'allow' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${baseUrl()}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        item: {
          item_id: input.itemId,
          content,
          source: input.source ?? 'community',
        },
        audit: false,
      }),
    });
    if (!response.ok) {
      if (failOpen()) return { ok: true, action: 'error', reason: `http_${response.status}` };
      return { ok: false, action: 'error', reason: 'mod_down' };
    }
    const data = (await response.json()) as { final_action?: string };
    const action = (data.final_action ?? 'allow') as ModerationDecision['action'];
    if (action === 'block' || action === 'review') {
      return { ok: false, action, reason: 'moderated' };
    }
    return { ok: true, action: 'allow' };
  } catch (error) {
    console.warn('[moderation] unavailable', error);
    if (failOpen()) return { ok: true, action: 'error', reason: 'unreachable' };
    return { ok: false, action: 'error', reason: 'mod_down' };
  } finally {
    clearTimeout(timer);
  }
}
