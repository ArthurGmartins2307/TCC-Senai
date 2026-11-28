/**
 * Fato ou Farsa - Serviço Oficial de Integração Apify (API v2)
 * Provedor exclusivo para coleta pública dinâmica sob demanda de qualquer
 * perfil ou vídeo individual do TikTok utilizando somente APIFY_API_TOKEN,
 * com seleção automática e interna do scraper oficial no Apify.
 */

export const DEFAULT_APIFY_BASE_URL = 'https://api.apify.com/v2';
export const DEFAULT_TIKTOK_ACTOR_ID = 'clockworks~tiktok-scraper';

export interface ApifyConfig {
  apiToken: string;
  baseUrl: string;
  actorId: string;
  timeoutSeconds: number;
  maxRunWaitSeconds: number;
  defaultProfileLimit: number;
  maxProfileLimit: number;
  cacheTtlSeconds: number;
  maxRetries: number;
}

export interface ApifyStatusResponse {
  configured: boolean;
  tokenConfigured: boolean;
  provider: 'Apify';
  exclusiveProvider: true;
  baseUrl: string;
  apiVersion: string;
  timeoutSeconds: number;
  maxRunWaitSeconds: number;
  cacheTtlSeconds: number;
  defaultProfileLimit: number;
  maxProfileLimit: number;
  readyForProfiles: boolean;
  readyForVideos: boolean;
  consoleUrl: string;
  docsUrl: string;
  message: string;
  supportedCapabilities: string[];
}

export class ApifyApiError extends Error {
  statusCode: number;
  code: string;
  retryAfter?: number;
  details?: Record<string, any>;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'apify_error',
    retryAfter?: number,
    details?: Record<string, any>
  ) {
    super(message);
    this.name = 'ApifyApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfter = retryAfter;
    this.details = details;
  }

  toJSON() {
    const payload: Record<string, any> = {
      error: true,
      errorCode: this.code,
      message: this.message,
    };
    if (this.retryAfter !== undefined) {
      payload.retryAfterSeconds = this.retryAfter;
    }
    if (this.details && Object.keys(this.details).length > 0) {
      payload.details = this.details;
    }
    return payload;
  }
}

export function getApifyConfig(): ApifyConfig {
  return {
    apiToken: String(process.env.APIFY_API_TOKEN || '').trim(),
    baseUrl: DEFAULT_APIFY_BASE_URL,
    actorId: DEFAULT_TIKTOK_ACTOR_ID,
    timeoutSeconds: Number(process.env.APIFY_TIMEOUT_SECONDS || 15) || 15,
    maxRunWaitSeconds: Number(process.env.APIFY_MAX_RUN_WAIT_SECONDS || 90) || 90,
    defaultProfileLimit: Number(process.env.APIFY_DEFAULT_PROFILE_LIMIT || 10) || 10,
    maxProfileLimit: Number(process.env.APIFY_MAX_PROFILE_LIMIT || 30) || 30,
    cacheTtlSeconds: Number(process.env.APIFY_CACHE_TTL_SECONDS || 120) || 120,
    maxRetries: Number(process.env.APIFY_MAX_RETRIES || 2),
  };
}

