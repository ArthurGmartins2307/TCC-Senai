"""
Fato ou Farsa — Normalizador de Datasets do Apify para Estrutura Interna do TikTok
Converte saídas heterogêneas de Actors do Apify em perfis e vídeos normalizados,
preservando estritamente a diferença entre 0 (zero real) e None (dado ausente)
e jamais inventando métricas, transcrições ou perfis alternativos.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def normalize_metric_value(val: Any) -> Optional[int]:
    """
    Preserva 0 como 0 inteiro e None/ausente/inválido como None.
    """
    if val is None or val == '' or isinstance(val, bool):
        return None
    try:
        num = int(round(float(val)))
        return max(0, num)
    except (TypeError, ValueError):
        return None


def _pick_first_non_empty(source: Dict[str, Any], keys: List[str]) -> Any:
    for key in keys:
        if key in source and source[key] not in (None, ''):
            return source[key]
    return None


def _pick_first_metric(source: Dict[str, Any], keys: List[str]) -> Optional[int]:
    for key in keys:
        if key in source and source[key] is not None and source[key] != '':
            parsed = normalize_metric_value(source[key])
            if parsed is not None:
                return parsed
    return None


def _parse_timestamp_and_date(item: Dict[str, Any]) -> Dict[str, str]:
    iso_val = _pick_first_non_empty(item, ['createTimeISO', 'publishedAt', 'createdAt', 'timestamp'])
    if isinstance(iso_val, str) and iso_val.strip():
        clean_iso = iso_val.strip()
        try:
            dt = datetime.fromisoformat(clean_iso.replace('Z', '+00:00'))
            return {
                'timestamp': dt.isoformat(),
                'formattedDate': dt.strftime('%d/%m/%Y'),
            }
        except ValueError:
            return {
                'timestamp': clean_iso,
                'formattedDate': clean_iso[:10],
            }

    unix_val = _pick_first_non_empty(item, ['createTime', 'createdAtTimestamp'])
    if unix_val is not None:
        try:
            ts = float(unix_val)
            if ts > 1e12:
                ts = ts / 1000.0
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
            return {
                'timestamp': dt.isoformat(),
                'formattedDate': dt.strftime('%d/%m/%Y'),
            }
        except (TypeError, ValueError, OSError):
            pass

    return {
        'timestamp': '',
        'formattedDate': 'Data indisponível',
    }


def _extract_hashtags(item: Dict[str, Any]) -> List[str]:
    raw_tags = item.get('hashtags') or item.get('challenges') or []
    result: List[str] = []
    if isinstance(raw_tags, list):
        for tag in raw_tags:
            if isinstance(tag, str) and tag.strip():
                t = tag.strip().lstrip('#')
                if t:
                    result.append(t)
            elif isinstance(tag, dict):
                name = tag.get('name') or tag.get('title')
                if isinstance(name, str) and name.strip():
                    result.append(name.strip().lstrip('#'))
    return result


def _extract_transcript(item: Dict[str, Any]) -> Optional[str]:
    direct = _pick_first_non_empty(item, ['transcript', 'speechToText', 'subtitlesText', 'audioTranscript'])
    if isinstance(direct, str) and direct.strip():
        return direct.strip()

    subtitles = item.get('subtitles') or item.get('subtitleLinks')
    if isinstance(subtitles, list):
        texts: List[str] = []
        for sub in subtitles:
            if isinstance(sub, str) and sub.strip() and not sub.startswith('http'):
                texts.append(sub.strip())
            elif isinstance(sub, dict):
                txt = sub.get('text') or sub.get('content')
                if isinstance(txt, str) and txt.strip():
                    texts.append(txt.strip())
        if texts:
            return ' '.join(texts)

    return None


def _extract_author_meta(items: List[Dict[str, Any]]) -> Dict[str, Any]:
    for item in items:
        author = item.get('authorMeta') or item.get('author') or item.get('userInfo') or item.get('profile')
        if isinstance(author, dict) and author:
            return author
        if _pick_first_non_empty(item, ['uniqueId', 'username', 'authorName', 'fans', 'followersCount']) is not None:
            return item
    return {}


def normalize_single_video_item(
    item: Dict[str, Any],
    fallback_username: str = '',
    index: int = 0,
) -> Dict[str, Any]:
    author = item.get('authorMeta') or item.get('author') or {}
    if not isinstance(author, dict):
        author = {}

    author_username = str(
        _pick_first_non_empty(author, ['name', 'uniqueId', 'username'])
        or _pick_first_non_empty(item, ['authorUsername', 'username'])
        or fallback_username
        or 'criador_tiktok'
    ).lstrip('@').strip()

    video_id = str(
        _pick_first_non_empty(item, ['id', 'videoId', 'awemeId'])
        or f'apify_video_{index + 1}'
    ).strip()

    url = str(
        _pick_first_non_empty(item, ['webVideoUrl', 'videoUrl', 'url', 'permalink', 'shareUrl'])
        or (f"https://www.tiktok.com/@{author_username}/video/{video_id}" if author_username and video_id else '')
    ).strip()

    video_meta = item.get('videoMeta') if isinstance(item.get('videoMeta'), dict) else {}
    music_meta = item.get('musicMeta') if isinstance(item.get('musicMeta'), dict) else {}

    sound_title = str(
        _pick_first_non_empty(music_meta, ['musicName', 'title', 'soundTitle'])
        or _pick_first_non_empty(item, ['musicTitle', 'soundTitle'])
        or ''
    ).strip()

    thumbnail_url = str(
        _pick_first_non_empty(video_meta, ['coverUrl', 'originalCoverUrl', 'dynamicCover'])
        or _pick_first_non_empty(item, ['thumbnailUrl', 'coverUrl', 'cover'])
        or ''
    ).strip()

    duration_seconds = normalize_metric_value(
        _pick_first_non_empty(video_meta, ['duration', 'durationSeconds'])
        or _pick_first_non_empty(item, ['duration', 'durationSeconds'])
    )

    stats = item.get('stats') if isinstance(item.get('stats'), dict) else {}
    views_count = _pick_first_metric(item, ['playCount', 'viewsCount', 'views', 'plays'])
    if views_count is None:
        views_count = _pick_first_metric(stats, ['playCount', 'viewsCount', 'views'])

    likes_count = _pick_first_metric(item, ['diggCount', 'likesCount', 'likes', 'heartCount'])
    if likes_count is None:
        likes_count = _pick_first_metric(stats, ['diggCount', 'likesCount', 'likes'])

    comments_count = _pick_first_metric(item, ['commentCount', 'commentsCount', 'comments'])
    if comments_count is None:
        comments_count = _pick_first_metric(stats, ['commentCount', 'commentsCount', 'comments'])

    shares_count = _pick_first_metric(item, ['shareCount', 'sharesCount', 'shares'])
    if shares_count is None:
        shares_count = _pick_first_metric(stats, ['shareCount', 'sharesCount', 'shares'])

    saves_count = _pick_first_metric(item, ['collectCount', 'savesCount', 'saves', 'bookmarksCount'])
    if saves_count is None:
        saves_count = _pick_first_metric(stats, ['collectCount', 'savesCount', 'saves'])

    caption = str(
        _pick_first_non_empty(item, ['text', 'desc', 'caption', 'title', 'description'])
        or ''
    ).strip()

    dt_info = _parse_timestamp_and_date(item)
    is_slideshow = bool(item.get('isSlideshow') or item.get('imagePost'))

    return {
        'id': video_id,
        'videoId': video_id,
        'type': 'photo_carousel' if is_slideshow else 'video',
        'caption': caption,
        'transcript': _extract_transcript(item),
        'soundTitle': sound_title,
        'musicAuthor': str(_pick_first_non_empty(music_meta, ['musicAuthor', 'authorName']) or '').strip() or None,
        'hashtags': _extract_hashtags(item),
        'timestamp': dt_info['timestamp'],
        'formattedDate': dt_info['formattedDate'],
        'viewsCount': views_count,
        'likesCount': likes_count,
        'commentsCount': comments_count,
        'sharesCount': shares_count,
        'savesCount': saves_count,
        'durationSeconds': duration_seconds,
        'url': url,
        'thumbnailUrl': thumbnail_url,
        'isOutlier': False,
        'anomalyScore': 0.0,
        'suspicionFlags': [],
    }


def normalize_apify_dataset_items(
    items: List[Dict[str, Any]],
    mode: str,
    requested_username: Optional[str] = None,
    requested_video_url: Optional[str] = None,
    video_limit: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Normaliza uma lista de itens de dataset retornados por Actors do Apify.
    """
    cleaned_items = [item for item in items if isinstance(item, dict) and not item.get('error')]

    # Verifica se o Actor retornou um item exclusivo de erro/perfil privado
    error_items = [item for item in items if isinstance(item, dict) and item.get('error')]
    if not cleaned_items and error_items:
        err_msg = str(error_items[0].get('errorDescription') or error_items[0].get('error') or 'Perfil ou vídeo indisponível.')
        return {
            'found': False,
            'errorReason': err_msg,
            'profile': None,
            'posts': [],
            'comments': [],
            'missingFields': [],
        }

    if not cleaned_items:
        return {
            'found': False,
            'errorReason': 'Nenhum dado público retornado pelo Actor do Apify para o alvo informado.',
            'profile': None,
            'posts': [],
            'comments': [],
            'missingFields': [],
        }

    author_meta = _extract_author_meta(cleaned_items)
    extracted_username = str(
        _pick_first_non_empty(author_meta, ['name', 'uniqueId', 'username'])
        or requested_username
        or 'criador_tiktok'
    ).lstrip('@').strip()

    # Em modo perfil, nunca substituir por outro perfil se o dataset claramente pertence a outra conta
    if mode == 'profile' and requested_username and extracted_username:
        if extracted_username.lower() != requested_username.lstrip('@').lower():
            matching = [
                it for it in cleaned_items
                if str(
                    _pick_first_non_empty(
                        (it.get('authorMeta') or it.get('author') or it),
                        ['name', 'uniqueId', 'username'],
                    )
                    or ''
                ).lstrip('@').lower() == requested_username.lstrip('@').lower()
            ]
            if not matching:
                return {
                    'found': False,
                    'errorReason': (
                        f"O dataset retornado (@{extracted_username}) não corresponde ao perfil solicitado "
                        f"(@{requested_username.lstrip('@')})."
                    ),
                    'profile': None,
                    'posts': [],
                    'comments': [],
                    'missingFields': [],
                }
            cleaned_items = matching
            author_meta = _extract_author_meta(cleaned_items)
            extracted_username = requested_username.lstrip('@').strip()

    # Filtra itens que realmente representam vídeos/publicações
    video_items = [
        it for it in cleaned_items
        if _pick_first_non_empty(it, ['webVideoUrl', 'videoUrl', 'videoId', 'playCount', 'diggCount', 'text', 'desc'])
        is not None
        or _pick_first_non_empty(it, ['id']) not in (None, author_meta.get('id'))
    ]

    if video_limit is not None and video_limit > 0:
        video_items = video_items[:video_limit]

    normalized_posts = [
        normalize_single_video_item(item, fallback_username=extracted_username, index=idx)
        for idx, item in enumerate(video_items)
    ]

    followers_count = _pick_first_metric(author_meta, ['fans', 'followersCount', 'followerCount', 'followers'])
    following_count = _pick_first_metric(author_meta, ['following', 'followingCount'])
    likes_received = _pick_first_metric(author_meta, ['heart', 'heartCount', 'likesReceivedCount', 'totalLikes'])
    videos_count = _pick_first_metric(author_meta, ['video', 'videosCount', 'videoCount'])

    profile_url = str(
        _pick_first_non_empty(author_meta, ['profileUrl', 'url'])
        or f"https://www.tiktok.com/@{extracted_username}"
    ).strip()

    normalized_profile = {
        'username': extracted_username,
        'fullName': str(
            _pick_first_non_empty(author_meta, ['nickName', 'nickname', 'fullName', 'displayName'])
            or f"@{extracted_username}"
        ).strip(),
        'avatarUrl': str(
            _pick_first_non_empty(author_meta, ['avatar', 'avatarLarger', 'avatarMedium', 'avatarUrl'])
            or ''
        ).strip(),
        'isVerified': bool(author_meta.get('verified') or author_meta.get('isVerified')),
        'followersCount': followers_count,
        'followingCount': following_count,
        'likesReceivedCount': likes_received,
        'videosCount': videos_count if videos_count is not None else len(normalized_posts),
        'biography': str(_pick_first_non_empty(author_meta, ['signature', 'bio', 'biography']) or '').strip(),
        'category': 'Perfil Público TikTok (Apify)',
        'profileUrl': profile_url,
    }

    missing_fields: List[str] = []
    if followers_count is None:
        missing_fields.append('followersCount')
    if any(p.get('viewsCount') is None for p in normalized_posts):
        missing_fields.append('viewsCount')
    if any(not p.get('transcript') for p in normalized_posts):
        missing_fields.append('transcript')

    return {
        'found': True,
        'errorReason': None,
        'profile': normalized_profile,
        'posts': normalized_posts,
        'comments': [],
        'missingFields': missing_fields,
        'requestedVideoUrl': requested_video_url,
    }
