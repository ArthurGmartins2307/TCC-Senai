"""
Fato ou Farsa — Views da API REST (Django REST Framework)
Endpoints que atendem ao frontend React, orquestram coletas dinâmicas no Apify,
persistem relatórios no Django ORM e executam checagem factual via Gemini.
"""

from datetime import datetime
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status
from django.conf import settings

from .models import (
    TikTokProfile,
    TikTokVideo,
    InvestigationReport,
    ClaimVerification,
    EvidenceSource,
)
from .serializers import (
    InvestigationReportSerializer,
    TikTokInvestigationCreateSerializer,
)
from .services.tiktok_service import fetch_tiktok_content
from .services.statistics_service import calculate_statistical_summary
from .services.fact_check_service import verify_claims_with_gemini
from .services.ai_analysis_service import analyze_content_with_gemini
from .services.apify_client import ApifyApiError, get_apify_config_status
from .services.tiktok_investigation import (
    start_tiktok_investigation,
    get_tiktok_investigation_status,
    run_tiktok_investigation,
)


def _apify_error_response(err: ApifyApiError) -> Response:
    headers = {}
    if err.retry_after is not None:
        headers['Retry-After'] = str(err.retry_after)
    return Response(err.to_dict(), status=err.status_code, headers=headers)


def _build_fact_check_for_collected(collected: dict) -> dict:
    raw_profile = collected.get('profile') or {}
    raw_posts = collected.get('posts') or []
    lead_post = raw_posts[0] if raw_posts else {}
    combined_texts = [
        p.get('transcript') or p.get('caption') or ''
        for p in raw_posts[:3]
        if (p.get('transcript') or p.get('caption'))
    ]
    text_for_ai = (
        '\n'.join(combined_texts)
        or raw_profile.get('biography')
        or ''
    ).strip()

    if not text_for_ai:
        return {
            'claims': [],
            'overall_risk_level': 'baixo',
            'engine_used': 'Nenhum conteúdo textual extraído para checagem factual',
        }

    return verify_claims_with_gemini(
        caption_or_transcript=text_for_ai,
        topic=raw_profile.get('category', 'Geral'),
        profile_name=raw_profile.get('username', ''),
    )


@api_view(['GET'])
@permission_classes([AllowAny])
def api_status_view(request):
    """
    Retorna o status operacional do sistema, configurações do Apify (sem segredos) e Gemini.
    """
    has_gemini = bool(settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith('SUA_CHAVE'))
    apify_status = get_apify_config_status()
    has_apify = bool(apify_status.get('configured'))

    return Response({
        'system': 'Fato ou Farsa API Gateway (Django REST Framework Backend)',
        'version': '5.0.0 (Django + Apify Dynamic Architecture / TCC)',
        'framework': 'Django 5 + Django REST Framework',
        'platform': 'TikTok',
        'database': 'SQLite3 (Django ORM)',
        'gemini': {
            'configured': has_gemini,
            'model': settings.GEMINI_MODEL,
            'searchGroundingSupported': True,
            'mode': 'active' if has_gemini else 'deterministic_fallback',
        },
        'tiktok': {
            'configured': has_apify,
            'provider': 'Apify',
            'exclusiveProvider': True,
            'mode': 'apify_api' if has_apify else 'awaiting_apify_configuration',
            'apiVersion': 'Apify API v2',
            'investigationEndpoint': '/api/tiktok/investigations/',
            'statusEndpoint': '/api/integrations/apify/status/',
            'dynamicProfilesAndVideos': True,
        },
        'factCheckEngine': {
            'status': 'online',
            'categories': [
                'Confirmada pelas evidências consultadas',
                'Contradita pelas evidências consultadas',
                'Parcialmente correta ou fora de contexto',
                'Evidências conflitantes',
                'Não verificada',
                'Afirmação não verificável',
            ],
            'sourcesCount': 8,
            'regulatoryAgencies': ['ANVISA', 'CFM', 'SBD', 'CVM', 'Banco Central'],
            'factCheckingPartners': ['Agência Lupa', 'Aos Fatos', 'Projeto Comprova', 'G1 Fato ou Fake'],
        },
        'apify': apify_status,
    })