export function normalizeActorId(actorId: string): string {
  const cleaned = String(actorId || '').trim().replace(/^\/+|\/+$/g, '');
  if (cleaned.includes('/') && !cleaned.includes('~')) {
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]}~${parts[1]}`;
    }
  }
  return cleaned;
}

export function getApifyConfigStatus(): ApifyStatusResponse {
  const cfg = getApifyConfig();
  const tokenConfigured = Boolean(cfg.apiToken);

  const message = tokenConfigured
    ? 'Apify configurado para investigação dinâmica sob demanda de qualquer perfil público ou vídeo individual do TikTok.'
    : 'Aguardando configuração de APIFY_API_TOKEN no ambiente do servidor (.env).';

  return {
    configured: tokenConfigured,
    tokenConfigured,
    provider: 'Apify',
    exclusiveProvider: true,
    baseUrl: cfg.baseUrl,
    apiVersion: 'Apify API v2',
    timeoutSeconds: cfg.timeoutSeconds,
    maxRunWaitSeconds: cfg.maxRunWaitSeconds,
    cacheTtlSeconds: cfg.cacheTtlSeconds,
    defaultProfileLimit: cfg.defaultProfileLimit,
    maxProfileLimit: cfg.maxProfileLimit,
    readyForProfiles: tokenConfigured,
    readyForVideos: tokenConfigured,
    consoleUrl: 'https://console.apify.com',
    docsUrl: 'https://docs.apify.com/api/v2',
    message,
    supportedCapabilities: [
      'Detecção automática do tipo de entrada (perfil público vs. vídeo individual)',
      'Coleta sob demanda de perfis públicos do TikTok (@usuário ou URL)',
      'Coleta sob demanda de vídeos individuais e links encurtados do TikTok',
      'Execução assíncrona com polling de status e normalização fiel de métricas',
      'Limitação configurável de vídeos por perfil para controle de custos',
    ],
  };
}

export type FetchLike = typeof fetch;

const TERMINAL_FAILED_STATUSES = new Set(['FAILED', 'ABORTED', 'TIMED-OUT', 'TIMED_OUT']);
const TIKTOK_MAIN_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com']);
const TIKTOK_SHORT_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com']);
const ALLOWED_REDIRECT_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
]);
const RESERVED_PATHS = new Set([
  'explore',
  'foryou',
  'following',
  'live',
  'upload',
  'search',
  'tag',
  'music',
  'legal',
]);
const VALID_USERNAME_RE = /^[a-zA-Z0-9._]{1,24}$/;

export interface ParsedTikTokTarget {
  mode: 'profile' | 'video';
  inputKind: 'profile_username' | 'profile_url' | 'video_url' | 'short_video_url' | 'video_id';
  isShortUrl: boolean;
  username?: string;
  videoId?: string;
  canonicalUrl: string;
  cleanInput: string;
}

export function validateProfileLimit(
  limit?: any,
  defaultLimit?: number,
  maxLimit?: number
): number {
  const cfg = getApifyConfig();
  const effDefault = defaultLimit ?? cfg.defaultProfileLimit;
  const effMax = maxLimit ?? cfg.maxProfileLimit;

  if (limit === undefined || limit === null || limit === '') {
    return effDefault;
  }

  const parsed = Number(limit);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > effMax) {
    throw new ApifyApiError(
      `O limite de vídeos por perfil deve ser um número inteiro entre 1 e ${effMax}.`,
      400,
      'invalid_video_limit'
    );
  }
  return parsed;
}

export function parseTikTokInput(
  rawInput: string,
  expectedMode: 'auto' | 'profile' | 'video' = 'auto'
): ParsedTikTokTarget {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    throw new ApifyApiError(
      'Entrada vazia. Informe um @usuário, URL de perfil ou URL de vídeo público do TikTok.',
      400,
      'invalid_tiktok_input'
    );
  }

  const looksLikeUrl =
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.includes('/') ||
    (trimmed.includes('.') &&
      ['.com', '.br', '.org', '.net', '.io', '.ly', '.me'].some((tld) =>
        trimmed.toLowerCase().includes(tld)
      ));

  if (looksLikeUrl) {
    const candidateUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed: URL;
    try {
      parsed = new URL(candidateUrl);
    } catch {
      throw new ApifyApiError(
        'URL inválida. Verifique o endereço do TikTok informado.',
        400,
        'invalid_tiktok_input'
      );
    }

    const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
    if (!TIKTOK_MAIN_HOSTS.has(host) && !TIKTOK_SHORT_HOSTS.has(host)) {
      throw new ApifyApiError(
        'A URL informada não pertence a um domínio oficial suportado do TikTok (tiktok.com, vm.tiktok.com, vt.tiktok.com).',
        400,
        'unsupported_url'
      );
    }

    const pathParts = parsed.pathname
      .split('/')
      .filter(Boolean)
      .map((s) => decodeURIComponent(s));

    if (TIKTOK_SHORT_HOSTS.has(host) || (pathParts.length >= 2 && pathParts[0].toLowerCase() === 't')) {
      if (pathParts.length === 0) {
        throw new ApifyApiError(
          'Link encurtado do TikTok incompleto. Verifique a URL informada.',
          400,
          'invalid_tiktok_input'
        );
      }
      if (expectedMode === 'profile') {
        throw new ApifyApiError(
          'Você informou um link encurtado de vídeo no modo "Analisar perfil". Alterne para "Analisar vídeo" ou informe o @usuário/URL do perfil.',
          400,
          'mode_mismatch'
        );
      }
      return {
        mode: 'video',
        inputKind: 'short_video_url',
        isShortUrl: true,
        canonicalUrl: candidateUrl,
        cleanInput: candidateUrl,
      };
    }

    const userPart = pathParts.find((p) => p.startsWith('@'));
    const videoIdx = pathParts.findIndex((p) => p === 'video' || p === 'photo');

    if (videoIdx !== -1 && pathParts[videoIdx + 1]) {
      const rawVid = pathParts[videoIdx + 1].split('?')[0].trim();
      if (!/^\d+$/.test(rawVid)) {
        throw new ApifyApiError(
          'URL de vídeo do TikTok com identificador inválido.',
          400,
          'invalid_tiktok_input'
        );
      }
      const cleanUser = userPart ? userPart.replace(/^@+/, '') : undefined;
      const canonical = cleanUser
        ? `https://www.tiktok.com/@${cleanUser}/video/${rawVid}`
        : `https://www.tiktok.com/video/${rawVid}`;

      if (expectedMode === 'profile') {
        throw new ApifyApiError(
          'Você informou o link de um vídeo individual no modo "Analisar perfil". Selecione "Analisar vídeo" para investigar este vídeo ou informe o @usuário/URL do perfil.',
          400,
          'mode_mismatch'
        );
      }

      return {
        mode: 'video',
        inputKind: 'video_url',
        isShortUrl: false,
        username: cleanUser,
        videoId: rawVid,
        canonicalUrl: canonical,
        cleanInput: cleanUser ? `@${cleanUser} (Vídeo ${rawVid})` : `Vídeo ${rawVid}`,
      };
    }

    if (userPart) {
      const cleanUser = userPart.replace(/^@+/, '').trim();
      if (!VALID_USERNAME_RE.test(cleanUser)) {
        throw new ApifyApiError(
          `Nome de usuário do TikTok inválido na URL ("${cleanUser}").`,
          400,
          'invalid_tiktok_input'
        );
      }
      if (expectedMode === 'video') {
        throw new ApifyApiError(
          'Você informou a URL de um perfil no modo "Analisar vídeo". Alterne para "Analisar perfil" ou cole a URL completa de um vídeo específico.',
          400,
          'mode_mismatch'
        );
      }
      return {
        mode: 'profile',
        inputKind: 'profile_url',
        isShortUrl: false,
        username: cleanUser,
        canonicalUrl: `https://www.tiktok.com/@${cleanUser}`,
        cleanInput: `@${cleanUser}`,
      };
    }

    throw new ApifyApiError(
      'Não foi possível identificar um perfil (@usuário) ou vídeo específico nesta URL do TikTok.',
      400,
      'invalid_tiktok_input'
    );
  }

  if (/^\d{15,22}$/.test(trimmed)) {
    if (expectedMode === 'profile') {
      throw new ApifyApiError(
        'Você informou um ID numérico de vídeo no modo "Analisar perfil". Alterne para "Analisar vídeo" ou digite o @usuário.',
        400,
        'mode_mismatch'
      );
    }
    return {
      mode: 'video',
      inputKind: 'video_id',
      isShortUrl: false,
      videoId: trimmed,
      canonicalUrl: `https://www.tiktok.com/video/${trimmed}`,
      cleanInput: `Vídeo ${trimmed}`,
    };
  }

  const cleanUsername = trimmed.replace(/^@+/, '').replace(/\/+$/, '').trim();
  if (!VALID_USERNAME_RE.test(cleanUsername) || RESERVED_PATHS.has(cleanUsername.toLowerCase())) {
    throw new ApifyApiError(
      `Identificador do TikTok inválido ("${trimmed}"). Use um @usuário válido (letras, números, ponto ou sublinhado) ou uma URL completa do TikTok.`,
      400,
      'invalid_tiktok_input'
    );
  }

  if (expectedMode === 'video') {
    throw new ApifyApiError(
      'Para analisar um vídeo individual, cole o link completo do vídeo (ex.: tiktok.com/@usuario/video/...) ou link encurtado (vm.tiktok.com). Para investigar o canal inteiro, selecione "Analisar perfil".',
      400,
      'mode_mismatch'
    );
  }

  return {
    mode: 'profile',
    inputKind: 'profile_username',
    isShortUrl: false,
    username: cleanUsername,
    canonicalUrl: `https://www.tiktok.com/@${cleanUsername}`,
    cleanInput: `@${cleanUsername}`,
  };
}

