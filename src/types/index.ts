/**
 * Fato ou Farsa - Tipos e Interfaces do Sistema (Plataforma de Verificação TikTok)
 * Todos os textos e tipos em Português do Brasil (pt-BR)
 */

export type GeometryPreset =
  | 'ai_core'
  | 'evidence_net'
  | 'digital_sphere'
  | 'orbital_structure'
  | 'minimalist';

export interface SceneConfig {
  enabled: boolean;
  geometryPreset: GeometryPreset;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  particleDensity: number;
  networkDensity: number;
  particleSpeed: number;
  orbitalSpeed: number;
  cameraDistance: number;
  cameraIntensity: number;
  lightingIntensity: number;
  glowIntensity: number;
  sceneRotation: boolean;
  animationSpeed: number;
  bgOpacity: number;
  interactiveIntensity: number;
  quality: 'low' | 'medium' | 'high';
  sceneComplexity: 'minimal' | 'balanced' | 'rich';
}

export type ThemeMode = 'dark' | 'light' | 'auto';

export interface ThemeConfig {
  mode: ThemeMode;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  reducedMotion: boolean;
  cursorParallax: boolean;
  scrollAnimations: boolean;
  visualIntensity: number;
  decorativeTransparency: number;
  visualDensity: 'compact' | 'comfortable' | 'spacious';
}

export type InvestigationMode = 'profile' | 'video';

export interface TikTokProfile {
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
  followersCount: number;
  followersCountAvailable?: boolean;
  followingCount: number;
  likesReceivedCount?: number;
  videosCount: number;
  biography: string;
  category: string;
  profileUrl: string;
  joinedDate?: string;
}

export type InstagramProfile = TikTokProfile;

export type VideoFormat = 'video' | 'photo_carousel' | 'livestream_clip';
export type PostFormat = VideoFormat;

export interface TikTokVideo {
  id: string;
  videoId?: string;
  shortcode?: string;
  type: VideoFormat;
  caption: string;
  transcript?: string;
  soundTitle?: string;
  hashtags?: string[];
  timestamp: string;
  formattedDate: string;
  viewsCount: number | null;
  likesCount: number | null;
  commentsCount: number | null;
  sharesCount: number | null;
  savesCount?: number | null;
  durationSeconds?: number | null;
  url: string;
  thumbnailUrl: string;
  isOutlier: boolean;
  anomalyScore: number;
  suspicionFlags: string[];
  evidenceNotes?: string;
}

export type InstagramPost = TikTokVideo;

export interface StatisticalSummary {
  totalPostsAnalyzed: number;
  postsWithMetricsCount: number;
  postsWithMissingMetricsCount: number;
  avgViews: number | null;
  medianViews: number | null;
  minViews: number | null;
  maxViews: number | null;
  avgLikes: number | null;
  medianLikes: number | null;
  minLikes: number | null;
  maxLikes: number | null;
  avgComments: number | null;
  medianComments: number | null;
  likesToViewsRatio: number | null;
  commentsToLikesRatio: number | null;
  engagementRate: number | null;
  outlierCount: number;
  outlierRatio: number;
  suspiciousEngagementScore: number;
  distributionInsight: string;
  sampleSizeWarning: string | null;
}

export type AIClassification =
  | 'Sem indícios relevantes identificados'
  | 'Indícios que merecem investigação'
  | 'Possível conteúdo enganoso'
  | 'Evidências consistentes de falsidade ou manipulação'
  | 'Dados insuficientes para concluir';

export interface AIAspectEvaluation {
  aspect: string;
  evaluation: string;
  status: 'normal' | 'alerta' | 'critico';
}

export interface AIAnalysisResult {
  aiAvailable?: boolean;
  status?: 'completed' | 'unavailable';
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
  classification: AIClassification;
  confidenceScore: number;
  confidenceLevel: 'Baixa' | 'Média' | 'Alta';
  evidenceSummary: string;
  supportingObservations: string[];
  alternativeExplanations: string[];
  limitations: string[];
  recommendedNextSteps: string[];
  analyzedAspects: AIAspectEvaluation[];
  investigatedAt: string;
  modelUsed: string;
  requiresOfficialReport: boolean;
}

export interface InvestigationReport {
  id: string;
  createdAt: string;
  profile: TikTokProfile;
  posts: TikTokVideo[];
  statistics: StatisticalSummary;
  aiAnalysis: AIAnalysisResult;
  isDemo: boolean;
  dataSource?: 'apify_api' | 'sandbox_dataset' | 'manual_input';
  statusMessage?: string;
  submittedUrl?: string;
  submittedTranscript?: string;
  investigationMode?: InvestigationMode;
}

export interface VerifiedSource {
  name: string;
  title: string;
  url: string;
  quote?: string;
  isOfficialAgency: boolean;
}

export interface ClaimVerificationItem {
  id: string;
  claimText: string;
  category: 'Saúde' | 'Finanças' | 'Notícias' | 'Ciência' | 'Geral';
  verdict:
    | 'Falso'
    | 'Enganoso'
    | 'Sem Evidências Científicas'
    | 'Exagerado'
    | 'Fora de Contexto'
    | 'Verdadeiro / Respaldado';
  confidenceScore: number;
  evidenceSummary: string;
  scientificConsensus?: string;
  officialAlert?: string;
  sources: VerifiedSource[];
}

export interface FactCheckResult {
  aiAvailable?: boolean;
  status?: 'completed' | 'unavailable';
  errorCode?: string;
  errorMessage?: string;
  retryAfterSeconds?: number;
  textAnalyzed: string;
  topic: string;
  claims: ClaimVerificationItem[];
  overallRiskLevel: 'baixo' | 'moderado' | 'alto' | 'critico' | 'indisponivel';
  engineUsed: string;
  investigatedAt: string;
}

export interface ApifyStatus {
  configured: boolean;
  tokenConfigured: boolean;
  provider: 'Apify';
  exclusiveProvider: boolean;
  baseUrl: string;
  apiVersion: string;
  timeoutSeconds: number;
  maxRunWaitSeconds: number;
  cacheTtlSeconds: number;
  defaultProfileLimit: number;
  maxProfileLimit: number;
  readyForProfiles: boolean;
  readyForVideos: boolean;
  consoleUrl: string;
  docsUrl: string;
  message: string;
  supportedCapabilities: string[];
}

export interface InvestigationProgressState {
  stage:
    | 'validating_input'
    | 'starting_apify'
    | 'collecting_data'
    | 'normalizing_data'
    | 'extracting_claims'
    | 'searching_evidence'
    | 'preparing_report';
  stageLabel: string;
  stepIndex: number;
  totalSteps: number;
  runId?: string;
}

export interface SystemStatus {
  system: string;
  version: string;
  platform: 'TikTok';
  environment: string;
  gemini: {
    configured: boolean;
    model: string;
    searchGroundingSupported: boolean;
    mode: 'active' | 'deterministic_fallback';
  };
  tiktok: {
    configured: boolean;
    provider: string;
    exclusiveProvider: boolean;
    mode: 'apify_api' | 'awaiting_apify_configuration';
    apiVersion: string;
    investigationEndpoint?: string;
    statusEndpoint?: string;
    dynamicProfilesAndVideos?: boolean;
  };
  factCheckEngine: {
    status: string;
    sourcesCount: number;
    regulatoryAgencies: string[];
    factCheckingPartners: string[];
  };
  apify?: ApifyStatus;
}
