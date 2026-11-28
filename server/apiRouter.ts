/**
 * Fato ou Farsa - Roteador Central de APIs (Plataforma TikTok via Apify)
 * Gerencia /api/status, /api/integrations/apify/status, /api/tiktok/investigations,
 * /api/tiktok/profile, /api/verify-claims e /api/analyze.
 */

import { handleAiAnalysis } from './analyzeHandler.ts';
import { fetchTikTokData } from './tiktokService.ts';
import { verifyClaimsFromText } from './factCheckService.ts';
import {
  ApifyApiError,
  getApifyConfigStatus,
  startTikTokInvestigation,
  getTikTokInvestigationStatus,
  runTikTokInvestigation,
} from './apifyService.ts';

function normalizePath(rawPath: string): string {
  if (rawPath.length > 1 && rawPath.endsWith('/')) {
    return rawPath.slice(0, -1);
  }
  return rawPath;
}

export interface ApiDispatchContext {
  origin?: string;
  acceptHeader?: string;
}

export interface ApiDispatchResult {
  status: number;
  data: any;
  redirectTo?: string;
}

function handleApifyError(err: any): ApiDispatchResult {
  if (err instanceof ApifyApiError) {
    return { status: err.statusCode, data: err.toJSON() };
  }
  return {
    status: 500,
    data: {
      error: true,
      errorCode: 'service_unavailable',
      message: err?.message || 'Erro interno ao consultar a integração Apify.',
    },
  };
}

async function enrichCompletedInvestigation(
  payload: Record<string, any>,
  includeFactCheck: boolean
): Promise<Record<string, any>> {
  if (payload.status !== 'SUCCEEDED' || !payload.result) {
    return payload;
  }

  const collected = payload.result;
  const posts = Array.isArray(collected.posts) ? collected.posts : [];
  const profile = collected.profile || {};

  if (includeFactCheck) {
    const combinedText = posts
      .slice(0, 3)
      .map((p: any) => p.transcript || p.caption || '')
      .filter(Boolean)
      .join('\n')
      .trim() || String(profile.biography || '').trim();

    if (combinedText) {
      payload.factCheck = await verifyClaimsFromText({
        caption: combinedText,
        topic: profile.category || 'Geral',
        profileName: profile.username,
      });
    }

    const stats = payload.statistics || (() => {
      const views = posts
        .map((p: any) => p?.viewsCount)
        .filter((v: any) => typeof v === 'number' && Number.isFinite(v));
      const likes = posts
        .map((p: any) => p?.likesCount)
        .filter((v: any) => typeof v === 'number' && Number.isFinite(v));
      const totalViews = views.reduce((a: number, b: number) => a + b, 0);
      const totalLikes = likes.reduce((a: number, b: number) => a + b, 0);
      const sorted = [...views].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const medianViews =
        sorted.length === 0
          ? null
          : sorted.length % 2 !== 0
            ? sorted[mid]
            : (sorted[mid - 1] + sorted[mid]) / 2;
      return {
        totalPostsAnalyzed: posts.length,
        postsWithMetricsCount: views.length,
        avgViews: views.length > 0 ? totalViews / views.length : null,
        medianViews,
        likesToViewsRatio: totalViews > 0 ? (totalLikes / totalViews) * 100 : null,
        outlierCount: posts.filter((p: any) => p?.isOutlier).length,
        suspiciousEngagementScore: 0,
      };
    })();

    payload.statistics = stats;
    payload.aiAnalysis = await handleAiAnalysis({
      profile,
      posts,
      statistics: stats,
    });
  }

  return payload;
}