export function isSafeTikTokUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
    if (!host) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return false;
    return ALLOWED_REDIRECT_HOSTS.has(host);
  } catch {
    return false;
  }
}

export async function resolveShortTikTokUrl(
  shortUrl: string,
  fetchImpl: FetchLike = fetch,
  maxHops: number = 5
): Promise<string> {
  if (!isSafeTikTokUrl(shortUrl)) {
    throw new ApifyApiError(
      'URL encurtada fora dos domínios oficiais permitidos do TikTok.',
      400,
      'unsupported_url'
    );
  }

  let current = shortUrl;
  for (let hop = 0; hop < maxHops; hop++) {
    try {
      const resp = await fetchImpl(current, {
        method: 'HEAD',
        redirect: 'manual',
        headers: { 'User-Agent': 'FatoOuFarsa-Resolver/1.0' },
      });

      if ([301, 302, 303, 307, 308].includes(resp.status)) {
        const location = resp.headers.get('location') || resp.headers.get('Location');
        if (!location) return current;
        const nextUrl = new URL(location, current).toString();
        if (!isSafeTikTokUrl(nextUrl)) return current;
        current = nextUrl;
        if (current.includes('/video/') || current.includes('/photo/')) {
          return current.split('?')[0];
        }
        continue;
      }
      return current;
    } catch {
      return current;
    }
  }
  return current;
}

export function normalizeMetricValue(val: any): number | null {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return null;
  }
  const num = Number(val);
  if (Number.isNaN(num) || !Number.isFinite(num)) return null;
  return Math.max(0, Math.round(num));
}

