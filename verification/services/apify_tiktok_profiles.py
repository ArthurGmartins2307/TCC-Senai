"""
Fato ou Farsa — Serviço de Validação e Coleta de Perfis Públicos do TikTok via Apify
Suporta nomes de usuário (@usuario, usuario) e URLs de perfil do TikTok,
com limitação segura de vídeos recentes e validação rigorosa de entrada.
"""

from __future__ import annotations

import json
import re
import urllib.parse
from typing import Any, Dict, List, Optional

from .apify_client import (
    ApifyApiError,
    ApifyClient,
    get_apify_config,
    get_cached_apify_result,
    set_cached_apify_result,
)
from .apify_normalizer import normalize_apify_dataset_items

VALID_USERNAME_RE = re.compile(r'^[a-zA-Z0-9._]{1,24}$')
TIKTOK_MAIN_HOSTS = {'tiktok.com', 'www.tiktok.com', 'm.tiktok.com'}
TIKTOK_SHORT_HOSTS = {'vm.tiktok.com', 'vt.tiktok.com'}
RESERVED_PATHS = {'explore', 'foryou', 'following', 'live', 'upload', 'search', 'tag', 'music', 'legal'}


def validate_profile_limit(limit: Any, default_limit: Optional[int] = None, max_limit: Optional[int] = None) -> int:
    cfg = get_apify_config()
    eff_default = default_limit if default_limit is not None else cfg['default_profile_limit']
    eff_max = max_limit if max_limit is not None else cfg['max_profile_limit']

    if limit is None or limit == '':
        return eff_default

    try:
        parsed = int(limit)
    except (TypeError, ValueError):
        raise ApifyApiError(
            'O limite de vídeos do perfil deve ser um número inteiro válido.',
            status_code=400,
            code='invalid_video_limit',
        )

    if parsed < 1 or parsed > eff_max:
        raise ApifyApiError(
            f'O limite de vídeos por perfil deve estar entre 1 e {eff_max} para evitar coletas excessivas.',
            status_code=400,
            code='invalid_video_limit',
        )

    return parsed


