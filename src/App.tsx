/**
 * Fato ou Farsa - Aplicação Principal de Verificação de Conteúdos do TikTok
 * Arquitetura dinâmica baseada exclusivamente no Apify para coleta pública TikTok
 * e Google Gemini + Search Grounding para verificação factual.
 */

import React, { useState, useEffect } from 'react';
import {
  ThemeConfig,
  InvestigationReport,
  TikTokProfile,
  TikTokVideo,
  InvestigationMode,
  InvestigationProgressState,
} from './types';
import { calculateStatisticalSummary } from './utils/statistics';
import { DEMO_DATASETS } from './data/mockProfiles';
import {
  requestAiAnalysis,
  investigateTikTokWithProgress,
  ApiClientError,
} from './services/geminiService';
import { AppNavbar } from './components/layout/AppNavbar';
import { HomeSimpleView } from './components/home/HomeSimpleView';
import { DashboardView } from './components/dashboard/DashboardView';
import { SettingsModal } from './components/settings/SettingsModal';
import { HistoryDrawer } from './components/dashboard/HistoryDrawer';
import { NewAnalysisModal } from './components/dashboard/NewAnalysisModal';
import { DirectFactCheckModal } from './components/factcheck/DirectFactCheckModal';
import { ApiIntegrationsModal } from './components/integrations/ApiIntegrationsModal';
import { TermsPage } from './components/legal/TermsPage';
import { PrivacyPage } from './components/legal/PrivacyPage';

export type AppView = 'home' | 'dashboard' | 'terms' | 'privacy';

const getInitialView = (): AppView => {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname.toLowerCase();
    if (path === '/terms' || path.startsWith('/terms/')) return 'terms';
    if (path === '/privacy' || path.startsWith('/privacy/')) return 'privacy';
  }
  return 'home';
};

