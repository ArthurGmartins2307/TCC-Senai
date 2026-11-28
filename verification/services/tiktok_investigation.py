"""
Fato ou Farsa — Orquestrador de Investigações Assíncronas e Síncronas no TikTok via Apify
Gerencia estados reais de execução (runId, estágios de progresso, deduplicação de corridas simultâneas)
e integra os dados coletados ao pipeline de análise estatística e checagem factual com Gemini.
"""

from __future__ import annotations

import threading
import time
from typing import Any, Dict, List, Optional

from .apify_client import (
    ApifyApiError,
    ApifyClient,
    FAILED_RUN_STATUSES,
    get_apify_config,
    get_cached_apify_result,
    get_inflight_run_id,
    register_inflight_run,
    set_cached_apify_result,
    unregister_inflight_run,
)
from .apify_normalizer import normalize_apify_dataset_items
from .apify_tiktok_profiles import (
    build_profile_actor_input,
    investigate_tiktok_profile,
    parse_tiktok_input,
    validate_profile_limit,
)
from .apify_tiktok_videos import (
    build_video_actor_input,
    investigate_tiktok_video,
    resolve_short_tiktok_url,
)

PROGRESS_STAGES = [
    {'id': 'validating_input', 'label': 'Validando URL do TikTok'},
    {'id': 'starting_apify', 'label': 'Iniciando coleta via Apify'},
    {'id': 'collecting_data', 'label': 'Coletando informações públicas'},
    {'id': 'normalizing_data', 'label': 'Processando dados coletados'},
    {'id': 'extracting_claims', 'label': 'Extraindo alegações factuais'},
    {'id': 'searching_evidence', 'label': 'Buscando evidências externas'},
    {'id': 'preparing_report', 'label': 'Preparando relatório final'},
]

_jobs_registry: Dict[str, Dict[str, Any]] = {}
_jobs_lock = threading.Lock()


def clear_investigation_jobs() -> None:
    with _jobs_lock:
        _jobs_registry.clear()


def _save_job(run_id: str, job: Dict[str, Any]) -> None:
    with _jobs_lock:
        _jobs_registry[run_id] = job


def _get_job(run_id: str) -> Optional[Dict[str, Any]]:
    with _jobs_lock:
        job = _jobs_registry.get(run_id)
        return dict(job) if job else None


