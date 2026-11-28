"""
Fato ou Farsa — Cliente HTTP Oficial da API v2 do Apify (Backend-Only)
Gerencia autenticação Bearer, execução de Actors, polling de status,
leitura de datasets, cache com TTL, deduplicação de execuções simultâneas
e tratamento estruturado de erros em pt-BR sem expor credenciais.
"""

from __future__ import annotations

import logging
import os
import threading
import time
from typing import Any, Dict, List, Optional, Tuple
import requests

logger = logging.getLogger(__name__)

DEFAULT_APIFY_BASE_URL = 'https://api.apify.com/v2'
DEFAULT_TIKTOK_ACTOR_ID = 'clockworks~tiktok-scraper'
TERMINAL_RUN_STATUSES = {'SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT', 'TIMED_OUT'}
FAILED_RUN_STATUSES = {'FAILED', 'ABORTED', 'TIMED-OUT', 'TIMED_OUT'}


def _get_setting(name: str, default: Any = '') -> Any:
    try:
        from django.conf import settings as django_settings
        if django_settings.configured and hasattr(django_settings, name):
            val = getattr(django_settings, name)
            if val is not None and val != '':
                return val
    except Exception:
        pass
    env_val = os.environ.get(name)
    if env_val is not None and env_val != '':
        return env_val
    return default


def get_apify_config() -> Dict[str, Any]:
    """Lê a configuração atual do Apify a partir do Django settings / ambiente."""
    token = str(_get_setting('APIFY_API_TOKEN', '') or '').strip()

    return {
        'api_token': token,
        'base_url': DEFAULT_APIFY_BASE_URL,
        'actor_id': DEFAULT_TIKTOK_ACTOR_ID,
        'timeout_seconds': float(_get_setting('APIFY_TIMEOUT_SECONDS', 15)),
        'max_run_wait_seconds': float(_get_setting('APIFY_MAX_RUN_WAIT_SECONDS', 90)),
        'default_profile_limit': int(_get_setting('APIFY_DEFAULT_PROFILE_LIMIT', 10)),
        'max_profile_limit': int(_get_setting('APIFY_MAX_PROFILE_LIMIT', 30)),
        'cache_ttl_seconds': int(_get_setting('APIFY_CACHE_TTL_SECONDS', 120)),
        'max_retries': int(_get_setting('APIFY_MAX_RETRIES', 2)),
    }


def normalize_actor_id(actor_id: str) -> str:
    """
    Normaliza o identificador do Actor para a API v2 do Apify.
    Exemplos:
      - 'owner/actor-name' -> 'owner~actor-name'
      - 'owner~actor-name' -> 'owner~actor-name'
    """
    cleaned = (actor_id or '').strip().strip('/')
    if '/' in cleaned and '~' not in cleaned:
        parts = [p for p in cleaned.split('/') if p]
        if len(parts) >= 2:
            return f"{parts[0]}~{parts[1]}"
    return cleaned


def get_apify_config_status() -> Dict[str, Any]:
    """
    Retorna estado seguro da integração Apify para exibição e diagnóstico.
    Nunca expõe APIFY_API_TOKEN nem detalhes secretos.
    """
    cfg = get_apify_config()
    has_token = bool(cfg['api_token'])

    if has_token:
        message = (
            'Apify configurado para investigação dinâmica sob demanda de qualquer perfil público '
            'ou vídeo individual do TikTok.'
        )
    else:
        message = 'Aguardando configuração de APIFY_API_TOKEN no ambiente do servidor (.env).'

    return {
        'configured': has_token,
        'tokenConfigured': has_token,
        'provider': 'Apify',
        'exclusiveProvider': True,
        'baseUrl': cfg['base_url'],
        'apiVersion': 'Apify API v2',
        'timeoutSeconds': cfg['timeout_seconds'],
        'maxRunWaitSeconds': cfg['max_run_wait_seconds'],
        'cacheTtlSeconds': cfg['cache_ttl_seconds'],
        'defaultProfileLimit': cfg['default_profile_limit'],
        'maxProfileLimit': cfg['max_profile_limit'],
        'readyForProfiles': has_token,
        'readyForVideos': has_token,
        'consoleUrl': 'https://console.apify.com',
        'docsUrl': 'https://docs.apify.com/api/v2',
        'message': message,
        'supportedCapabilities': [
            'Detecção automática do tipo de entrada (perfil público vs. vídeo individual)',
            'Coleta sob demanda de perfis públicos do TikTok (@usuário ou URL)',
            'Coleta sob demanda de vídeos individuais e links encurtados do TikTok',
            'Execução assíncrona com polling de status e normalização fiel de métricas',
            'Limitação configurável de vídeos por perfil para controle de custos',
        ],
    }


