"""
Fato ou Farsa — Suíte de Testes Automatizados do Django (Django TestCase / DRF APITestCase)
Testa modelos ORM, cálculos estatísticos com salvaguardas, endpoints REST da API
e integração exclusiva e dinâmica do TikTok via Apify (API v2).
"""

from unittest.mock import MagicMock, patch
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework import status

from .models import (
    TikTokProfile,
    TikTokVideo,
    InvestigationReport,
    ClaimVerification,
    EvidenceSource,
)
from .services.statistics_service import (
    compute_average,
    compute_median,
    compute_views_to_followers_ratio,
    compute_engagement_rate,
    calculate_statistical_summary,
)
from .services.tiktok_service import (
    normalize_tiktok_input,
    fetch_tiktok_content,
)
from .services.fact_check_service import extract_claims_heuristic


class StatisticsServiceTestCase(TestCase):
    """Testa os algoritmos matemáticos e determinísticos do módulo de estatísticas."""

    def test_compute_average_and_median(self):
        self.assertEqual(compute_average([10.0, 20.0, 30.0]), 20.0)
        self.assertEqual(compute_average([]), 0.0)
        self.assertEqual(compute_median([10.0, 50.0, 20.0]), 20.0)
        self.assertEqual(compute_median([10.0, 20.0, 30.0, 40.0]), 25.0)

    def test_views_to_followers_ratio(self):
        ratio1 = compute_views_to_followers_ratio(5000.0, 10000)
        self.assertEqual(ratio1, 50.0)

        ratio2 = compute_views_to_followers_ratio(200000.0, 50000)
        self.assertEqual(ratio2, 400.0)

        self.assertIsNone(compute_views_to_followers_ratio(5000.0, 0))
        self.assertIsNone(compute_views_to_followers_ratio(5000.0, None))
        self.assertEqual(compute_views_to_followers_ratio(0.0, 10000), 0.0)

    def test_engagement_rate(self):
        rate = compute_engagement_rate(100.0, 20.0, 10.0, 1000.0)
        self.assertEqual(rate, 13.0)
        self.assertIsNone(compute_engagement_rate(10.0, 5.0, 2.0, 0.0))

    def test_calculate_statistical_summary(self):
        sample_posts = [
            {'viewsCount': 10000, 'likesCount': 1000, 'commentsCount': 100, 'sharesCount': 50},
            {'viewsCount': 30000, 'likesCount': 3000, 'commentsCount': 300, 'sharesCount': 150},
        ]
        summary = calculate_statistical_summary(sample_posts, follower_count=50000)
        self.assertEqual(summary['sample_size'], 2)
        self.assertEqual(summary['average_views'], 20000.0)
        self.assertEqual(summary['median_views'], 20000.0)
        self.assertEqual(summary['views_to_followers_ratio'], 40.0)
        self.assertIn('data_limitations', summary)


class TikTokServiceTestCase(TestCase):
    """Testa a validação e normalização de identificadores e links do TikTok."""

    def test_normalize_tiktok_video_url(self):
        res = normalize_tiktok_input("https://www.tiktok.com/@saude_vital/video/7389201928371928392")
        self.assertEqual(res['type'], 'video')
        self.assertEqual(res['username'], 'saude_vital')
        self.assertEqual(res['video_id'], '7389201928371928392')

    def test_normalize_tiktok_profile_url(self):
        res = normalize_tiktok_input("https://www.tiktok.com/@dra_mariana")
        self.assertEqual(res['type'], 'profile')
        self.assertEqual(res['username'], 'dra_mariana')

    def test_normalize_empty_input(self):
        with self.assertRaises(ValueError):
            normalize_tiktok_input("   ")


class FactCheckServiceTestCase(TestCase):
    """Testa a identificação e classificação de desinformação com base forense."""

    def test_medical_claim_classification(self):
        text = "Chá da Amazônia reverte diabetes tipo 2 em 48 horas e cura o pâncreas"
        claims = extract_claims_heuristic(text)
        self.assertTrue(len(claims) >= 1)
        lead = claims[0]
        self.assertEqual(lead['verdict'], 'Contradita pelas evidências consultadas')
        self.assertGreaterEqual(lead['confidence'], 90)
        self.assertTrue(any(s['isOfficial'] for s in lead['sources']))

    def test_financial_claim_classification(self):
        text = "Robô do pix com lucro garantido sem risco e retorno de 100% ao dia"
        claims = extract_claims_heuristic(text)
        self.assertTrue(len(claims) >= 1)
        lead = claims[0]
        self.assertEqual(lead['verdict'], 'Contradita pelas evidências consultadas')


