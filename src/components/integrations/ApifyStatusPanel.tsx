/**
 * Fato ou Farsa - Painel de Diagnóstico e Prontidão do Apify (Coleta Pública TikTok)
 * Exibe somente informações operacionais seguras sem expor tokens ou credenciais.
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Server,
  ShieldCheck,
  UserCheck,
  Video,
} from 'lucide-react';
import { fetchApifyStatus } from '../../services/geminiService';
import { ApifyStatus } from '../../types';

interface ApifyStatusPanelProps {
  onOpenTutorial?: () => void;
}

export const ApifyStatusPanel: React.FC<ApifyStatusPanelProps> = ({ onOpenTutorial }) => {
  const [status, setStatus] = useState<ApifyStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchApifyStatus();
      setStatus(res);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível verificar o status do Apify.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-[#003876]/10 dark:bg-blue-950/60 text-[#003876] dark:text-blue-400 shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Apify API v2 — Provedor Exclusivo do TikTok
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {status?.message ||
                  'Coleta pública sob demanda para qualquer perfil (@usuário / URL) ou vídeo individual do TikTok.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            aria-label="Atualizar status do Apify"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
            title="Atualizar status do Apify"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-300 font-medium">APIFY_API_TOKEN</span>
            {status?.tokenConfigured ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Configurado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" /> Pendente
              </span>
            )}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between">
            <span className="text-slate-600 dark:text-slate-300 font-medium">Identificação de URL</span>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Automática (Perfil e Vídeo)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
              <UserCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Perfis Públicos (@usuário / URL)
            </span>
            <span
              className={`font-semibold ${
                status?.readyForProfiles
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {status?.readyForProfiles ? 'Ativo' : 'Requer Token'}
            </span>
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
              <Video className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Vídeos Individuais (URL / Curto)
            </span>
            <span
              className={`font-semibold ${
                status?.readyForVideos
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {status?.readyForVideos ? 'Ativo' : 'Requer Token'}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="tabular-nums">
              Limite padrão: {status?.defaultProfileLimit || 10} vídeos por perfil (máximo:{' '}
              {status?.maxProfileLimit || 30})
            </span>
          </div>
          <div className="flex items-center gap-3">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
              >
                Ver configuração .env
              </button>
            )}
            <a
              href="https://console.apify.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-semibold hover:underline"
            >
              Apify Console <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