@api_view(['GET'])
@permission_classes([AllowAny])
def apify_status_view(request):
    """Retorna estado somente leitura da configuração do Apify (sem tokens)."""
    return Response(get_apify_config_status(), status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([AllowAny])
def tiktok_investigations_start_view(request):
    """
    Inicia investigação dinâmica sob demanda de perfil público ou vídeo individual do TikTok via Apify.
    Por padrão (asyncMode=True) retorna imediatamente runId e status para polling.
    """
    serializer = TikTokInvestigationCreateSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {
                'error': True,
                'errorCode': 'bad_request',
                'message': 'Parâmetros inválidos para investigação no TikTok.',
                'details': serializer.errors,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    params = serializer.validated_data
    target_input = (params.get('input') or params.get('usernameOrUrl') or '').strip()
    mode = params.get('mode', 'auto')
    video_limit = params.get('videoLimit')
    manual_transcript = params.get('manualTranscript') or None
    async_mode = params.get('asyncMode', True)
    include_fact_check = params.get('includeFactCheck', True)
    use_cache = params.get('useCache', True)

    if not target_input and not manual_transcript:
        return Response(
            {
                'error': True,
                'errorCode': 'invalid_tiktok_input',
                'message': 'Informe um @usuário, URL de perfil ou URL de vídeo do TikTok.',
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        if async_mode and target_input:
            run_info = start_tiktok_investigation(
                user_input=target_input,
                mode=mode,
                video_limit=video_limit,
                manual_transcript=manual_transcript,
                use_cache=use_cache,
            )
            if run_info.get('status') == 'SUCCEEDED' and run_info.get('result'):
                collected = run_info['result']
                stats = calculate_statistical_summary(
                    collected.get('posts', []),
                    (collected.get('profile') or {}).get('followersCount'),
                )
                run_info['statistics'] = stats
                if include_fact_check:
                    run_info['factCheck'] = _build_fact_check_for_collected(collected)
                    run_info['aiAnalysis'] = analyze_content_with_gemini(
                        collected.get('profile') or {},
                        collected.get('posts') or [],
                        stats,
                    )
            return Response(run_info, status=status.HTTP_200_OK)

        collected = (
            run_tiktok_investigation(
                user_input=target_input,
                mode=mode,
                video_limit=video_limit,
                manual_transcript=manual_transcript,
                use_cache=use_cache,
            )
            if target_input
            else fetch_tiktok_content('@conteudo_manual', manual_transcript=manual_transcript, mode=mode)
        )
        stats = calculate_statistical_summary(
            collected.get('posts', []),
            (collected.get('profile') or {}).get('followersCount'),
        )
        payload = {
            'runId': collected.get('runId'),
            'status': 'SUCCEEDED',
            'stage': 'preparing_report',
            'stageLabel': 'Preparando relatório final',
            'mode': collected.get('mode', mode),
            'result': collected,
            'statistics': stats,
        }
        if include_fact_check:
            payload['factCheck'] = _build_fact_check_for_collected(collected)
            payload['aiAnalysis'] = analyze_content_with_gemini(
                collected.get('profile') or {},
                collected.get('posts') or [],
                stats,
            )
        return Response(payload, status=status.HTTP_200_OK)

    except ApifyApiError as err:
        return _apify_error_response(err)
    except ValueError as err:
        return Response(
            {'error': True, 'errorCode': 'invalid_tiktok_input', 'message': str(err)},
            status=status.HTTP_400_BAD_REQUEST,
        )


@api_view(['GET'])
@permission_classes([AllowAny])
def tiktok_investigation_detail_view(request, run_id: str):
    """
    Consulta status de execução Apify pelo runId; quando SUCCEEDED,
    retorna dados normalizados, métricas estatísticas e checagem factual.
    """
    include_fact_check = str(request.query_params.get('includeFactCheck', 'true')).lower() not in ('0', 'false')
    try:
        info = get_tiktok_investigation_status(run_id)
        if info.get('status') == 'SUCCEEDED' and info.get('result'):
            collected = info['result']
            stats = calculate_statistical_summary(
                collected.get('posts', []),
                (collected.get('profile') or {}).get('followersCount'),
            )
            info['statistics'] = stats
            if include_fact_check:
                info['factCheck'] = _build_fact_check_for_collected(collected)
                info['aiAnalysis'] = analyze_content_with_gemini(
                    collected.get('profile') or {},
                    collected.get('posts') or [],
                    stats,
                )
        return Response(info, status=status.HTTP_200_OK)
    except ApifyApiError as err:
        return _apify_error_response(err)


@api_view(['POST'])
@permission_classes([AllowAny])
def tiktok_profile_view(request):
    """
    Coleta informações de perfil ou vídeo individual do TikTok dinamicamente via Apify
    (ou entrada manual quando explicitamente submetida sem Apify).
    """
    username_or_url = (
        request.data.get('usernameOrUrl')
        or request.data.get('username')
        or request.data.get('input')
        or request.query_params.get('usernameOrUrl')
    )
    manual_transcript = request.data.get('manualTranscript')
    mode = str(request.data.get('mode') or 'auto')
    video_limit = request.data.get('videoLimit')

    if not username_or_url and not manual_transcript:
        return Response(
            {
                'error': True,
                'errorCode': 'invalid_tiktok_input',
                'message': 'O link de vídeo, URL de perfil, @usuário ou transcrição manual é obrigatório.',
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        data = fetch_tiktok_content(
            username_or_url=username_or_url or '@conteudo_manual',
            manual_transcript=manual_transcript,
            mode=mode,
            video_limit=video_limit,
        )
        return Response(data, status=status.HTTP_200_OK)
    except ApifyApiError as err:
        return _apify_error_response(err)
    except ValueError as err:
        return Response(
            {'error': True, 'errorCode': 'invalid_tiktok_input', 'message': str(err)},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except Exception as exc:
        return Response({'error': True, 'message': str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['POST'])
@permission_classes([AllowAny])
def calculate_stats_view(request):
    """Calcula métricas quantitativas, médias, medianas e taxas a partir de posts fornecidos."""
    posts = request.data.get('posts', [])
    follower_count = request.data.get('followerCount')
    stats_result = calculate_statistical_summary(posts, follower_count)
    return Response(stats_result)


@api_view(['POST'])
@permission_classes([AllowAny])
def verify_claims_view(request):
    """Checa afirmações factuais a partir de um texto, legenda ou transcrição."""
    caption = request.data.get('caption') or request.data.get('text') or request.data.get('transcript')
    if not caption:
        return Response(
            {'error': 'O texto ou legenda para verificação é obrigatório.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    topic = request.data.get('topic', 'Geral')
    profile_name = request.data.get('profileName', '')

    result = verify_claims_with_gemini(caption, topic, profile_name)
    return Response(result)


@api_view(['POST'])
@permission_classes([AllowAny])
def full_analysis_view(request):
    """
    Executa a auditoria completa de um perfil/vídeo do TikTok e persiste no Django ORM.
    """
    if 'profile' in request.data and 'posts' in request.data:
        profile_data = request.data.get('profile') or {}
        posts_data = request.data.get('posts') or []
        stats_data = request.data.get('statistics') or {}
        ai_res = analyze_content_with_gemini(profile_data, posts_data, stats_data)
        return Response(ai_res, status=status.HTTP_200_OK)

    username_or_url = request.data.get('usernameOrUrl') or request.data.get('username') or request.data.get('input')
    manual_transcript = request.data.get('manualTranscript')
    mode = str(request.data.get('mode') or 'auto')
    video_limit = request.data.get('videoLimit')

    if not username_or_url and not manual_transcript:
        return Response(
            {'error': 'Parâmetro usernameOrUrl ou manualTranscript é obrigatório.'},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        tiktok_res = fetch_tiktok_content(
            username_or_url=username_or_url or '@conteudo_manual',
            manual_transcript=manual_transcript,
            mode=mode,
            video_limit=video_limit,
        )

        raw_profile = tiktok_res['profile']
        raw_posts = tiktok_res['posts']
        stats = calculate_statistical_summary(raw_posts, raw_profile.get('followersCount'))

        lead_post = raw_posts[0] if raw_posts else {}
        text_for_ai = (
            manual_transcript
            or lead_post.get('transcript')
            or lead_post.get('caption')
            or raw_profile.get('biography')
            or ''
        )

        fact_check = verify_claims_with_gemini(
            caption_or_transcript=text_for_ai,
            topic=raw_profile.get('category', 'Geral'),
            profile_name=raw_profile.get('username', ''),
        )

        profile_obj, _ = TikTokProfile.objects.update_or_create(
            username=raw_profile.get('username', 'criador_tiktok'),
            defaults={
                'full_name': raw_profile.get('fullName', ''),
                'avatar_url': raw_profile.get('avatarUrl', ''),
                'is_verified': bool(raw_profile.get('isVerified', False)),
                'followers_count': raw_profile.get('followersCount') or 0,
                'following_count': raw_profile.get('followingCount') or 0,
                'likes_received_count': raw_profile.get('likesReceivedCount') or 0,
                'videos_count': raw_profile.get('videosCount') or len(raw_posts),
                'biography': raw_profile.get('biography', ''),
                'category': raw_profile.get('category', 'Geral'),
                'profile_url': raw_profile.get('profileUrl', ''),
            },
        )

        for p in raw_posts:
            v_id = p.get('id') or p.get('videoId') or f"vid_{datetime.now().timestamp()}"
            TikTokVideo.objects.update_or_create(
                video_id=v_id,
                profile=profile_obj,
                defaults={
                    'caption': p.get('caption', ''),
                    'transcript': p.get('transcript') or '',
                    'sound_title': p.get('soundTitle', ''),
                    'url': p.get('url', ''),
                    'thumbnail_url': p.get('thumbnailUrl', ''),
                    'views_count': p.get('viewsCount'),
                    'likes_count': p.get('likesCount'),
                    'comments_count': p.get('commentsCount'),
                    'shares_count': p.get('sharesCount'),
                    'formatted_date': p.get('formattedDate', ''),
                    'is_outlier': p.get('isOutlier', False),
                    'anomaly_score': p.get('anomalyScore', 0.0),
                },
            )

        report_id = f"report_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
        overall_assessment = (
            'Risco Elevado: Foram identificadas afirmações sem comprovação científica ou em desacordo com órgãos reguladores.'
            if fact_check['overall_risk_level'] in ['alto', 'critico']
            else 'Análise Factual Concluída: Verifique as fontes institucionais associadas a cada alegação.'
        )
        risk_score = 85 if fact_check['overall_risk_level'] in ['alto', 'critico'] else 35

        report_obj = InvestigationReport.objects.create(
            report_id=report_id,
            profile=profile_obj,
            data_source=tiktok_res.get('source', 'apify_api'),
            is_demo=False,
            status_message=tiktok_res.get('statusMessage', ''),
            input_query=username_or_url or '',
            manual_transcript=manual_transcript or '',
            sample_size=stats['sample_size'],
            date_range=stats['date_range'],
            average_views=stats['average_views'],
            median_views=stats['median_views'],
            std_dev_views=stats['std_dev_views'],
            average_likes=stats['average_likes'],
            average_comments=stats['average_comments'],
            average_shares=stats['average_shares'],
            views_to_followers_ratio=stats['views_to_followers_ratio'],
            engagement_rate=stats['engagement_rate'],
            frequency_json=stats['posting_frequency'],
            limitations_json=stats['data_limitations'],
            overall_assessment=overall_assessment,
            risk_score=risk_score,
            engine_used=fact_check['engine_used'],
        )

        for claim_data in fact_check.get('claims', []):
            claim_obj = ClaimVerification.objects.create(
                report=report_obj,
                claim_text=claim_data.get('claim', ''),
                category=claim_data.get('category', 'Geral'),
                verdict=claim_data.get('verdict', 'Não verificada'),
                confidence_score=claim_data.get('confidence', 50),
                explanation=claim_data.get('explanation', ''),
                scientific_consensus=claim_data.get('scientific_consensus', ''),
            )
            for src_data in claim_data.get('sources', []):
                EvidenceSource.objects.create(
                    claim=claim_obj,
                    name=src_data.get('name', 'Fonte Institucional'),
                    title=src_data.get('title', 'Documento de Referência'),
                    url=src_data.get('url', 'https://www.gov.br'),
                    quote=src_data.get('quote', ''),
                    is_official=src_data.get('isOfficial', True),
                )

        serializer = InvestigationReportSerializer(report_obj)
        return Response(serializer.data, status=status.HTTP_200_OK)

    except ApifyApiError as err:
        return _apify_error_response(err)
    except ValueError as err:
        return Response({'error': True, 'message': str(err)}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        return Response({'error': f"Erro ao processar auditoria no Django: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(['GET'])
@permission_classes([AllowAny])
def investigation_history_view(request):
    """Retorna o histórico persistido de investigações no banco SQLite via Django ORM."""
    reports = InvestigationReport.objects.select_related('profile').prefetch_related('claims__sources').all()[:50]
    serializer = InvestigationReportSerializer(reports, many=True)
    return Response(serializer.data)