def parse_tiktok_input(user_input: str, expected_mode: str = 'auto') -> Dict[str, Any]:
    """
    Identifica e valida entradas do TikTok em pt-BR:
      1. Nome de usuário (@usuario ou usuario)
      2. URL de perfil (https://www.tiktok.com/@usuario)
      3. URL de vídeo individual (https://www.tiktok.com/@usuario/video/123...)
      4. Link encurtado oficial (https://vm.tiktok.com/..., https://vt.tiktok.com/..., https://www.tiktok.com/t/...)
    Rejeita URLs inválidas ou de outras redes sociais com mensagem clara.
    """
    trimmed = (user_input or '').strip()
    if not trimmed:
        raise ApifyApiError(
            'Entrada vazia. Informe um @usuário, URL de perfil ou URL de vídeo público do TikTok.',
            status_code=400,
            code='invalid_tiktok_input',
        )

    looks_like_url = (
        trimmed.startswith('http://')
        or trimmed.startswith('https://')
        or '/' in trimmed
        or ('.' in trimmed and any(tld in trimmed.lower() for tld in ('.com', '.br', '.org', '.net', '.io', '.ly', '.me')))
    )

    if looks_like_url:
        candidate_url = trimmed if trimmed.startswith(('http://', 'https://')) else f'https://{trimmed}'
        try:
            parsed = urllib.parse.urlparse(candidate_url)
        except ValueError:
            raise ApifyApiError(
                'URL inválida. Verifique o endereço do TikTok informado.',
                status_code=400,
                code='invalid_tiktok_input',
            )

        host = (parsed.hostname or '').lower().strip('.')
        if not host or (host not in TIKTOK_MAIN_HOSTS and host not in TIKTOK_SHORT_HOSTS):
            raise ApifyApiError(
                'A URL informada não pertence a um domínio oficial suportado do TikTok (tiktok.com, vm.tiktok.com, vt.tiktok.com).',
                status_code=400,
                code='unsupported_url',
            )

        path_parts = [urllib.parse.unquote(p) for p in parsed.path.split('/') if p]

        # Links encurtados: vm.tiktok.com/XXX, vt.tiktok.com/XXX ou tiktok.com/t/XXX
        if host in TIKTOK_SHORT_HOSTS or (len(path_parts) >= 2 and path_parts[0].lower() == 't'):
            if not path_parts:
                raise ApifyApiError(
                    'Link encurtado do TikTok incompleto. Verifique a URL informada.',
                    status_code=400,
                    code='invalid_tiktok_input',
                )
            if expected_mode == 'profile':
                raise ApifyApiError(
                    'Você informou um link encurtado de vídeo no modo "Analisar perfil". Alterne para "Analisar vídeo" ou informe o @usuário/URL do perfil.',
                    status_code=400,
                    code='mode_mismatch',
                )
            return {
                'mode': 'video',
                'inputKind': 'short_video_url',
                'isShortUrl': True,
                'username': None,
                'videoId': None,
                'canonicalUrl': candidate_url,
                'cleanInput': candidate_url,
            }

        user_part = next((p for p in path_parts if p.startswith('@')), None)
        video_idx = next((idx for idx, p in enumerate(path_parts) if p in ('video', 'photo')), -1)

        if video_idx != -1 and len(path_parts) > video_idx + 1:
            raw_vid = path_parts[video_idx + 1].split('?')[0].strip()
            if not raw_vid.isdigit():
                raise ApifyApiError(
                    'URL de vídeo do TikTok com identificador inválido.',
                    status_code=400,
                    code='invalid_tiktok_input',
                )
            clean_user = user_part.lstrip('@') if user_part else None
            canonical = (
                f"https://www.tiktok.com/@{clean_user}/video/{raw_vid}"
                if clean_user else
                f"https://www.tiktok.com/video/{raw_vid}"
            )
            if expected_mode == 'profile':
                raise ApifyApiError(
                    'Você informou o link de um vídeo individual no modo "Analisar perfil". Selecione "Analisar vídeo" para investigar este vídeo ou informe a URL/@usuário do perfil.',
                    status_code=400,
                    code='mode_mismatch',
                )
            return {
                'mode': 'video',
                'inputKind': 'video_url',
                'isShortUrl': False,
                'username': clean_user,
                'videoId': raw_vid,
                'canonicalUrl': canonical,
                'cleanInput': f"@{clean_user} (Vídeo {raw_vid})" if clean_user else f"Vídeo {raw_vid}",
            }

        if user_part:
            clean_user = user_part.lstrip('@').strip()
            if not VALID_USERNAME_RE.match(clean_user):
                raise ApifyApiError(
                    f'Nome de usuário do TikTok inválido na URL ("{clean_user}").',
                    status_code=400,
                    code='invalid_tiktok_input',
                )
            if expected_mode == 'video':
                raise ApifyApiError(
                    'Você informou a URL de um perfil no modo "Analisar vídeo". Alterne para "Analisar perfil" ou cole a URL completa de um vídeo específico.',
                    status_code=400,
                    code='mode_mismatch',
                )
            return {
                'mode': 'profile',
                'inputKind': 'profile_url',
                'isShortUrl': False,
                'username': clean_user,
                'videoId': None,
                'canonicalUrl': f"https://www.tiktok.com/@{clean_user}",
                'cleanInput': f"@{clean_user}",
            }

        raise ApifyApiError(
            'Não foi possível identificar um perfil (@usuário) ou vídeo específico nesta URL do TikTok.',
            status_code=400,
            code='invalid_tiktok_input',
        )

    # Identificador numérico puro de vídeo
    if trimmed.isdigit() and 15 <= len(trimmed) <= 22:
        if expected_mode == 'profile':
            raise ApifyApiError(
                'Você informou um ID numérico de vídeo no modo "Analisar perfil". Alterne para "Analisar vídeo" ou digite o @usuário.',
                status_code=400,
                code='mode_mismatch',
            )
        return {
            'mode': 'video',
            'inputKind': 'video_id',
            'isShortUrl': False,
            'username': None,
            'videoId': trimmed,
            'canonicalUrl': f"https://www.tiktok.com/video/{trimmed}",
            'cleanInput': f"Vídeo {trimmed}",
        }

    # Nome de usuário (@usuario ou usuario)
    clean_username = trimmed.lstrip('@').rstrip('/').strip()
    if not VALID_USERNAME_RE.match(clean_username) or clean_username.lower() in RESERVED_PATHS:
        raise ApifyApiError(
            f'Identificador do TikTok inválido ("{trimmed}"). Use um @usuário válido (letras, números, ponto ou sublinhado) ou uma URL completa do TikTok.',
            status_code=400,
            code='invalid_tiktok_input',
        )

    if expected_mode == 'video':
        raise ApifyApiError(
            'Para analisar um vídeo individual, cole o link completo do vídeo (ex.: tiktok.com/@usuario/video/...) ou link encurtado (vm.tiktok.com). Para investigar o canal inteiro, selecione "Analisar perfil".',
            status_code=400,
            code='mode_mismatch',
        )

    return {
        'mode': 'profile',
        'inputKind': 'profile_username',
        'isShortUrl': False,
        'username': clean_username,
        'videoId': None,
        'canonicalUrl': f"https://www.tiktok.com/@{clean_username}",
        'cleanInput': f"@{clean_username}",
    }


