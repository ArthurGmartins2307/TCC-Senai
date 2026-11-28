/**
 * Fato ou Farsa - Serviço de Comunicação com a API Central (TikTok via Apify & Gemini)
 * Conexão com rotas do backend: /api/status, /api/integrations/apify/status,
 * /api/tiktok/investigations, /api/tiktok/profile, /api/verify-claims e /api/analyze.
 */

import {
  TikTokProfile,
  TikTokVideo,
  StatisticalSummary,
  AIAnalysisResult,
  FactCheckResult,
  SystemStatus,
  ApifyStatus,
  InvestigationMode,
  InvestigationProgressState,
} from '../types';

export class ApiClientError extends Error {
  errorCode?: string;
  statusCode?: number;
  details?: Record<string, any>;

  constructor(message: string, errorCode?: string, statusCode?: number, details?: Record<string, any>) {
    super(message);
    this.name = 'ApiClientError';
    this.errorCode = errorCode;
    this.statusCode = statusCode;
    this.details = details;
  }
}

async function safeJsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const rawText = await res.text();

  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    const preview = rawText.slice(0, 80).replace(/\s+/g, ' ').trim();
    if (!res.ok) {
      throw new ApiClientError(
        `Servidor retornou status ${res.status}: ${preview || 'resposta não-JSON'}`,
        'http_error',
        res.status
      );
    }
    throw new ApiClientError(
      `Resposta do backend em formato inesperado (não é JSON): ${preview}`,
      'invalid_json'
    );
  }

  if (!res.ok) {
    const errorMsg =
      data?.message ||
      data?.error ||
      data?.detail ||
      `Erro na resposta do servidor: status ${res.status}`;
    throw new ApiClientError(
      typeof errorMsg === 'string' ? errorMsg : `Erro ${res.status}`,
      data?.errorCode,
      res.status,
      data?.details
    );
  }

  return data as T;
}

export function detectTikTokInputKind(rawInput: string): {
  valid: boolean;
  detectedMode?: InvestigationMode;
  label?: string;
  errorMessage?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) return { valid: false };

  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    trimmed.includes('/') ||
    (trimmed.includes('.') &&
      ['.com', '.br', '.org', '.net', '.io', '.ly', '.me'].some((tld) =>
        trimmed.toLowerCase().includes(tld)
      ));

  if (looksLikeUrl) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
      const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
      const allowed = ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'];
      if (!allowed.includes(host)) {
        return {
          valid: false,
          errorMessage: 'URL não reconhecida como domínio oficial do TikTok.',
        };
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || (parts.length >= 2 && parts[0].toLowerCase() === 't')) {
        return {
          valid: true,
          detectedMode: 'video',
          label: 'Link encurtado de vídeo do TikTok',
        };
      }
      if (parts.some((p) => p === 'video' || p === 'photo')) {
        return {
          valid: true,
          detectedMode: 'video',
          label: 'URL de vídeo individual do TikTok',
        };
      }
      const userPart = parts.find((p) => p.startsWith('@'));
      if (userPart) {
        return {
          valid: true,
          detectedMode: 'profile',
          label: `URL de perfil (${userPart})`,
        };
      }
      return {
        valid: false,
        errorMessage: 'Não foi possível identificar @usuário ou vídeo nesta URL do TikTok.',
      };
    } catch {
      return { valid: false, errorMessage: 'Formato de URL inválido.' };
    }
  }

  if (/^\d{15,22}$/.test(trimmed)) {
    return {
      valid: true,
      detectedMode: 'video',
      label: `ID de vídeo (${trimmed})`,
    };
  }

  const cleanUser = trimmed.replace(/^@+/, '').replace(/\/+$/, '');
  if (/^[a-zA-Z0-9._]{1,24}$/.test(cleanUser)) {
    return {
      valid: true,
      detectedMode: 'profile',
      label: `Perfil público @${cleanUser}`,
    };
  }

  return {
    valid: false,
    errorMessage: 'Use um @usuário válido ou cole uma URL pública do TikTok.',
  };
}

function buildUnavailableAiResult(err: any): AIAnalysisResult {
  const errorCode = err instanceof ApiClientError ? err.errorCode : undefined;
  const rawMsg =
    err?.message ||
    'A verificação por Inteligência Artificial (Gemini) não pôde ser concluída no momento.';

  return {
    aiAvailable: false,
    status: 'unavailable',
    errorCode,
    errorMessage: rawMsg,
    classification: 'Dados insuficientes para concluir',
    confidenceScore: 0,
    confidenceLevel: 'Baixa',
    evidenceSummary: `A verificação por Inteligência Artificial (Gemini) não pôde ser concluída: ${rawMsg}`,
    supportingObservations: [],
    alternativeExplanations: [],
    limitations: [
      rawMsg,
      'Nenhuma classificação automática por IA foi gerada para este relatório.',
    ],
    recommendedNextSteps: [
      'Os dados públicos e métricas coletados via Apify permanecem preservados acima.',
      'Tente reavaliar com IA novamente mais tarde ou verifique os limites da chave GEMINI_API_KEY.',
    ],
    analyzedAspects: [],
    investigatedAt: new Date().toLocaleString('pt-BR'),
    modelUsed: 'Gemini Indisponível',
    requiresOfficialReport: false,
  };
}

