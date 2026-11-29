/**
 * Fato ou Farsa - Manipulador de Análise Forense com Google Gemini (Server-side)
 * Plataforma TikTok - Utiliza @google/genai com o modelo gemini-4-hydrogen,
 * backoff exponencial para erros transitórios e transparência total em falhas de cota/serviço.
 */

import { ThinkingLevel, Type } from '@google/genai';
import {
  GEMINI_ACTIVE_MODEL,
  callGeminiWithRetry,
  createGeminiClient,
  parseGeminiApiError,
} from './geminiClient.ts';
import type { ParsedGeminiError } from './geminiClient.ts';

function buildUnavailableAnalysis(parsedErr: ParsedGeminiError) {
  return {
    aiAvailable: false,
    status: 'unavailable' as const,
    errorCode: parsedErr.errorCode,
    httpStatus: parsedErr.httpStatus,
    errorMessage: parsedErr.userMessage,
    retryAfterSeconds: parsedErr.retryAfterSeconds,
    quotaDetails: parsedErr.quotaSummary,
    classification: 'Dados insuficientes para concluir' as const,
    confidenceScore: 0,
    confidenceLevel: 'Baixa' as const,
    evidenceSummary: `A verificação por Inteligência Artificial (Gemini) não pôde ser concluída: ${parsedErr.userMessage}`,
    supportingObservations: [],
    alternativeExplanations: [],
    limitations: [
      parsedErr.userMessage,
      'Nenhuma classificação automática por IA foi gerada para este relatório.',
    ],
    recommendedNextSteps: [
      'Os dados públicos e métricas coletados via Apify permanecem íntegros e disponíveis neste painel.',
      'Clique em "Tentar novamente com IA" em alguns instantes ou verifique os limites da chave GEMINI_API_KEY.',
    ],
    analyzedAspects: [],
    investigatedAt: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
    modelUsed: 'Gemini Indisponível',
    requiresOfficialReport: false,
  };
}

