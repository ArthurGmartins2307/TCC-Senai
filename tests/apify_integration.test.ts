/**
 * Fato ou Farsa — Suíte de Testes Unitários e de Integração Apify (API v2)
 * Cobre coleta dinâmica sob demanda de qualquer perfil ou vídeo do TikTok
 * exigindo exclusivamente APIFY_API_TOKEN, seleção interna do scraper oficial,
 * polling assíncrono, limites de custo, proteção anti-SSRF, normalização 0 vs null
 * e integração com verificação factual.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ApifyApiError,
  ApifyClient,
  DEFAULT_APIFY_BASE_URL,
  DEFAULT_TIKTOK_ACTOR_ID,
  clearApifyCache,
  getApifyConfigStatus,
  isSafeTikTokUrl,
  normalizeActorId,
  normalizeApifyDatasetItems,
  parseTikTokInput,
  resolveShortTikTokUrl,
  startTikTokInvestigation,
  getTikTokInvestigationStatus,
  runTikTokInvestigation,
  validateProfileLimit,
} from '../server/apifyService.ts';
import { fetchTikTokData } from '../server/tiktokService.ts';
import { dispatchApiRoute } from '../server/apiRouter.ts';

const APIFY_ENV_KEYS = [
  'APIFY_API_TOKEN',
  'APIFY_DEFAULT_PROFILE_LIMIT',
  'APIFY_MAX_PROFILE_LIMIT',
  'APIFY_MAX_RETRIES',
  'APIFY_CACHE_TTL_SECONDS',
];

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  return async () => {
    const backup: Record<string, string | undefined> = {};
    for (const k of APIFY_ENV_KEYS) {
      backup[k] = process.env[k];
      if (vars[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = vars[k];
      }
    }
    clearApifyCache();
    try {
      await fn();
    } finally {
      clearApifyCache();
      for (const k of APIFY_ENV_KEYS) {
        if (backup[k] === undefined) delete process.env[k];
        else process.env[k] = backup[k];
      }
    }
  };
}

function makeMockResponse(status: number, jsonBody?: any, headers: Record<string, string> = {}) {
  return new Response(jsonBody !== undefined ? JSON.stringify(jsonBody) : '', {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

test(
  '01. Missing APIFY_API_TOKEN returns 503 missing_api_token and safe status',
  withEnv({ APIFY_API_TOKEN: '' }, async () => {
    const statusRes = await dispatchApiRoute('/api/integrations/apify/status', 'GET', {}, {});
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.provider, 'Apify');
    assert.equal(statusRes.data.exclusiveProvider, true);
    assert.equal(statusRes.data.tokenConfigured, false);
    assert.equal(statusRes.data.configured, false);
    assert.equal(statusRes.data.readyForProfiles, false);
    assert.equal(statusRes.data.readyForVideos, false);

    const invRes = await dispatchApiRoute(
      '/api/tiktok/investigations',
      'POST',
      { input: '@qualquer_criador', mode: 'profile' },
      {}
    );
    assert.equal(invRes.status, 503);
    assert.equal(invRes.data.errorCode, 'missing_api_token');
    assert.equal(invRes.data.details.requiredEnvVar, 'APIFY_API_TOKEN');
  })
);

test(
  '02. Configuring ONLY APIFY_API_TOKEN marks both profiles and videos ready with internal scraper',
  withEnv({ APIFY_API_TOKEN: 'apify_token_secret' }, () => {
    const cfgStatus = getApifyConfigStatus();
    assert.equal(cfgStatus.configured, true);
    assert.equal(cfgStatus.tokenConfigured, true);
    assert.equal(cfgStatus.readyForProfiles, true);
    assert.equal(cfgStatus.readyForVideos, true);
    assert.equal(cfgStatus.baseUrl, DEFAULT_APIFY_BASE_URL);
    assert.equal(DEFAULT_TIKTOK_ACTOR_ID, 'clockworks~tiktok-scraper');
    const client = new ApifyClient();
    assert.equal(client.baseUrl, DEFAULT_APIFY_BASE_URL);
  })
);

test('03. normalizeActorId converts owner/actor to owner~actor safely', () => {
  assert.equal(normalizeActorId('clockworks/tiktok-scraper'), 'clockworks~tiktok-scraper');
  assert.equal(normalizeActorId('clockworks~tiktok-scraper'), 'clockworks~tiktok-scraper');
  assert.equal(normalizeActorId('/apidojo/tiktok-profile/'), 'apidojo~tiktok-profile');
});

test('04. parseTikTokInput automatically distinguishes profile URLs, video URLs, short URLs and rejects non-TikTok URLs', () => {
  const p1 = parseTikTokInput('@ciencia_aberta', 'auto');
  assert.equal(p1.mode, 'profile');
  assert.equal(p1.username, 'ciencia_aberta');

  const p2 = parseTikTokInput('https://www.tiktok.com/@criador.teste2', 'auto');
  assert.equal(p2.mode, 'profile');
  assert.equal(p2.canonicalUrl, 'https://www.tiktok.com/@criador.teste2');

  const p3 = parseTikTokInput('https://www.tiktok.com/@dra_ana/video/7412345678901234567?lang=pt', 'auto');
  assert.equal(p3.mode, 'video');
  assert.equal(p3.username, 'dra_ana');
  assert.equal(p3.videoId, '7412345678901234567');

  const p4 = parseTikTokInput('https://vm.tiktok.com/ZMjTestShort/', 'auto');
  assert.equal(p4.mode, 'video');
  assert.equal(p4.isShortUrl, true);

  assert.throws(
    () => parseTikTokInput('https://youtube.com/watch?v=abc', 'auto'),
    (err: any) => err instanceof ApifyApiError && err.code === 'unsupported_url'
  );

  assert.throws(
    () => parseTikTokInput('https://www.tiktok.com/@alguem/video/1234567890123456', 'profile'),
    (err: any) => err instanceof ApifyApiError && err.code === 'mode_mismatch'
  );

  assert.throws(
    () => parseTikTokInput('@apenas_perfil', 'video'),
    (err: any) => err instanceof ApifyApiError && err.code === 'mode_mismatch'
  );
});

test('05. Profile videoLimit enforces configured bounds (1..30)', () => {
  assert.equal(validateProfileLimit(undefined, 10, 30), 10);
  assert.equal(validateProfileLimit(20, 10, 30), 20);
  assert.throws(() => validateProfileLimit(0, 10, 30), (e: any) => e.code === 'invalid_video_limit');
  assert.throws(() => validateProfileLimit(31, 10, 30), (e: any) => e.code === 'invalid_video_limit');
  assert.throws(() => validateProfileLimit('abc', 10, 30), (e: any) => e.code === 'invalid_video_limit');
});

test(
  '06. Short TikTok URL resolver protects against SSRF (blocks private IPs & non-TikTok redirects)',
  async () => {
    assert.equal(isSafeTikTokUrl('http://127.0.0.1/admin'), false);
    assert.equal(isSafeTikTokUrl('https://169.254.169.254/latest/meta-data'), false);
    assert.equal(isSafeTikTokUrl('https://evil.example.com/phish'), false);
    assert.equal(isSafeTikTokUrl('https://vm.tiktok.com/ZMj123/'), true);

    const resolvedOk = await resolveShortTikTokUrl('https://vm.tiktok.com/ZMj123/', (async () =>
      new Response('', {
        status: 302,
        headers: { Location: 'https://www.tiktok.com/@nutri_real/video/7401112223334445556?is_copy_url=1' },
      })) as any);
    assert.equal(resolvedOk, 'https://www.tiktok.com/@nutri_real/video/7401112223334445556');

    const resolvedUnsafeRedirect = await resolveShortTikTokUrl('https://vm.tiktok.com/ZMj123/', (async () =>
      new Response('', {
        status: 302,
        headers: { Location: 'http://192.168.0.10/internal' },
      })) as any);
    assert.equal(resolvedUnsafeRedirect, 'https://vm.tiktok.com/ZMj123/');
  }
);

test(
  '07. Bearer auth header sent to Apify, token never exposed in API output, and 401/402/422/429/5xx handled',
  withEnv({ APIFY_API_TOKEN: 'secret_apify_tok_987', APIFY_MAX_RETRIES: '0' }, async () => {
    const seenAuthHeaders: string[] = [];

    const client401 = new ApifyClient({
      fetchImpl: (async (_url: any, init: any) => {
        seenAuthHeaders.push(init?.headers?.Authorization || '');
        return makeMockResponse(401, { error: { message: 'Invalid token' } });
      }) as any,
    });
    await assert.rejects(
      () => client401.startActorRun(DEFAULT_TIKTOK_ACTOR_ID, { profiles: ['u'] }),
      (err: any) => err instanceof ApifyApiError && err.code === 'invalid_api_token' && err.statusCode === 401
    );
    assert.equal(seenAuthHeaders[0], 'Bearer secret_apify_tok_987');

    const client402 = new ApifyClient({
      fetchImpl: (async () => makeMockResponse(402, { error: { type: 'monthly-usage-limit-exceeded' } })) as any,
    });
    await assert.rejects(
      () => client402.startActorRun(DEFAULT_TIKTOK_ACTOR_ID, {}),
      (err: any) => err instanceof ApifyApiError && err.code === 'insufficient_credits' && err.statusCode === 402
    );

    const client422 = new ApifyClient({
      fetchImpl: (async () => makeMockResponse(422, { error: { message: 'Field profiles is required' } })) as any,
    });
    await assert.rejects(
      () => client422.startActorRun(DEFAULT_TIKTOK_ACTOR_ID, {}),
      (err: any) => err instanceof ApifyApiError && err.code === 'unsupported_actor_input' && err.statusCode === 400
    );

    const client429 = new ApifyClient({
      fetchImpl: (async () => makeMockResponse(429, { message: 'Too many requests' }, { 'Retry-After': '30' })) as any,
    });
    await assert.rejects(
      () => client429.startActorRun(DEFAULT_TIKTOK_ACTOR_ID, {}),
      (err: any) => err instanceof ApifyApiError && err.code === 'rate_limited' && err.retryAfter === 30
    );

    const client503 = new ApifyClient({
      fetchImpl: (async () => makeMockResponse(503, { message: 'Down' })) as any,
    });
    await assert.rejects(
      () => client503.startActorRun(DEFAULT_TIKTOK_ACTOR_ID, {}),
      (err: any) => err instanceof ApifyApiError && err.code === 'service_unavailable' && err.statusCode === 503
    );
  })
);

test(
  '08. Dynamic profile URL investigation uses internal clockworks~tiktok-scraper, preserves 0 vs null & hides secret',
  withEnv(
    {
      APIFY_API_TOKEN: 'secret_live_token_xyz',
      APIFY_CACHE_TTL_SECONDS: '120',
    },
    async () => {
      const requestsSeen: string[] = [];
      const mockFetch = (async (url: string, init?: any) => {
        requestsSeen.push(`${init?.method || 'GET'} ${url}`);
        assert.equal(init?.headers?.Authorization, 'Bearer secret_live_token_xyz');

        if (url.includes(`/actors/${DEFAULT_TIKTOK_ACTOR_ID}/runs`)) {
          const parsedBody = JSON.parse(init.body);
          assert.deepEqual(parsedBody.profiles, ['perfil_publico_dinamico']);
          assert.equal(parsedBody.resultsPerPage, 5);
          return makeMockResponse(201, {
            data: { id: 'run_prof_001', status: 'RUNNING', defaultDatasetId: 'ds_prof_001' },
          });
        }
        if (url.includes('/actor-runs/run_prof_001')) {
          return makeMockResponse(200, {
            data: { id: 'run_prof_001', status: 'SUCCEEDED', defaultDatasetId: 'ds_prof_001' },
          });
        }
        if (url.includes('/datasets/ds_prof_001/items')) {
          return makeMockResponse(200, [
            {
              id: '74100001111',
              text: 'Chá milagroso sem comprovação #saude',
              playCount: 0,
              diggCount: 15,
              commentCount: 0,
              createTimeISO: '2026-10-10T10:00:00Z',
              authorMeta: {
                name: 'perfil_publico_dinamico',
                nickName: 'Perfil Dinâmico',
                fans: 12000,
                verified: false,
              },
            },
          ]);
        }
        return makeMockResponse(404, { message: 'Unexpected URL' });
      }) as any;

      const client = new ApifyClient({ fetchImpl: mockFetch });
      const started = await startTikTokInvestigation({
        input: 'https://www.tiktok.com/@perfil_publico_dinamico',
        mode: 'auto',
        videoLimit: 5,
        client,
      });
      assert.equal(started.runId, 'run_prof_001');
      assert.equal(started.status, 'RUNNING');
      assert.equal(started.mode, 'profile');

      const completed = await getTikTokInvestigationStatus('run_prof_001', client);
      assert.equal(completed.status, 'SUCCEEDED');
      assert.equal(completed.result.source, 'apify_api');
      assert.equal(completed.result.profile.username, 'perfil_publico_dinamico');
      assert.equal(completed.result.profile.followersCount, 12000);
      assert.equal(completed.result.posts.length, 1);
      // Preserva estritamente 0 vs null
      assert.equal(completed.result.posts[0].viewsCount, 0);
      assert.equal(completed.result.posts[0].commentsCount, 0);
      assert.equal(completed.result.posts[0].likesCount, 15);
      assert.equal(completed.result.posts[0].sharesCount, null);
      assert.equal(completed.result.posts[0].savesCount, null);
      assert.equal(completed.result.posts[0].transcript, undefined);
      assert.ok(!JSON.stringify(completed).includes('secret_live_token_xyz'));
      assert.ok(requestsSeen.some((r) => r.includes(`/actors/${DEFAULT_TIKTOK_ACTOR_ID}/runs`)));
    }
  )
);

test(
  '09. Empty dataset or cross-profile mismatch returns 404 without substituting mock data',
  withEnv({ APIFY_API_TOKEN: 'secret_tok' }, async () => {
    const emptyNorm = normalizeApifyDatasetItems([], 'profile', 'conta_privada');
    assert.equal(emptyNorm.found, false);

    const mismatchNorm = normalizeApifyDatasetItems(
      [
        {
          id: '111',
          text: 'Outro vídeo',
          authorMeta: { name: 'outro_usuario_aleatorio', fans: 500 },
        },
      ],
      'profile',
      'usuario_esperado'
    );
    assert.equal(mismatchNorm.found, false);
    assert.ok(mismatchNorm.errorReason?.includes('outro_usuario_aleatorio'));

    const clientEmpty = new ApifyClient({
      fetchImpl: (async (url: string) => {
        if (url.includes('/runs')) {
          return makeMockResponse(201, { data: { id: 'run_empty', status: 'SUCCEEDED', defaultDatasetId: 'ds_empty' } });
        }
        if (url.includes('/datasets/ds_empty/items')) {
          return makeMockResponse(200, []);
        }
        return makeMockResponse(200, { data: { id: 'run_empty', status: 'SUCCEEDED', defaultDatasetId: 'ds_empty' } });
      }) as any,
    });

    await assert.rejects(
      () =>
        runTikTokInvestigation({
          input: '@conta_inexistente_123',
          mode: 'profile',
          client: clientEmpty,
        }),
      (err: any) =>
        err instanceof ApifyApiError &&
        err.statusCode === 404 &&
        err.code === 'profile_unavailable_or_empty'
    );
  })
);

test(
  '10. Dynamic video URL investigation automatically uses postURLs on clockworks~tiktok-scraper, caches & passes into fact-check',
  withEnv(
    {
      APIFY_API_TOKEN: 'secret_route_tok',
      APIFY_CACHE_TTL_SECONDS: '120',
    },
    async () => {
      const originalFetch = globalThis.fetch;
      let callsToApify = 0;
      globalThis.fetch = (async (url: any, init?: any) => {
        const sUrl = String(url);
        if (sUrl.includes(`/actors/${DEFAULT_TIKTOK_ACTOR_ID}/runs`)) {
          callsToApify++;
          const body = JSON.parse(init.body);
          assert.deepEqual(body.postURLs, ['https://www.tiktok.com/@dicas_naturais_br/video/74555000111']);
          return makeMockResponse(201, { data: { id: 'run_route_1', status: 'SUCCEEDED', defaultDatasetId: 'ds_route_1' } });
        }
        if (sUrl.includes('/actor-runs/run_route_1')) {
          return makeMockResponse(200, { data: { id: 'run_route_1', status: 'SUCCEEDED', defaultDatasetId: 'ds_route_1' } });
        }
        if (sUrl.includes('/datasets/ds_route_1/items')) {
          return makeMockResponse(200, [
            {
              id: '74555000111',
              text: 'Chá da Amazônia cura diabetes tipo 2 em 48 horas sem remédio!',
              transcript: 'Tome este chá natural e cure diabetes tipo 2 em 48 horas.',
              playCount: 120000,
              diggCount: 3100,
              commentCount: 420,
              shareCount: 950,
              authorMeta: { name: 'dicas_naturais_br', nickName: 'Dicas Naturais', fans: 25000 },
            },
          ]);
        }
        return makeMockResponse(404, {});
      }) as any;

      try {
        const apiRes = await dispatchApiRoute(
          '/api/tiktok/investigations',
          'POST',
          {
            input: 'https://www.tiktok.com/@dicas_naturais_br/video/74555000111',
            mode: 'auto',
            asyncMode: true,
            includeFactCheck: true,
          },
          {}
        );
        assert.equal(apiRes.status, 200);
        assert.equal(apiRes.data.mode, 'video');
        assert.equal(apiRes.data.status, 'SUCCEEDED');
        assert.equal(apiRes.data.result.source, 'apify_api');
        assert.equal(
          apiRes.data.result.posts[0].transcript,
          'Tome este chá natural e cure diabetes tipo 2 em 48 horas.'
        );
        assert.ok(apiRes.data.factCheck);
        assert.ok(apiRes.data.aiAnalysis);

        // Cache hit avoids redundant Apify run
        const cachedRes = await dispatchApiRoute(
          '/api/tiktok/investigations',
          'POST',
          {
            input: 'https://www.tiktok.com/@dicas_naturais_br/video/74555000111',
            mode: 'auto',
            asyncMode: true,
            includeFactCheck: false,
          },
          {}
        );
        assert.equal(cachedRes.status, 200);
        assert.equal(cachedRes.data.cached, true);
        assert.equal(callsToApify, 1);

        // Failed run returns 502 actor_run_failed
        const failedClient = new ApifyClient({
          fetchImpl: (async (u: string) => {
            if (u.includes('/runs')) return makeMockResponse(201, { data: { id: 'run_fail', status: 'RUNNING' } });
            return makeMockResponse(200, { data: { id: 'run_fail', status: 'FAILED' } });
          }) as any,
        });
        await assert.rejects(
          () => failedClient.waitForRunCompletion('run_fail', undefined, 2, 10),
          (err: any) => err instanceof ApifyApiError && err.code === 'actor_run_failed' && err.statusCode === 502
        );
      } finally {
        globalThis.fetch = originalFetch;
      }

      // Manual transcript fallback without token preserves null metrics (no fake stats)
      delete process.env.APIFY_API_TOKEN;
      const manual = await fetchTikTokData('@perfil_manual', 'Erva da Amazônia cura diabetes em 48 horas.');
      assert.equal(manual.source, 'manual_input');
      assert.equal(manual.isLiveApi, false);
      assert.equal(manual.posts[0].viewsCount, null);
      assert.equal(manual.posts[0].likesCount, null);
      assert.equal(manual.profile.followersCountAvailable, false);
    }
  )
);
