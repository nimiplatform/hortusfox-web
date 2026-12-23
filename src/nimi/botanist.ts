import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import type {
  HortusFoxLiveSnapshot,
  HortusFoxPlant,
  HortusFoxPlantLogEntry,
} from '../hortusfox/types';
import {
  getAccountEpoch,
  getRequireRuntimeFn,
  HORTUSFOX_AI_MAX_TOKENS,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  SLOT_BOTANIST,
  type RequireRuntimeFn,
} from './runtime';

export const BOTANIST_SAFETY_NOTICE =
  'Advisory plant care guidance — AI Plant Care Advisor reviews your live HortusFox plant records and logs without modifying or deleting server records.';

export const BOTANIST_QUICK_PROMPTS = [
  {
    id: 'diagnose-plant',
    label: 'Diagnose plant health',
    prompt:
      'Review the selected plant species, watering history, and recent care logs to diagnose leaf symptoms and suggest a practical recovery plan.',
  },
  {
    id: 'weekly-routine',
    label: 'Build watering schedule',
    prompt:
      'Review all open HortusFox tasks and plants to prioritize today’s watering, misting, and fertilizing checklist.',
  },
] as const;

export type BotanistStreamResult =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'canceled'; readonly text: string }
  | { readonly status: 'connection-required' }
  | { readonly status: 'failed'; readonly message: string; readonly text: string };

export interface StreamBotanistAdviceOptions {
  readonly prompt: string;
  readonly snapshot: HortusFoxLiveSnapshot | null;
  readonly selectedPlant: HortusFoxPlant | null;
  readonly plantLogs: readonly HortusFoxPlantLogEntry[];
  readonly serverOrigin?: string | null;
  readonly signal?: AbortSignal;
  readonly onDelta?: (chunk: string, fullText: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}

export function buildBotanistMessages(
  options: Pick<
    StreamBotanistAdviceOptions,
    'prompt' | 'snapshot' | 'selectedPlant' | 'plantLogs' | 'serverOrigin'
  >,
): readonly NimiLocalAppTextMessage[] {
  const context = {
    serverOrigin: options.serverOrigin ?? null,
    selectedPlant: options.selectedPlant
      ? {
          id: options.selectedPlant.id,
          name: options.selectedPlant.name,
          scientific_name: options.selectedPlant.scientific_name ?? null,
          last_watered: options.selectedPlant.last_watered ?? null,
          last_repotted: options.selectedPlant.last_repotted ?? null,
          last_fertilised: options.selectedPlant.last_fertilised ?? null,
          health_state: options.selectedPlant.health_state ?? null,
          notes: options.selectedPlant.notes ?? null,
        }
      : null,
    recentCareLogs: options.plantLogs.slice(0, 15).map((l) => ({
      date: l.created_at ?? null,
      content: l.content,
    })),
    openTasks: (options.snapshot?.tasks ?? []).slice(0, 15).map((t) => ({
      title: t.title,
      due_date: t.due_date ?? null,
    })),
    plantCount: options.snapshot?.plants.length ?? 0,
  };

  return [
    {
      role: 'system',
      text: [
        'You are the HortusFox AI Plant Care Advisor.',
        'Provide practical, safe horticultural guidance grounded in the live HortusFox plant profiles and care logs.',
        'Include pet-toxicity notes when relevant and never claim to have edited or deleted HortusFox server data.',
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `Question: ${options.prompt.trim() || BOTANIST_QUICK_PROMPTS[0].prompt}`,
        '',
        'Live HortusFox Garden Context:',
        JSON.stringify(context, null, 2),
      ].join('\n'),
    },
  ];
}

export async function streamBotanistAdvice(
  options: StreamBotanistAdviceOptions,
): Promise<BotanistStreamResult> {
  const startEpoch = getAccountEpoch();
  const requireFn = getRequireRuntimeFn(options.requireRuntimeFn);
  const runtime = await requireFn({
    feature: 'AI Plant Care Advisor',
    action: 'ai',
    slotId: SLOT_BOTANIST,
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (startEpoch !== getAccountEpoch()) return { status: 'canceled', text: '' };
  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required' };
  }

  const { scope } = runtime;
  if (options.signal?.aborted || scope.signal.aborted) return { status: 'canceled', text: '' };

  const turnInput: NimiLocalAppTextTurnInput = {
    selection: { slotId: SLOT_BOTANIST },
    messages: buildBotanistMessages(options),
    maxTokens: HORTUSFOX_AI_MAX_TOKENS,
    temperature: 0.3,
  };

  let fullText = '';
  let aborted = false;
  let cancelStreamFn: (() => Promise<void>) | null = null;

  const cancelStream = () => {
    if (aborted) return;
    aborted = true;
    void cancelStreamFn?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(cancelStream);
  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    const stream = await scope.client.ai.text.streamTurn(turnInput);
    cancelStreamFn = () => Promise.resolve(stream.cancel());

    if (aborted || startEpoch !== getAccountEpoch() || options.signal?.aborted || scope.signal.aborted) {
      await Promise.resolve(stream.cancel()).catch(() => undefined);
      return { status: 'canceled', text: fullText };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (aborted || startEpoch !== getAccountEpoch() || options.signal?.aborted || scope.signal.aborted) {
        await Promise.resolve(stream.cancel()).catch(() => undefined);
        return { status: 'canceled', text: fullText };
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        options.onDelta?.(event.text, fullText);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI Plant Care Advisor failed'}${hint}`,
          text: fullText,
        };
      } else if (event.type === 'completed') {
        return startEpoch !== getAccountEpoch()
          ? { status: 'canceled', text: '' }
          : { status: 'completed', text: fullText };
      }
    }
    return aborted || startEpoch !== getAccountEpoch()
      ? { status: 'canceled', text: '' }
      : { status: 'completed', text: fullText };
  } catch (error) {
    if (aborted || startEpoch !== getAccountEpoch() || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: fullText };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      text: fullText,
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}