class ApifyApiError(Exception):
    """Exceção padronizada para falhas na API do Apify ou validação de entrada."""

    def __init__(
        self,
        message: str,
        status_code: int = 500,
        code: str = 'apify_error',
        retry_after: Optional[int] = None,
        details: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.retry_after = retry_after
        self.details = details or {}

    def to_dict(self) -> Dict[str, Any]:
        payload: Dict[str, Any] = {
            'error': True,
            'errorCode': self.code,
            'message': self.message,
        }
        if self.retry_after is not None:
            payload['retryAfterSeconds'] = self.retry_after
        if self.details:
            payload['details'] = self.details
        return payload


# Cache em memória com TTL e controle de execuções simultâneas
_apify_cache: Dict[str, Tuple[float, Any]] = {}
_apify_cache_lock = threading.Lock()
_inflight_targets: Dict[str, str] = {}
_inflight_lock = threading.Lock()


def clear_apify_cache() -> None:
    with _apify_cache_lock:
        _apify_cache.clear()
    with _inflight_lock:
        _inflight_targets.clear()


def get_cached_apify_result(cache_key: str) -> Optional[Any]:
    now = time.time()
    with _apify_cache_lock:
        entry = _apify_cache.get(cache_key)
        if not entry:
            return None
        expires_at, data = entry
        if now >= expires_at:
            _apify_cache.pop(cache_key, None)
            return None
        return data


def set_cached_apify_result(cache_key: str, data: Any, ttl_seconds: int) -> None:
    if ttl_seconds <= 0:
        return
    expires_at = time.time() + ttl_seconds
    with _apify_cache_lock:
        _apify_cache[cache_key] = (expires_at, data)


def get_inflight_run_id(target_key: str) -> Optional[str]:
    with _inflight_lock:
        return _inflight_targets.get(target_key)


def register_inflight_run(target_key: str, run_id: str) -> None:
    with _inflight_lock:
        _inflight_targets[target_key] = run_id


def unregister_inflight_run(target_key: str) -> None:
    with _inflight_lock:
        _inflight_targets.pop(target_key, None)


class ApifyClient:
    """
    Cliente HTTP seguro e resiliente para a API v2 do Apify.
    Autentica via Bearer APIFY_API_TOKEN apenas no backend.
    """

    def __init__(
        self,
        api_token: Optional[str] = None,
        base_url: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
        max_retries: Optional[int] = None,
        session: Optional[requests.Session] = None,
    ):
        cfg = get_apify_config()
        self.api_token = (api_token if api_token is not None else cfg['api_token']).strip()
        resolved_base = (base_url if base_url is not None else cfg['base_url']).strip().rstrip('/')
        self.base_url = resolved_base or DEFAULT_APIFY_BASE_URL
        self.timeout_seconds = (
            float(timeout_seconds) if timeout_seconds is not None else float(cfg['timeout_seconds'])
        )
        self.max_retries = (
            int(max_retries) if max_retries is not None else int(cfg['max_retries'])
        )
        self.session = session or requests.Session()

    @property
    def is_configured(self) -> bool:
        return bool(self.api_token)

    def _require_token(self) -> None:
        if not self.is_configured:
            raise ApifyApiError(
                'Credencial APIFY_API_TOKEN não configurada no servidor. Configure seu token pessoal do Apify no arquivo .env para coletar perfis e vídeos públicos do TikTok.',
                status_code=503,
                code='missing_api_token',
            )

    def _headers(self) -> Dict[str, str]:
        return {
            'Authorization': f'Bearer {self.api_token}',
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'User-Agent': 'FatoOuFarsa-Django/5.0',
        }

    def _parse_json_safe(self, response: requests.Response) -> Any:
        try:
            return response.json()
        except Exception:
            return {'rawText': (getattr(response, 'text', '') or '')[:500]}

    def _raise_for_upstream_error(self, response: requests.Response, context_label: str = '') -> None:
        status = int(response.status_code)
        body = self._parse_json_safe(response)
        err_obj = body.get('error') if isinstance(body, dict) and isinstance(body.get('error'), dict) else {}
        upstream_msg = (
            err_obj.get('message')
            or (body.get('message') if isinstance(body, dict) else '')
            or ''
        )
        upstream_type = str(err_obj.get('type') or (body.get('type') if isinstance(body, dict) else '') or '').lower()

        if status == 401:
            raise ApifyApiError(
                'Token APIFY_API_TOKEN inválido ou expirado. Verifique o token configurado no servidor e tente novamente.',
                status_code=401,
                code='invalid_api_token',
            )

        if status == 402 or 'credit' in upstream_msg.lower() or 'usage-limit' in upstream_type or 'monthly-usage' in upstream_type:
            raise ApifyApiError(
                'Créditos ou limite de uso do Apify atingidos para executar esta coleta. Verifique o saldo na sua conta Apify.',
                status_code=402,
                code='insufficient_credits',
            )

        if status == 403:
            raise ApifyApiError(
                'Permissão insuficiente no Apify para executar este Actor ou acessar este dataset.',
                status_code=403,
                code='apify_forbidden',
            )

        if status == 404:
            raise ApifyApiError(
                f'Recurso não encontrado no Apify ({context_label or "Actor ou execução"}). Verifique o identificador configurado.',
                status_code=404,
                code='actor_not_found',
            )

        if status in (400, 422):
            raise ApifyApiError(
                'O Actor configurado no Apify rejeitou o formato de entrada enviado. Verifique se o esquema de entrada do Actor é compatível com perfis/vídeos do TikTok.',
                status_code=400,
                code='unsupported_actor_input',
                details={'upstreamMessage': upstream_msg[:300]} if upstream_msg else None,
            )

        if status == 429:
            retry_raw = response.headers.get('Retry-After') if hasattr(response, 'headers') else None
            retry_after: Optional[int] = None
            if retry_raw:
                try:
                    retry_after = int(float(retry_raw))
                except ValueError:
                    retry_after = None
            raise ApifyApiError(
                'Limite de taxa (rate limit) da API do Apify excedido temporariamente. Aguarde alguns instantes antes de tentar novamente.',
                status_code=429,
                code='rate_limited',
                retry_after=retry_after,
            )

        if status >= 500:
            raise ApifyApiError(
                'Serviço do Apify temporariamente indisponível para iniciar ou consultar a coleta.',
                status_code=503,
                code='service_unavailable',
            )

        raise ApifyApiError(
            upstream_msg or f'Erro HTTP {status} ao comunicar com a API do Apify.',
            status_code=status,
            code='apify_error',
        )

    def _request(
        self,
        method: str,
        path: str,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        context_label: str = '',
    ) -> Any:
        self._require_token()
        url = f"{self.base_url}{path}"
        attempts = max(0, self.max_retries) + 1
        last_error: Optional[Exception] = None

        for attempt in range(attempts):
            try:
                if method.upper() == 'POST':
                    resp = self.session.post(
                        url,
                        headers=self._headers(),
                        params=params,
                        json=json_body,
                        timeout=self.timeout_seconds,
                    )
                else:
                    resp = self.session.get(
                        url,
                        headers=self._headers(),
                        params=params,
                        timeout=self.timeout_seconds,
                    )

                if resp.status_code >= 500 and attempt < attempts - 1:
                    time.sleep(0.35 * (attempt + 1))
                    continue

                if resp.status_code >= 400:
                    self._raise_for_upstream_error(resp, context_label=context_label)

                return self._parse_json_safe(resp)

            except ApifyApiError:
                raise
            except requests.Timeout as exc:
                last_error = exc
                if attempt < attempts - 1:
                    time.sleep(0.35 * (attempt + 1))
                    continue
                raise ApifyApiError(
                    'Tempo limite esgotado ao aguardar resposta da API do Apify.',
                    status_code=504,
                    code='execution_timeout',
                )
            except requests.RequestException as exc:
                last_error = exc
                if attempt < attempts - 1:
                    time.sleep(0.35 * (attempt + 1))
                    continue
                raise ApifyApiError(
                    'Falha de conexão com a API do Apify. Verifique a conectividade do servidor.',
                    status_code=503,
                    code='service_unavailable',
                )

        raise ApifyApiError(
            f'Erro inesperado ao consultar Apify: {last_error}',
            status_code=503,
            code='service_unavailable',
        )

    def start_actor_run(
        self,
        actor_id: str,
        run_input: Dict[str, Any],
        timeout_secs: Optional[int] = None,
        max_items: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Inicia execução de Actor via POST /v2/actors/{actorId}/runs."""
        norm_id = normalize_actor_id(actor_id)
        if not norm_id:
            raise ApifyApiError(
                'Identificador de Actor do Apify não configurado para esta operação.',
                status_code=503,
                code='missing_actor_id',
            )

        query_params: Dict[str, Any] = {}
        if timeout_secs is not None and timeout_secs > 0:
            query_params['timeout'] = int(timeout_secs)
        if max_items is not None and max_items > 0:
            query_params['maxItems'] = int(max_items)

        logger.info('[Apify] Iniciando execução de Actor (actor=%s)', norm_id)
        raw = self._request(
            'POST',
            f'/actors/{norm_id}/runs',
            params=query_params or None,
            json_body=run_input,
            context_label=f'Actor {norm_id}',
        )
        run_data = raw.get('data') if isinstance(raw, dict) and isinstance(raw.get('data'), dict) else raw
        if not isinstance(run_data, dict) or not run_data.get('id'):
            raise ApifyApiError(
                'Resposta inesperada da API do Apify ao iniciar o Actor.',
                status_code=502,
                code='invalid_upstream_response',
            )
        return run_data

    def get_run_status(self, run_id: str) -> Dict[str, Any]:
        """Consulta estado atual de uma execução via GET /v2/actor-runs/{runId}."""
        clean_id = (run_id or '').strip()
        if not clean_id:
            raise ApifyApiError('Identificador runId ausente.', status_code=400, code='bad_request')

        raw = self._request(
            'GET',
            f'/actor-runs/{clean_id}',
            context_label=f'Execução {clean_id}',
        )
        run_data = raw.get('data') if isinstance(raw, dict) and isinstance(raw.get('data'), dict) else raw
        if not isinstance(run_data, dict):
            raise ApifyApiError(
                'Resposta inválida ao consultar status da execução no Apify.',
                status_code=502,
                code='invalid_upstream_response',
            )
        return run_data

    def get_dataset_items(
        self,
        dataset_id: str,
        limit: Optional[int] = None,
        offset: int = 0,
        clean: bool = True,
    ) -> List[Dict[str, Any]]:
        """Obtém os itens coletados via GET /v2/datasets/{datasetId}/items."""
        clean_id = (dataset_id or '').strip()
        if not clean_id:
            return []

        params: Dict[str, Any] = {
            'format': 'json',
            'clean': 'true' if clean else 'false',
            'offset': max(0, int(offset)),
        }
        if limit is not None and limit > 0:
            params['limit'] = int(limit)

        raw = self._request(
            'GET',
            f'/datasets/{clean_id}/items',
            params=params,
            context_label=f'Dataset {clean_id}',
        )

        if isinstance(raw, list):
            return [item for item in raw if isinstance(item, dict)]
        if isinstance(raw, dict) and isinstance(raw.get('items'), list):
            return [item for item in raw['items'] if isinstance(item, dict)]
        return []

    def wait_for_run_completion(
        self,
        run_id: str,
        initial_run: Optional[Dict[str, Any]] = None,
        max_wait_seconds: Optional[float] = None,
        poll_interval_seconds: float = 1.5,
    ) -> Dict[str, Any]:
        """
        Realiza polling controlado e limitado até que a execução atinja um status terminal.
        Evita loops infinitos aplicando timeout explícito.
        """
        cfg = get_apify_config()
        budget = float(max_wait_seconds if max_wait_seconds is not None else cfg['max_run_wait_seconds'])
        start_ts = time.monotonic()

        run_obj = initial_run if initial_run and initial_run.get('status') else self.get_run_status(run_id)
        while True:
            current_status = str(run_obj.get('status') or '').upper()
            if current_status == 'SUCCEEDED':
                return run_obj

            if current_status in FAILED_RUN_STATUSES:
                if current_status in ('TIMED-OUT', 'TIMED_OUT'):
                    raise ApifyApiError(
                        'A coleta no Apify excedeu o tempo máximo configurado no Actor.',
                        status_code=504,
                        code='execution_timeout',
                        details={'runId': run_id, 'status': current_status},
                    )
                raise ApifyApiError(
                    f'A execução da coleta no Apify foi encerrada com status {current_status}.',
                    status_code=502,
                    code='actor_run_failed',
                    details={'runId': run_id, 'status': current_status},
                )

            elapsed = time.monotonic() - start_ts
            if elapsed >= budget:
                raise ApifyApiError(
                    'A coleta no Apify ainda está em andamento e excedeu o tempo limite de espera síncrona. Acompanhe pelo runId.',
                    status_code=504,
                    code='execution_timeout',
                    details={'runId': run_id, 'status': current_status or 'RUNNING'},
                )

            time.sleep(min(poll_interval_seconds, max(0.05, budget - elapsed)))
            run_obj = self.get_run_status(run_id)
