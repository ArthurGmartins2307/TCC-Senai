/**
 * Fato ou Farsa - Cliente Confiável Google Gemini (Server-side)
 * Gerencia classificação detalhada de erros 429 (cota diária vs. limite por minuto/tokens),
 * retry com backoff exponencial + jitter apenas para erros transitórios, e timeout seguro.
 */

import { GoogleGenAI } from '@google/genai';

export const GEMINI_ACTIVE_MODEL = 'gemini-4-hydrogen';

export type GeminiErrorCode =
  | 'missing_api_key'
  | 'daily_quota_exceeded'
  | 'rate_limit_exceeded'
  | 'invalid_api_key'
  | 'model_not_found'
  | 'timeout'
  | 'gemini_unavailable';

export interface ParsedGeminiError {
  errorCode: GeminiErrorCode;
  httpStatus: number;
  retryable: boolean;
  retryAfterSeconds?: number;
  userMessage: string;
  quotaSummary?: {
    quotaCategory: 'daily_requests' | 'rpm_or_tpm' | 'quota_exhausted' | 'unknown';
    quotaMetric?: string;
    quotaId?: string;
    quotaLimit?: string;
  };
  rawMessage: string;
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDurationSeconds(raw: any): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.ceil(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const secMatch = trimmed.match(/^(\d+(?:\.\d+)?)s$/i);
    if (secMatch) {
      return Math.max(1, Math.ceil(Number(secMatch[1])));
    }
    const hmsMatch = trimmed.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
    if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
      const hours = Number(hmsMatch[1] || 0);
      const mins = Number(hmsMatch[2] || 0);
      const secs = Number(hmsMatch[3] || 0);
      const total = Math.ceil(hours * 3600 + mins * 60 + secs);
      if (total > 0) return total;
    }
  }
  return undefined;
}

function extractEmbeddedJson(rawMessage: string): Record<string, any> | null {
  const firstBrace = rawMessage.indexOf('{');
  if (firstBrace === -1) return null;
  try {
    return JSON.parse(rawMessage.slice(firstBrace));
  } catch {
    return null;
  }
}

export function formatRetryWaitLabel(seconds?: number): string {
  if (!seconds || seconds <= 0) return 'alguns instantes';
  if (seconds < 90) return `${seconds}s`;
  const mins = Math.ceil(seconds / 60);
  if (mins < 90) return `cerca de ${mins} minuto(s)`;
  const hours = Math.round((seconds / 3600) * 10) / 10;
  return `cerca de ${hours}h`;
}

