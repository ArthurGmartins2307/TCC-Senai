"""
Fato ou Farsa — Roteador de URLs do Módulo de Verificação (Django)
"""

from django.urls import path
from .views import (
    api_status_view,
    apify_status_view,
    tiktok_profile_view,
    tiktok_investigations_start_view,
    tiktok_investigation_detail_view,
    calculate_stats_view,
    verify_claims_view,
    full_analysis_view,
    investigation_history_view,
)

urlpatterns = [
    # Status e diagnósticos
    path('status', api_status_view, name='api_status'),
    path('status/', api_status_view, name='api_status_slash'),

    # Integração Apify (Provedor Exclusivo de Coleta Pública Dinâmica do TikTok)
    path('integrations/apify/status', apify_status_view, name='apify_status'),
    path('integrations/apify/status/', apify_status_view, name='apify_status_slash'),

    # Investigação dinâmica assíncrona/síncrona de perfis e vídeos do TikTok via Apify
    path('tiktok/investigations', tiktok_investigations_start_view, name='tiktok_investigations_start'),
    path('tiktok/investigations/', tiktok_investigations_start_view, name='tiktok_investigations_start_slash'),
    path('tiktok/investigations/<str:run_id>', tiktok_investigation_detail_view, name='tiktok_investigation_detail'),
    path('tiktok/investigations/<str:run_id>/', tiktok_investigation_detail_view, name='tiktok_investigation_detail_slash'),

    # Consulta unificada de perfil ou vídeo do TikTok via Apify
    path('tiktok/profile', tiktok_profile_view, name='tiktok_profile'),
    path('tiktok/profile/', tiktok_profile_view, name='tiktok_profile_slash'),

    # Cálculo estatístico determinístico
    path('calculate-stats', calculate_stats_view, name='calculate_stats'),
    path('calculate-stats/', calculate_stats_view, name='calculate_stats_slash'),

    # Checagem factual com IA e base forense
    path('verify-claims', verify_claims_view, name='verify_claims'),
    path('verify-claims/', verify_claims_view, name='verify_claims_slash'),

    # Pipeline forense completo com persistência no Django ORM
    path('analyze', full_analysis_view, name='full_analyze'),
    path('analyze/', full_analysis_view, name='full_analyze_slash'),

    # Histórico de auditorias
    path('history', investigation_history_view, name='investigation_history'),
    path('history/', investigation_history_view, name='investigation_history_slash'),
]