function pickFirstNonEmpty(obj: Record<string, any>, keys: string[]): any {
  for (const key of keys) {
    if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return undefined;
}

function pickFirstMetric(obj: Record<string, any>, keys: string[]): number | null {
  for (const key of keys) {
    if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      const parsed = normalizeMetricValue(obj[key]);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function parseTimestampAndDate(item: Record<string, any>): { timestamp: string; formattedDate: string } {
  const iso = pickFirstNonEmpty(item, ['createTimeISO', 'publishedAt', 'createdAt', 'timestamp']);
  if (typeof iso === 'string' && iso.trim()) {
    const dt = new Date(iso.trim());
    if (!Number.isNaN(dt.getTime())) {
      return {
        timestamp: dt.toISOString(),
        formattedDate: dt.toLocaleDateString('pt-BR'),
      };
    }
    return {
      timestamp: iso.trim(),
      formattedDate: iso.trim().slice(0, 10),
    };
  }

  const unixVal = pickFirstNonEmpty(item, ['createTime', 'createdAtTimestamp']);
  if (unixVal !== undefined) {
    let ts = Number(unixVal);
    if (!Number.isNaN(ts)) {
      if (ts > 1e12) ts = ts / 1000;
      const dt = new Date(ts * 1000);
      if (!Number.isNaN(dt.getTime())) {
        return {
          timestamp: dt.toISOString(),
          formattedDate: dt.toLocaleDateString('pt-BR'),
        };
      }
    }
  }

  return { timestamp: '', formattedDate: 'Data indisponível' };
}

function extractTranscript(item: Record<string, any>): string | undefined {
  const direct = pickFirstNonEmpty(item, ['transcript', 'speechToText', 'subtitlesText', 'audioTranscript']);
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }

  const subtitles = item.subtitles || item.subtitleLinks;
  if (Array.isArray(subtitles)) {
    const parts = subtitles
      .map((s) => {
        if (typeof s === 'string' && s.trim() && !s.startsWith('http')) return s.trim();
        if (s && typeof s === 'object') return String(s.text || s.content || '').trim();
        return '';
      })
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
  }
  return undefined;
}

function extractHashtags(item: Record<string, any>): string[] {
  const raw = item.hashtags || item.challenges;
  if (!Array.isArray(raw)) return [];
  const tags: string[] = [];
  for (const t of raw) {
    if (typeof t === 'string' && t.trim()) {
      tags.push(t.trim().replace(/^#/, ''));
    } else if (t && typeof t === 'object') {
      const name = String(t.name || t.title || '').trim().replace(/^#/, '');
      if (name) tags.push(name);
    }
  }
  return tags;
}

export function normalizeApifyDatasetItems(
  items: Array<Record<string, any>>,
  mode: 'profile' | 'video',
  requestedUsername?: string,
  requestedVideoUrl?: string,
  videoLimit?: number
): {
  found: boolean;
  errorReason?: string;
  profile: Record<string, any> | null;
  posts: Array<Record<string, any>>;
  missingFields: string[];
} {
  const errorItems = items.filter((it) => it && typeof it === 'object' && it.error);
  let validItems = items.filter((it) => it && typeof it === 'object' && !it.error);

  if (validItems.length === 0 && errorItems.length > 0) {
    const errMsg = String(
      errorItems[0].errorDescription || errorItems[0].error || 'Perfil ou vídeo indisponível.'
    );
    return { found: false, errorReason: errMsg, profile: null, posts: [], missingFields: [] };
  }

  if (validItems.length === 0) {
    return {
      found: false,
      errorReason: 'Nenhum dado público retornado pelo Actor do Apify para o alvo informado.',
      profile: null,
      posts: [],
      missingFields: [],
    };
  }

  const pickAuthorMeta = (list: Array<Record<string, any>>): Record<string, any> => {
    for (const item of list) {
      const author = item.authorMeta || item.author || item.userInfo || item.profile;
      if (author && typeof author === 'object') return author;
      if (pickFirstNonEmpty(item, ['uniqueId', 'username', 'authorName', 'fans', 'followersCount']) !== undefined) {
        return item;
      }
    }
    return {};
  };

  let authorMeta = pickAuthorMeta(validItems);
  let extractedUsername = String(
    pickFirstNonEmpty(authorMeta, ['name', 'uniqueId', 'username']) ||
      requestedUsername ||
      'criador_tiktok'
  )
    .replace(/^@+/, '')
    .trim();

  if (mode === 'profile' && requestedUsername) {
    const cleanReq = requestedUsername.replace(/^@+/, '').toLowerCase();
    if (extractedUsername.toLowerCase() !== cleanReq) {
      const matched = validItems.filter((it) => {
        const meta = (it.authorMeta || it.author || it) as Record<string, any>;
        const name = String(pickFirstNonEmpty(meta, ['name', 'uniqueId', 'username']) || '')
          .replace(/^@+/, '')
          .toLowerCase();
        return name === cleanReq;
      });
      if (matched.length === 0) {
        return {
          found: false,
          errorReason: `O dataset retornado (@${extractedUsername}) não corresponde ao perfil solicitado (@${cleanReq}).`,
          profile: null,
          posts: [],
          missingFields: [],
        };
      }
      validItems = matched;
      authorMeta = pickAuthorMeta(validItems);
      extractedUsername = cleanReq;
    }
  }

  let videoItems = validItems.filter(
    (it) =>
      pickFirstNonEmpty(it, [
        'webVideoUrl',
        'videoUrl',
        'videoId',
        'playCount',
        'diggCount',
        'text',
        'desc',
      ]) !== undefined ||
      (it.id !== undefined && it.id !== authorMeta.id)
  );

  if (videoLimit && videoLimit > 0) {
    videoItems = videoItems.slice(0, videoLimit);
  }

  const posts = videoItems.map((item, idx) => {
    const itemAuthor = (item.authorMeta || item.author || {}) as Record<string, any>;
    const authorUser = String(
      pickFirstNonEmpty(itemAuthor, ['name', 'uniqueId', 'username']) ||
        pickFirstNonEmpty(item, ['authorUsername', 'username']) ||
        extractedUsername
    )
      .replace(/^@+/, '')
      .trim();

    const videoId = String(
      pickFirstNonEmpty(item, ['id', 'videoId', 'awemeId']) || `apify_video_${idx + 1}`
    ).trim();

    const url = String(
      pickFirstNonEmpty(item, ['webVideoUrl', 'videoUrl', 'url', 'permalink', 'shareUrl']) ||
        (authorUser && videoId ? `https://www.tiktok.com/@${authorUser}/video/${videoId}` : '')
    ).trim();

    const videoMeta = (item.videoMeta && typeof item.videoMeta === 'object' ? item.videoMeta : {}) as Record<
      string,
      any
    >;
    const musicMeta = (item.musicMeta && typeof item.musicMeta === 'object' ? item.musicMeta : {}) as Record<
      string,
      any
    >;
    const stats = (item.stats && typeof item.stats === 'object' ? item.stats : {}) as Record<string, any>;

    const dt = parseTimestampAndDate(item);
    const viewsCount =
      pickFirstMetric(item, ['playCount', 'viewsCount', 'views', 'plays']) ??
      pickFirstMetric(stats, ['playCount', 'viewsCount', 'views']);
    const likesCount =
      pickFirstMetric(item, ['diggCount', 'likesCount', 'likes', 'heartCount']) ??
      pickFirstMetric(stats, ['diggCount', 'likesCount', 'likes']);
    const commentsCount =
      pickFirstMetric(item, ['commentCount', 'commentsCount', 'comments']) ??
      pickFirstMetric(stats, ['commentCount', 'commentsCount', 'comments']);
    const sharesCount =
      pickFirstMetric(item, ['shareCount', 'sharesCount', 'shares']) ??
      pickFirstMetric(stats, ['shareCount', 'sharesCount', 'shares']);
    const savesCount =
      pickFirstMetric(item, ['collectCount', 'savesCount', 'saves', 'bookmarksCount']) ??
      pickFirstMetric(stats, ['collectCount', 'savesCount', 'saves']);

    return {
      id: videoId,
      videoId,
      type: item.isSlideshow || item.imagePost ? 'photo_carousel' : 'video',
      caption: String(
        pickFirstNonEmpty(item, ['text', 'desc', 'caption', 'title', 'description']) || ''
      ).trim(),
      transcript: extractTranscript(item),
      soundTitle: String(
        pickFirstNonEmpty(musicMeta, ['musicName', 'title', 'soundTitle']) ||
          pickFirstNonEmpty(item, ['musicTitle', 'soundTitle']) ||
          ''
      ).trim(),
      hashtags: extractHashtags(item),
      timestamp: dt.timestamp,
      formattedDate: dt.formattedDate,
      viewsCount,
      likesCount,
      commentsCount,
      sharesCount,
      savesCount,
      durationSeconds: normalizeMetricValue(
        pickFirstNonEmpty(videoMeta, ['duration', 'durationSeconds']) ??
          pickFirstNonEmpty(item, ['duration', 'durationSeconds'])
      ),
      url,
      thumbnailUrl: String(
        pickFirstNonEmpty(videoMeta, ['coverUrl', 'originalCoverUrl', 'dynamicCover']) ||
          pickFirstNonEmpty(item, ['thumbnailUrl', 'coverUrl', 'cover']) ||
          ''
      ).trim(),
      isOutlier: false,
      anomalyScore: 0,
      suspicionFlags: [],
    };
  });

  const followersCount = pickFirstMetric(authorMeta, [
    'fans',
    'followersCount',
    'followerCount',
    'followers',
  ]);
  const followingCount = pickFirstMetric(authorMeta, ['following', 'followingCount']);
  const likesReceivedCount = pickFirstMetric(authorMeta, [
    'heart',
    'heartCount',
    'likesReceivedCount',
    'totalLikes',
  ]);
  const videosCount = pickFirstMetric(authorMeta, ['video', 'videosCount', 'videoCount']);

  const profile = {
    username: extractedUsername,
    fullName: String(
      pickFirstNonEmpty(authorMeta, ['nickName', 'nickname', 'fullName', 'displayName']) ||
        `@${extractedUsername}`
    ).trim(),
    avatarUrl: String(
      pickFirstNonEmpty(authorMeta, ['avatar', 'avatarLarger', 'avatarMedium', 'avatarUrl']) || ''
    ).trim(),
    isVerified: Boolean(authorMeta.verified || authorMeta.isVerified),
    followersCount: followersCount ?? 0,
    followersCountAvailable: followersCount !== null,
    followingCount: followingCount ?? 0,
    likesReceivedCount: likesReceivedCount ?? 0,
    videosCount: videosCount ?? posts.length,
    biography: String(pickFirstNonEmpty(authorMeta, ['signature', 'bio', 'biography']) || '').trim(),
    category: 'Perfil Público TikTok (Apify)',
    profileUrl: String(
      pickFirstNonEmpty(authorMeta, ['profileUrl', 'url']) ||
        `https://www.tiktok.com/@${extractedUsername}`
    ).trim(),
  };

  const missingFields: string[] = [];
  if (followersCount === null) missingFields.push('followersCount');
  if (posts.some((p) => p.viewsCount === null)) missingFields.push('viewsCount');
  if (posts.some((p) => !p.transcript)) missingFields.push('transcript');

  return {
    found: true,
    profile,
    posts,
    missingFields,
  };
}

// Cache e registro de jobs em memória
const apifyCache = new Map<string, { expiresAt: number; data: any }>();
const inflightTargets = new Map<string, string>();
const jobsRegistry = new Map<string, Record<string, any>>();

export function clearApifyCache() {
  apifyCache.clear();
  inflightTargets.clear();
  jobsRegistry.clear();
}

export class ApifyClient {
  apiToken: string;
  baseUrl: string;
  timeoutSeconds: number;
  maxRetries: number;
  fetchImpl: FetchLike;

  constructor(options?: {
    apiToken?: string;
    baseUrl?: string;
    timeoutSeconds?: number;
    maxRetries?: number;
    fetchImpl?: FetchLike;
  }) {
    const cfg = getApifyConfig();
    this.apiToken = (options?.apiToken ?? cfg.apiToken).trim();
    this.baseUrl = (options?.baseUrl ?? cfg.baseUrl).trim().replace(/\/+$/, '') || DEFAULT_APIFY_BASE_URL;
    this.timeoutSeconds = options?.timeoutSeconds ?? cfg.timeoutSeconds;
    this.maxRetries = options?.maxRetries ?? cfg.maxRetries;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  get isConfigured(): boolean {
    return Boolean(this.apiToken);
  }

  private requireToken() {
    if (!this.isConfigured) {
      throw new ApifyApiError(
        'Credencial APIFY_API_TOKEN não configurada no servidor. Configure seu token pessoal do Apify no arquivo .env para coletar perfis e vídeos públicos do TikTok.',
        503,
        'missing_api_token'
      );
    }
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    query?: Record<string, string | number | undefined>,
    body?: Record<string, any>,
    contextLabel?: string
  ): Promise<any> {
    this.requireToken();

    const search = new URLSearchParams();
    if (query) {
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== '') search.set(k, String(v));
      });
    }
    const qs = search.toString();
    const url = `${this.baseUrl}${path}${qs ? `?${qs}` : ''}`;
    const attempts = Math.max(0, this.maxRetries) + 1;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutSeconds * 1000);

      try {
        const resp = await this.fetchImpl(url, {
          method,
          headers: {
            Authorization: `Bearer ${this.apiToken}`,
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'User-Agent': 'FatoOuFarsa-NodeGateway/5.0',
          },
          body: method === 'POST' && body ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });
        clearTimeout(timer);

        const rawText = await resp.text();
        let parsed: any = null;
        try {
          parsed = rawText ? JSON.parse(rawText) : {};
        } catch {
          parsed = { rawText: rawText.slice(0, 500) };
        }

        if (resp.status >= 500 && attempt < attempts - 1) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          continue;
        }

        if (!resp.ok) {
          this.throwUpstreamError(resp.status, parsed, resp.headers, contextLabel);
        }

        return parsed;
      } catch (err: any) {
        clearTimeout(timer);
        if (err instanceof ApifyApiError) throw err;

        if (err?.name === 'AbortError') {
          if (attempt < attempts - 1) continue;
          throw new ApifyApiError(
            'Tempo limite esgotado ao aguardar resposta da API do Apify.',
            504,
            'execution_timeout'
          );
        }

        if (attempt < attempts - 1) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          continue;
        }
        throw new ApifyApiError(
          'Falha de conexão com a API do Apify.',
          503,
          'service_unavailable'
        );
      }
    }
  }

  private throwUpstreamError(
    status: number,
    body: any,
    headers: Headers,
    contextLabel?: string
  ): never {
    const errObj = body?.error && typeof body.error === 'object' ? body.error : {};
    const msg = String(errObj.message || body?.message || '');
    const errType = String(errObj.type || body?.type || '').toLowerCase();

    if (status === 401) {
      throw new ApifyApiError(
        'Token APIFY_API_TOKEN inválido ou expirado. Verifique o token configurado no servidor.',
        401,
        'invalid_api_token'
      );
    }

    if (
      status === 402 ||
      msg.toLowerCase().includes('credit') ||
      errType.includes('usage-limit') ||
      errType.includes('monthly-usage')
    ) {
      throw new ApifyApiError(
        'Créditos ou limite de uso do Apify atingidos para executar esta coleta.',
        402,
        'insufficient_credits'
      );
    }

    if (status === 403) {
      throw new ApifyApiError(
        'Permissão insuficiente no Apify para executar este Actor ou acessar o dataset.',
        403,
        'apify_forbidden'
      );
    }

    if (status === 404) {
      throw new ApifyApiError(
        `Recurso não encontrado no Apify (${contextLabel || 'Actor ou execução'}).`,
        404,
        'actor_not_found'
      );
    }

    if (status === 400 || status === 422) {
      throw new ApifyApiError(
        'O Actor configurado no Apify rejeitou o formato de entrada enviado. Verifique se o esquema do Actor é compatível.',
        400,
        'unsupported_actor_input',
        undefined,
        msg ? { upstreamMessage: msg.slice(0, 300) } : undefined
      );
    }

    if (status === 429) {
      const retryRaw = headers.get('Retry-After');
      const retryAfter = retryRaw ? Math.round(Number(retryRaw)) : undefined;
      throw new ApifyApiError(
        'Limite de requisições (rate limit) do Apify excedido temporariamente.',
        429,
        'rate_limited',
        Number.isNaN(retryAfter as any) ? undefined : retryAfter
      );
    }

    if (status >= 500) {
      throw new ApifyApiError(
        'Serviço do Apify temporariamente indisponível.',
        503,
        'service_unavailable'
      );
    }

    throw new ApifyApiError(msg || `Erro HTTP ${status} na API do Apify.`, status, 'apify_error');
  }

  async startActorRun(
    actorId: string,
    runInput: Record<string, any>,
    options?: { timeoutSecs?: number; maxItems?: number }
  ): Promise<Record<string, any>> {
    const normId = normalizeActorId(actorId);
    if (!normId) {
      throw new ApifyApiError(
        'Identificador de Actor do Apify não configurado.',
        503,
        'missing_actor_id'
      );
    }

    const query: Record<string, string | number | undefined> = {};
    if (options?.timeoutSecs) query.timeout = Math.round(options.timeoutSecs);
    if (options?.maxItems) query.maxItems = Math.round(options.maxItems);

    const raw = await this.request('POST', `/actors/${normId}/runs`, query, runInput, `Actor ${normId}`);
    const data = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
    if (!data?.id) {
      throw new ApifyApiError('Resposta inesperada do Apify ao iniciar Actor.', 502, 'invalid_upstream_response');
    }
    return data;
  }

  async getRunStatus(runId: string): Promise<Record<string, any>> {
    const clean = String(runId || '').trim();
    if (!clean) throw new ApifyApiError('Identificador runId ausente.', 400, 'bad_request');
    const raw = await this.request('GET', `/actor-runs/${clean}`, undefined, undefined, `Execução ${clean}`);
    return raw?.data && typeof raw.data === 'object' ? raw.data : raw;
  }

  async getDatasetItems(
    datasetId: string,
    options?: { limit?: number; offset?: number; clean?: boolean }
  ): Promise<Array<Record<string, any>>> {
    const cleanId = String(datasetId || '').trim();
    if (!cleanId) return [];
    const raw = await this.request(
      'GET',
      `/datasets/${cleanId}/items`,
      {
        format: 'json',
        clean: options?.clean === false ? 'false' : 'true',
        offset: options?.offset ?? 0,
        limit: options?.limit,
      },
      undefined,
      `Dataset ${cleanId}`
    );
    if (Array.isArray(raw)) return raw.filter((it) => it && typeof it === 'object');
    if (raw && Array.isArray(raw.items)) return raw.items.filter((it: any) => it && typeof it === 'object');
    return [];
  }

  async waitForRunCompletion(
    runId: string,
    initialRun?: Record<string, any>,
    maxWaitSeconds?: number,
    pollIntervalMs: number = 1200
  ): Promise<Record<string, any>> {
    const cfg = getApifyConfig();
    const budgetMs = (maxWaitSeconds ?? cfg.maxRunWaitSeconds) * 1000;
    const started = Date.now();
    let runObj = initialRun?.status ? initialRun : await this.getRunStatus(runId);

    while (true) {
      const st = String(runObj.status || '').toUpperCase();
      if (st === 'SUCCEEDED') return runObj;
      if (TERMINAL_FAILED_STATUSES.has(st)) {
        if (st.includes('TIMED')) {
          throw new ApifyApiError(
            'A coleta no Apify excedeu o tempo limite configurado no Actor.',
            504,
            'execution_timeout',
            undefined,
            { runId, status: st }
          );
        }
        throw new ApifyApiError(
          `A execução do Actor no Apify foi encerrada com status ${st}.`,
          502,
          'actor_run_failed',
          undefined,
          { runId, status: st }
        );
      }

      const elapsed = Date.now() - started;
      if (elapsed >= budgetMs) {
        throw new ApifyApiError(
          'A coleta no Apify excedeu o tempo máximo de espera síncrona.',
          504,
          'execution_timeout',
          undefined,
          { runId, status: st || 'RUNNING' }
        );
      }

      await new Promise((r) => setTimeout(r, Math.min(pollIntervalMs, Math.max(20, budgetMs - elapsed))));
      runObj = await this.getRunStatus(runId);
    }
  }
}