const DEFAULT_THEME_CONFIG: ThemeConfig = {
  mode: 'light',
  primaryColor: '#003876',
  secondaryColor: '#F5B800',
  accentColor: '#00A86B',
  reducedMotion: false,
  cursorParallax: false,
  scrollAnimations: false,
  visualIntensity: 1.0,
  decorativeTransparency: 1.0,
  visualDensity: 'comfortable',
};

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>(getInitialView);

  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(() => {
    try {
      const saved = localStorage.getItem('fatooufarsa_theme_config');
      return saved ? JSON.parse(saved) : DEFAULT_THEME_CONFIG;
    } catch {
      return DEFAULT_THEME_CONFIG;
    }
  });

  // Modais globais
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isNewAnalysisOpen, setIsNewAnalysisOpen] = useState(false);
  const [isDirectFactCheckOpen, setIsDirectFactCheckOpen] = useState(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);
  const [apiModalTab, setApiModalTab] = useState<'status' | 'apify' | 'tutorial' | 'tiktok_rules' | 'django_mvp'>('status');

  // Caso demo selecionado apenas quando usuário clica explicitamente nos presets didáticos
  const [selectedDemoId, setSelectedDemoId] = useState<string>('saude_vital');

  // Estado de investigação em andamento e erros honestos
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState<InvestigationProgressState | null>(null);
  const [analysisError, setAnalysisError] = useState<{ message: string; errorCode?: string } | null>(null);

  const [activeReport, setActiveReport] = useState<InvestigationReport>(() => {
    const demo = DEMO_DATASETS['saude_vital'];
    const stats = calculateStatisticalSummary(demo.posts);
    return {
      id: 'report_initial',
      createdAt: new Date().toLocaleString('pt-BR'),
      profile: demo.profile,
      posts: demo.posts,
      statistics: stats,
      aiAnalysis: demo.presetAiResult,
      isDemo: true,
      dataSource: 'sandbox_dataset',
    };
  });

  const [historyReports, setHistoryReports] = useState<InvestigationReport[]>(() => {
    try {
      const saved = localStorage.getItem('fatooufarsa_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('fatooufarsa_theme_config', JSON.stringify(themeConfig));
      const isDark =
        themeConfig.mode === 'dark' ||
        (themeConfig.mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);

      if (isDark) {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      }
    } catch (e) {
      console.error(e);
    }
  }, [themeConfig]);

  const navigateTo = (view: AppView) => {
    setCurrentView(view);
    const targetPath = view === 'terms' ? '/terms' : view === 'privacy' ? '/privacy' : '/';
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== targetPath && (view === 'terms' || view === 'privacy' || targetPath === '/')) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      if (path === '/terms' || path.startsWith('/terms/')) {
        setCurrentView('terms');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (path === '/privacy' || path.startsWith('/privacy/')) {
        setCurrentView('privacy');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (currentView === 'terms' || currentView === 'privacy') {
        setCurrentView('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentView]);

  const saveToHistory = (report: InvestigationReport) => {
    setHistoryReports((prev) => {
      const filtered = prev.filter((r) => r.id !== report.id && r.profile.username !== report.profile.username);
      const updated = [report, ...filtered].slice(0, 15);
      try {
        localStorage.setItem('fatooufarsa_history', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  // Carregar cenário de demonstração somente quando acionado explicitamente
  const handleSelectDemoScenario = (demoId: string) => {
    setAnalysisError(null);
    const demo = DEMO_DATASETS[demoId] || DEMO_DATASETS['saude_vital'];
    setSelectedDemoId(demoId);
    const stats = calculateStatisticalSummary(demo.posts);
    const newReport: InvestigationReport = {
      id: `report_${demoId}_${Date.now()}`,
      createdAt: new Date().toLocaleString('pt-BR'),
      profile: demo.profile,
      posts: demo.posts,
      statistics: stats,
      aiAnalysis: demo.presetAiResult,
      isDemo: true,
      dataSource: 'sandbox_dataset',
    };
    setActiveReport(newReport);
    saveToHistory(newReport);
    setCurrentView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Investigação dinâmica sob demanda via Apify (nunca redireciona para contas pré-definidas)
  const handlePerformAnalysis = async (
    input: string,
    manualTranscript?: string,
    options?: { mode?: InvestigationMode; videoLimit?: number }
  ) => {
    setIsLoadingAi(true);
    setAnalysisError(null);
    setLoadingProgress({
      stage: 'validating_input',
      stageLabel: 'Validando URL do TikTok',
      stepIndex: 1,
      totalSteps: 7,
    });

    const resolvedMode: InvestigationMode = options?.mode || 'video';

    try {
      // 1. Coleta dinâmica pública via Apify (ou entrada manual explícita)
      const tiktokData = await investigateTikTokWithProgress({
        input,
        mode: resolvedMode,
        videoLimit: options?.videoLimit,
        manualTranscript,
        onProgress: (p) => setLoadingProgress(p),
      });

      const targetProfile: TikTokProfile = {
        username: tiktokData.profile.username,
        fullName: tiktokData.profile.fullName,
        avatarUrl: tiktokData.profile.avatarUrl,
        isVerified: tiktokData.profile.isVerified,
        followersCount: tiktokData.profile.followersCount,
        followersCountAvailable: tiktokData.profile.followersCountAvailable,
        followingCount: tiktokData.profile.followingCount,
        likesReceivedCount: tiktokData.profile.likesReceivedCount,
        videosCount: tiktokData.profile.videosCount,
        biography: tiktokData.profile.biography,
        category: tiktokData.profile.category,
        profileUrl: tiktokData.profile.profileUrl,
        joinedDate: tiktokData.profile.joinedDate,
      };

      const targetPosts: TikTokVideo[] = tiktokData.posts.map((p) => ({
        id: p.id,
        videoId: p.videoId,
        type: p.type,
        caption: p.caption,
        transcript: p.transcript,
        soundTitle: p.soundTitle,
        hashtags: p.hashtags,
        timestamp: p.timestamp,
        formattedDate: p.formattedDate,
        viewsCount: p.viewsCount,
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
        sharesCount: p.sharesCount,
        savesCount: p.savesCount,
        durationSeconds: p.durationSeconds,
        url: p.url,
        thumbnailUrl: p.thumbnailUrl,
        isOutlier: p.isOutlier,
        anomalyScore: p.anomalyScore,
        suspicionFlags: p.suspicionFlags,
      }));

      setLoadingProgress({
        stage: 'extracting_claims',
        stageLabel: 'Extraindo alegações factuais',
        stepIndex: 5,
        totalSteps: 7,
      });

      const stats = calculateStatisticalSummary(targetPosts);

      setLoadingProgress({
        stage: 'searching_evidence',
        stageLabel: 'Buscando evidências externas',
        stepIndex: 6,
        totalSteps: 7,
      });

      // 2. Executa avaliação pericial e checagem factual com Gemini + Google Search Grounding
      const aiResult = await requestAiAnalysis(targetProfile, targetPosts, stats);

      setLoadingProgress({
        stage: 'preparing_report',
        stageLabel: 'Preparando relatório final',
        stepIndex: 7,
        totalSteps: 7,
      });

      const newReport: InvestigationReport = {
        id: `report_${targetProfile.username}_${Date.now()}`,
        createdAt: new Date().toLocaleString('pt-BR'),
        profile: targetProfile,
        posts: targetPosts,
        statistics: stats,
        aiAnalysis: aiResult,
        isDemo: false,
        dataSource: tiktokData.source,
        statusMessage: tiktokData.statusMessage,
        submittedUrl: input,
        submittedTranscript: manualTranscript,
        investigationMode: tiktokData.mode || resolvedMode,
      };

      setActiveReport(newReport);
      saveToHistory(newReport);
      setCurrentView('dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      const msg =
        err?.message || 'Não foi possível concluir a investigação pública no TikTok via Apify.';
      const code = err instanceof ApiClientError ? err.errorCode : undefined;
      setAnalysisError({ message: msg, errorCode: code });
      if (currentView !== 'home') {
        setCurrentView('home');
      }
    } finally {
      setIsLoadingAi(false);
      setLoadingProgress(null);
    }
  };

  const handleRefreshAi = async () => {
    setIsLoadingAi(true);
    try {
      const aiResult = await requestAiAnalysis(
        activeReport.profile,
        activeReport.posts,
        activeReport.statistics
      );
      const updated = {
        ...activeReport,
        aiAnalysis: aiResult,
      };
      setActiveReport(updated);
      saveToHistory(updated);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingAi(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      <AppNavbar
        currentView={currentView}
        onNavigateHome={() => navigateTo('home')}
        onNavigateTerms={() => navigateTo('terms')}
        onNavigatePrivacy={() => navigateTo('privacy')}
        onOpenNewAnalysis={() => setIsNewAnalysisOpen(true)}
        onOpenDirectFactCheck={() => setIsDirectFactCheckOpen(true)}
        onOpenApiModal={() => {
          setApiModalTab('status');
          setIsApiModalOpen(true);
        }}
        onOpenHistory={() => setIsHistoryOpen(true)}
        historyCount={historyReports.length}
        themeConfig={themeConfig}
        onToggleTheme={() =>
          setThemeConfig((prev) => ({
            ...prev,
            mode: prev.mode === 'dark' ? 'light' : 'dark',
          }))
        }
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="flex-1 flex flex-col">
        {currentView === 'terms' ? (
          <TermsPage onNavigateHome={() => navigateTo('home')} />
        ) : currentView === 'privacy' ? (
          <PrivacyPage onNavigateHome={() => navigateTo('home')} />
        ) : currentView === 'home' ? (
          <HomeSimpleView
            onStartAnalysis={handlePerformAnalysis}
            onSelectDemo={handleSelectDemoScenario}
            isLoading={isLoadingAi}
            loadingProgress={loadingProgress}
            analysisError={analysisError}
            onClearError={() => setAnalysisError(null)}
            onOpenDirectFactCheck={() => setIsDirectFactCheckOpen(true)}
            onOpenApiModal={() => {
              setApiModalTab('apify');
              setIsApiModalOpen(true);
            }}
          />
        ) : (
          <DashboardView
            report={activeReport}
            onBackToHome={() => navigateTo('home')}
            onSelectDemoScenario={handleSelectDemoScenario}
            onPerformNewAnalysis={handlePerformAnalysis}
            onRefreshAi={handleRefreshAi}
            isLoadingAi={isLoadingAi}
            historyReports={historyReports}
            onSelectHistoryReport={(rep) => {
              setActiveReport(rep);
              setCurrentView('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onClearHistory={() => {
              setHistoryReports([]);
              try {
                localStorage.removeItem('fatooufarsa_history');
              } catch (e) {
                console.error(e);
              }
            }}
            selectedDemoId={selectedDemoId}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-5 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-2 text-center sm:text-left">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Fato ou Farsa — Plataforma de Verificação de Conteúdos do TikTok
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">•</span>
            <span className="text-[11px]">
              Em conformidade com a LGPD (Lei 13.709/2018) e termos oficiais do TikTok
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium">
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('terms');
              }}
              className="text-slate-600 dark:text-slate-400 hover:text-[#003876] dark:hover:text-blue-400 hover:underline transition-colors cursor-pointer"
            >
              Termos de Uso
            </a>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('privacy');
              }}
              className="text-slate-600 dark:text-slate-400 hover:text-[#003876] dark:hover:text-blue-400 hover:underline transition-colors cursor-pointer"
            >
              Política de Privacidade
            </a>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <button
              onClick={() => {
                setApiModalTab('status');
                setIsApiModalOpen(true);
              }}
              className="text-slate-600 dark:text-slate-400 hover:text-[#003876] dark:hover:text-blue-400 hover:underline transition-colors cursor-pointer"
            >
              Status das APIs
            </button>
          </div>
        </div>
      </footer>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        themeConfig={themeConfig}
        onThemeConfigChange={setThemeConfig}
        onClearHistory={() => {
          setHistoryReports([]);
          try {
            localStorage.removeItem('fatooufarsa_history');
          } catch (e) {
            console.error(e);
          }
        }}
        historyCount={historyReports.length}
      />

      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        reports={historyReports}
        onSelectReport={(rep) => {
          setActiveReport(rep);
          setCurrentView('dashboard');
          setIsHistoryOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onClearHistory={() => {
          setHistoryReports([]);
          try {
            localStorage.removeItem('fatooufarsa_history');
          } catch (e) {
            console.error(e);
          }
        }}
      />

      <NewAnalysisModal
        isOpen={isNewAnalysisOpen}
        onClose={() => setIsNewAnalysisOpen(false)}
        onSubmitAnalysis={handlePerformAnalysis}
        onSelectDemoScenario={handleSelectDemoScenario}
      />

      <DirectFactCheckModal
        isOpen={isDirectFactCheckOpen}
        onClose={() => setIsDirectFactCheckOpen(false)}
      />

      <ApiIntegrationsModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
        initialTab={apiModalTab}
      />
    </div>
  );
}
