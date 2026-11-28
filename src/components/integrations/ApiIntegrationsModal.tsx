/**
 * Fato ou Farsa - Modal de Configuração e Status de APIs & Integrações (TikTok via Apify)
 * Documentação passo a passo em pt-BR sobre Apify (provedor exclusivo TikTok), Gemini AI e Checagem Factual.
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Server,
  Key,
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  BookOpen,
  Database,
  Terminal,
  Code,
  Layers,
  FileText,
  Sliders,
} from 'lucide-react';
import { fetchSystemStatus } from '../../services/geminiService';
import { SystemStatus } from '../../types';
import { ApifyStatusPanel } from './ApifyStatusPanel';

interface ApiIntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'status' | 'apify' | 'tutorial' | 'tiktok_rules' | 'django_mvp';
}

export function ApiIntegrationsModal({
  isOpen,
  onClose,
  initialTab = 'status',
}: ApiIntegrationsModalProps) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [activeTab, setActiveTab] = useState<'status' | 'apify' | 'tutorial' | 'tiktok_rules' | 'django_mvp'>(
    initialTab
  );

  useEffect(() => {
    if (isOpen) {
      if (initialTab) {
        setActiveTab(initialTab);
      }
      loadStatus();
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const data = await fetchSystemStatus();
      setStatus(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const copyEnvSnippet = () => {
    const snippet = `GEMINI_API_KEY="sua_chave_gemini"
APIFY_API_TOKEN="seu_token_pessoal_apify"
PORT=3000`;
    navigator.clipboard.writeText(snippet);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto"
    >
      <div className="relative w-full max-w-4xl my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 id="api-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
                Integrações &amp; APIs (Apify, TikTok &amp; IA)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Apify como provedor exclusivo de coleta dinâmica do TikTok, Google Gemini e Base Forense
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 bg-slate-50/50 dark:bg-slate-900/30 overflow-x-auto">
          <button
            onClick={() => setActiveTab('status')}
            className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'status'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Status em Tempo Real
          </button>
          <button
            onClick={() => setActiveTab('apify')}
            className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'apify'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Apify (Coleta Pública)
          </button>
          <button
            onClick={() => setActiveTab('tutorial')}
            className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'tutorial'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Como Configurar Apify
          </button>
          <button
            onClick={() => setActiveTab('tiktok_rules')}
            className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'tiktok_rules'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Arquitetura &amp; Limites
          </button>
          <button
            onClick={() => setActiveTab('django_mvp')}
            className={`py-3 px-3.5 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'django_mvp'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            MVP Django (TCC)
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {activeTab === 'status' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Provedor Exclusivo Apify */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
                      Apify TikTok API
                    </span>
                    <Server className="w-4 h-4 text-[#003876] dark:text-blue-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      {status?.apify?.configured ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span>Provedor Ativo</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                          <span>Aguardando Configuração</span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {status?.apify?.configured
                        ? 'Coleta sob demanda habilitada automaticamente para perfis e vídeos públicos'
                        : 'Configure apenas APIFY_API_TOKEN no arquivo .env do servidor'}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <span className="truncate max-w-[140px]">
                      {status?.apify?.baseUrl || 'https://api.apify.com/v2'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('apify')}
                      className="text-blue-600 dark:text-blue-400 font-sans font-semibold hover:underline cursor-pointer"
                    >
                      Detalhes
                    </button>
                  </div>
                </div>

                {/* Gemini AI Engine */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
                      Google GenAI Engine
                    </span>
                    <Key className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>{status?.gemini?.configured ? 'Gemini Ativo' : 'Modo Contingência'}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Google Search Grounding para extração e checagem factual com fontes
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-mono">
                    {status?.gemini?.model || 'gemini-flash'}
                  </div>
                </div>

                {/* Base Forense Nacional */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
                      Bases de Checagem
                    </span>
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span>{status?.factCheckEngine?.sourcesCount || 8} Fontes Oficiais</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      ANVISA, CFM, CVM, Agência Lupa, Aos Fatos e Comprova
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-mono">
                    Consensos científicos indexados
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider font-mono">
                    Coleta Dinâmica de Qualquer Perfil ou Vídeo Público via Apify
                  </h3>
                  <button
                    onClick={loadStatus}
                    className="p-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    title="Atualizar status"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  O <strong>Fato ou Farsa</strong> utiliza exclusivamente a <strong>API v2 do Apify</strong> para
                  investigar qualquer perfil público (<code className="font-mono text-[11px]">@usuario</code> ou URL)
                  ou vídeo individual informado pelo usuário sob demanda, sem depender de listas pré-cadastradas.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('apify')}
                    className="px-3.5 py-2 bg-[#003876] hover:bg-[#00295a] text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Status da Coleta Apify</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tutorial')}
                    className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Ver Variáveis no .env
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'apify' && <ApifyStatusPanel onOpenTutorial={() => setActiveTab('tutorial')} />}

          {activeTab === 'tutorial' && (
            <div className="space-y-5 text-xs text-slate-700 dark:text-slate-300">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">
                    1
                  </span>
                  Obter APIFY_API_TOKEN no Apify Console
                </h3>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Acesse{' '}
                  <a
                    href="https://console.apify.com/account/integrations"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 font-semibold hover:underline inline-flex items-center gap-0.5"
                  >
                    console.apify.com/account/integrations <ExternalLink className="w-3 h-3" />
                  </a>{' '}
                  e copie seu <strong>Personal API Token</strong>. O scraper do TikTok já está configurado
                  internamente para atender perfis públicos e vídeos individuais.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">
                    2
                  </span>
                  Configurar Variáveis no Arquivo .env do Backend
                </h3>
                <div className="pl-8 space-y-2">
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Nenhum token é armazenado no navegador. Basta definir as credenciais abaixo no ambiente do
                    servidor:
                  </p>
                  <div className="relative">
                    <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto border border-slate-800">
{`GEMINI_API_KEY="sua_chave_gemini"
APIFY_API_TOKEN="seu_token_pessoal_apify"
PORT=3000`}
                    </pre>
                    <button
                      onClick={copyEnvSnippet}
                      aria-label="Copiar snippet .env"
                      className="absolute top-2.5 right-2.5 p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="text-[10px]">{copiedEnv ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">
                    3
                  </span>
                  Detecção Automática de URL e Fluxo na API v2
                </h3>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Quando o usuário envia qualquer <code className="font-mono text-[11px]">@usuario</code>, URL de
                  perfil ou link de vídeo, o backend identifica automaticamente o tipo de link, inicia a coleta no
                  Apify, acompanha a execução e entrega os dados normalizados ao módulo de verificação factual.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'tiktok_rules' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>Separação Metodológica Obrigatória</span>
                </div>
                <p className="text-xs leading-relaxed text-blue-800/90 dark:text-blue-300/90">
                  O Apify coleta exclusivamente metadados, legendas e métricas públicas do TikTok sob demanda.
                  Visualizações, curtidas ou seguidores nunca determinam se uma afirmação é verdadeira ou falsa: a
                  checagem factual é responsabilidade exclusiva do módulo forense (Gemini + Google Search Grounding +
                  bases regulatórias).
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                    1. Nenhuma Dependência de Contas Fixas
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                    O usuário pode investigar qualquer perfil público ou vídeo individual do TikTok a qualquer momento,
                    sem autenticação OAuth prévia do criador investigado.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                    2. Controle de Custos e Limites Seguros
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                    Investigações de perfil respeitam limites configuráveis de vídeos recentes (padrão 10, máximo 30),
                    com cache TTL, deduplicação de execuções simultâneas e timeout máximo de espera.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                    3. Transparência de Dados Ausentes
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                    Métricas ausentes permanecem <code className="font-mono">null</code> (Indisponível) e nunca são
                    falsificadas; contagens reais iguais a <code className="font-mono">0</code> permanecem{' '}
                    <code className="font-mono">0</code>. Transcrições só são exibidas quando disponíveis nos
                    dados coletados ou fornecidas pelo usuário.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'django_mvp' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-emerald-600 text-white mt-0.5 shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    MVP em Python 3 + Django 5 + Apify API v2
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Persistência relacional em SQLite via Django ORM, endpoints DRF assíncronos/síncronos e
                    desacoplamento completo dos serviços de coleta (Apify), estatística e verificação factual.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Serviços Python (verification/services/)
                  </div>
                  <div className="space-y-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        apify_client.py &amp; apify_normalizer.py
                      </span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Cliente API v2 Bearer, polling, cache TTL e normalização fiel de datasets.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        apify_tiktok_profiles.py &amp; apify_tiktok_videos.py
                      </span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Validação de @usuário, URL de perfil, vídeo individual e resolução anti-SSRF.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        tiktok_investigation.py
                      </span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                        Orquestração de execuções assíncronas e deduplicação de alvos.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Code className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    Endpoints Django REST Framework
                  </div>
                  <div className="space-y-1.5 text-[11px] font-mono">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-blue-600 dark:text-blue-400 font-bold">GET /api/integrations/apify/status/</span>
                      <span className="text-[10px] text-slate-400 font-sans">Prontidão</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST /api/tiktok/investigations/</span>
                      <span className="text-[10px] text-slate-400 font-sans">Iniciar coleta</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-blue-600 dark:text-blue-400 font-bold">GET /api/tiktok/investigations/&lt;id&gt;/</span>
                      <span className="text-[10px] text-slate-400 font-sans">Polling</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST /api/analyze</span>
                      <span className="text-[10px] text-slate-400 font-sans">Auditoria &amp; ORM</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  Documentação técnica completa salva em{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                    DJANGO_MVP_DOCUMENTATION.md
                  </strong>
                  .
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <span className="text-[11px] text-slate-500 font-mono">Fato ou Farsa • Apify Exclusive Provider</span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-xl transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
