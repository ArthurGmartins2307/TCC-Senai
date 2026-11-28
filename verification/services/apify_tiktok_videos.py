"""
Fato ou Farsa — Serviço de Investigação de Vídeos Individuais do TikTok via Apify
Suporta URLs diretas de vídeos e resolução segura (anti-SSRF) de links encurtados
do TikTok, além de suporte opcional a Actors de comentários e transcrição.
"""

from __future__ import annotations

import ipaddress
import json
import urllib.parse
from typing import Any, Dict, List, Optional
import requests

from .apify_client import (
    ApifyApiError,
    ApifyClient,
    get_apify_config,
    get_cached_apify_result,
    set_cached_apify_result,
)
from .apify_normalizer import normalize_apify_dataset_items
from .apify_tiktok_profiles import parse_tiktok_input

ALLOWED_TIKTOK_REDIRECT_HOSTS = {
    'tiktok.com',
    'www.tiktok.com',
    'm.tiktok.com',
    'vm.tiktok.com',
    'vt.tiktok.com',
}


def is_safe_tiktok_url(raw_url: str) -> bool:
    """Garante que a URL aponta apenas para domínios públicos oficiais do TikTok (proteção SSRF)."""
    try:
        parsed = urllib.parse.urlparse(raw_url)
    except ValueError:
        return False

    if parsed.scheme not in ('http', 'https'):
        return False

    host = (parsed.hostname or '').lower().strip('.')
    if not host:
        return False

    try:
        ip_obj = ipaddress.ip_address(host)
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved:
            return False
        return False
    except ValueError:
        pass

    return host in ALLOWED_TIKTOK_REDIRECT_HOSTS


def resolve_short_tiktok_url(
    short_url: str,
    session: Optional[requests.Session] = None,
    timeout_seconds: float = 6.0,
    max_hops: int = 5,
) -> str:
    """
    Resolve links encurtados (vm.tiktok.com / vt.tiktok.com / tiktok.com/t/...)
    validando cada salto contra a allowlist oficial do TikTok.
    Se o redirecionamento não puder ser resolvido externamente, mantém a URL original segura.
    """
    if not is_safe_tiktok_url(short_url):
        raise ApifyApiError(
            'URL encurtada fora dos domínios oficiais permitidos do TikTok.',
            status_code=400,
            code='unsupported_url',
        )

    http_session = session or requests.Session()
    current = short_url

    for _ in range(max_hops):
        try:
            resp = http_session.head(
                current,
                allow_redirects=False,
                timeout=timeout_seconds,
                headers={'User-Agent': 'FatoOuFarsa-Resolver/1.0'},
            )
        except requests.RequestException:
            return current

        if resp.status_code in (301, 302, 303, 307, 308):
            location = resp.headers.get('Location') or resp.headers.get('location')
            if not location:
                return current
            next_url = urllib.parse.urljoin(current, location)
            if not is_safe_tiktok_url(next_url):
                return current
            current = next_url
            if '/video/' in current or '/photo/' in current:
                return current.split('?')[0]
            continue
        return current

    return current


def build_video_actor_input(video_url: str) -> Dict[str, Any]:
    return {
        'postURLs': [video_url],
        'resultsPerPage': 1,
        'shouldDownloadVideos': False,
        'shouldDownloadCovers': False,
    }


def investigate_tiktok_video(
    user_input: str,
    manual_transcript: Optional[str] = None,
    client: Optional[ApifyClient] = None,
    use_cache: bool = True,
) -> Dict[str, Any]:
    """
    Executa investigação sob demanda de um vídeo individual do TikTok via Apify.
    """
    cfg = get_apify_config()
    normalized_target = parse_tiktok_input(user_input, expected_mode='video')
    video_actor_id = cfg['actor_id']

    apify = client or ApifyClient()
    target_url = normalized_target['canonicalUrl']
    if normalized_target.get('isShortUrl'):
        resolved = resolve_short_tiktok_url(target_url, session=apify.session)
        target_url = resolved
        if '/video/' in resolved or '/photo/' in resolved:
            try:
                normalized_target = parse_tiktok_input(resolved, expected_mode='video')
            except ApifyApiError:
                pass

    cache_key = f"video:{target_url.lower()}"
    if use_cache and not manual_transcript:
        cached = get_cached_apify_result(cache_key)
        if cached:
            return {**cached, 'cached': True}

    run_data = apify.start_actor_run(
        actor_id=video_actor_id,
        run_input=build_video_actor_input(target_url),
        timeout_secs=int(cfg['max_run_wait_seconds']),
        max_items=1,
    )
    run_id = str(run_data['id'])
    finished_run = apify.wait_for_run_completion(run_id, initial_run=run_data)
    dataset_id = str(finished_run.get('defaultDatasetId') or '').strip()
    items = apify.get_dataset_items(dataset_id, limit=5)

    normalized = normalize_apify_dataset_items(
        items=items,
        mode='video',
        requested_username=normalized_target.get('username'),
        requested_video_url=target_url,
        video_limit=1,
    )
    if not normalized['found'] or not normalized['posts']:
        raise ApifyApiError(
            normalized.get('errorReason')
            or 'Vídeo não encontrado, privado ou indisponível para coleta pública no TikTok.',
            status_code=404,
            code='video_unavailable_or_empty',
            details={'runId': run_id, 'requestedUrl': target_url},
        )

    lead_post = normalized['posts'][0]
    if not lead_post.get('transcript') and manual_transcript and manual_transcript.strip():
        lead_post['transcript'] = manual_transcript.strip()

    result = {
        'mode': 'video',
        'source': 'apify_api',
        'isLiveApi': True,
        'cached': False,
        'runId': run_id,
        'datasetId': dataset_id,
        'requestedTarget': {**normalized_target, 'resolvedUrl': target_url},
        'statusMessage': (
            f"Vídeo público do TikTok (@{normalized['profile']['username']}) coletado sob demanda via Apify."
        ),
        'profile': normalized['profile'],
        'posts': normalized['posts'],
        'comments': [],
        'missingFields': [
            f for f in normalized['missingFields']
            if not (f == 'transcript' and lead_post.get('transcript'))
        ],
        'apiDetails': {
            'provider': 'Apify',
            'endpointUsed': '/v2/actors/{actorId}/runs -> /v2/actor-runs/{runId} -> /v2/datasets/{datasetId}/items',
            'runId': run_id,
        },
    }

    if not manual_transcript:
        set_cached_apify_result(cache_key, result, cfg['cache_ttl_seconds'])

    return result