export function buildProfileActorInput(target: ParsedTikTokTarget, videoLimit: number): Record<string, any> {
  return {
    profiles: [target.username || target.canonicalUrl],
    resultsPerPage: videoLimit,
    profileScrapeSections: ['videos'],
    profileSorting: 'latest',
    shouldDownloadVideos: false,
    shouldDownloadCovers: false,
  };
}

export function buildVideoActorInput(videoUrl: string): Record<string, any> {
  return {
    postURLs: [videoUrl],
    resultsPerPage: 1,
    shouldDownloadVideos: false,
    shouldDownloadCovers: false,
  };
}

export const PROGRESS_STAGES = [
  { id: 'validating_input', label: 'Validando URL do TikTok' },
  { id: 'starting_apify', label: 'Iniciando coleta via Apify' },
  { id: 'collecting_data', label: 'Coletando informações públicas' },
  { id: 'normalizing_data', label: 'Processando dados coletados' },
  { id: 'extracting_claims', label: 'Extraindo alegações factuais' },
  { id: 'searching_evidence', label: 'Buscando evidências externas' },
  { id: 'preparing_report', label: 'Preparando relatório final' },
];

export async function startTikTokInvestigation(options: {
  input: string;
  mode?: 'auto' | 'profile' | 'video';
  videoLimit?: number;
  manualTranscript?: string;
  useCache?: boolean;
  client?: ApifyClient;
}): Promise<Record<string, any>> {
  const cfg = getApifyConfig();
  const parsed = parseTikTokInput(options.input, options.mode || 'auto');
  const resolvedMode = parsed.mode;
  const boundedLimit = resolvedMode === 'profile' ? validateProfileLimit(options.videoLimit) : 1;
  const apify = options.client ?? new ApifyClient();
  if (!apify.isConfigured) {
    throw new ApifyApiError(
      'Credencial APIFY_API_TOKEN não configurada no servidor. Configure seu token pessoal do Apify no arquivo .env para coletar perfis e vídeos públicos do TikTok.',
      503,
      'missing_api_token',
      undefined,
      { requiredEnvVar: 'APIFY_API_TOKEN' }
    );
  }

  const actorId = cfg.actorId;
  let targetUrl = parsed.canonicalUrl;
  let targetKey: string;
  let runInput: Record<string, any>;

  if (resolvedMode === 'profile') {
    targetKey = `profile:${(parsed.username || '').toLowerCase()}:${boundedLimit}`;
    runInput = buildProfileActorInput(parsed, boundedLimit);
  } else {
    if (parsed.isShortUrl) {
      targetUrl = await resolveShortTikTokUrl(targetUrl, apify.fetchImpl);
    }
    targetKey = `video:${targetUrl.toLowerCase()}`;
    runInput = buildVideoActorInput(targetUrl);
  }

  if (options.useCache !== false && !options.manualTranscript) {
    const cached = apifyCache.get(targetKey);
    if (cached && Date.now() < cached.expiresAt) {
      const runId = String(cached.data.runId || `cached_${Date.now()}`);
      jobsRegistry.set(runId, {
        runId,
        status: 'SUCCEEDED',
        stage: 'preparing_report',
        stageLabel: 'Preparando relatório final',
        mode: resolvedMode,
        targetKey,
        requestedTarget: parsed,
        resolvedUrl: targetUrl,
        videoLimit: boundedLimit,
        manualTranscript: options.manualTranscript,
        result: { ...cached.data, cached: true },
      });
      return {
        runId,
        status: 'SUCCEEDED',
        stage: 'preparing_report',
        stageLabel: 'Preparando relatório final',
        mode: resolvedMode,
        cached: true,
        result: { ...cached.data, cached: true },
      };
    }
  }

  const existingRunId = inflightTargets.get(targetKey);
  if (existingRunId) {
    const existingJob = jobsRegistry.get(existingRunId);
    if (existingJob && ['READY', 'RUNNING'].includes(existingJob.status)) {
      return {
        runId: existingRunId,
        status: existingJob.status,
        stage: existingJob.stage,
        stageLabel: existingJob.stageLabel,
        mode: resolvedMode,
        deduplicated: true,
      };
    }
  }

  const runData = await apify.startActorRun(actorId, runInput, {
    timeoutSecs: cfg.maxRunWaitSeconds,
    maxItems: boundedLimit,
  });
  const runId = String(runData.id);
  const runStatus = String(runData.status || 'RUNNING').toUpperCase();

  inflightTargets.set(targetKey, runId);
  jobsRegistry.set(runId, {
    runId,
    status: runStatus,
    stage: 'collecting_data',
    stageLabel: 'Coletando informações públicas',
    mode: resolvedMode,
    targetKey,
    requestedTarget: parsed,
    resolvedUrl: targetUrl,
    videoLimit: boundedLimit,
    manualTranscript: options.manualTranscript,
    datasetId: runData.defaultDatasetId,
  });

  if (runStatus === 'SUCCEEDED') {
    return await getTikTokInvestigationStatus(runId, apify);
  }

  return {
    runId,
    status: runStatus,
    stage: 'collecting_data',
    stageLabel: 'Coletando informações públicas',
    mode: resolvedMode,
    deduplicated: false,
    stages: PROGRESS_STAGES,
  };
}

