# Fato ou Farsa — Plataforma de Verificação de Conteúdos do TikTok

**Fato ou Farsa** é uma ferramenta analítica, prática e leve desenvolvida para investigar vídeos, áudios, legendas e criadores do TikTok. O sistema audita métricas de engajamento público, detecta anomalias estatísticas e avalia a credibilidade factual de alegações através de Inteligência Artificial forense (Google Gemini 3.8 Flash com Google Search Grounding) e bases regulatórias oficiais.

---

## 👁️ Identidade Visual: Fato ou Farsa

- **Símbolo Oficial:** Baseado no asset oficial fornecido (`/assets/aistudio/FatoOuFarsa_9cc0d652.jpeg`). Apresenta o olho estilizado formado por dois balões de diálogo sobrepostos (azul marinho `#003876` à esquerda e verde esmeralda `#00A86B` à direita), íris em azul profundo com anel branco, reflexo de luz e marca de verificação dourada (`#F5B800`).
- **Cabeçalho Limpo:** Conforme requisitos de design, o cabeçalho exibe exclusivamente o ícone oficial da marca sem rótulos de texto adicionais ao lado, garantindo navegação rápida, proporções preservadas e acessibilidade por leitores de tela.
- **Posicionamento do Nome:** O nome do produto **"Fato ou Farsa"** é destacado na área nobre da página inicial, nos títulos de dossiês e nos metadados institucionais.

---

## 🎯 Abordagem de Produto (Application-First)

1. **Entrada Imediata:** O usuário acessa a aplicação e encontra diretamente o campo para inserir o link de um vídeo do TikTok (`tiktok.com/@usuario/video/...`), identificador ou `@usuario`, além de um botão dedicado para inserir transcrições ou alegações diretas.
2. **Três Pilares Funcionais:**
   - **Métricas:** Médias e medianas de reproduções (plays) e curtidas, taxa de engajamento e contagem de vídeos elegíveis sem falsificação de valores nulos.
   - **Investigação:** Detecção determinística de desvios métricos (método de Intervalo Interquartil - IQR) combinada com extração de alegações factuais.
   - **Relatório:** Resultados transparentes nos 5 níveis padronizados, explicação de incertezas, fontes institucionais (ANVISA, CFM, CVM, Agência Lupa, Aos Fatos) e orientações oficiais de denúncia no TikTok.
3. **Casos Didáticos de Teste:** Perfis e vídeos simulados representativos de dinâmicas comuns no TikTok (curas milagrosas em 48h, robôs de lucro diário no Pix, divulgação científica com registro profissional e cortes sensacionalistas reciclados).

---

## 📱 Integração Oficial TikTok via PostZen (Provedor Exclusivo)

Em conformidade com as diretrizes do projeto e os termos da plataforma, o **Fato ou Farsa** não utiliza credenciais diretas da API do TikTok (`TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_ACCESS_TOKEN`) nem realiza *web scraping*:

1. **Provedor Exclusivo — PostZen API (`https://api.postzen.dev`, prefixo `/v1`):**
   - **Escopo:** Conecta contas TikTok via fluxo OAuth oficial do PostZen (`GET /v1/profiles` → `GET /v1/connect/tiktok` → callback) e lê exclusivamente dados autorizados pelo titular da conta.
   - **Operação Estritamente Somente Leitura:** A plataforma consome apenas endpoints de leitura (perfis, contas, métricas de publicações, insights `TikTok for Business`, histórico de seguidores e leitura de comentários). Publicação, agendamento, resposta a comentários, moderação e curtidas permanecem bloqueados.
   - **Separação Metodológica:** O PostZen fornece contexto de conta e engajamento; a checagem factual continua sendo executada de forma independente pelo motor forense (Gemini + Search Grounding + bases regulatórias ANVISA/CFM/CVM/Lupa/Aos Fatos).
