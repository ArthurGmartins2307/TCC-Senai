/**
 * Fato ou Farsa - Modal de Entrada para Nova Análise no TikTok (Apify Dinâmico)
 * Suporta explicitamente:
 * - Analisar perfil (@usuario ou URL de perfil + limite de vídeos recentes)
 * - Analisar vídeo (URL de vídeo ou link encurtado vm.tiktok.com / vt.tiktok.com)
 */

import React, { useState, useMemo } from 'react';
import { X, Search, Video, User, AlertCircle, ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react';
import { detectTikTokInputKind } from '../../services/geminiService';
import { InvestigationMode } from '../../types';

interface NewAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitAnalysis: (
    usernameOrUrl: string,
    manualTranscript?: string,
    options?: { mode?: InvestigationMode; videoLimit?: number }
  ) => void;
  onSelectDemoScenario: (demoId: string) => void;
}

export const NewAnalysisModal: React.FC<NewAnalysisModalProps> = ({
  isOpen,
  onClose,
  onSubmitAnalysis,
  onSelectDemoScenario,
}) => {
  const [mode, setMode] = useState<InvestigationMode>('profile');
  const [inputValue, setInputValue] = useState('');
  const [videoLimit, setVideoLimit] = useState<number>(10);
  const [manualTranscript, setManualTranscript] = useState('');
  const [showTranscriptInput, setShowTranscriptInput] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const detected = useMemo(() => {
    if (!inputValue.trim()) return null;
    return detectTikTokInputKind(inputValue);
  }, [inputValue]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmed = inputValue.trim();
    if (!trimmed && !manualTranscript.trim()) {
      setErrorMessage('Por favor, informe um @usuário, URL de perfil, link de vídeo do TikTok ou uma transcrição.');
      return;
    }

    let resolvedMode = mode;
    if (trimmed) {
      const check = detectTikTokInputKind(trimmed);
      if (!check.valid) {
        setErrorMessage(check.errorMessage || 'Entrada do TikTok inválida.');
        return;
      }
      if (check.detectedMode) {
        resolvedMode = check.detectedMode;
      }
    }

    onSubmitAnalysis(trimmed, manualTranscript.trim() || undefined, {
      mode: resolvedMode,
      videoLimit: resolvedMode === 'profile' ? videoLimit : 1,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-lg flex flex-col rounded-2xl border border-neutral-800 bg-[#141416] shadow-2xl shadow-black/60 overflow-hidden text-neutral-100">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-neutral-800 px-6 py-4 bg-[#0f0f11]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-blue-500/30 bg-blue-950/50 text-blue-400">
              {mode === 'profile' ? <User className="h-5 w-5" /> : <Video className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-100 font-sans">
                Analisar Conteúdo do TikTok
              </h2>
              <p className="text-xs text-neutral-400">
                Coleta pública dinâmica para qualquer perfil ou vídeo do TikTok.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Formulário Principal */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0f0f11] border border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setMode('profile');
                  setErrorMessage(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'profile'
                    ? 'bg-neutral-800 text-blue-400 border border-neutral-700'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>Analisar perfil</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('video');
                  setErrorMessage(null);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'video'
                    ? 'bg-neutral-800 text-blue-400 border border-neutral-700'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                <span>Analisar vídeo</span>
              </button>
            </div>

            {mode === 'profile' && (
              <select
                aria-label="Limite de vídeos recentes"
                value={videoLimit}
                onChange={(e) => setVideoLimit(Number(e.target.value))}
                className="rounded-lg border border-neutral-700 bg-[#0f0f11] px-2.5 py-1.5 text-xs text-neutral-200 tabular-nums focus:outline-none"
              >
                <option value={5}>5 vídeos</option>
                <option value={10}>10 vídeos</option>
                <option value={20}>20 vídeos</option>
                <option value={30}>30 vídeos</option>
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-neutral-300">
                {mode === 'profile' ? '@usuário ou URL do Perfil' : 'URL do Vídeo ou Link Encurtado'}
              </label>
              <button
                type="button"
                onClick={() => setShowTranscriptInput(!showTranscriptInput)}
                className="text-[11px] font-medium text-blue-400 hover:underline cursor-pointer"
              >
                {showTranscriptInput ? 'Ocultar transcrição' : '+ Inserir transcrição / áudio'}
              </button>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={
                  mode === 'profile'
                    ? 'Ex: @usuario ou https://www.tiktok.com/@usuario'
                    : 'Ex: https://www.tiktok.com/@usuario/video/... ou vm.tiktok.com/...'
                }
                className="w-full rounded-xl border border-neutral-700 bg-[#0f0f11] pl-10 pr-4 py-2.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
            </div>

            {detected && detected.valid && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 pt-1">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Detectado: {detected.label}</span>
              </div>
            )}
          </div>

          {showTranscriptInput && (
            <div className="p-3 rounded-xl bg-[#0f0f11] border border-neutral-800 space-y-1.5">
              <span className="text-[11px] font-medium text-neutral-300 block">
                Transcrição do áudio, narração ou texto sobreposto:
              </span>
              <textarea
                value={manualTranscript}
                onChange={(e) => setManualTranscript(e.target.value)}
                placeholder="Cole aqui a transcrição ou o que é dito no vídeo para verificação factual direta com IA..."
                rows={3}
                className="w-full rounded-lg border border-neutral-800 bg-[#141416] p-2.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center gap-1.5 text-xs text-rose-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="rounded-lg border border-neutral-800 bg-[#0f0f11] p-3 text-[11px] text-neutral-400 leading-relaxed">
            <strong>Critério Metodológico:</strong> Dados públicos são coletados sob demanda e submetidos à
            checagem factual independente com inteligência artificial e fontes verificáveis.
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-neutral-400 hover:text-neutral-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-5 py-2 text-xs font-semibold text-white shadow-md transition-colors cursor-pointer"
            >
              <span>Iniciar Análise</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>

        {/* Casos Rápidos de Demonstração */}
        <div className="border-t border-neutral-800 bg-[#0f0f11] p-5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            <span>Ou carregue um caso de demonstração didática:</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                onSelectDemoScenario('saude_vital');
                onClose();
              }}
              className="p-2.5 text-left rounded-lg border border-neutral-800 bg-[#141416] hover:bg-neutral-800 hover:border-neutral-700 transition-colors cursor-pointer"
            >
              <span className="font-semibold text-neutral-200 block truncate">Saúde Vital</span>
              <span className="text-[10px] text-neutral-400 block truncate">Cura em 48h sem remédios</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectDemoScenario('tech_investimentos');
                onClose();
              }}
              className="p-2.5 text-left rounded-lg border border-neutral-800 bg-[#141416] hover:bg-neutral-800 hover:border-neutral-700 transition-colors cursor-pointer"
            >
              <span className="font-semibold text-neutral-200 block truncate">Tech Investimentos</span>
              <span className="text-[10px] text-neutral-400 block truncate">Robô de Pix diário</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectDemoScenario('dra_mariana');
                onClose();
              }}
              className="p-2.5 text-left rounded-lg border border-neutral-800 bg-[#141416] hover:bg-neutral-800 hover:border-neutral-700 transition-colors cursor-pointer"
            >
              <span className="font-semibold text-neutral-200 block truncate">Dra. Mariana</span>
              <span className="text-[10px] text-neutral-400 block truncate">Nutrição científica / USP</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectDemoScenario('noticias_urgente');
                onClose();
              }}
              className="p-2.5 text-left rounded-lg border border-neutral-800 bg-[#141416] hover:bg-neutral-800 hover:border-neutral-700 transition-colors cursor-pointer"
            >
              <span className="font-semibold text-neutral-200 block truncate">Plantão Brasil</span>
              <span className="text-[10px] text-neutral-400 block truncate">Cortes sensacionalistas</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
