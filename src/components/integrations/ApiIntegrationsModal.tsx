/**
 * Fato ou Farsa - Modal de Configuração e Status de APIs & Integrações (TikTok via PostZen)
 * Documentação passo a passo em pt-BR sobre PostZen (provedor exclusivo TikTok), Gemini AI e Checagem Factual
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
  Link2,
} from 'lucide-react';
import { fetchSystemStatus } from '../../services/geminiService';
import { SystemStatus, PostZenOAuthCallbackBanner } from '../../types';
import { PostZenInsightsPanel } from './PostZenInsightsPanel';

interface ApiIntegrationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'status' | 'postzen' | 'tutorial' | 'tiktok_rules' | 'django_mvp';
  oauthResult?: PostZenOAuthCallbackBanner | null;
  onDismissOAuthResult?: () => void;
}

export function ApiIntegrationsModal({
  isOpen,
  onClose,
  initialTab = 'status',
  oauthResult = null,
  onDismissOAuthResult,
}: ApiIntegrationsModalProps) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [activeTab, setActiveTab] = useState<'status' | 'postzen' | 'tutorial' | 'tiktok_rules' | 'django_mvp'>(initialTab);

  useEffect(() => {
    if (isOpen) {
      if (initialTab) {
        setActiveTab(initialTab);
      }
      loadStatus();
    }
  }, [isOpen, initialTab]);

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
POSTZEN_API_KEY="sua_chave_postzen"
# Opcional (padrão automático: https://api.postzen.dev)
# POSTZEN_BASE_URL="https://api.postzen.dev"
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
      <div className="relative w-full max-w-3xl my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 id="api-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
                Integrações &amp; APIs Oficiais (PostZen, TikTok &amp; IA)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PostZen como provedor exclusivo para contas TikTok, Google Gemini e Base Forense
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
            onClick={() => setActiveTab('django_mvp')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'django_mvp'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            MVP Django (TCC &amp; Pesquisa)
          </button>
          <button
            onClick={() => setActiveTab('status')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'status'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Status em Tempo Real
          </button>
          <button
            onClick={() => setActiveTab('postzen')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'postzen'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            PostZen (TikTok Autorizado)
          </button>
          <button
            onClick={() => setActiveTab('tutorial')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tutorial'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Como Configurar PostZen
          </button>
          <button
            onClick={() => setActiveTab('tiktok_rules')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tiktok_rules'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Limites &amp; Arquitetura TikTok
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* ABA 1: STATUS DO SISTEMA */}
          {activeTab === 'status' && (
            <div className="space-y-6">
              {/* Cards de Status */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Provedor Exclusivo PostZen (TikTok) */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
                      PostZen TikTok API
                    </span>
                    <Server className="w-4 h-4 text-[#003876] dark:text-blue-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      {status?.postzen?.configured ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span>Provedor Exclusivo Ativo</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-amber-500" />
                          <span>Aguardando POSTZEN_API_KEY</span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {status?.postzen?.configured
                        ? 'Conexão OAuth e leitura de dados TikTok via PostZen v1'
                        : 'Configure POSTZEN_API_KEY no backend (.env); nenhuma chave direta do TikTok é necessária'}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <span>{status?.postzen?.baseUrl || 'https://api.postzen.dev'}</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('postzen')}
                      className="text-blue-600 dark:text-blue-400 font-sans font-semibold hover:underline cursor-pointer"
                    >
                      Abrir painel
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
                      <span>Gemini Flash Ativo</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Google Search Grounding ativado para verificação factual
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-mono">
                    Fallback determinístico em caso de quota 429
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

              {/* Arquitetura Exclusiva PostZen para TikTok */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider font-mono">
                      Conexão OAuth de Contas TikTok via PostZen
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {status?.postzen?.configured ? 'Credencial POSTZEN_API_KEY ativa' : 'Aguardando POSTZEN_API_KEY'}
                    </span>
                  </div>
                  <button
                    onClick={loadStatus}
                    className="p-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    title="Atualizar status"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  O <strong>Fato ou Farsa</strong> utiliza exclusivamente o <strong>PostZen</strong> como camada única de integração com o TikTok. Nenhuma credencial direta de aplicativo TikTok é necessária: toda autenticação OAuth (<code className="font-mono text-[11px]">GET /v1/profiles</code> &rarr; <code className="font-mono text-[11px]">GET /v1/connect/tiktok</code>) e consulta de métricas ocorre no backend com <code className="font-mono text-[11px]">POSTZEN_API_KEY</code>.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('postzen')}
                    className="px-3.5 py-2 bg-[#003876] hover:bg-[#00295a] text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Gerenciar e Conectar Conta TikTok</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('tutorial')}
                    className="px-3.5 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Ver Passo a Passo no .env
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ABA POSTZEN: CONTAS AUTORIZADAS SOMENTE LEITURA */}
          {activeTab === 'postzen' && (
            <PostZenInsightsPanel
              compact={false}
              defaultExpanded={true}
              oauthResult={oauthResult}
              onDismissOAuthResult={onDismissOAuthResult}
            />
          )}

          {/* ABA 2: TUTORIAL DE CONFIGURAÇÃO POSTZEN */}
          {activeTab === 'tutorial' && (
            <div className="space-y-5 text-xs text-slate-700 dark:text-slate-300">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">1</span>
                  Gerar POSTZEN_API_KEY no Painel Oficial do PostZen
                </h3>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Acesse{' '}
                  <a
                    href="https://app.postzen.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 font-semibold hover:underline inline-flex items-center gap-0.5"
                  >
                    app.postzen.dev <ExternalLink className="w-3 h-3" />
                  </a>
                  {' '}e gere sua chave de API. Para iniciar conexões OAuth TikTok diretamente pelo app via <code className="font-mono text-[11px]">/v1/connect/tiktok</code>, utilize uma chave Read &amp; Write; para apenas leitura de contas já conectadas, uma chave de leitura é suficiente.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">2</span>
                  Configurar Variáveis no Arquivo .env do Servidor
                </h3>
                <div className="pl-8 space-y-2">
                  <p className="text-slate-600 dark:text-slate-400">
                    Copie o modelo abaixo para o seu arquivo <code className="font-mono">.env</code> (nunca exponha chaves no frontend). A variável <code className="font-mono">POSTZEN_BASE_URL</code> é opcional e assume <code className="font-mono">https://api.postzen.dev</code> por padrão:
                  </p>
                  <div className="relative">
                    <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto border border-slate-800">
{`GEMINI_API_KEY="AIzaSy..."
POSTZEN_API_KEY="sua_chave_postzen"
# Opcional (padrão automático: https://api.postzen.dev)
# POSTZEN_BASE_URL="https://api.postzen.dev"
PORT=3000`}
                    </pre>
                    <button
                      onClick={copyEnvSnippet}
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
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">3</span>
                  Fluxo OAuth Oficial do TikTok via PostZen
                </h3>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Na aba <strong>PostZen (TikTok Autorizado)</strong>, clique em <strong>Conectar conta TikTok</strong>. O backend obtém o <code className="font-mono text-[11px]">profileId</code> em <code className="font-mono text-[11px]">GET /v1/profiles</code>, solicita <code className="font-mono text-[11px]">authUrl</code> e <code className="font-mono text-[11px]">state</code> (validade de 10 minutos) em <code className="font-mono text-[11px]">GET /v1/connect/tiktok</code>, redireciona ao TikTok e valida o callback antes de atualizar <code className="font-mono text-[11px]">GET /v1/accounts</code>.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">4</span>
                  Fluxo de Fallback sem Conta Conectada
                </h3>
                <p className="text-slate-600 dark:text-slate-400 pl-8 leading-relaxed">
                  Para investigar vídeos de terceiros que não autorizaram conexão no PostZen, o <strong>Fato ou Farsa</strong> opera normalmente com entrada direta de legenda/transcrição e cenários didáticos, realizando a checagem factual com Gemini e Google Search Grounding.
                </p>
              </div>
            </div>
          )}

          {/* ABA 3: LIMITES E ARQUITETURA TIKTOK VIA POSTZEN */}
          {activeTab === 'tiktok_rules' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 text-blue-900 dark:text-blue-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>Arquitetura Exclusiva PostZen &amp; Separação Metodológica</span>
                </div>
                <p className="text-xs leading-relaxed text-blue-800/90 dark:text-blue-300/90">
                  Em conformidade com as diretrizes de privacidade e anti-scraping, nenhum perfil de terceiro é raspado anonimamente e não utilizamos credenciais diretas do portal TikTok for Developers.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                    1. PostZen como Provedor Único de Dados do TikTok
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                    Conexões anteriores permitem leitura de métricas básicas de publicações; conexões atualizadas via <strong>TikTok for Business</strong> no fluxo OAuth do PostZen habilitam métricas avançadas, insights da conta (exigindo no mínimo 100 seguidores para dados demográficos) e leitura de comentários. O histórico típico do TikTok cobre 60 dias com atraso de 24h a 48h.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                    2. Separação entre Dados de Plataforma e Checagem Factual
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                    O PostZen fornece apenas métricas e dados autorizados da conta conectada; o Google Gemini + Search Grounding analisa afirmações e evidências; e o backend Django + banco relacional orquestram validação e persistência. O Fato ou Farsa não expõe publicação, agendamento ou moderação no TikTok.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 space-y-1.5">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                    3. Proibição de Raspagem Não Autorizada (Scraping)
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                    Para conteúdos de terceiros fora das contas conectadas no PostZen, a plataforma oferece entrada direta de legendas e transcrições sem violar políticas anti-scraping.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ABA 4: MVP DJANGO (TCC & PESQUISA ACADÊMICA) */}
          {activeTab === 'django_mvp' && (
            <div className="space-y-6">
              {/* Banner do Backend Django */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-500/30 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-emerald-600 text-white mt-0.5 shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    MVP Completo em Python e Django 5 (TCC)
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800">
                      Arquitetura Ativa &amp; 14 Testes OK
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    O backend foi modelado para pesquisa científica e Trabalho de Conclusão de Curso (TCC), provendo persistência relacional no SQLite via Django ORM, endpoints RESTful padronizados (DRF) e desacoplamento de serviços forenses.
                  </p>
                </div>
              </div>

              {/* Grid: Estrutura do Backend */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Modelos Relacionais */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Modelos do Django ORM (db.sqlite3)
                  </div>
                  <div className="space-y-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">TikTokProfile</span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">Criadores auditados, métricas públicas, selo de verificação e bio.</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">TikTokVideo</span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">Publicações, plays, curtidas, comentários, shares e flags de outlier.</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">InvestigationReport</span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">Dossiê pericial com média, mediana, IQR, taxa de views/seguidores e laudo.</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">ClaimVerification &amp; EvidenceSource</span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">Checagem das 6 categorias oficiais com links de órgãos (ANVISA, CFM, CVM).</p>
                    </div>
                  </div>
                </div>

                {/* 2. Endpoints da API REST */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Code className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    Endpoints Django REST Framework
                  </div>
                  <div className="space-y-1.5 text-[11px] font-mono">
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-blue-600 dark:text-blue-400 font-bold">GET /api/status</span>
                      <span className="text-[10px] text-slate-400 font-sans">Diagnóstico</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST /api/analyze</span>
                      <span className="text-[10px] text-slate-400 font-sans">Auditoria &amp; ORM</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST /api/verify-claims</span>
                      <span className="text-[10px] text-slate-400 font-sans">Checagem Factual</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST /api/calculate-stats</span>
                      <span className="text-[10px] text-slate-400 font-sans">Métricas Puras</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-blue-600 dark:text-blue-400 font-bold">GET /api/history</span>
                      <span className="text-[10px] text-slate-400 font-sans">Histórico SQLite</span>
                    </div>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                      <span className="text-purple-600 dark:text-purple-400 font-bold">GET /admin/</span>
                      <span className="text-[10px] text-slate-400 font-sans">Django Admin</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Comandos do Terminal */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Terminal className="w-4 h-4 text-emerald-400" />
                    Comandos para Execução &amp; Testes no Terminal
                  </div>
                  <span className="text-[10px] text-slate-400">Python 3 + Django 5</span>
                </div>
                <div className="space-y-2 text-[11px] font-mono">
                  <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400"># Iniciar servidor Django:</span>
                      <div className="text-emerald-400 select-all">python manage.py runserver 127.0.0.1:5001 --noreload</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400"># Executar os 14 testes unitários:</span>
                      <div className="text-emerald-400 select-all">python manage.py test verification -v 2</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-slate-400"># Criar administrador para o Django Admin:</span>
                      <div className="text-emerald-400 select-all">python manage.py createsuperuser</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Guia e Documentação */}
              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    O documento completo com esquemas e teoria está salvo em: <strong className="font-mono text-emerald-700 dark:text-emerald-300">DJANGO_MVP_DOCUMENTATION.md</strong>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <span className="text-[11px] text-slate-500 font-mono">
            Fato ou Farsa • Transparência de APIs
          </span>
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