class VerificationAPITestCase(APITestCase):
    """Testa os endpoints RESTful desenvolvidos com Django REST Framework."""

    def test_status_endpoint(self):
        url = reverse('api_status')
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['platform'], 'TikTok')
        self.assertIn('Django', response.data['framework'])
        self.assertIn('SQLite3 (Django ORM)', response.data['database'])
        self.assertEqual(response.data['tiktok']['provider'], 'Apify')
        self.assertTrue(response.data['tiktok']['exclusiveProvider'])
        self.assertEqual(response.data['tiktok']['investigationEndpoint'], '/api/tiktok/investigations/')
        self.assertEqual(response.data['tiktok']['statusEndpoint'], '/api/integrations/apify/status/')

    def test_calculate_stats_endpoint(self):
        url = reverse('calculate_stats')
        payload = {
            'followerCount': 100000,
            'posts': [
                {'viewsCount': 40000, 'likesCount': 2000},
                {'viewsCount': 60000, 'likesCount': 4000},
            ],
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['average_views'], 50000.0)
        self.assertEqual(response.data['views_to_followers_ratio'], 50.0)

    def test_verify_claims_endpoint(self):
        url = reverse('verify_claims')
        payload = {'caption': 'Erva da Amazônia cura diabetes tipo 2'}
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(len(response.data['claims']) >= 1)

    def test_full_analysis_and_orm_persistence(self):
        url = reverse('full_analyze')
        payload = {
            'usernameOrUrl': '@perfil_manual_teste',
            'manualTranscript': 'Chá que reverte diabetes em 48 horas',
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('id', response.data)
        self.assertIn('profile', response.data)
        self.assertIn('statistics', response.data)
        self.assertIn('aiAnalysis', response.data)
        self.assertEqual(response.data['dataSource'], 'manual_input')

        report_id = response.data['id']
        self.assertTrue(InvestigationReport.objects.filter(report_id=report_id).exists())
        self.assertTrue(TikTokProfile.objects.filter(username='perfil_manual_teste').exists())

    def test_frontend_direct_analysis_payload(self):
        url = reverse('full_analyze')
        payload = {
            'profile': {
                'username': 'criador_teste',
                'fullName': 'Criador Teste',
                'followersCount': 50000,
                'category': 'Saúde',
            },
            'posts': [
                {
                    'id': 'v1',
                    'type': 'video',
                    'caption': 'Dicas de saúde e rotina',
                    'viewsCount': 20000,
                    'likesCount': 1500,
                }
            ],
            'statistics': {
                'totalPostsAnalyzed': 1,
                'avgViews': 20000,
                'medianViews': 20000,
                'likesToViewsRatio': 7.5,
                'outlierCount': 0,
                'suspiciousEngagementScore': 15,
            },
        }
        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('classification', response.data)
        self.assertIn('confidenceScore', response.data)
        self.assertIn('analyzedAspects', response.data)
        self.assertEqual(response.data['classification'], 'Sem indícios relevantes identificados')


class ApifyIntegrationTestCase(APITestCase):
    """
    Suíte completa de testes unitários e de endpoint para a integração exclusiva
    com o Apify (API v2) usando mocks HTTP e exigindo apenas APIFY_API_TOKEN.
    """

    def setUp(self):
        from .services.apify_client import clear_apify_cache
        from .services.tiktok_investigation import clear_investigation_jobs
        clear_apify_cache()
        clear_investigation_jobs()

    def _mock_response(self, status_code=200, json_data=None, headers=None, text_data=""):
        resp = MagicMock()
        resp.status_code = status_code
        resp.headers = headers or {}
        resp.text = text_data
        if json_data is not None:
            resp.json.return_value = json_data
        else:
            resp.json.side_effect = ValueError("No JSON")
        return resp

    def test_01_missing_token_returns_503_and_safe_status(self):
        with override_settings(APIFY_API_TOKEN=''):
            res_status = self.client.get(reverse('apify_status'))
            self.assertEqual(res_status.status_code, 200)
            self.assertEqual(res_status.data['provider'], 'Apify')
            self.assertTrue(res_status.data['exclusiveProvider'])
            self.assertFalse(res_status.data['tokenConfigured'])
            self.assertFalse(res_status.data['configured'])
            self.assertFalse(res_status.data['readyForProfiles'])
            self.assertFalse(res_status.data['readyForVideos'])

            res_start = self.client.post(
                reverse('tiktok_investigations_start'),
                {'input': '@qualquer_perfil', 'mode': 'profile'},
                format='json',
            )
            self.assertEqual(res_start.status_code, 503)
            self.assertEqual(res_start.data['errorCode'], 'missing_api_token')
            self.assertEqual(res_start.data['details']['requiredEnvVar'], 'APIFY_API_TOKEN')

    def test_02_only_api_token_enables_profiles_and_videos_with_internal_scraper(self):
        from .services.apify_client import (
            ApifyClient,
            DEFAULT_APIFY_BASE_URL,
            DEFAULT_TIKTOK_ACTOR_ID,
            get_apify_config_status,
        )

        with override_settings(APIFY_API_TOKEN='apify_secret_test'):
            status_data = get_apify_config_status()
            self.assertTrue(status_data['configured'])
            self.assertTrue(status_data['tokenConfigured'])
            self.assertTrue(status_data['readyForProfiles'])
            self.assertTrue(status_data['readyForVideos'])
            self.assertEqual(status_data['baseUrl'], DEFAULT_APIFY_BASE_URL)
            self.assertEqual(DEFAULT_TIKTOK_ACTOR_ID, 'clockworks~tiktok-scraper')
            client = ApifyClient()
            self.assertEqual(client.base_url, DEFAULT_APIFY_BASE_URL)

    def test_03_actor_id_normalization_and_input_parsing_with_ssrf_guard(self):
        from .services.apify_client import normalize_actor_id
        from .services.apify_client import ApifyApiError
        from .services.apify_tiktok_profiles import parse_tiktok_input, validate_profile_limit
        from .services.apify_tiktok_videos import is_safe_tiktok_url, resolve_short_tiktok_url

        self.assertEqual(normalize_actor_id('clockworks/tiktok-scraper'), 'clockworks~tiktok-scraper')
        self.assertEqual(normalize_actor_id('clockworks~tiktok-scraper'), 'clockworks~tiktok-scraper')

        parsed_user = parse_tiktok_input('@cientista_br', expected_mode='auto')
        self.assertEqual(parsed_user['mode'], 'profile')
        self.assertEqual(parsed_user['username'], 'cientista_br')

        parsed_vid = parse_tiktok_input('https://www.tiktok.com/@cientista_br/video/7411223344556677889', expected_mode='auto')
        self.assertEqual(parsed_vid['mode'], 'video')
        self.assertEqual(parsed_vid['videoId'], '7411223344556677889')

        with self.assertRaises(ApifyApiError) as ctx_non_tt:
            parse_tiktok_input('https://instagram.com/p/123', expected_mode='auto')
        self.assertEqual(ctx_non_tt.exception.code, 'unsupported_url')

        with self.assertRaises(ApifyApiError) as ctx_mismatch:
            parse_tiktok_input('https://www.tiktok.com/@alguem/video/7411223344556677889', expected_mode='profile')
        self.assertEqual(ctx_mismatch.exception.code, 'mode_mismatch')

        self.assertEqual(validate_profile_limit(15), 15)
        with self.assertRaises(ApifyApiError):
            validate_profile_limit(100)

        # Proteção SSRF em links curtos
        self.assertFalse(is_safe_tiktok_url('http://127.0.0.1/internal'))
        self.assertFalse(is_safe_tiktok_url('https://evil.site/redirect'))
        self.assertTrue(is_safe_tiktok_url('https://vm.tiktok.com/ZMjTest/'))

        fake_session = MagicMock()
        fake_session.head.return_value = self._mock_response(
            302,
            headers={'Location': 'https://www.tiktok.com/@nutri_real/video/7422334455667788990?source=share'},
        )
        resolved = resolve_short_tiktok_url('https://vm.tiktok.com/ZMjTest/', session=fake_session)
        self.assertEqual(resolved, 'https://www.tiktok.com/@nutri_real/video/7422334455667788990')

    def test_04_bearer_auth_and_error_codes_401_402_422_429_5xx(self):
        from .services.apify_client import ApifyClient, ApifyApiError, DEFAULT_TIKTOK_ACTOR_ID

        with override_settings(APIFY_API_TOKEN='apify_secret_bearer_token', APIFY_MAX_RETRIES=0):
            with patch('verification.services.apify_client.requests.Session.post') as mock_post:
                mock_post.return_value = self._mock_response(401, {'error': {'message': 'Invalid token'}})
                client = ApifyClient()
                with self.assertRaises(ApifyApiError) as ctx401:
                    client.start_actor_run(DEFAULT_TIKTOK_ACTOR_ID, {'profiles': ['u']})
                self.assertEqual(ctx401.exception.code, 'invalid_api_token')
                headers_sent = mock_post.call_args.kwargs['headers']
                self.assertEqual(headers_sent['Authorization'], 'Bearer apify_secret_bearer_token')

                mock_post.return_value = self._mock_response(402, {'error': {'type': 'monthly-usage-limit-exceeded'}})
                with self.assertRaises(ApifyApiError) as ctx402:
                    client.start_actor_run(DEFAULT_TIKTOK_ACTOR_ID, {})
                self.assertEqual(ctx402.exception.code, 'insufficient_credits')

                mock_post.return_value = self._mock_response(422, {'error': {'message': 'Invalid input schema'}})
                with self.assertRaises(ApifyApiError) as ctx422:
                    client.start_actor_run(DEFAULT_TIKTOK_ACTOR_ID, {})
                self.assertEqual(ctx422.exception.code, 'unsupported_actor_input')

                mock_post.return_value = self._mock_response(429, {'message': 'Rate limit'}, headers={'Retry-After': '45'})
                with self.assertRaises(ApifyApiError) as ctx429:
                    client.start_actor_run(DEFAULT_TIKTOK_ACTOR_ID, {})
                self.assertEqual(ctx429.exception.code, 'rate_limited')
                self.assertEqual(ctx429.exception.retry_after, 45)

                mock_post.return_value = self._mock_response(503, {'message': 'Service unavailable'})
                with self.assertRaises(ApifyApiError) as ctx503:
                    client.start_actor_run(DEFAULT_TIKTOK_ACTOR_ID, {})
                self.assertEqual(ctx503.exception.code, 'service_unavailable')

    def test_05_async_profile_investigation_polling_preserves_zero_vs_null(self):
        from .services.apify_client import DEFAULT_TIKTOK_ACTOR_ID

        with override_settings(
            APIFY_API_TOKEN='apify_tok_live_no_leak',
            APIFY_CACHE_TTL_SECONDS=120,
        ):
            with patch('verification.services.apify_client.requests.Session.post') as mock_post, \
                 patch('verification.services.apify_client.requests.Session.get') as mock_get:
                mock_post.return_value = self._mock_response(
                    201,
                    {'data': {'id': 'run_dj_01', 'status': 'RUNNING', 'defaultDatasetId': 'ds_dj_01'}},
                )
                mock_get.side_effect = [
                    self._mock_response(
                        200,
                        {'data': {'id': 'run_dj_01', 'status': 'SUCCEEDED', 'defaultDatasetId': 'ds_dj_01'}},
                    ),
                    self._mock_response(
                        200,
                        [
                            {
                                'id': '749000111222',
                                'text': 'Vídeo investigado dinamicamente via Apify #ciencia',
                                'playCount': 0,
                                'diggCount': 42,
                                'commentCount': 0,
                                'authorMeta': {
                                    'name': 'perfil_dinamico_abc',
                                    'nickName': 'Perfil Dinâmico ABC',
                                    'fans': 15400,
                                    'verified': True,
                                },
                            }
                        ],
                    ),
                ]

                res_start = self.client.post(
                    reverse('tiktok_investigations_start'),
                    {'input': 'https://www.tiktok.com/@perfil_dinamico_abc', 'mode': 'auto', 'videoLimit': 10, 'asyncMode': True},
                    format='json',
                )
                self.assertEqual(res_start.status_code, 200)
                self.assertEqual(res_start.data['runId'], 'run_dj_01')
                self.assertEqual(res_start.data['status'], 'RUNNING')
                self.assertEqual(res_start.data['mode'], 'profile')
                self.assertIn(f'/actors/{DEFAULT_TIKTOK_ACTOR_ID}/runs', mock_post.call_args.args[0])

                res_poll = self.client.get(
                    reverse('tiktok_investigation_detail', kwargs={'run_id': 'run_dj_01'}),
                    {'includeFactCheck': 'true'},
                )
                self.assertEqual(res_poll.status_code, 200)
                self.assertEqual(res_poll.data['status'], 'SUCCEEDED')
                collected = res_poll.data['result']
                self.assertEqual(collected['source'], 'apify_api')
                self.assertEqual(collected['profile']['username'], 'perfil_dinamico_abc')
                self.assertEqual(collected['posts'][0]['viewsCount'], 0)
                self.assertEqual(collected['posts'][0]['commentsCount'], 0)
                self.assertEqual(collected['posts'][0]['likesCount'], 42)
                self.assertIsNone(collected['posts'][0]['sharesCount'])
                self.assertIsNone(collected['posts'][0]['savesCount'])
                self.assertIn('aiAnalysis', res_poll.data)
                self.assertNotIn('apify_tok_live_no_leak', str(res_poll.data))

    def test_06_empty_dataset_and_cross_profile_mismatch_never_fabricate_mock_data(self):
        from .services.apify_normalizer import normalize_apify_dataset_items

        empty_res = normalize_apify_dataset_items([], mode='profile', requested_username='conta_privada')
        self.assertFalse(empty_res['found'])

        mismatch_res = normalize_apify_dataset_items(
            [{'id': '999', 'text': 'Conteúdo errado', 'authorMeta': {'name': 'outro_perfil'}}],
            mode='profile',
            requested_username='perfil_correto',
        )
        self.assertFalse(mismatch_res['found'])

        with override_settings(
            APIFY_API_TOKEN='apify_tok_test',
            APIFY_CACHE_TTL_SECONDS=0,
        ):
            with patch('verification.services.apify_client.requests.Session.post') as mock_post, \
                 patch('verification.services.apify_client.requests.Session.get') as mock_get:
                mock_post.return_value = self._mock_response(
                    201,
                    {'data': {'id': 'run_empty_1', 'status': 'SUCCEEDED', 'defaultDatasetId': 'ds_empty_1'}},
                )
                mock_get.side_effect = [
                    self._mock_response(
                        200,
                        {'data': {'id': 'run_empty_1', 'status': 'SUCCEEDED', 'defaultDatasetId': 'ds_empty_1'}},
                    ),
                    self._mock_response(200, []),
                ]

                res = self.client.post(
                    reverse('tiktok_investigations_start'),
                    {'input': '@perfil_inexistente_xyz', 'mode': 'profile', 'asyncMode': False},
                    format='json',
                )
                self.assertEqual(res.status_code, 404)
                self.assertEqual(res.data['errorCode'], 'profile_unavailable_or_empty')

    def test_07_dynamic_video_url_investigation_with_auto_detection(self):
        from .services.apify_client import DEFAULT_TIKTOK_ACTOR_ID

        with override_settings(
            APIFY_API_TOKEN='apify_tok_video',
            APIFY_CACHE_TTL_SECONDS=0,
        ):
            with patch('verification.services.apify_client.requests.Session.post') as mock_post, \
                 patch('verification.services.apify_client.requests.Session.get') as mock_get:
                mock_post.return_value = self._mock_response(
                    201, {'data': {'id': 'run_v', 'status': 'SUCCEEDED', 'defaultDatasetId': 'ds_v'}}
                )
                mock_get.return_value = self._mock_response(200, [{
                    'id': '741234567890',
                    'text': 'Chá da Amazônia cura diabetes tipo 2!',
                    'transcript': 'Tome este chá e cure a diabetes em 48 horas.',
                    'playCount': 98000,
                    'diggCount': 2100,
                    'authorMeta': {'name': 'saude_alerta', 'nickName': 'Saúde Alerta', 'fans': 34000},
                }])

                res = fetch_tiktok_content('https://www.tiktok.com/@saude_alerta/video/741234567890', mode='auto')
                self.assertEqual(res['mode'], 'video')
                self.assertEqual(res['source'], 'apify_api')
                self.assertTrue(res['isLiveApi'])
                self.assertEqual(res['posts'][0]['transcript'], 'Tome este chá e cure a diabetes em 48 horas.')
                self.assertIn(f'/actors/{DEFAULT_TIKTOK_ACTOR_ID}/runs', mock_post.call_args.args[0])

