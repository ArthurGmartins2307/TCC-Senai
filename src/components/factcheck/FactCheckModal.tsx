/**
 * Fato ou Farsa - Modal de Checagem Factual Baseada em Evidências (TikTok)
 * Apresenta o resultado da checagem de alegações, fontes verificadas e alertas regulatórios
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  HelpCircle,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  FileCheck,
  Scale,
  Building2,
  Sparkles,
  Video,
} from 'lucide-react';
import { TikTokVideo, FactCheckResult, ClaimVerificationItem } from '../../types';
import { requestFactCheck } from '../../services/geminiService';

interface FactCheckModalProps {
  post?: TikTokVideo | null;
  postText?: string;
  customText?: string;
  postAuthor?: string;
  postUrl?: string;
  topic?: string;
  profileName?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function FactCheckModal({
  post,
  postText,
  customText,
  postAuthor,
  postUrl,
  topic = 'Geral',
  profileName,
  isOpen,
  onClose,
}: FactCheckModalProps) {
  const [result, setResult] = useState<FactCheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const textToVerify =
    postText ||
    post?.transcript ||
    post?.caption ||
    customText ||
    '';

  const author = postAuthor || profileName || (post ? 'Criador do TikTok' : undefined);

  useEffect(() => {
    if (isOpen && textToVerify) {
      runVerification();
    }
  }, [isOpen, textToVerify]);

  const runVerification = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await requestFactCheck(textToVerify, topic, author);
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Falha ao executar checagem forense.');
    } finally {
      setLoading(false);
    }
  };

  const getVerdictBadge = (verdict: ClaimVerificationItem['verdict']) => {
    switch (verdict) {
      case 'Falso':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-200 dark:border-red-900">
            <ShieldAlert className="w-3.5 h-3.5" />
            FALSO
          </span>
        );
      case 'Enganoso':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-900">
            <AlertTriangle className="w-3.5 h-3.5" />
            ENGANOSO
          </span>
        );
      case 'Sem Evidências Científicas':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300 border border-yellow-200 dark:border-yellow-900">
            <HelpCircle className="w-3.5 h-3.5" />
            SEM EVIDÊNCIAS
          </span>
        );
      case 'Verdadeiro / Respaldado':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
            <ShieldCheck className="w-3.5 h-3.5" />
            VERDADEIRO
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 dark:bg-neutral-800 dark:text-neutral-300 border border-slate-200 dark:border-neutral-700">
            {verdict}
          </span>
        );
    }
  };

  const copyDossier = () => {
    if (!result) return;
    const text = `
LAUDO DE CHECAGEM FACTUAL - FATO OU FARSA (TIKTOK)
==================================================
Texto / Alegação Auditada: "${result.textAnalyzed}"
Nível Geral de Risco: ${result.overallRiskLevel.toUpperCase()}
Data: ${result.investigatedAt}

ALEGAÇÕES INDIVIDUAIS:
----------------------
${result.claims
  .map(
    (c, i) => `
[${i + 1}] Alegação: "${c.claimText}"
Veredito: ${c.verdict} (Confiança: ${c.confidenceScore}%)
Síntese: ${c.evidenceSummary}
${c.officialAlert ? `Alerta Oficial: ${c.officialAlert}` : ''}
Fontes: ${c.sources.map((s) => `${s.name} - ${s.title} (${s.url})`).join('; ')}
`
  )
  .join('\n')}
==================================================
Fonte: Fato ou Farsa - Auditoria Forense com Base em Evidências
    `.trim();

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fact-check-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl my-8 bg-white dark:bg-[#141416] border border-slate-200 dark:border-neutral-800 rounded-2xl shadow-2xl dark:shadow-black/60 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between bg-slate-50 dark:bg-[#0f0f11]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="fact-check-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                Checagem Factual com Base em Evidências
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Auditoria de alegações em vídeos do TikTok com busca fundamentada e fontes oficiais
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 text-slate-400 dark:text-neutral-400 hover:text-slate-600 dark:hover:text-neutral-200 rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Texto / Legenda sob análise */}
          <div className="bg-slate-50 dark:bg-[#0f0f11] p-4 rounded-xl border border-slate-200 dark:border-neutral-800 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-wider font-mono">
              <span className="flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 text-blue-500" />
                Conteúdo Auditado (TikTok)
              </span>
              {author && <span>Autor: @{author}</span>}
            </div>
            <p className="text-xs text-slate-800 dark:text-neutral-200 leading-relaxed italic">
              "{textToVerify}"
            </p>
            {postUrl && (
              <a
                href={postUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline pt-1"
              >
                <span>Ver link do vídeo no TikTok</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Loading State */}
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-semibold text-slate-700 dark:text-neutral-300">
                Consultando bases de checagem e órgãos reguladores...
              </p>
              <p className="text-[11px] text-slate-400 dark:text-neutral-400 max-w-sm text-center">
                Verificando repositórios da ANVISA, CFM, CVM, Agência Lupa e Projeto Comprova
              </p>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div role="alert" className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-800 dark:text-red-300 space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>A verificação factual por IA não pôde ser concluída</span>
              </div>
              <p className="leading-relaxed">{error}</p>
              <button
                onClick={runVerification}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300 hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Tentar novamente
              </button>
            </div>
          )}

          {/* Result Content */}
          {result && !loading && (
            <div className="space-y-6">
              {/* Badge de Risco Geral */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 dark:bg-[#0f0f11] border border-slate-200 dark:border-neutral-800 rounded-xl">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-neutral-400">Classificação Geral de Risco:</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                      result.overallRiskLevel === 'critico'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : result.overallRiskLevel === 'alto'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {result.overallRiskLevel}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-neutral-400 font-mono flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-blue-500" />
                  <span>Verificação por Evidências</span>
                </div>
              </div>

              {/* Alegações Decompostas */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400 font-mono">
                  Alegações Extraídas e Vereditos ({result.claims.length})
                </h3>

                {result.claims.map((claim, idx) => (
                  <div
                    key={claim.id || idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#0f0f11] space-y-3 shadow-sm"
                  >
                    {/* Header da alegação */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-neutral-800 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-400 dark:text-neutral-500">#{idx + 1}</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          "{claim.claimText}"
                        </span>
                      </div>
                      <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                        {getVerdictBadge(claim.verdict)}
                        <span className="text-[11px] font-mono text-slate-400 dark:text-neutral-400">
                          {claim.confidenceScore}% Confiança
                        </span>
                      </div>
                    </div>

                    {/* Síntese forense */}
                    <div className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed bg-slate-50 dark:bg-[#141416] p-3.5 rounded-lg border border-slate-200 dark:border-neutral-800">
                      <p className="font-semibold text-slate-800 dark:text-neutral-200 mb-1 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        Síntese de Evidências:
                      </p>
                      <p>{claim.evidenceSummary}</p>
                    </div>

                    {/* Alerta de órgão regulador se houver */}
                    {claim.officialAlert && (
                      <div className="text-xs bg-red-50 dark:bg-red-950/40 p-3.5 rounded-lg border border-red-200 dark:border-red-900 text-red-900 dark:text-red-300 flex items-start gap-2.5">
                        <Building2 className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                        <div>
                          <p className="font-bold text-[11px] uppercase tracking-wide">Posicionamento Regulatório Oficial</p>
                          <p className="mt-0.5 leading-relaxed">{claim.officialAlert}</p>
                        </div>
                      </div>
                    )}

                    {/* Fontes consultadas */}
                    {claim.sources.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
                        <p className="text-[11px] font-bold text-slate-500 dark:text-neutral-400 uppercase tracking-wider">
                          Fontes Verificadas &amp; Desmentidos
                        </p>
                        <div className="grid grid-cols-1 gap-2">
                          {claim.sources.map((source, sIdx) => (
                            <a
                              key={sIdx}
                              href={source.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2.5 rounded-lg border border-slate-200 dark:border-neutral-800 hover:border-blue-400 dark:hover:border-blue-600 bg-white dark:bg-[#141416] transition-colors flex items-center justify-between group"
                            >
                              <div className="flex-1 pr-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-1.5 py-0.5 rounded">
                                    {source.name}
                                  </span>
                                  {source.isOfficialAgency && (
                                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-1.5 py-0.5 rounded">
                                      Órgão Oficial
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-semibold text-slate-900 dark:text-white mt-1 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                  {source.title}
                                </p>
                                {source.quote && (
                                  <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 italic">
                                    "{source.quote}"
                                  </p>
                                )}
                              </div>
                              <ExternalLink className="w-4 h-4 text-slate-400 dark:text-neutral-500 group-hover:text-blue-600 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-neutral-800 flex items-center justify-between bg-slate-50 dark:bg-[#0f0f11]">
          <button
            onClick={copyDossier}
            disabled={!result || loading}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-neutral-300 hover:bg-slate-200 dark:hover:bg-neutral-800 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado para Área de Transferência' : 'Copiar Laudo'}</span>
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-xl transition-colors cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
