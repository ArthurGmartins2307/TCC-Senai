/**
 * Fato ou Farsa - Serviço de Coleta e Normalização de Dados do TikTok via Apify
 * Utiliza exclusivamente o Apify como provedor de coleta pública sob demanda,
 * com suporte opcional a transcrição/legenda manual sem inventar métricas.
 */

import {
  ApifyApiError,
  ApifyClient,
  parseTikTokInput,
  normalizeMetricValue,
  runTikTokInvestigation,
  validateProfileLimit,
} from './apifyService.ts';

export { normalizeMetricValue };

export interface TikTokProfileData {
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
  followersCount: number;
  followersCountAvailable?: boolean;
  followingCount: number;
  likesReceivedCount: number;
  videosCount: number;
  biography: string;
  category: string;
  profileUrl: string;
  joinedDate?: string;
}

export interface TikTokVideoData {
  id: string;
  videoId?: string;
  shortcode?: string;
  type: 'video' | 'photo_carousel' | 'livestream_clip';
  caption: string;
  transcript?: string;
  soundTitle?: string;
  hashtags?: string[];
  timestamp: string;
  formattedDate: string;
  viewsCount: number | null;
  likesCount: number | null;
  commentsCount: number | null;
  sharesCount: number | null;
  savesCount?: number | null;
  durationSeconds?: number | null;
  url: string;
  thumbnailUrl: string;
  isOutlier: boolean;
  anomalyScore: number;
  suspicionFlags: string[];
  evidenceNotes?: string;
}

export interface TikTokApiAuditResult {
  mode?: 'profile' | 'video';
  source: 'apify_api' | 'sandbox_dataset' | 'manual_input';
  isLiveApi: boolean;
  statusMessage: string;
  retrievedAt: string;
  runId?: string;
  profile: TikTokProfileData;
  posts: TikTokVideoData[];
  comments?: Array<Record<string, any>>;
  missingFields?: string[];
  apiDetails: {
    provider?: string;
    endpointUsed?: string;
    runId?: string;
  };
}

/**
 * Normaliza e valida nomes de usuário, IDs ou links do TikTok.
 * Mantém assinatura compatível com os testes unitários existentes.
 */
export function normalizeTikTokInput(
  input: string,
  expectedMode: 'auto' | 'profile' | 'video' = 'auto'
): {
  type: 'profile' | 'video' | 'username';
  inputKind: string;
  username?: string;
  videoId?: string;
  cleanInput: string;
  canonicalUrl: string;
  isShortUrl: boolean;
} {
  try {
    const parsed = parseTikTokInput(input, expectedMode);
    return {
      type: parsed.inputKind === 'profile_username' ? 'username' : parsed.mode,
      inputKind: parsed.inputKind,
      username: parsed.username,
      videoId: parsed.videoId,
      cleanInput: parsed.cleanInput,
      canonicalUrl: parsed.canonicalUrl,
      isShortUrl: parsed.isShortUrl,
    };
  } catch (err: any) {
    throw new Error(err?.message || 'Entrada do TikTok inválida.');
  }
}

/**
 * Coleta e normaliza dados dinâmicos do TikTok exclusivamente via Apify
 * ou processa entrada manual explícita sem inventar métricas.
 */
export async function fetchTikTokData(
  input: string,
  manualTranscript?: string,
  options?: { mode?: 'auto' | 'profile' | 'video'; videoLimit?: number }
): Promise<TikTokApiAuditResult> {
  const expectedMode = options?.mode || 'auto';
  const parsed = parseTikTokInput(input, expectedMode);
  const apify = new ApifyClient();

  if (apify.isConfigured) {
    const result = await runTikTokInvestigation({
      input,
      mode: parsed.mode,
      videoLimit: parsed.mode === 'profile' ? validateProfileLimit(options?.videoLimit) : 1,
      manualTranscript,
      client: apify,
    });
    return result as TikTokApiAuditResult;
  } else if (!manualTranscript?.trim()) {
    throw new ApifyApiError(
      'Credencial APIFY_API_TOKEN não configurada no servidor. Configure seu token do Apify no arquivo .env ou informe manualmente a legenda/transcrição para checagem factual.',
      503,
      'missing_api_token'
    );
  }

  // Entrada manual explícita sem métricas fabricadas
  const now = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const targetUser = parsed.username || 'criador_tiktok';
  const cleanText = manualTranscript!.trim();

  return {
    mode: parsed.mode,
    source: 'manual_input',
    isLiveApi: false,
    statusMessage:
      'Fluxo de entrada manual: checagem factual executada diretamente sobre o texto informado sem coleta externa de métricas.',
    retrievedAt: now,
    profile: {
      username: targetUser,
      fullName: `@${targetUser}`,
      avatarUrl: '',
      isVerified: false,
      followersCount: 0,
      followersCountAvailable: false,
      followingCount: 0,
      likesReceivedCount: 0,
      videosCount: 1,
      biography: 'Investigação baseada em legenda/transcrição submetida manualmente.',
      category: 'Entrada Manual',
      profileUrl: `https://www.tiktok.com/@${targetUser}`,
    },
    posts: [
      {
        id: parsed.videoId || `manual_${Date.now()}`,
        videoId: parsed.videoId,
        type: 'video',
        caption: cleanText.slice(0, 280),
        transcript: cleanText,
        soundTitle: '',
        timestamp: new Date().toISOString(),
        formattedDate: new Date().toLocaleDateString('pt-BR'),
        viewsCount: null,
        likesCount: null,
        commentsCount: null,
        sharesCount: null,
        savesCount: null,
        url: parsed.canonicalUrl,
        thumbnailUrl: '',
        isOutlier: false,
        anomalyScore: 0,
        suspicionFlags: ['Conteúdo submetido manualmente; métricas de plataforma não coletadas'],
      },
    ],
    comments: [],
    missingFields: ['followersCount', 'viewsCount', 'likesCount', 'commentsCount', 'sharesCount'],
    apiDetails: {
      provider: 'Entrada Manual (sem coleta Apify)',
    },
  };
}