export async function dispatchApiRoute(
  rawPath: string,
  method: string,
  body: any,
  query: Record<string, string>,
  _context: ApiDispatchContext = {}
): Promise<ApiDispatchResult> {
  const path = normalizePath(rawPath);

  // 1. GET /api/status
  if (path === '/api/status' && method === 'GET') {
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
    const apifyStatus = getApifyConfigStatus();
    const hasApify = Boolean(apifyStatus.configured);

    return {
      status: 200,
      data: {
        system: 'Fato ou Farsa API Gateway',
        version: '5.0.0',
        platform: 'TikTok',
        environment: process.env.NODE_ENV || 'development',
        gemini: {
          configured: hasGeminiKey,
          model: 'gemini-4-hydrogen',
          searchGroundingSupported: true,
          mode: hasGeminiKey ? 'active' : 'deterministic_fallback',
        },
        tiktok: {
          configured: hasApify,
          provider: 'Apify',
          exclusiveProvider: true,
          mode: hasApify ? 'apify_api' : 'awaiting_apify_configuration',
          apiVersion: 'Apify API v2',
          investigationEndpoint: '/api/tiktok/investigations/',
          statusEndpoint: '/api/integrations/apify/status/',
          dynamicProfilesAndVideos: true,
        },
        factCheckEngine: {
          status: 'online',
          sourcesCount: 8,
          regulatoryAgencies: ['ANVISA', 'CFM', 'SBD', 'CVM', 'Banco Central'],
          factCheckingPartners: [
            'Agência Lupa',
            'Aos Fatos',
            'Projeto Comprova',
            'G1 Fato ou Fake',
            'Estadão Verifica',
          ],
        },
        apify: apifyStatus,
      },
    };
  }

  // 2. GET /api/integrations/apify/status
  if (path === '/api/integrations/apify/status' && method === 'GET') {
    return {
      status: 200,
      data: getApifyConfigStatus(),
    };
  }

  // 3. POST /api/tiktok/investigations (Inicia investigação dinâmica assíncrona ou síncrona via Apify)
  if (path === '/api/tiktok/investigations' && method === 'POST') {
    const targetInput = String(body?.input || body?.usernameOrUrl || body?.username || '').trim();
    const mode = (body?.mode === 'profile' || body?.mode === 'video' ? body.mode : 'auto') as
      | 'auto'
      | 'profile'
      | 'video';
    const videoLimit = body?.videoLimit;
    const manualTranscript = body?.manualTranscript;
    const asyncMode = body?.asyncMode !== false;
    const includeFactCheck = body?.includeFactCheck !== false;
    const useCache = body?.useCache !== false;

    if (!targetInput && !manualTranscript) {
      return {
        status: 400,
        data: {
          error: true,
          errorCode: 'invalid_tiktok_input',
          message: 'Informe um @usuário, URL de perfil ou URL de vídeo do TikTok.',
        },
      };
    }

    try {
      if (asyncMode && targetInput) {
        const started = await startTikTokInvestigation({
          input: targetInput,
          mode,
          videoLimit,
          manualTranscript,
          useCache,
        });
        const enriched = await enrichCompletedInvestigation(started, includeFactCheck);
        return { status: 200, data: enriched };
      }

      const collected = targetInput
        ? await runTikTokInvestigation({
            input: targetInput,
            mode,
            videoLimit,
            manualTranscript,
            useCache,
          })
        : await fetchTikTokData('@conteudo_manual', manualTranscript, { mode });

      const payload: Record<string, any> = {
        runId: collected.runId,
        status: 'SUCCEEDED',
        stage: 'preparing_report',
        stageLabel: 'Preparando relatório final',
        mode: collected.mode || mode,
        result: collected,
      };
      const enriched = await enrichCompletedInvestigation(payload, includeFactCheck);
      return { status: 200, data: enriched };
    } catch (err) {
      return handleApifyError(err);
    }
  }

  // 4. GET /api/tiktok/investigations/:runId (Polling de execução Apify)
  if (path.startsWith('/api/tiktok/investigations/') && method === 'GET') {
    const runId = decodeURIComponent(path.replace('/api/tiktok/investigations/', '')).trim();
    if (!runId) {
      return {
        status: 400,
        data: { error: true, errorCode: 'bad_request', message: 'Identificador runId ausente.' },
      };
    }

    const includeFactCheck = !['0', 'false'].includes(String(query?.includeFactCheck || '').toLowerCase());
    try {
      const statusPayload = await getTikTokInvestigationStatus(runId);
      const enriched = await enrichCompletedInvestigation(statusPayload, includeFactCheck);
      return { status: 200, data: enriched };
    } catch (err) {
      return handleApifyError(err);
    }
  }

  // 5. POST /api/tiktok/profile
  if (path === '/api/tiktok/profile' && method === 'POST') {
    const usernameOrUrl =
      body?.usernameOrUrl || body?.username || body?.input || query?.usernameOrUrl || query?.username;
    const manualTranscript = body?.manualTranscript;
    const mode = body?.mode === 'profile' || body?.mode === 'video' ? body.mode : 'auto';
    const videoLimit = body?.videoLimit;

    if (!usernameOrUrl && !manualTranscript) {
      return {
        status: 400,
        data: {
          error: true,
          errorCode: 'invalid_tiktok_input',
          message: 'O link de vídeo, URL de perfil, @usuário ou transcrição manual é obrigatório.',
        },
      };
    }

    try {
      const result = await fetchTikTokData(usernameOrUrl || '@conteudo_manual', manualTranscript, {
        mode,
        videoLimit,
      });
      return { status: 200, data: result };
    } catch (err) {
      return handleApifyError(err);
    }
  }

  // 6. POST /api/verify-claims
  if (path === '/api/verify-claims' && method === 'POST') {
    const caption = body?.caption || body?.text || body?.transcript;
    if (!caption) {
      return {
        status: 400,
        data: { error: 'O texto ou legenda para verificação é obrigatório.' },
      };
    }
    const topic = body?.topic || 'Geral';
    const profileName = body?.profileName;
    const result = await verifyClaimsFromText({ caption, topic, profileName });
    if (result.aiAvailable === false) {
      return {
        status: result.httpStatus || 503,
        data: {
          error: true,
          errorCode: result.errorCode || 'gemini_unavailable',
          message:
            result.errorMessage ||
            'A verificação factual por Inteligência Artificial (Gemini) não pôde ser concluída.',
          ...result,
        },
      };
    }
    return {
      status: 200,
      data: result,
    };
  }

  // 7. POST /api/analyze
  if (path === '/api/analyze' && method === 'POST') {
    const result = await handleAiAnalysis(body);
    if (result.aiAvailable === false) {
      return {
        status: result.httpStatus || 503,
        data: {
          error: true,
          errorCode: result.errorCode || 'gemini_unavailable',
          message:
            result.errorMessage ||
            'A análise por Inteligência Artificial (Gemini) não pôde ser concluída.',
          ...result,
        },
      };
    }
    return {
      status: 200,
      data: result,
    };
  }

  return {
    status: 404,
    data: { error: `Rota API não encontrada: ${method} ${path}` },
  };
}
