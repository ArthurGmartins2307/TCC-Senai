/**
 * Fato ou Farsa - Página Inicial Simplificada e Funcional (Plataforma TikTok via Apify)
 * Suporta dois modos explícitos de investigação sob demanda:
 * - Analisar perfil (@usuario ou URL de perfil + limite configurável de vídeos)
 * - Analisar vídeo (URL direta de vídeo ou link encurtado vm.tiktok.com / vt.tiktok.com)
 */

import React, { useState, useMemo } from 'react';
import {
  Search,
  BarChart3,
  SearchCheck,
  FileText,
  AlertCircle,
  ArrowRight,
  FileCheck2,
  Video,
  User,
  CheckCircle2,
  Loader2,
  Settings2,
} from 'lucide-react';
import { LogoIcon } from '../brand/Logo';
import { detectTikTokInputKind } from '../../services/geminiService';
import { InvestigationMode, InvestigationProgressState } from '../../types';

interface HomeSimpleViewProps {
  onStartAnalysis: (
    usernameOrUrl: string,
    manualTranscript?: string,
    options?: { mode?: InvestigationMode; videoLimit?: number }
  ) => void;
  onSelectDemo: (demoId: string) => void;
  isLoading: boolean;
  loadingProgress?: InvestigationProgressState | null;
  analysisError?: { message: string; errorCode?: string } | null;
  onClearError?: () => void;
  onOpenDirectFactCheck?: () => void;
  onOpenApiModal?: () => void;
}

const TIKTOK_DEMO_PRESETS = [
  {
    id: 'saude_vital',
    handle: '@saude_vital_brasil',
    category: 'Saúde & Bem-estar',
    tag: 'Cura milagrosa em 48h',
    tagColor:
      'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900',
  },
  {
    id: 'tech_investimentos',
    handle: '@tech_investimentos_oficial',
    category: 'Finanças & Cripto',
    tag: 'Robô do Pix / Lucro fixo',
    tagColor:
      'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900',
  },
  {
    id: 'dra_mariana',
    handle: '@dra_mariana_nutricao',
    category: 'Ciência & Nutrição',
    tag: 'Perfil autêntico (USP/CRN)',
    tagColor:
      'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900',
  },
  {
    id: 'noticias_urgente',
    handle: '@noticias_urgente_brasil',
    category: 'Mídia & Jornalismo',
    tag: 'Cortes sensacionalistas',
    tagColor:
      'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-900',
  },
];

const PIPELINE_STEPS = [
  'Validando URL do TikTok',
  'Iniciando coleta via Apify',
  'Coletando informações públicas',
  'Processando dados coletados',
  'Extraindo alegações factuais',
  'Buscando evidências externas',
  'Preparando relatório final',
];