def start_tiktok_investigation(
    user_input: str,
    mode: str = 'auto',
    video_limit: Optional[int] = None,
    manual_transcript: Optional[str] = None,
    client: Optional[ApifyClient] = None,
    use_cache: bool = True,
) -> Dict[str, Any]:
    """
    Inicia uma investigação assíncrona no Apify e retorna imediatamente o runId
    com o estágio inicial para polling pelo frontend (não bloqueia requisições longas).
    """
    cfg = get_apify_config()
    expected_mode = mode if mode in ('profile', 'video') else 'auto'
    parsed_target = parse_tiktok_input(user_input, expected_mode=expected_mode)
    resolved_mode = parsed_target['mode']
    bounded_limit = validate_profile_limit(video_limit) if resolved_mode == 'profile' else 1

    apify = client or ApifyClient()
    if not apify.is_configured:
        raise ApifyApiError(
            'Credencial APIFY_API_TOKEN não configurada no servidor. Configure seu token pessoal do Apify no arquivo .env para coletar perfis e vídeos públicos do TikTok.',
            status_code=503,
            code='missing_api_token',
            details={'requiredEnvVar': 'APIFY_API_TOKEN'},
        )

    actor_id = cfg['actor_id']
    if resolved_mode == 'profile':
        target_key = f"profile:{parsed_target['username'].lower()}:{bounded_limit}"
        target_url = parsed_target['canonicalUrl']
        run_input = build_profile_actor_input(parsed_target, bounded_limit)
    else:
        target_url = parsed_target['canonicalUrl']
        if parsed_target.get('isShortUrl'):
            target_url = resolve_short_tiktok_url(target_url, session=apify.session)
        target_key = f"video:{target_url.lower()}"
        run_input = build_video_actor_input(target_url)

    # 1. Verifica cache válido
    if use_cache and not manual_transcript:
        cached = get_cached_apify_result(target_key)
        if cached:
            cached_run_id = str(cached.get('runId') or f"cached_{int(time.time())}")
            _save_job(cached_run_id, {
                'runId': cached_run_id,
                'status': 'SUCCEEDED',
                'stage': 'preparing_report',
                'stageLabel': 'Preparando relatório final',
                'mode': resolved_mode,
                'targetKey': target_key,
                'requestedTarget': parsed_target,
                'resolvedUrl': target_url,
                'videoLimit': bounded_limit,
                'manualTranscript': manual_transcript,
                'result': {**cached, 'cached': True},
            })
            return {
                'runId': cached_run_id,
                'status': 'SUCCEEDED',
                'stage': 'preparing_report',
                'stageLabel': 'Preparando relatório final',
                'mode': resolved_mode,
                'cached': True,
                'result': {**cached, 'cached': True},
            }

    # 2. Evita execuções simultâneas duplicadas para o mesmo alvo
    existing_run_id = get_inflight_run_id(target_key)
    if existing_run_id:
        existing_job = _get_job(existing_run_id)
        if existing_job and existing_job.get('status') in ('READY', 'RUNNING'):
            return {
                'runId': existing_run_id,
                'status': existing_job['status'],
                'stage': existing_job.get('stage', 'collecting_data'),
                'stageLabel': existing_job.get('stageLabel', 'Coletando informações públicas'),
                'mode': resolved_mode,
                'deduplicated': True,
            }

    # 3. Inicia nova execução no Apify
    run_data = apify.start_actor_run(
        actor_id=actor_id,
        run_input=run_input,
        timeout_secs=int(cfg['max_run_wait_seconds']),
        max_items=bounded_limit,
    )
    run_id = str(run_data['id'])
    apify_status = str(run_data.get('status') or 'RUNNING').upper()

    register_inflight_run(target_key, run_id)
    job = {
        'runId': run_id,
        'status': apify_status,
        'stage': 'collecting_data',
        'stageLabel': 'Coletando informações públicas',
        'mode': resolved_mode,
        'targetKey': target_key,
        'requestedTarget': parsed_target,
        'resolvedUrl': target_url,
        'videoLimit': bounded_limit,
        'manualTranscript': manual_transcript,
        'datasetId': run_data.get('defaultDatasetId'),
        'createdAt': time.time(),
    }
    _save_job(run_id, job)

    if apify_status == 'SUCCEEDED':
        return get_tiktok_investigation_status(run_id, client=apify)

    return {
        'runId': run_id,
        'status': apify_status,
        'stage': 'collecting_data',
        'stageLabel': 'Coletando informações públicas',
        'mode': resolved_mode,
        'deduplicated': False,
        'stages': PROGRESS_STAGES,
    }