def build_profile_actor_input(normalized_target: Dict[str, Any], video_limit: int) -> Dict[str, Any]:
    """Constrói o payload de entrada para o scraper oficial de perfil do TikTok no Apify."""
    username = normalized_target['username']

    return {
        'profiles': [username],
        'resultsPerPage': video_limit,
        'profileScrapeSections': ['videos'],
        'profileSorting': 'latest',
        'shouldDownloadVideos': False,
        'shouldDownloadCovers': False,
    }


def investigate_tiktok_profile(
    user_input: str,
    video_limit: Optional[int] = None,
    client: Optional[ApifyClient] = None,
    use_cache: bool = True,
) -> Dict[str, Any]:
    """
    Executa investigação completa e sob demanda de um perfil público do TikTok via Apify.
    """
    cfg = get_apify_config()
    normalized_target = parse_tiktok_input(user_input, expected_mode='profile')
    bounded_limit = validate_profile_limit(video_limit)
    actor_id = cfg['actor_id']

    cache_key = f"profile:{normalized_target['username'].lower()}:{bounded_limit}"
    if use_cache:
        cached = get_cached_apify_result(cache_key)
        if cached:
            return {**cached, 'cached': True}

    apify = client or ApifyClient()
    actor_input = build_profile_actor_input(normalized_target, bounded_limit)
    run_data = apify.start_actor_run(
        actor_id=actor_id,
        run_input=actor_input,
        timeout_secs=int(cfg['max_run_wait_seconds']),
        max_items=bounded_limit,
    )
    run_id = str(run_data['id'])

    finished_run = apify.wait_for_run_completion(run_id, initial_run=run_data)
    dataset_id = str(finished_run.get('defaultDatasetId') or '').strip()
    items = apify.get_dataset_items(dataset_id, limit=bounded_limit)

    normalized = normalize_apify_dataset_items(
        items=items,
        mode='profile',
        requested_username=normalized_target['username'],
        video_limit=bounded_limit,
    )
    if not normalized['found']:
        raise ApifyApiError(
            normalized.get('errorReason')
            or f"Perfil @{normalized_target['username']} está privado, indisponível ou não retornou vídeos públicos.",
            status_code=404,
            code='profile_unavailable_or_empty',
            details={'runId': run_id, 'requestedUsername': normalized_target['username']},
        )

    result = {
        'mode': 'profile',
        'source': 'apify_api',
        'isLiveApi': True,
        'cached': False,
        'runId': run_id,
        'datasetId': dataset_id,
        'requestedTarget': normalized_target,
        'videoLimit': bounded_limit,
        'statusMessage': (
            f"Perfil público @{normalized['profile']['username']} coletado sob demanda via Apify "
            f"({len(normalized['posts'])} vídeo(s) público(s) analisado(s))."
        ),
        'profile': normalized['profile'],
        'posts': normalized['posts'],
        'comments': [],
        'missingFields': normalized['missingFields'],
        'apiDetails': {
            'provider': 'Apify',
            'endpointUsed': '/v2/actors/{actorId}/runs -> /v2/actor-runs/{runId} -> /v2/datasets/{datasetId}/items',
            'runId': run_id,
        },
    }
    set_cached_apify_result(cache_key, result, cfg['cache_ttl_seconds'])
    return result
