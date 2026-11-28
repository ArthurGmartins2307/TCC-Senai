"""
Fato ou Farsa — Serviço Unificado de Normalização e Coleta do TikTok via Apify (Django)
Utiliza exclusivamente a API v2 do Apify para investigar qualquer perfil público
ou vídeo individual do TikTok sob demanda, preservando transparência metodológica
e entrada manual opcional de legendas/transcrições.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional

from .apify_client import ApifyApiError, ApifyClient
from .apify_tiktok_profiles import parse_tiktok_input, validate_profile_limit
from .tiktok_investigation import run_tiktok_investigation


def normalize_tiktok_input(user_input: str, expected_mode: str = 'auto') -> Dict[str, Any]:
    """
    Normaliza e valida uma URL ou identificador do TikTok.
    Lança ValueError em caso de entrada vazia ou inválida.
    """
    try:
        parsed = parse_tiktok_input(user_input, expected_mode=expected_mode)
    except ApifyApiError as err:
        raise ValueError(err.message) from err

    return {
        'type': parsed['mode'],
        'inputKind': parsed['inputKind'],
        'username': parsed.get('username'),
        'video_id': parsed.get('videoId'),
        'clean_input': parsed['cleanInput'],
        'url': parsed['canonicalUrl'],
        'isShortUrl': parsed.get('isShortUrl', False),
    }


def fetch_tiktok_content(
    username_or_url: str,
    manual_transcript: Optional[str] = None,
    mode: str = 'auto',
    video_limit: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Ponto de entrada unificado para coleta dinâmica de conteúdos públicos do TikTok via Apify.
    - Nunca retorna dados de outro usuário ou perfis fictícios no lugar de consultas reais.
    - Se APIFY_API_TOKEN estiver configurado, executa a coleta real via Apify.
    - Se houver apenas manual_transcript sem Apify configurado, processa exclusivamente o texto informado
      sem inventar métricas de visualização/engajamento.
    - Caso contrário, informa claramente o código de configuração ausente (missing_api_token).
    """
    expected_mode = mode if mode in ('profile', 'video') else 'auto'
    parsed = parse_tiktok_input(username_or_url, expected_mode=expected_mode)
    resolved_mode = parsed['mode']

    apify = ApifyClient()

    if apify.is_configured:
        return run_tiktok_investigation(
            user_input=username_or_url,
            mode=resolved_mode,
            video_limit=validate_profile_limit(video_limit) if resolved_mode == 'profile' else 1,
            manual_transcript=manual_transcript,
            client=apify,
        )
    elif not (manual_transcript and manual_transcript.strip()):
        raise ApifyApiError(
            'Credencial APIFY_API_TOKEN não configurada no servidor. Configure seu token pessoal do Apify no .env ou informe manualmente a legenda/transcrição para checagem factual.',
            status_code=503,
            code='missing_api_token',
        )

    # Fluxo estrito de entrada manual informada pelo usuário (sem métricas inventadas)
    clean_username = parsed.get('username') or 'criador_tiktok'
    clean_video_id = parsed.get('videoId') or f"manual_{int(datetime.now().timestamp())}"
    now_str = datetime.now().strftime('%d/%m/%Y %H:%M:%S')

    return {
        'mode': resolved_mode,
        'source': 'manual_input',
        'isLiveApi': False,
        'statusMessage': 'Fluxo de entrada manual: verificação factual executada diretamente sobre o texto/transcrição informado sem coleta externa de métricas.',
        'retrievedAt': now_str,
        'profile': {
            'username': clean_username,
            'fullName': f'@{clean_username}',
            'avatarUrl': '',
            'isVerified': False,
            'followersCount': None,
            'followingCount': None,
            'likesReceivedCount': None,
            'videosCount': 1,
            'biography': 'Perfil investigado a partir de legenda/transcrição submetida manualmente.',
            'category': 'Entrada Manual',
            'profileUrl': f"https://www.tiktok.com/@{clean_username}",
        },
        'posts': [
            {
                'id': clean_video_id,
                'videoId': clean_video_id,
                'type': 'video',
                'caption': manual_transcript.strip()[:280],
                'transcript': manual_transcript.strip(),
                'soundTitle': '',
                'timestamp': datetime.now().isoformat(),
                'formattedDate': datetime.now().strftime('%d/%m/%Y'),
                'viewsCount': None,
                'likesCount': None,
                'commentsCount': None,
                'sharesCount': None,
                'savesCount': None,
                'isOutlier': False,
                'anomalyScore': 0.0,
                'suspicionFlags': ['Conteúdo submetido manualmente pelo usuário; métricas de plataforma indisponíveis'],
                'url': parsed['canonicalUrl'],
                'thumbnailUrl': '',
            }
        ],
        'comments': [],
        'apiDetails': {
            'provider': 'Entrada Manual (sem coleta Apify)',
        },
    }