def get_tiktok_investigation_status(
    run_id: str,
    client: Optional[ApifyClient] = None,
) -> Dict[str, Any]:
    """
    Consulta status real da execução no Apify (GET /v2/actor-runs/{runId}).
    Quando SUCCEEDED, recupera e normaliza o dataset completo.
    """
    job = _get_job(run_id)
    if job and job.get('status') == 'SUCCEEDED' and job.get('result'):
        return {
            'runId': run_id,
            'status': 'SUCCEEDED',
            'stage': 'preparing_report',
            'stageLabel': 'Preparando relatório final',
            'mode': job['mode'],
            'result': job['result'],
        }

    cfg = get_apify_config()
    apify = client or ApifyClient()
    run_obj = apify.get_run_status(run_id)
    current_status = str(run_obj.get('status') or 'RUNNING').upper()
    dataset_id = str(run_obj.get('defaultDatasetId') or (job or {}).get('datasetId') or '').strip()

    if current_status in FAILED_RUN_STATUSES:
        if job and job.get('targetKey'):
            unregister_inflight_run(job['targetKey'])
        raise ApifyApiError(
            f'Execução no Apify encerrada com status {current_status}.',
            status_code=504 if 'TIMED' in current_status else 502,
            code='execution_timeout' if 'TIMED' in current_status else 'actor_run_failed',
            details={'runId': run_id, 'status': current_status},
        )

    if current_status != 'SUCCEEDED':
        return {
            'runId': run_id,
            'status': current_status,
            'stage': 'collecting_data',
            'stageLabel': 'Coletando informações públicas',
            'mode': (job or {}).get('mode', 'profile'),
        }

    # Execução concluída: buscar e normalizar dataset
    resolved_mode = (job or {}).get('mode', 'profile')
    video_limit = (job or {}).get('videoLimit', cfg['default_profile_limit'])
    parsed_target = (job or {}).get('requestedTarget') or {}
    target_url = (job or {}).get('resolvedUrl') or parsed_target.get('canonicalUrl')
    manual_transcript = (job or {}).get('manualTranscript')

    items = apify.get_dataset_items(
        dataset_id,
        limit=video_limit if resolved_mode == 'profile' else 5,
    )
    normalized = normalize_apify_dataset_items(
        items=items,
        mode=resolved_mode,
        requested_username=parsed_target.get('username'),
        requested_video_url=target_url,
        video_limit=video_limit if resolved_mode == 'profile' else 1,
    )

    if job and job.get('targetKey'):
        unregister_inflight_run(job['targetKey'])

    if not normalized['found']:
        raise ApifyApiError(
            normalized.get('errorReason') or 'Nenhum dado público retornado pelo TikTok.',
            status_code=404,
            code='profile_unavailable_or_empty' if resolved_mode == 'profile' else 'video_unavailable_or_empty',
            details={'runId': run_id},
        )

    comments: List[Dict[str, Any]] = []
    if resolved_mode == 'video' and normalized['posts']:
        lead_post = normalized['posts'][0]
        if not lead_post.get('transcript') and manual_transcript and str(manual_transcript).strip():
            lead_post['transcript'] = str(manual_transcript).strip()

    result = {
        'mode': resolved_mode,
        'source': 'apify_api',
        'isLiveApi': True,
        'cached': False,
        'runId': run_id,
        'datasetId': dataset_id,
        'requestedTarget': parsed_target,
        'statusMessage': (
            f"Coleta pública concluída via Apify para @{normalized['profile']['username']} "
            f"({len(normalized['posts'])} vídeo(s))."
        ),
        'profile': normalized['profile'],
        'posts': normalized['posts'],
        'comments': comments,
        'missingFields': normalized['missingFields'],
        'apiDetails': {
            'provider': 'Apify',
            'endpointUsed': '/v2/actors/{actorId}/runs -> /v2/actor-runs/{runId} -> /v2/datasets/{datasetId}/items',
            'runId': run_id,
        },
    }

    if job and job.get('targetKey') and not manual_transcript:
        set_cached_apify_result(job['targetKey'], result, cfg['cache_ttl_seconds'])
    if job:
        job['status'] = 'SUCCEEDED'
        job['result'] = result
        _save_job(run_id, job)

    return {
        'runId': run_id,
        'status': 'SUCCEEDED',
        'stage': 'preparing_report',
        'stageLabel': 'Preparando relatório final',
        'mode': resolved_mode,
        'result': result,
    }


def run_tiktok_investigation(
    user_input: str,
    mode: str = 'auto',
    video_limit: Optional[int] = None,
    manual_transcript: Optional[str] = None,
    client: Optional[ApifyClient] = None,
    use_cache: bool = True,
) -> Dict[str, Any]:
    """Ponto de entrada síncrono unificado para investigar qualquer perfil ou vídeo do TikTok via Apify."""
    expected_mode = mode if mode in ('profile', 'video') else 'auto'
    parsed = parse_tiktok_input(user_input, expected_mode=expected_mode)

    if parsed['mode'] == 'profile':
        return investigate_tiktok_profile(
            user_input=user_input,
            video_limit=video_limit,
            client=client,
            use_cache=use_cache,
        )

    return investigate_tiktok_video(
        user_input=user_input,
        manual_transcript=manual_transcript,
        client=client,
        use_cache=use_cache,
    )