2. **Fluxo de Fallback Transparente (Entrada Manual & Base Curada):**
   - Para vídeos ou perfis públicos sem autorização OAuth conectada no PostZen, o usuário pode colar a legenda, a transcrição do áudio ou a alegação central para checagem imediata com evidências, mantendo transparência total quanto à origem dos dados (`postzen_api`, `manual_input` ou `sandbox_dataset`).

---

## 📊 Estrutura do Painel de Auditoria

- **A. Visão Geral:** Nome `@usuario`, URL direta no TikTok, amostragem de vídeos auditados, data da consulta e fonte dos dados.
- **B. Métricas Principais:** 4 cards compactos (Média de visualizações, Média de curtidas, Mediana resistente a outliers e Total de vídeos analisados com dados ausentes destacados).
- **C. Análise de Vídeos:** Tabela interativa com busca, filtros por anomalia, gráfico de dispersão cronológica de reproduções vs curtidas e modal de inspeção detalhada com transcrição e áudio.
- **D. Resultado da Análise (IA Forense):**
  - Classificação nos 5 níveis oficiais:
    1. *Sem indícios relevantes identificados*
    2. *Indícios que merecem investigação*
    3. *Possível conteúdo enganoso*
    4. *Evidências consistentes de falsidade ou manipulação*
    5. *Dados insuficientes para concluir*
  - Principais evidências e fatos verificáveis
  - Hipóteses alternativas benignas
  - Limitações e próximos passos recomendados
- **E. Diretrizes de Denúncia no TikTok:** Passo a passo auditado para denúncia manual no app do TikTok (Compartilhar > Denunciar > Desinformação / Fraude) e links para o Centro de Segurança do TikTok Brasil.
- **F. Checagem Factual com Fontes:** Decomposição de afirmações com vereditos (Falso, Enganoso, Sem Evidências, Verdadeiro) e links diretos para órgãos oficiais e agências de checagem.

---

## ⚖️ Princípio Ético & Legal  -  *Importante*

- **Sem automação de denúncias:** Não realizamos denúncias automatizadas nem estimulamos assédio ou linchamento virtual.
- **Conformidade regulatória:** Em conformidade com a LGPD (Lei Geral de Proteção de Dados Pessoais - Lei nº 13.709/2018), o Marco Civil da Internet (Lei 12.965/2014) e as Diretrizes da Comunidade do TikTok.

---

## 🎨 Protótipo de Alta Fidelidade

O projeto **Fato ou Farsa** conta com um protótipo de alta fidelidade desenvolvido no Figma, utilizado para definir e representar visualmente a interface da plataforma antes e durante sua implementação.

O protótipo contempla a organização dos elementos da interface, a hierarquia visual das informações e a experiência de navegação, servindo como referência para o desenvolvimento do frontend e para a construção de uma experiência intuitiva, consistente e alinhada à identidade visual do projeto.

