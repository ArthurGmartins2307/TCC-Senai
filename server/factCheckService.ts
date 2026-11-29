/**
 * Fato ou Farsa - Serviço de Checagem Factual Baseada em Evidências
 * Integração com Google GenAI (gemini-4-hydrogen com Google Search Grounding).
 * Nunca mascara falhas da API Gemini com resultados heurísticos silenciosos.
 */

import { ThinkingLevel } from '@google/genai';
import {
  GEMINI_ACTIVE_MODEL,
  callGeminiWithRetry,
  createGeminiClient,
  parseGeminiApiError,
} from './geminiClient.ts';
import type { ParsedGeminiError } from './geminiClient.ts';

export interface VerifiedSource {
  name: string;
  title: string;
  url: string;
  quote?: string;
  isOfficialAgency: boolean;
}

export interface ClaimVerificationItem {
  id: string;
  claimText: string;
  category: 'Saúde' | 'Finanças' | 'Notícias' | 'Ciência' | 'Geral';
  verdict:
    | 'Falso'
    | 'Enganoso'
    | 'Sem Evidências Científicas'
    | 'Exagerado'
    | 'Fora de Contexto'
    | 'Verdadeiro / Respaldado';
  confidenceScore: number; // 0 a 100
  evidenceSummary: string;
  scientificConsensus?: string;
  officialAlert?: string;
  sources: VerifiedSource[];
}

export interface FactCheckResult {
  aiAvailable: boolean;
  status: 'completed' | 'unavailable';
  errorCode?: string;
  httpStatus?: number;
  errorMessage?: string;
  retryAfterSeconds?: number;
  quotaDetails?: ParsedGeminiError['quotaSummary'];
  textAnalyzed: string;
  topic: string;
  claims: ClaimVerificationItem[];
  overallRiskLevel: 'baixo' | 'moderado' | 'alto' | 'critico' | 'indisponivel';
  engineUsed: string;
  investigatedAt: string;
}

/**
 * Extrai sentenças factuais de uma legenda ou texto
 */
export function extractClaimsFromCaption(text: string): string[] {
  if (!text) return [];
  return text
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.replace(/^[🚨⚠️🌿💥✅❌\s]+|[🚨⚠️🌿💥✅❌\s]+$/g, '').trim())
    .filter((s) => s.length > 25);
}

function buildUnavailableFactCheck(
  caption: string,
  topic: string,
  timestamp: string,
  parsedErr: ParsedGeminiError
): FactCheckResult {
  return {
    aiAvailable: false,
    status: 'unavailable',
    errorCode: parsedErr.errorCode,
    httpStatus: parsedErr.httpStatus,
    errorMessage: parsedErr.userMessage,
    retryAfterSeconds: parsedErr.retryAfterSeconds,
    quotaDetails: parsedErr.quotaSummary,
    textAnalyzed: caption,
    topic,
    claims: [],
    overallRiskLevel: 'indisponivel',
    engineUsed: 'Gemini Indisponível',
    investigatedAt: timestamp,
  };
}

/**
 * Executa a checagem factual via Gemini API (com Google Search Grounding quando suportado).
 * Em caso de indisponibilidade, cota excedida ou erro, retorna status explícito de erro
 * sem substituir por resultados heurísticos locais.
 */