export async function requestAiAnalysis(
  profile: TikTokProfile,
  posts: TikTokVideo[],
  statistics: StatisticalSummary
): Promise<AIAnalysisResult> {
  try {
    return await safeJsonFetch<AIAnalysisResult>('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        profile,
        posts,
        statistics,
      }),
    });
  } catch (err: any) {
    return buildUnavailableAiResult(err);
  }
}

export async function requestFactCheck(
  caption: string,
  topic: string = 'Geral',
  profileName?: string
): Promise<FactCheckResult> {
  return await safeJsonFetch<FactCheckResult>('/api/verify-claims', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      caption,
      topic,
      profileName,
    }),
  });
}

export async function fetchTikTokProfileData(
  usernameOrUrl: string,
  manualTranscript?: string,
  options?: { mode?: 'auto' | InvestigationMode; videoLimit?: number }
): Promise<{
  mode?: InvestigationMode;
  source: 'apify_api' | 'sandbox_dataset' | 'manual_input';
  isLiveApi: boolean;
  statusMessage: string;
  retrievedAt: string;
  profile: TikTokProfile;
  posts: TikTokVideo[];
}> {
  return await safeJsonFetch('/api/tiktok/profile', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      usernameOrUrl,
      manualTranscript,
      mode: options?.mode || 'auto',
      videoLimit: options?.videoLimit,
    }),
  });
}

export async function investigateTikTokWithProgress(options: {
  input: string;
  mode: InvestigationMode;
  videoLimit?: number;
  manualTranscript?: string;
  onProgress?: (progress: InvestigationProgressState) => void;
}): Promise<{
  mode?: InvestigationMode;
  source: 'apify_api' | 'sandbox_dataset' | 'manual_input';
  isLiveApi: boolean;
  statusMessage: string;
  retrievedAt: string;
  profile: TikTokProfile;
  posts: TikTokVideo[];
}> {
  const { input, mode, videoLimit, manualTranscript, onProgress } = options;

  onProgress?.({
    stage: 'validating_input',
    stageLabel: 'Validando URL do TikTok',
    stepIndex: 1,
    totalSteps: 7,
  });

  // Fluxo puramente manual quando o usuário envia transcrição sem URL/usuário ou quando Apify não está ativo
  if (!input.trim() && manualTranscript?.trim()) {
    onProgress?.({
      stage: 'normalizing_data',
      stageLabel: 'Processando dados coletados',
      stepIndex: 4,
      totalSteps: 7,
    });
    return await fetchTikTokProfileData('@conteudo_manual', manualTranscript, { mode, videoLimit });
  }

  onProgress?.({
    stage: 'starting_apify',
    stageLabel: 'Iniciando coleta via Apify',
    stepIndex: 2,
    totalSteps: 7,
  });

  let startResp: any;
  try {
    startResp = await safeJsonFetch<any>('/api/tiktok/investigations/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input,
        mode,
        videoLimit: mode === 'profile' ? videoLimit : 1,
        manualTranscript,
        asyncMode: true,
        includeFactCheck: false,
      }),
    });
  } catch (err: any) {
    // Se usuário forneceu transcrição manual explícita e Apify não está configurado, permite fluxo manual transparente
    if (
      manualTranscript?.trim() &&
      err instanceof ApiClientError &&
      err.errorCode === 'missing_api_token'
    ) {
      return await fetchTikTokProfileData(input, manualTranscript, { mode, videoLimit });
    }
    throw err;
  }

  if (startResp.status === 'SUCCEEDED' && startResp.result) {
    onProgress?.({
      stage: 'normalizing_data',
      stageLabel: 'Processando dados coletados',
      stepIndex: 4,
      totalSteps: 7,
      runId: startResp.runId,
    });
    return startResp.result;
  }

  const runId = String(startResp.runId || '');
  if (!runId) {
    throw new ApiClientError('Não foi possível iniciar a coleta via Apify.', 'apify_error');
  }

  onProgress?.({
    stage: 'collecting_data',
    stageLabel: 'Coletando informações públicas',
    stepIndex: 3,
    totalSteps: 7,
    runId,
  });

  const maxPolls = 45;
  for (let i = 0; i < maxPolls; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const pollResp = await safeJsonFetch<any>(
      `/api/tiktok/investigations/${encodeURIComponent(runId)}/?includeFactCheck=false`
    );

    if (pollResp.status === 'SUCCEEDED' && pollResp.result) {
      onProgress?.({
        stage: 'normalizing_data',
        stageLabel: 'Processando dados coletados',
        stepIndex: 4,
        totalSteps: 7,
        runId,
      });
      return pollResp.result;
    }
  }

  throw new ApiClientError(
    'A coleta no Apify excedeu o tempo de espera na interface. Tente novamente com um limite menor de vídeos.',
    'execution_timeout',
    504
  );
}

export async function fetchSystemStatus(): Promise<SystemStatus> {
  return await safeJsonFetch<SystemStatus>('/api/status');
}

export async function fetchApifyStatus(): Promise<ApifyStatus> {
  return await safeJsonFetch<ApifyStatus>('/api/integrations/apify/status/');
}