export async function getTikTokInvestigationStatus(
  runId: string,
  client?: ApifyClient
): Promise<Record<string, any>> {
  const existing = jobsRegistry.get(runId);
  if (existing?.status === 'SUCCEEDED' && existing.result) {
    return {
      runId,
      status: 'SUCCEEDED',
      stage: 'preparing_report',
      stageLabel: 'Preparando relatório final',
      mode: existing.mode,
      result: existing.result,
    };
  }

  const cfg = getApifyConfig();
  const apify = client ?? new ApifyClient();
  const runObj = await apify.getRunStatus(runId);
  const currentStatus = String(runObj.status || 'RUNNING').toUpperCase();
  const datasetId = String(runObj.defaultDatasetId || existing?.datasetId || '').trim();

  if (TERMINAL_FAILED_STATUSES.has(currentStatus)) {
    if (existing?.targetKey) inflightTargets.delete(existing.targetKey);
    throw new ApifyApiError(
      `Execução no Apify encerrada com status ${currentStatus}.`,
      currentStatus.includes('TIMED') ? 504 : 502,
      currentStatus.includes('TIMED') ? 'execution_timeout' : 'actor_run_failed',
      undefined,
      { runId, status: currentStatus }
    );
  }

  if (currentStatus !== 'SUCCEEDED') {
    return {
      runId,
      status: currentStatus,
      stage: 'collecting_data',
      stageLabel: 'Coletando informações públicas',
      mode: existing?.mode || 'profile',
    };
  }

  const resolvedMode: 'profile' | 'video' = existing?.mode || 'profile';
  const videoLimit = existing?.videoLimit || cfg.defaultProfileLimit;
  const parsed = existing?.requestedTarget || {};
  const targetUrl = existing?.resolvedUrl || parsed.canonicalUrl;
  const manualTranscript = existing?.manualTranscript;

  const items = await apify.getDatasetItems(datasetId, {
    limit: resolvedMode === 'profile' ? videoLimit : 5,
  });
  const normalized = normalizeApifyDatasetItems(
    items,
    resolvedMode,
    parsed.username,
    targetUrl,
    resolvedMode === 'profile' ? videoLimit : 1
  );

  if (existing?.targetKey) inflightTargets.delete(existing.targetKey);

  if (!normalized.found || !normalized.profile) {
    throw new ApifyApiError(
      normalized.errorReason || 'Nenhum dado público retornado pelo TikTok.',
      404,
      resolvedMode === 'profile' ? 'profile_unavailable_or_empty' : 'video_unavailable_or_empty',
      undefined,
      { runId }
    );
  }

  const comments: Array<Record<string, any>> = [];
  if (resolvedMode === 'video' && normalized.posts.length > 0) {
    const leadPost = normalized.posts[0];
    if (!leadPost.transcript && manualTranscript && String(manualTranscript).trim()) {
      leadPost.transcript = String(manualTranscript).trim();
    }
  }

  const now = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const result = {
    mode: resolvedMode,
    source: 'apify_api',
    isLiveApi: true,
    cached: false,
    runId,
    datasetId,
    retrievedAt: now,
    requestedTarget: parsed,
    statusMessage: `Coleta pública concluída via Apify para @${normalized.profile.username} (${normalized.posts.length} vídeo(s)).`,
    profile: normalized.profile,
    posts: normalized.posts,
    comments,
    missingFields: normalized.missingFields.filter(
      (f) => !(f === 'transcript' && normalized.posts[0]?.transcript)
    ),
    apiDetails: {
      provider: 'Apify',
      endpointUsed: '/v2/actors/{actorId}/runs -> /v2/actor-runs/{runId} -> /v2/datasets/{datasetId}/items',
      runId,
    },
  };

  if (existing?.targetKey && !manualTranscript && cfg.cacheTtlSeconds > 0) {
    apifyCache.set(existing.targetKey, {
      expiresAt: Date.now() + cfg.cacheTtlSeconds * 1000,
      data: result,
    });
  }
  if (existing) {
    existing.status = 'SUCCEEDED';
    existing.result = result;
  }

  return {
    runId,
    status: 'SUCCEEDED',
    stage: 'preparing_report',
    stageLabel: 'Preparando relatório final',
    mode: resolvedMode,
    result,
  };
}

export async function runTikTokInvestigation(options: {
  input: string;
  mode?: 'auto' | 'profile' | 'video';
  videoLimit?: number;
  manualTranscript?: string;
  useCache?: boolean;
  client?: ApifyClient;
}): Promise<Record<string, any>> {
  const started = await startTikTokInvestigation(options);
  if (started.status === 'SUCCEEDED' && started.result) {
    return started.result;
  }
  const apify = options.client ?? new ApifyClient();
  await apify.waitForRunCompletion(started.runId);
  const completed = await getTikTokInvestigationStatus(started.runId, apify);
  return completed.result;
}