export async function verifyClaimsFromText(
  params: {
    caption: string;
    topic?: string;
    profileName?: string;
  },
  options?: {
    apiKey?: string;
    generateFn?: (req: any) => Promise<{ text?: string; candidates?: any[] }>;
    sleepFn?: (ms: number) => Promise<void>;
  }
): Promise<FactCheckResult> {
  const { caption, topic = 'Geral', profileName } = params;
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  const timestamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  if (!apiKey && !options?.generateFn) {
    return buildUnavailableFactCheck(caption, topic, timestamp, {
      errorCode: 'missing_api_key',
      httpStatus: 503,
      retryable: false,
      userMessage: 'Chave GEMINI_API_KEY não configurada no servidor para executar a checagem factual com IA.',
      rawMessage: 'missing_api_key',
    });
  }

  const ai = options?.generateFn ? null : createGeminiClient(apiKey!);
  const invoke = (req: any) =>
    options?.generateFn ? options.generateFn(req) : ai!.models.generateContent(req);

  const prompt = `
Você é o auditor forense de verificação de fatos do sistema Fato ou Farsa.
Analise as afirmações contidas nesta publicação de rede social brasileira:
Perfil: ${profileName || 'Conteúdo sob checagem'}
Texto/Legenda: "${caption}"

Tarefas:
1. Extraia de 1 a 3 alegações factuais testáveis.
2. Verifique se há respaldo científico, alertas de órgãos reguladores do Brasil (ANVISA, CFM, CVM, BC, etc.) ou checagens em agências (Lupa, Aos Fatos, G1 Fato ou Fake).
3. Classifique o veredicto de cada alegação estritamente como um destes:
   - "Falso"
   - "Enganoso"
   - "Sem Evidências Científicas"
   - "Exagerado"
   - "Fora de Contexto"
   - "Verdadeiro / Respaldado"
4. Responda em Português do Brasil com fontes oficiais ou de checagem.
`;

  let response: any = null;
  let usedGrounding = false;

  try {
    response = await callGeminiWithRetry(
      () =>
        invoke({
          model: GEMINI_ACTIVE_MODEL,
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        }),
      {
        maxRetries: 2,
        baseDelayMs: 1200,
        timeoutMs: 20000,
        sleepFn: options?.sleepFn,
      }
    );
    usedGrounding = true;
  } catch (groundingErr: any) {
    const parsedErr: ParsedGeminiError =
      groundingErr?.parsedGeminiError || parseGeminiApiError(groundingErr);

    // Se falhou por cota diária, chave inválida, modelo inexistente ou rate-limit exaurido, não desperdiça nova chamada
    if (
      ['daily_quota_exceeded', 'rate_limit_exceeded', 'invalid_api_key', 'model_not_found'].includes(
        parsedErr.errorCode
      )
    ) {
      console.warn('[Gemini factCheckService] unavailable:', parsedErr.errorCode);
      return buildUnavailableFactCheck(caption, topic, timestamp, parsedErr);
    }

    // Caso o erro seja específico da ferramenta googleSearch, tenta análise direta no Gemini
    try {
      response = await callGeminiWithRetry(
        () =>
          invoke({
            model: GEMINI_ACTIVE_MODEL,
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
        {
          maxRetries: 1,
          baseDelayMs: 1200,
          timeoutMs: 15000,
          sleepFn: options?.sleepFn,
        }
      );
    } catch (directErr: any) {
      const parsedDirect: ParsedGeminiError =
        directErr?.parsedGeminiError || parseGeminiApiError(directErr);
      console.warn('[Gemini factCheckService] direct unavailable:', parsedDirect.errorCode);
      return buildUnavailableFactCheck(caption, topic, timestamp, parsedDirect);
    }
  }

  const responseText = String(response?.text || '').trim();
  if (!responseText) {
    return buildUnavailableFactCheck(caption, topic, timestamp, {
      errorCode: 'gemini_unavailable',
      httpStatus: 502,
      retryable: false,
      userMessage: 'O modelo Gemini não retornou texto válido para concluir a checagem factual.',
      rawMessage: 'empty_response',
    });
  }

  const groundingChunks = (response?.candidates?.[0]?.groundingMetadata as any)?.groundingChunks || [];
  const extractedSources: VerifiedSource[] = groundingChunks
    .filter((chunk: any) => chunk?.web?.uri)
    .map((chunk: any) => ({
      name: chunk.web?.title ? String(chunk.web.title).split('-')[0].trim() : 'Fonte Web Verificada',
      title: String(chunk.web?.title || 'Referência Externa'),
      url: String(chunk.web?.uri),
      isOfficialAgency:
        String(chunk.web?.uri || '').includes('.gov.br') ||
        String(chunk.web?.uri || '').includes('.org.br'),
    }));

  const rawClaims = extractClaimsFromCaption(caption);
  const primaryClaim = rawClaims[0] || caption.slice(0, 140);

  let verdict: ClaimVerificationItem['verdict'] = 'Sem Evidências Científicas';
  const lowerRes = responseText.toLowerCase();
  if (lowerRes.includes('falso') || lowerRes.includes('inverídico') || lowerRes.includes('golpe')) {
    verdict = 'Falso';
  } else if (lowerRes.includes('enganoso') || lowerRes.includes('distorcido')) {
    verdict = 'Enganoso';
  } else if (lowerRes.includes('verdadeiro') || lowerRes.includes('comprovado') || lowerRes.includes('respaldado')) {
    verdict = 'Verdadeiro / Respaldado';
  } else if (lowerRes.includes('fora de contexto')) {
    verdict = 'Fora de Contexto';
  } else if (lowerRes.includes('exagerado')) {
    verdict = 'Exagerado';
  }

  const claimItem: ClaimVerificationItem = {
    id: `claim_${Date.now()}_1`,
    claimText: primaryClaim,
    category: (topic as any) || 'Geral',
    verdict,
    confidenceScore: verdict === 'Falso' ? 95 : 85,
    evidenceSummary: responseText.slice(0, 600) + (responseText.length > 600 ? '...' : ''),
    sources: extractedSources.slice(0, 4),
  };

  const riskLevel = verdict === 'Falso' ? 'critico' : verdict === 'Enganoso' ? 'alto' : 'moderado';

  return {
    aiAvailable: true,
    status: 'completed',
    textAnalyzed: caption,
    topic,
    claims: [claimItem],
    overallRiskLevel: riskLevel,
    engineUsed: usedGrounding
      ? `Google Gemini (${GEMINI_ACTIVE_MODEL} + Google Search Grounding)`
      : `Google Gemini (${GEMINI_ACTIVE_MODEL})`,
    investigatedAt: timestamp,
  };
}
