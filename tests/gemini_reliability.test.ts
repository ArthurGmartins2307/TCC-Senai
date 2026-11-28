/**
 * Fato ou Farsa — Testes de Confiabilidade Gemini (Model Verification, 429 Root Cause, Retry/Backoff & Honest Failure)
 * Garante que:
 * - Erros 429 distinguem cota diária esgotada (sem retry) vs limite transitório RPM/TPM (com backoff exponencial)
 * - Falhas de Gemini nunca mascaram resultados determinísticos locais como verificação de IA
 * - Rotas /api/analyze e /api/verify-claims retornam status HTTP de erro apropriado enquanto a coleta Apify permanece preservada
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GEMINI_ACTIVE_MODEL,
  callGeminiWithRetry,
  parseGeminiApiError,
} from '../server/geminiClient.ts';
import { handleAiAnalysis } from '../server/analyzeHandler.ts';
import { verifyClaimsFromText } from '../server/factCheckService.ts';
import { dispatchApiRoute } from '../server/apiRouter.ts';
import { clearApifyCache } from '../server/apifyService.ts';

test('01. GEMINI_ACTIVE_MODEL uses verified supported model gemini-4-hydrogen', () => {
  assert.equal(GEMINI_ACTIVE_MODEL, 'gemini-4-hydrogen');
});

test('02. parseGeminiApiError distinguishes daily free-tier quota exhaustion (non-retryable) vs RPM/TPM rate limit (retryable)', () => {
  const realDaily429Payload = JSON.stringify({
    error: {
      code: 429,
      message:
        'You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-4-hydrogen. Please retry in 56450.25s.',
      status: 'RESOURCE_EXHAUSTED',
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
          violations: [
            {
              quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
              quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
              quotaValue: '20',
            },
          ],
        },
        {
          '@type': 'type.googleapis.com/google.rpc.RetryInfo',
          retryDelay: '56450s',
        },
      ],
    },
  });

  const parsedDaily = parseGeminiApiError(new Error(`429 RESOURCE_EXHAUSTED: ${realDaily429Payload}`));
  assert.equal(parsedDaily.errorCode, 'daily_quota_exceeded');
  assert.equal(parsedDaily.httpStatus, 429);
  assert.equal(parsedDaily.retryable, false);
  assert.equal(parsedDaily.retryAfterSeconds, 56450);
  assert.equal(parsedDaily.quotaSummary?.quotaCategory, 'daily_requests');
  assert.equal(parsedDaily.quotaSummary?.quotaId, 'GenerateRequestsPerDayPerProjectPerModel-FreeTier');
  assert.equal(parsedDaily.quotaSummary?.quotaLimit, '20');
  assert.ok(parsedDaily.userMessage.includes('20'));

  const rpm429Payload = JSON.stringify({
    error: {
      code: 429,
      message: 'Quota exceeded for metric: generate_content_requests_per_minute',
      status: 'RESOURCE_EXHAUSTED',
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
          violations: [
            {
              quotaMetric: 'generativelanguage.googleapis.com/generate_requests_per_minute',
              quotaId: 'GenerateRequestsPerMinutePerProjectPerModel',
              quotaValue: '15',
            },
          ],
        },
        {
          '@type': 'type.googleapis.com/google.rpc.RetryInfo',
          retryDelay: '2s',
        },
      ],
    },
  });

  const parsedRpm = parseGeminiApiError(new Error(rpm429Payload));
  assert.equal(parsedRpm.errorCode, 'rate_limit_exceeded');
  assert.equal(parsedRpm.httpStatus, 429);
  assert.equal(parsedRpm.retryable, true);
  assert.equal(parsedRpm.retryAfterSeconds, 2);
  assert.equal(parsedRpm.quotaSummary?.quotaCategory, 'rpm_or_tpm');

  const parsedInvalidKey = parseGeminiApiError(new Error('400 INVALID_ARGUMENT: API_KEY_INVALID'));
  assert.equal(parsedInvalidKey.errorCode, 'invalid_api_key');
  assert.equal(parsedInvalidKey.retryable, false);

  const parsedNotFound = parseGeminiApiError(
    new Error('404 NOT_FOUND: models/gemini-3.8-flash is not found for api version v1beta')
  );
  assert.equal(parsedNotFound.errorCode, 'model_not_found');
  assert.equal(parsedNotFound.httpStatus, 404);
  assert.equal(parsedNotFound.retryable, false);

  const parsedTimeout = parseGeminiApiError(new Error('TIMEOUT'));
  assert.equal(parsedTimeout.errorCode, 'timeout');
  assert.equal(parsedTimeout.httpStatus, 504);
  assert.equal(parsedTimeout.retryable, true);
});

test('03. callGeminiWithRetry retries transient 503/RPM errors with exponential backoff and fails fast on daily_quota_exceeded', async () => {
  // 3a. Transient 503 -> 429 RPM -> Success
  const delays: number[] = [];
  let attempts = 0;
  const result = await callGeminiWithRetry(
    async () => {
      attempts++;
      if (attempts === 1) {
        throw new Error('503 UNAVAILABLE: Service temporarily overloaded');
      }
      if (attempts === 2) {
        throw new Error(
          JSON.stringify({
            error: {
              code: 429,
              status: 'RESOURCE_EXHAUSTED',
              message: 'Requests per minute limit reached. Please retry in 2s.',
            },
          })
        );
      }
      return { ok: true };
    },
    {
      maxRetries: 3,
      baseDelayMs: 500,
      maxDelayMs: 5000,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
    }
  );
  assert.deepEqual(result, { ok: true });
  assert.equal(attempts, 3);
  assert.equal(delays.length, 2);
  assert.ok(delays[0] >= 500 && delays[0] < 800);
  assert.ok(delays[1] >= 2000 && delays[1] <= 5000);

  // 3b. Daily quota exceeded -> must fail immediately (1 attempt, 0 sleeps)
  let dailyAttempts = 0;
  let dailySleeps = 0;
  await assert.rejects(
    () =>
      callGeminiWithRetry(
        async () => {
          dailyAttempts++;
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                status: 'RESOURCE_EXHAUSTED',
                details: [
                  {
                    '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                    violations: [
                      {
                        quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
                        quotaValue: '20',
                      },
                    ],
                  },
                  { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '50000s' },
                ],
              },
            })
          );
        },
        {
          maxRetries: 3,
          sleepFn: async () => {
            dailySleeps++;
          },
        }
      ),
    (err: any) => err?.parsedGeminiError?.errorCode === 'daily_quota_exceeded'
  );
  assert.equal(dailyAttempts, 1);
  assert.equal(dailySleeps, 0);
});

test('04. handleAiAnalysis returns structured unavailable result (never silent deterministic verdict) on missing key or quota error', async () => {
  const samplePayload = {
    profile: { username: 'nasa', fullName: 'NASA', biography: 'Space', category: 'Ciência', followersCount: 1000, isVerified: true },
    posts: [{ type: 'video', caption: 'Chá milagroso cura diabetes em 48 horas', viewsCount: 5000, likesCount: 100 }],
    statistics: { totalPostsAnalyzed: 1, avgViews: 5000, medianViews: 5000, likesToViewsRatio: 2, outlierCount: 0, suspiciousEngagementScore: 0 },
  };

  // Missing API key
  const noKeyRes = await handleAiAnalysis(samplePayload, { apiKey: '' });
  assert.equal(noKeyRes.aiAvailable, false);
  assert.equal(noKeyRes.status, 'unavailable');
  assert.equal(noKeyRes.errorCode, 'missing_api_key');
  assert.equal(noKeyRes.httpStatus, 503);
  assert.equal(noKeyRes.modelUsed, 'Gemini Indisponível');
  assert.deepEqual(noKeyRes.supportingObservations, []);

  // Daily quota error -> fails fast, honest unavailable state
  let called = 0;
  const quotaRes = await handleAiAnalysis(samplePayload, {
    apiKey: 'fake_key',
    sleepFn: async () => {},
    generateFn: async (req) => {
      called++;
      assert.equal(req.model, GEMINI_ACTIVE_MODEL);
      throw new Error(
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            details: [
              {
                '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }],
              },
              { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '40000s' },
            ],
          },
        })
      );
    },
  });
  assert.equal(called, 1);
  assert.equal(quotaRes.aiAvailable, false);
  assert.equal(quotaRes.status, 'unavailable');
  assert.equal(quotaRes.errorCode, 'daily_quota_exceeded');
  assert.equal(quotaRes.httpStatus, 429);
  assert.deepEqual(quotaRes.supportingObservations, []);

  // Successful live-style response
  const okRes = await handleAiAnalysis(samplePayload, {
    apiKey: 'fake_key',
    generateFn: async (req) => {
      assert.equal(req.model, 'gemini-4-hydrogen');
      return {
        text: JSON.stringify({
          classification: 'Sem indícios relevantes identificados',
          confidenceScore: 88,
          confidenceLevel: 'Alta',
          evidenceSummary: 'Conteúdo compatível com divulgação científica.',
          supportingObservations: ['Perfil verificado institucionalmente'],
          alternativeExplanations: ['Variação orgânica'],
          limitations: ['Amostra unitária'],
          recommendedNextSteps: ['Nenhuma ação adicional'],
          analyzedAspects: [{ aspect: 'Credibilidade', evaluation: 'Consistente', status: 'normal' }],
          requiresOfficialReport: false,
        }),
      };
    },
  });
  assert.equal(okRes.aiAvailable, true);
  assert.equal(okRes.status, 'completed');
  assert.ok(okRes.modelUsed.includes('gemini-4-hydrogen'));
});

test('05. verifyClaimsFromText stops immediately on quota error and never returns local heuristic verdicts', async () => {
  const backupKey = process.env.GEMINI_API_KEY;
  try {
    // Missing key
    delete process.env.GEMINI_API_KEY;
    const missing = await verifyClaimsFromText(
      { caption: 'Chá da Amazônia cura diabetes em 48 horas!', topic: 'Saúde' },
      { apiKey: '' }
    );
    assert.equal(missing.aiAvailable, false);
    assert.equal(missing.status, 'unavailable');
    assert.equal(missing.errorCode, 'missing_api_key');
    assert.equal(missing.overallRiskLevel, 'indisponivel');
    assert.deepEqual(missing.claims, []);

    // Quota exceeded on Grounding -> must NOT make a redundant direct call and must NOT fake heuristic claims
    let calls = 0;
    const quotaFail = await verifyClaimsFromText(
      { caption: 'Chá da Amazônia cura diabetes em 48 horas!', topic: 'Saúde' },
      {
        apiKey: 'fake_key',
        sleepFn: async () => {},
        generateFn: async () => {
          calls++;
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                status: 'RESOURCE_EXHAUSTED',
                details: [
                  {
                    '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
                    violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '20' }],
                  },
                ],
              },
            })
          );
        },
      }
    );
    assert.equal(calls, 1);
    assert.equal(quotaFail.aiAvailable, false);
    assert.equal(quotaFail.status, 'unavailable');
    assert.equal(quotaFail.errorCode, 'daily_quota_exceeded');
    assert.deepEqual(quotaFail.claims, []);
  } finally {
    if (backupKey !== undefined) process.env.GEMINI_API_KEY = backupKey;
    else delete process.env.GEMINI_API_KEY;
  }
});

test('06. API router returns 503/429 on /api/analyze & /api/verify-claims when Gemini unavailable, while Apify /api/tiktok/investigations still succeeds', async () => {
  const backupGemini = process.env.GEMINI_API_KEY;
  const backupApify = process.env.APIFY_API_TOKEN;
  const originalFetch = globalThis.fetch;
  clearApifyCache();

  try {
    delete process.env.GEMINI_API_KEY;
    process.env.APIFY_API_TOKEN = 'apify_test_tok';

    const analyzeRes = await dispatchApiRoute(
      '/api/analyze',
      'POST',
      { profile: { username: 'nasa' }, posts: [], statistics: {} },
      {}
    );
    assert.equal(analyzeRes.status, 503);
    assert.equal(analyzeRes.data.error, true);
    assert.equal(analyzeRes.data.aiAvailable, false);
    assert.equal(analyzeRes.data.errorCode, 'missing_api_key');

    const verifyRes = await dispatchApiRoute(
      '/api/verify-claims',
      'POST',
      { caption: 'Afirmação teste para checagem factual', topic: 'Geral' },
      {}
    );
    assert.equal(verifyRes.status, 503);
    assert.equal(verifyRes.data.error, true);
    assert.equal(verifyRes.data.aiAvailable, false);
    assert.equal(verifyRes.data.claims.length, 0);

    // Apify investigation with includeFactCheck=true still returns 200 with collected TikTok posts + honest aiAvailable:false
    globalThis.fetch = (async (url: any) => {
      const sUrl = String(url);
      if (sUrl.includes('/runs')) {
        return new Response(
          JSON.stringify({ data: { id: 'run_apify_ok', status: 'SUCCEEDED', defaultDatasetId: 'ds_ok' } }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (sUrl.includes('/datasets/ds_ok/items')) {
        return new Response(
          JSON.stringify([
            {
              id: '999000111',
              text: 'Observação espacial da NASA',
              playCount: 50000,
              diggCount: 4000,
              commentCount: 120,
              authorMeta: { name: 'nasa', nickName: 'NASA', fans: 9000000, verified: true },
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ data: { id: 'run_apify_ok', status: 'SUCCEEDED', defaultDatasetId: 'ds_ok' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as any;

    const invRes = await dispatchApiRoute(
      '/api/tiktok/investigations',
      'POST',
      { input: 'https://www.tiktok.com/@nasa', mode: 'auto', asyncMode: true, includeFactCheck: true },
      {}
    );
    assert.equal(invRes.status, 200);
    assert.equal(invRes.data.result.source, 'apify_api');
    assert.equal(invRes.data.result.profile.username, 'nasa');
    assert.equal(invRes.data.aiAnalysis.aiAvailable, false);
    assert.equal(invRes.data.factCheck.aiAvailable, false);
  } finally {
    globalThis.fetch = originalFetch;
    clearApifyCache();
    if (backupGemini !== undefined) process.env.GEMINI_API_KEY = backupGemini;
    else delete process.env.GEMINI_API_KEY;
    if (backupApify !== undefined) process.env.APIFY_API_TOKEN = backupApify;
    else delete process.env.APIFY_API_TOKEN;
  }
});