export async function handleAiAnalysis(
  payload: {
    profile: any;
    posts: any[];
    statistics: any;
  },
  options?: {
    apiKey?: string;
    generateFn?: (req: any) => Promise<{ text?: string }>;
    sleepFn?: (ms: number) => Promise<void>;
  }
) {
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;

  if (!apiKey && !options?.generateFn) {
    return buildUnavailableAnalysis({
      errorCode: 'missing_api_key',
      httpStatus: 503,
      retryable: false,
      userMessage: 'Chave GEMINI_API_KEY não configurada no ambiente do servidor.',
      rawMessage: 'missing_api_key',
    });
  }

  try {
    const ai = options?.generateFn ? null : createGeminiClient(apiKey!);

    const systemInstruction = `
Você é o motor forense de Inteligência Artificial do Fato ou Farsa, uma plataforma de verificação de conteúdos e vídeos do TikTok.
Sua missão é avaliar evidências numéricas, contextuais e semânticas de vídeos curtos de forma rigorosa, imparcial e em conformidade com as leis do Brasil (Marco Civil, LGPD, ANVISA, CVM).

DIRETRIZES CRÍTICAS:
1. Analise as evidências. Explique a incerteza. NUNCA invente uma conclusão.
2. Mantenha estrita distinção entre:
   - Padrões incomuns de engajamento no TikTok (views altos com poucas curtidas refletem entrega algorítmica da FYP ou rejeição, não provam má-fé por si sós).
   - Conteúdo potencialmente enganoso (promessas de enriquecimento rápido, robôs de Pix, curas milagrosas em 48h, desinformação eleitoral/social).
   - Evidências suficientes para justificar investigação adicional ou consulta a órgãos oficiais.
3. Responda ESTRITAMENTE em Português do Brasil (pt-BR).
4. A classificação DEVE ser OBRIGATORIAMENTE uma destas 5 frases exatas:
   - "Sem indícios relevantes identificados"
   - "Indícios que merecem investigação"
   - "Possível conteúdo enganoso"
   - "Evidências consistentes de falsidade ou manipulação"
   - "Dados insuficientes para concluir"
`;

    const posts = Array.isArray(payload.posts) ? payload.posts : [];
    const userPrompt = `
Investigue este criador e vídeos do TikTok:
Perfil:
- Usuário: @${payload.profile?.username} (${payload.profile?.fullName})
- Bio: "${payload.profile?.biography}"
- Categoria: ${payload.profile?.category}
- Seguidores: ${payload.profile?.followersCount} | Verificado no TikTok: ${payload.profile?.isVerified ? 'Sim' : 'Não'}

Resumo Estatístico Calculado:
- Total de Vídeos Analisados: ${payload.statistics?.totalPostsAnalyzed}
- Média de Plays (Views): ${payload.statistics?.avgViews ?? 'N/D'} | Mediana: ${payload.statistics?.medianViews ?? 'N/D'}
- Relação Curtidas / Views: ${payload.statistics?.likesToViewsRatio ? payload.statistics.likesToViewsRatio.toFixed(2) + '%' : 'N/D'}
- Outliers Detectados: ${payload.statistics?.outlierCount}
- Pontuação de Anomalia de Engajamento: ${payload.statistics?.suspiciousEngagementScore}/100

Amostra de Vídeos do TikTok:
${posts
  .slice(0, 8)
  .map(
    (p, i) =>
      `[Vídeo ${i + 1}] Formato: ${p.type} | Plays: ${p.viewsCount ?? 'N/D'} | Curtidas: ${p.likesCount ?? 'N/D'} | Outlier: ${p.isOutlier ? 'SIM' : 'NÃO'}
Legenda: "${p.caption}"
${p.transcript ? `Transcrição/Áudio: "${p.transcript}"` : ''}
${p.soundTitle ? `Som: "${p.soundTitle}"` : ''}`
  )
  .join('\n\n')}

Avalie com rigor forense e retorne o JSON estruturado.
`;

    const requestPayload = {
      model: GEMINI_ACTIVE_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classification: {
              type: Type.STRING,
              description: 'Uma das 5 classificações exatas em português brasileiro permitidas.',
            },
            confidenceScore: {
              type: Type.NUMBER,
              description: 'Pontuação de 0 a 100 indicando o grau de evidência disponível.',
            },
            confidenceLevel: {
              type: Type.STRING,
              description: 'Baixa, Média ou Alta',
            },
            evidenceSummary: {
              type: Type.STRING,
              description: 'Síntese forense concisa em português do Brasil.',
            },
            supportingObservations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Principais evidências e fatos verificáveis observados.',
            },
            alternativeExplanations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Hipóteses benignas que justificam o padrão observado.',
            },
            limitations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'O que não pôde ser verificado ou dados indisponíveis.',
            },
            recommendedNextSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Ações recomendadas para o cidadão ou analista.',
            },
            analyzedAspects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  aspect: { type: Type.STRING },
                  evaluation: { type: Type.STRING },
                  status: { type: Type.STRING, description: 'normal, alerta ou critico' },
                },
                required: ['aspect', 'evaluation', 'status'],
              },
            },
            requiresOfficialReport: {
              type: Type.BOOLEAN,
              description: 'True se houver suspeita grave justificando encaminhamento para denúncia.',
            },
          },
          required: [
            'classification',
            'confidenceScore',
            'confidenceLevel',
            'evidenceSummary',
            'supportingObservations',
            'alternativeExplanations',
            'limitations',
            'recommendedNextSteps',
            'analyzedAspects',
            'requiresOfficialReport',
          ],
        },
      },
    };

    const response = await callGeminiWithRetry(
      () =>
        options?.generateFn
          ? options.generateFn(requestPayload)
          : ai!.models.generateContent(requestPayload),
      {
        maxRetries: 2,
        baseDelayMs: 1200,
        timeoutMs: 20000,
        sleepFn: options?.sleepFn,
        onRetry: (attempt, delayMs, parsedErr) => {
          console.warn(
            `[Gemini analyzeHandler] Retry #${attempt} em ${delayMs}ms (${parsedErr.errorCode})`
          );
        },
      }
    );

    const cleanJsonText = String(response?.text || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');

    if (!cleanJsonText) {
      return buildUnavailableAnalysis({
        errorCode: 'gemini_unavailable',
        httpStatus: 502,
        retryable: false,
        userMessage: 'O modelo Gemini retornou uma resposta vazia e não concluiu a avaliação.',
        rawMessage: 'empty_response',
      });
    }

    const parsed = JSON.parse(cleanJsonText);
    return {
      ...parsed,
      aiAvailable: true,
      status: 'completed' as const,
      investigatedAt: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      modelUsed: `${GEMINI_ACTIVE_MODEL} (TikTok Verification Engine)`,
    };
  } catch (err: any) {
    const parsedErr: ParsedGeminiError = err?.parsedGeminiError || parseGeminiApiError(err);
    console.warn('[Gemini analyzeHandler] unavailable:', parsedErr.errorCode, parsedErr.rawMessage.slice(0, 240));
    return buildUnavailableAnalysis(parsedErr);
  }
}