export function parseGeminiApiError(err: any): ParsedGeminiError {
  const rawMessage = String(err?.message || err || 'Erro desconhecido na API Gemini').trim();
  const statusFromErr = Number(err?.status || err?.statusCode || 0);
  const embedded = extractEmbeddedJson(rawMessage);
  const rpcError = embedded?.error && typeof embedded.error === 'object' ? embedded.error : embedded;

  const rpcCode = Number(rpcError?.code || statusFromErr || 0);
  const rpcStatus = String(rpcError?.status || '').toUpperCase();
  const rpcMsg = String(rpcError?.message || rawMessage);
  const lowerMsg = rpcMsg.toLowerCase();

  // Timeout explícito
  if (rawMessage === 'TIMEOUT' || err?.name === 'AbortError' || lowerMsg.includes('timed out')) {
    return {
      errorCode: 'timeout',
      httpStatus: 504,
      retryable: true,
      userMessage: 'A verificação por IA (Gemini) excedeu o tempo limite de resposta.',
      rawMessage,
    };
  }

  // Extrair detalhes estruturados do Google RPC (QuotaFailure / RetryInfo)
  const details: Array<Record<string, any>> = Array.isArray(rpcError?.details) ? rpcError.details : [];
  let retryAfterSeconds: number | undefined;
  let quotaMetric: string | undefined;
  let quotaId: string | undefined;
  let quotaLimit: string | undefined;
  let quotaDescription = '';

  for (const d of details) {
    const t = String(d?.['@type'] || '');
    if (t.includes('RetryInfo') && d.retryDelay) {
      retryAfterSeconds = parseDurationSeconds(d.retryDelay);
    }
    if (t.includes('QuotaFailure') && Array.isArray(d.violations) && d.violations.length > 0) {
      const v = d.violations[0];
      quotaMetric = v.quotaMetric ? String(v.quotaMetric) : undefined;
      quotaId = v.quotaId ? String(v.quotaId) : undefined;
      quotaLimit = v.quotaValue !== undefined ? String(v.quotaValue) : undefined;
      quotaDescription = String(v.description || '');
    }
  }

  if (!retryAfterSeconds) {
    const inlineRetry = rpcMsg.match(/retry in\s+([^\s.]+)/i);
    if (inlineRetry) {
      retryAfterSeconds = parseDurationSeconds(inlineRetry[1]);
    }
  }

  // HTTP 429 / RESOURCE_EXHAUSTED
  if (
    rpcCode === 429 ||
    rpcStatus === 'RESOURCE_EXHAUSTED' ||
    lowerMsg.includes('429') ||
    lowerMsg.includes('resource_exhausted') ||
    lowerMsg.includes('exceeded your current quota')
  ) {
    const combinedQuotaText = `${quotaId || ''} ${quotaMetric || ''} ${quotaDescription} ${rpcMsg}`.toLowerCase();
    const isDailyExhausted =
      combinedQuotaText.includes('perday') ||
      combinedQuotaText.includes('per day') ||
      (retryAfterSeconds !== undefined && retryAfterSeconds > 120);

    if (isDailyExhausted) {
      const limitNote = quotaLimit ? ` (limite diário: ${quotaLimit} requisições)` : '';
      const resetNote = retryAfterSeconds ? ` Reinício previsto em ${formatRetryWaitLabel(retryAfterSeconds)}.` : '';
      return {
        errorCode: 'daily_quota_exceeded',
        httpStatus: 429,
        retryable: false,
        retryAfterSeconds,
        userMessage: `Cota diária gratuita da API Gemini atingida${limitNote}. A verificação por IA não pôde ser concluída.${resetNote}`,
        quotaSummary: {
          quotaCategory: 'daily_requests',
          quotaMetric,
          quotaId,
          quotaLimit,
        },
        rawMessage,
      };
    }

    const isTokenLimit = combinedQuotaText.includes('token');
    return {
      errorCode: 'rate_limit_exceeded',
      httpStatus: 429,
      retryable: true,
      retryAfterSeconds: retryAfterSeconds ?? 3,
      userMessage: isTokenLimit
        ? 'Limite temporário de tokens por minuto (TPM) da API Gemini excedido. Tente novamente em instantes.'
        : 'Limite temporário de requisições por minuto (RPM) da API Gemini excedido. Tente novamente em instantes.',
      quotaSummary: {
        quotaCategory: 'rpm_or_tpm',
        quotaMetric,
        quotaId,
        quotaLimit,
      },
      rawMessage,
    };
  }

  // Chave inválida ou sem permissão (400 API_KEY_INVALID / 401 / 403)
  if (
    rpcCode === 401 ||
    rpcCode === 403 ||
    rpcStatus === 'PERMISSION_DENIED' ||
    rpcStatus === 'UNAUTHENTICATED' ||
    lowerMsg.includes('api_key_invalid') ||
    lowerMsg.includes('api key not valid') ||
    lowerMsg.includes('permission_denied')
  ) {
    return {
      errorCode: 'invalid_api_key',
      httpStatus: rpcCode === 403 ? 403 : 401,
      retryable: false,
      userMessage: 'A chave GEMINI_API_KEY configurada no servidor foi rejeitada ou não possui permissão para este modelo.',
      rawMessage,
    };
  }

  // Modelo não encontrado / não suportado (404)
  if (rpcCode === 404 || rpcStatus === 'NOT_FOUND' || lowerMsg.includes('not found for api version')) {
    return {
      errorCode: 'model_not_found',
      httpStatus: 404,
      retryable: false,
      userMessage: `O modelo Gemini configurado (${GEMINI_ACTIVE_MODEL}) não está disponível no endpoint atual.`,
      rawMessage,
    };
  }

  // Erros transitórios de servidor / rede (500, 502, 503, 504)
  const isTransientServer =
    rpcCode >= 500 ||
    rpcStatus === 'UNAVAILABLE' ||
    rpcStatus === 'INTERNAL' ||
    lowerMsg.includes('econnreset') ||
    lowerMsg.includes('etimedout') ||
    lowerMsg.includes('fetch failed') ||
    lowerMsg.includes('unavailable');

  return {
    errorCode: 'gemini_unavailable',
    httpStatus: rpcCode >= 500 && rpcCode <= 599 ? rpcCode : 503,
    retryable: isTransientServer,
    userMessage: 'O serviço do Google Gemini está temporariamente indisponível para concluir a verificação.',
    rawMessage,
  };
}

export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return await Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), ms)),
  ]);
}

export async function callGeminiWithRetry<T>(
  operation: () => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    timeoutMs?: number;
    sleepFn?: (ms: number) => Promise<void>;
    onRetry?: (attempt: number, delayMs: number, parsed: ParsedGeminiError) => void;
  }
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2;
  const baseDelayMs = options?.baseDelayMs ?? 1200;
  const maxDelayMs = options?.maxDelayMs ?? 10000;
  const timeoutMs = options?.timeoutMs ?? 20000;
  const sleep = options?.sleepFn ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  let attempt = 0;
  while (true) {
    try {
      return await withTimeout(operation(), timeoutMs);
    } catch (err: any) {
      const parsed = parseGeminiApiError(err);
      if (!parsed.retryable || attempt >= maxRetries) {
        const wrapped: any = new Error(parsed.rawMessage);
        wrapped.parsedGeminiError = parsed;
        throw wrapped;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
      const serverHintMs =
        parsed.retryAfterSeconds && parsed.retryAfterSeconds <= 15
          ? parsed.retryAfterSeconds * 1000
          : 0;
      const jitterMs = Math.floor(Math.random() * 250);
      const waitMs = Math.min(maxDelayMs, Math.max(expDelay, serverHintMs) + jitterMs);

      attempt += 1;
      options?.onRetry?.(attempt, waitMs, parsed);
      await sleep(waitMs);
    }
  }
}