🔗 **[Acessar o protótipo de alta fidelidade no Figma](https://www.figma.com/design/ef3EYTpxwKKMaWZ5XB15yk/TCC?node-id=0-1&t=5HPD54PA8esoQBMd-1)**

---

## 🐍 Backend Django (TCC & Pesquisa Acadêmica)

A plataforma conta com arquitetura completa de backend em **Python 3 + Django 5 + Django REST Framework (DRF)** com persistência relacional no **SQLite**:

- **Modelos Relacionais:** `TikTokProfile`, `TikTokVideo`, `InvestigationReport`, `ClaimVerification` e `EvidenceSource`.
- **Painel Administrativo:** Django Admin com visualização relacional e inline em `/admin/`.
- **Camada de Serviços:** Desacoplamento para `tiktok_service.py`, `statistics_service.py`, `fact_check_service.py` e `ai_analysis_service.py`.
- **Testes Unitários:** 14 testes cobrindo cálculos estatísticos, normalização e endpoints (`python manage.py test verification`).
- 📖 **[Consulte a Documentação Completa do Django MVP](DJANGO_MVP_DOCUMENTATION.md)** para especificações de endpoints, esquemas de dados e comandos.

---

## 🛠️ Tecnologias

- **Backend Principal:** Python 3.11, Django 5, Django REST Framework, SQLite (Django ORM).
- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide Icons.
- **Gateway & IA:** Node.js, Express / Vite middleware com failover automático, `@google/genai` (Gemini Flash com Grounding).
- **Provedor Exclusivo TikTok (PostZen — OAuth & Somente Leitura):** PostZen API (`https://api.postzen.dev`, prefixo `/v1`).
- **Testes Automatizados:** Testes Django (`python manage.py test verification`) e Node.js (`npm test`).

---

## 🔌 Integração Exclusiva PostZen (Contas TikTok Autorizadas)

O **Fato ou Farsa** utiliza o **PostZen** (`https://api.postzen.dev`) como **provedor exclusivo** para conexão de contas TikTok (via OAuth) e leitura de dados autorizados, operando em modo **somente leitura** para dados e **sem nenhuma dependência de chaves diretas do TikTok**.

### Separação Metodológica Obrigatória
- O PostZen **não** atua como motor de checagem factual nem como prova de autenticidade, fraude ou veracidade.
- Métricas de alcance, visualizações, retenção ou comentários são exibidas como **contexto de plataforma** e permanecem separadas do módulo de verificação factual (Gemini + bases regulatórias ANVISA/CFM/CVM/Lupa/Aos Fatos).

### Configuração de Ambiente (Backend)
1. Instale as dependências Python: `pip install -r requirements.txt` (inclui `postzen-sdk>=0.1.0` e `django>=5.0,<6.0`).
2. Defina no `.env` do servidor (nunca no código-fonte nem no frontend):
   - `POSTZEN_API_KEY="sua_chave_postzen"` *(única credencial externa de dados TikTok exigida)*
   - `POSTZEN_BASE_URL="https://api.postzen.dev"` *(opcional — padrão automático: `https://api.postzen.dev`)*
3. Inicie a conexão da conta TikTok pelo botão **"Conectar conta TikTok"** na interface (ou pelo painel oficial `https://app.postzen.dev`).

### Endpoints Internos PostZen
- `GET /api/integrations/postzen/status/` — Estado de configuração (sem exposição de segredos)
- `GET /api/integrations/postzen/profiles/` — Descoberta de perfis PostZen (`GET /v1/profiles`)
- `GET /api/integrations/postzen/connect/url/` — Geração de URL OAuth TikTok (`GET /v1/connect/tiktok`, `state` com TTL de 10 min)
- `GET /api/integrations/postzen/connect/callback/` — Validação CSRF de `state`, tratamento de erros OAuth e atualização das contas
- `GET /api/integrations/postzen/accounts/` — Descoberta de contas TikTok conectadas e capacidades
- `GET /api/integrations/postzen/analytics/` — Métricas de publicações e insights de conta (`TikTok for Business`)
- `GET /api/integrations/postzen/followers/` — Estatísticas e evolução de seguidores
- `GET /api/integrations/postzen/comments/` — Leitura de comentários (exclusivo para contas `TikTok for Business`)

### Diferença entre Conexões e Limitações Conhecidas
- **Conexão TikTok anterior:** disponibiliza métricas básicas (`views`, `likes`, `comments`, `shares`), mas retorna erro `platformUnsupported` para insights de conta e comentários.
- **TikTok for Business:** habilita métricas avançadas (`reach`, `saves`, `avgWatchTimeMs`, `totalWatchTimeMs`, `completionRate`, `newFollowers`), `account-insights` e leitura de comentários em `/v1/inbox/comments`.
- **Limites da plataforma TikTok:** atraso de 24h a 48h na atualização das métricas, histórico típico de até 60 dias, mínimo de 100 seguidores para dados demográficos/audiência e preservação estrita entre `0` e `Indisponível` (`null`).