export const HomeSimpleView: React.FC<HomeSimpleViewProps> = ({
  onStartAnalysis,
  onSelectDemo,
  isLoading,
  loadingProgress = null,
  analysisError = null,
  onClearError,
  onOpenDirectFactCheck,
  onOpenApiModal,
}) => {
  const [mode, setMode] = useState<InvestigationMode>('video');
  const [inputValue, setInputValue] = useState('');
  const [videoLimit, setVideoLimit] = useState<number>(10);
  const [showManualTranscript, setShowManualTranscript] = useState(false);
  const [manualTranscript, setManualTranscript] = useState('');
  const [localErrorMsg, setLocalErrorMsg] = useState<string | null>(null);

  const detected = useMemo(() => {
    if (!inputValue.trim()) return null;
    return detectTikTokInputKind(inputValue);
  }, [inputValue]);

  const activeErrorMessage = localErrorMsg || analysisError?.message || null;
  const isConfigMissingError = analysisError?.errorCode === 'missing_api_token';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalErrorMsg(null);
    onClearError?.();

    const trimmed = inputValue.trim();
    if (!trimmed && !manualTranscript.trim()) {
      setLocalErrorMsg(
        mode === 'profile'
          ? 'Digite um @usuário ou cole a URL de um perfil público do TikTok para investigar.'
          : 'Cole aqui a URL de um vídeo do TikTok (ou link encurtado vm.tiktok.com) ou insira uma transcrição.'
      );
      return;
    }

    if (trimmed) {
      const check = detectTikTokInputKind(trimmed);
      if (!check.valid) {
        setLocalErrorMsg(check.errorMessage || 'Entrada do TikTok inválida.');
        return;
      }
      if (check.detectedMode && check.detectedMode !== mode) {
        setMode(check.detectedMode);
        onStartAnalysis(trimmed, manualTranscript.trim() || undefined, {
          mode: check.detectedMode,
          videoLimit: check.detectedMode === 'profile' ? videoLimit : 1,
        });
        return;
      }
    }

    onStartAnalysis(trimmed, manualTranscript.trim() || undefined, {
      mode,
      videoLimit: mode === 'profile' ? videoLimit : 1,
    });
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-8 sm:py-12 max-w-3xl mx-auto w-full">
      {/* Cabeçalho Principal */}
      <div className="text-center space-y-4 mb-8 sm:mb-10 w-full flex flex-col items-center">
        <div className="relative inline-flex items-center justify-center p-2 rounded-2xl transition-transform hover:scale-105 duration-300">
          <LogoIcon
            size={124}
            className="h-28 sm:h-36 md:h-40 w-auto drop-shadow-xl"
            altText="Fato ou Farsa — Ícone Oficial de Verificação"
          />
        </div>

        <div className="inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-semibold max-w-full text-center">
          <span className="text-[#003876] dark:text-[#38bdf8] font-bold">Fato</span>
          <span className="text-[#F5B800] font-bold">ou</span>
          <span className="text-[#00A86B] dark:text-[#34d399] font-bold">Farsa</span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span className="text-slate-600 dark:text-slate-300 font-medium">Plataforma de Verificação TikTok</span>
        </div>

        <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight">
          Verificação de conteúdo
        </h1>

        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
          Investigue qualquer perfil público ou vídeo individual do TikTok sob demanda com apoio de fontes
          verificáveis e análise contextual.
        </p>
      </div>

      {/* Caixa Principal de Entrada */}
      <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-7 shadow-sm transition-colors">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Seletor Explícito dos Dois Modos (Analisar perfil vs Analisar vídeo) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
            <div
              role="tablist"
              aria-label="Modo de investigação no TikTok"
              className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'profile'}
                onClick={() => {
                  setMode('profile');
                  setLocalErrorMsg(null);
                  onClearError?.();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'profile'
                    ? 'bg-white dark:bg-slate-800 text-[#003876] dark:text-blue-400 shadow-xs border border-slate-200 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>Analisar perfil</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'video'}
                onClick={() => {
                  setMode('video');
                  setLocalErrorMsg(null);
                  onClearError?.();
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'video'
                    ? 'bg-white dark:bg-slate-800 text-[#003876] dark:text-blue-400 shadow-xs border border-slate-200 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                <span>Analisar vídeo</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowManualTranscript(!showManualTranscript)}
              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer self-start sm:self-center"
            >
              {showManualTranscript ? 'Ocultar legenda/transcrição' : '+ Inserir legenda ou transcrição'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="tiktok-investigation-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              {mode === 'profile' ? (
                <>
                  <User className="h-4 w-4 text-[#003876] dark:text-blue-400" />
                  <span>Perfil público do TikTok (@usuário ou URL)</span>
                </>
              ) : (
                <>
                  <Video className="h-4 w-4 text-[#003876] dark:text-blue-400" />
                  <span>Link do vídeo do TikTok</span>
                </>
              )}
            </label>

            {mode === 'profile' && (
              <div className="flex items-center gap-1.5 text-xs">
                <label htmlFor="profile-video-limit" className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Vídeos recentes:
                </label>
                <select
                  id="profile-video-limit"
                  value={videoLimit}
                  onChange={(e) => setVideoLimit(Number(e.target.value))}
                  disabled={isLoading}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums focus:outline-none focus:ring-1 focus:ring-[#003876]"
                >
                  <option value={5}>5 vídeos</option>
                  <option value={10}>10 vídeos</option>
                  <option value={20}>20 vídeos</option>
                  <option value={30}>30 vídeos (máx.)</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="tiktok-investigation-input"
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (localErrorMsg) setLocalErrorMsg(null);
                  if (analysisError) onClearError?.();
                }}
                placeholder={
                  mode === 'profile'
                    ? 'Digite @usuário ou cole https://www.tiktok.com/@usuário'
                    : 'Cole aqui o link do vídeo que deseja investigar'
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#003876] dark:focus:ring-blue-500 focus:border-transparent transition-all"
                autoFocus
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#003876] hover:bg-[#002D62] dark:bg-blue-600 dark:hover:bg-blue-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Investigando...</span>
                </>
              ) : (
                <>
                  <span>{mode === 'profile' ? 'Analisar perfil' : 'Analisar vídeo'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>

          {/* Reconhecimento Automático de Entrada */}
          {detected && detected.valid && !isLoading && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Identificado: <strong>{detected.label}</strong>
                </span>
              </span>
              {detected.detectedMode && detected.detectedMode !== mode && (
                <button
                  type="button"
                  onClick={() => setMode(detected.detectedMode!)}
                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                >
                  Alternar para &quot;{detected.detectedMode === 'profile' ? 'Analisar perfil' : 'Analisar vídeo'}&quot;
                </button>
              )}
            </div>
          )}

          {/* Barra Real de Progresso Assíncrono */}
          {isLoading && (
            <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-900 dark:text-blue-200">
                <span className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>{loadingProgress?.stageLabel || 'Iniciando coleta via Apify'}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  Etapa {loadingProgress?.stepIndex || 1}/{loadingProgress?.totalSteps || 7}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {PIPELINE_STEPS.map((label, idx) => {
                  const activeIdx = (loadingProgress?.stepIndex || 1) - 1;
                  return (
                    <div
                      key={label}
                      title={label}
                      className={`h-1.5 rounded-sm transition-colors ${
                        idx <= activeIdx
                          ? 'bg-[#003876] dark:bg-blue-500'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {showManualTranscript && (
            <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Legenda, transcrição de áudio ou alegação específica:</span>
                <span className="text-[10px] text-slate-400">Opcional para complementar a coleta</span>
              </div>
              <textarea
                value={manualTranscript}
                onChange={(e) => setManualTranscript(e.target.value)}
                placeholder="Cole aqui a legenda completa do vídeo, transcrição do áudio ou a afirmação específica que deseja verificar..."
                rows={3}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#003876]"
              />
            </div>
          )}

          {activeErrorMessage && (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span className="leading-relaxed">{activeErrorMessage}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                {isConfigMissingError && onOpenApiModal && (
                  <button
                    type="button"
                    onClick={onOpenApiModal}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
                  >
                    <Settings2 className="h-3 w-3" />
                    <span>Configurar Apify</span>
                  </button>
                )}
                {!showManualTranscript && (
                  <button
                    type="button"
                    onClick={() => setShowManualTranscript(true)}
                    className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Inserir legenda/transcrição manualmente
                  </button>
                )}
              </div>
            </div>
          )}

          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 pt-1 leading-relaxed">
            <strong>Nota informativa:</strong> A análise depende dos dados públicos disponíveis e das evidências
            encontradas. Métricas de alcance não comprovam veracidade nem falsidade.
          </p>
        </form>

        {/* Casos de Demonstração Didática */}
        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800/80">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Cenários de demonstração didática (exemplos simulados):
            </span>
            <span className="text-[10px] font-mono text-slate-400">Demonstração</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {TIKTOK_DEMO_PRESETS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => onSelectDemo(demo.id)}
                className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-left transition-colors group cursor-pointer"
              >
                <div className="truncate mr-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block truncate group-hover:text-[#003876] dark:group-hover:text-blue-400">
                    {demo.handle}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                    {demo.category}
                  </span>
                </div>
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md border shrink-0 ${demo.tagColor}`}>
                  {demo.tag}
                </span>
              </button>
            ))}
          </div>

          {onOpenDirectFactCheck && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-center">
              <button
                type="button"
                onClick={onOpenDirectFactCheck}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                <span>Deseja checar diretamente um fato isolado?</span>
                <span className="underline">Checagem Factual Direta &rarr;</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Três Pilares Metodológicos Funcionais */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-8 w-full">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/40 p-4 text-left">
          <div className="flex items-center gap-2 mb-1.5 text-[#003876] dark:text-blue-400">
            <BarChart3 className="h-4 w-4" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Métricas</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
            Coleta dinâmica via Apify de reproduções, curtidas, comentários, compartilhamentos e salvamentos.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/40 p-4 text-left">
          <div className="flex items-center gap-2 mb-1.5 text-[#F5B800] dark:text-amber-400">
            <SearchCheck className="h-4 w-4" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Investigação</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
            Detecção determinística de anomalias estatísticas e checagem de alegações com IA baseada em evidências.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/40 p-4 text-left">
          <div className="flex items-center gap-2 mb-1.5 text-[#00A86B] dark:text-emerald-400">
            <FileText className="h-4 w-4" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">Relatório</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
            Classificações fundamentadas, fontes citadas com URLs e diretrizes oficiais de denúncia no TikTok.
          </p>
        </div>
      </div>
    </div>
  );
};
