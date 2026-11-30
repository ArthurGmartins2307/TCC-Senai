# Fato ou Farsa — Plataforma de Verificação de Conteúdos do TikTok

**Fato ou Farsa** é uma ferramenta analítica, prática e leve desenvolvida para investigar perfis públicos, vídeos individuais, áudios e legendas do TikTok. O sistema coleta dados públicos sob demanda via **Apify** (provedor exclusivo), audita métricas de engajamento público, detecta anomalias estatísticas e avalia a credibilidade factual de alegações através de Inteligência Artificial forense (Google Gemini com Google Search Grounding) e bases regulatórias oficiais.

---

## 👁️ Identidade Visual: Fato ou Farsa

- **Símbolo Oficial:** Baseado no asset oficial fornecido (`/assets/aistudio/FatoOuFarsa_9cc0d652.jpeg`). Apresenta o olho estilizado formado por dois balões de diálogo sobrepostos (azul marinho `#003876` à esquerda e verde esmeralda `#00A86B` à direita), íris em azul profundo com anel branco, reflexo de luz e marca de verificação dourada (`#F5B800`).
- **Cabeçalho Limpo:** O cabeçalho exibe exclusivamente o ícone oficial da marca sem rótulos de texto adicionais ao lado, garantindo navegação rápida, proporções preservadas e acessibilidade por leitores de tela.
- **Posicionamento do Nome:** O nome do produto **"Fato ou Farsa"** é destacado na área nobre da página inicial, nos títulos de dossiês e nos metadados institucionais.

---

## 🎯 Abordagem Dinâmica Sob Demanda (Qualquer Perfil ou Vídeo)

1. **Investigação Aberta no TikTok:**
   - **Modo Analisar Perfil:** Aceita qualquer `@usuário`, `usuário` ou URL pública (`https://www.tiktok.com/@usuário`) com controle de limite configurável (`5`, `10`, `20` ou `30` vídeos recentes) para controle de custos.
   - **Modo Analisar Vídeo:** Aceita links diretos de vídeo (`https://www.tiktok.com/@usuário/video/...`) ou links encurtados (`vm.tiktok.com/...`, `vt.tiktok.com/...`, `tiktok.com/t/...`), resolvendo redirecionamentos com proteção anti-SSRF.
   - **Sem contas pré-cadastradas:** Não há dependência de criadores fixos, contas autorizadas ou listas manuais. Qualquer perfil ou vídeo público pode ser investigado dinamicamente.
2. **Três Pilares Funcionais:**
   - **Métricas:** Médias e medianas de reproduções (plays) e curtidas, taxa de engajamento e contagem de vídeos elegíveis preservando estritamente `0` vs `null` (indisponível).
   - **Investigação:** Detecção determinística de desvios métricos (método de Intervalo Interquartil - IQR) combinada com extração de alegações factuais.
   - **Relatório:** Resultados transparentes nos 5 níveis padronizados, explicação de incertezas, fontes institucionais (ANVISA, CFM, CVM, Agência Lupa, Aos Fatos) e orientações oficiais de denúncia no TikTok.
3. **Casos Didáticos e Entrada Manual:** Perfis ilustrativos continuam disponíveis apenas sob demanda explícita em "Casos de Demonstração", e o usuário também pode enviar legendas ou transcrições manualmente para checagem factual direta sem fabricação de métricas.

---

## ⚡ Integração Exclusiva via Apify (API v2)

O **Fato ou Farsa** utiliza o **Apify** (`https://api.apify.com/v2`) como **provedor exclusivo** para coleta dinâmica de perfis públicos e vídeos do TikTok no servidor:

1. **Arquitetura Assíncrona e Segura (Backend-Only):**
   - Toda autenticação com `Authorization: Bearer <APIFY_API_TOKEN>` e toda chamada para a API v2 do Apify acontecem exclusivamente no backend (Django ou Gateway Node.js). O token nunca é exposto ao navegador ou aos logs.
   - **Configuração Interna do Scraper:** O scraper oficial (`clockworks~tiktok-scraper`) é selecionado e configurado internamente pelo backend tanto para perfis quanto para vídeos, exigindo apenas `APIFY_API_TOKEN`.
   - **Separação Metodológica Obrigatória:** O Apify fornece apenas dados e métricas públicas do TikTok; ele **não** atua como motor de verificação factual. Métricas de engajamento nunca são usadas como prova de verdade ou falsidade — a checagem factual é executada pelo motor forense (Gemini + Google Search Grounding + bases regulatórias ANVISA/CFM/CVM/Lupa/Aos Fatos).
2. **Transparência sobre Origem dos Dados:**
   - Todos os relatórios identificam claramente a origem (`apify_api`, `manual_input` ou `sandbox_dataset`). Quando um perfil ou vídeo está privado, indisponível ou retorna dataset vazio, o sistema informa erro explícito em português sem substituir o resultado por dados fictícios.

---

## 📊 Estrutura do Painel de Auditoria

- **A. Visão Geral:** Nome `@usuario`, URL direta no TikTok, amostragem de vídeos auditados, data da consulta e fonte real dos dados.
- **B. Métricas Principais:** 4 cards compactos (Média de visualizações, Média de curtidas, Mediana resistente a outliers e Total de vídeos analisados com dados ausentes destacados).
- **C. Análise de Vídeos:** Tabela interativa com busca, filtros por anomalia, gráfico de dispersão cronológica de reproduções vs curtidas e modal de inspeção detalhada com legenda, transcrição e áudio.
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
- **F. Checagem Factual com Fontes:** Decomposição de afirmações com vereditos e links diretos para órgãos oficiais e agências de checagem.

---

## ⚖️ Princípio Ético & Legal

- **Sem automação de denúncias:** Não realizamos denúncias automatizadas nem estimulamos assédio ou linchamento virtual.
- **Conformidade regulatória:** Em conformidade com a LGPD (Lei Geral de Proteção de Dados Pessoais - Lei nº 13.709/2018) e o Marco Civil da Internet (Lei 12.965/2014).

---

## 🐍 Backend Django (TCC & Pesquisa Acadêmica)

A plataforma conta com arquitetura completa de backend em **Python 3 + Django 5 + Django REST Framework (DRF)** com persistência relacional no **SQLite**:

- **Modelos Relacionais:** `TikTokProfile`, `TikTokVideo`, `InvestigationReport`, `ClaimVerification` e `EvidenceSource`.
- **Painel Administrativo:** Django Admin com visualização relacional e inline em `/admin/`.
- **Camada de Serviços:** `apify_client.py`, `apify_normalizer.py`, `apify_tiktok_profiles.py`, `apify_tiktok_videos.py`, `tiktok_investigation.py`, `tiktok_service.py`, `statistics_service.py`, `fact_check_service.py` e `ai_analysis_service.py`.
- 📖 **[Consulte a Documentação Completa do Django MVP](DJANGO_MVP_DOCUMENTATION.md)** para especificações de endpoints, esquemas de dados e comandos.

---

## 🛠️ Tecnologias

- **Backend Principal:** Python 3.11+, Django 5, Django REST Framework, SQLite (Django ORM).
- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide Icons.
- **Gateway & IA:** Node.js, Express / Vite middleware, `@google/genai` (Gemini com Google Search Grounding).
- **Provedor Exclusivo de Coleta TikTok:** Apify API v2 (`https://api.apify.com/v2`).
- **Testes Automatizados:** Testes Django (`python3 manage.py test verification`) e Node.js (`npm run test:node`).

---

## Integração com TikTok utilizando Apify

O **Fato ou Farsa** utiliza a plataforma [Apify](https://apify.com/) como intermediária para obter informações públicas do TikTok.

Essa alternativa foi adotada porque a integração depende de uma API de terceiros, sem exigir que o usuário conecte sua própria conta TikTok ou que o proprietário do perfil analisado autorize o acesso.

A solução permite consultar perfis públicos e vídeos individuais por meio de requisições realizadas pelo backend.

### 1. Criação da conta na Apify

Primeiramente, foi necessário criar uma conta na plataforma Apify, responsável por disponibilizar ferramentas de coleta e consulta de dados.

1. Acessar o site oficial: https://apify.com/
2. Criar uma conta ou entrar utilizando uma conta existente.
3. Acessar o painel de controle da plataforma.

**Imagem 1 — Página inicial da Apify**

<!-- Adicionar captura de tela em: docs/images/apify-home.png -->

![Página inicial da Apify](docs/images/apify-home.png)

### 2. Geração do Personal API Token

Após entrar na plataforma, foi necessário gerar uma credencial para permitir que o backend do Fato ou Farsa se comunique com a API da Apify.

Procedimento:

1. Acessar as configurações da conta.
2. Entrar na seção **API & Integrations**.
3. Localizar a área **Personal API tokens**.
4. Selecionar a opção para criar um novo token.
5. Definir uma identificação para a credencial, como `FatoOuFarsa-Django`.
6. Confirmar a criação e copiar o token gerado.

O token funciona como uma credencial de autenticação da conta Apify. Ele não é uma chave fornecida pelo próprio TikTok.

**Imagem 2 — Configurações de API e integrações**

<!-- Adicionar captura de tela em: docs/images/apify-integrations.png -->

![Configurações de API da Apify](docs/images/apify-integrations.png)

**Imagem 3 — Criação do Personal API Token**

<!-- Adicionar captura de tela em: docs/images/apify-token.png -->

![Criação do token](docs/images/apify-token.png)

> **Importante:** a Apify exibe o valor completo do token somente no momento de sua criação. Portanto, ele deve ser armazenado em local seguro e nunca publicado no GitHub.

### 3. Escolha do serviço de coleta do TikTok

Com a conta configurada, foi selecionado o Actor **TikTok API - Profiles, Videos & Comments**, desenvolvido por Social Scrapers e disponibilizado na Apify Store.

Link: https://apify.com/socialscrapers/tiktok-api

Esse serviço permite consultar diferentes informações públicas do TikTok:

| Consulta | Informações disponíveis |
|---|---|
| Perfil | Seguidores, seguindo, curtidas, quantidade de vídeos e informações do perfil. |
| Vídeos do perfil | Visualizações, curtidas, comentários, compartilhamentos e publicações. |
| Vídeo individual | Informações e métricas de um vídeo específico. |
| Comentários | Comentários públicos e respostas disponíveis. |

**Imagem 4 — Actor selecionado na Apify Store**

<!-- Adicionar captura de tela em: docs/images/apify-tiktok-actor.png -->

![Actor TikTok API na Apify Store](docs/images/apify-tiktok-actor.png)

### 4. Configuração da credencial no projeto

Após obter o token, foi necessário disponibilizá-lo ao backend Django por meio de uma variável de ambiente.

Na raiz do backend, no arquivo `.env`, foi adicionada a seguinte configuração:

```env
APIFY_API_TOKEN=seu_token_aqui
```

O valor real deve ser substituído pelo token gerado na plataforma.

No arquivo `.env.example`, a variável deve ser documentada sem expor a credencial:

```env
APIFY_API_TOKEN=
```

O arquivo `.env` deve permanecer no `.gitignore`, impedindo que a chave seja enviada ao repositório público.

### 5. Comunicação entre o Django e a Apify

A arquitetura prevista para a integração utiliza o Django como intermediário entre o usuário e a Apify.

O funcionamento geral é:

1. O usuário informa o nome de um perfil público ou o link de um vídeo.
2. O frontend encaminha a solicitação ao backend Django.
3. O backend autentica a requisição utilizando o `APIFY_API_TOKEN`.
4. A Apify consulta as informações públicas solicitadas.
5. Os dados retornam ao backend em formato JSON.
6. O Fato ou Farsa organiza os dados para as análises estatísticas e verificações realizadas pela plataforma.

**Fluxo da integração:**

```text
Usuário
   |
   v
Frontend - React
   |
   v
Backend - Django
   |
   | Autenticação com API Token
   v
Apify - TikTok API
   |
   | Dados públicos em JSON
   v
Backend - Django
   |
   v
Análise estatística e verificação com IA
   |
   v
Resultado no Fato ou Farsa
```

### 6. Segurança e observações

- O token da Apify deve permanecer exclusivamente no backend.
- Nunca inserir credenciais em arquivos públicos ou no código do frontend.
- Consultas dependem da disponibilidade dos dados públicos e das limitações do serviço.
- A Apify é uma plataforma de terceiros; o Actor escolhido não representa uma API oficial do TikTok.
- O uso dos dados deve respeitar os termos aplicáveis, a legislação de proteção de dados e os limites do serviço contratado.

### Referências

- [Apify — Documentação oficial de integração com a API](https://docs.apify.com/integrations/api)
- [Apify — Documentação da API REST](https://docs.apify.com/api)
- [Apify Store — TikTok API - Profiles, Videos & Comments](https://apify.com/socialscrapers/tiktok-api)
- [Apify — Documentação da API do Actor](https://apify.com/socialscrapers/tiktok-api/api)

---

**Observação:** a obtenção do token e a escolha do Actor são etapas de preparação. A integração efetiva com o backend depende da implementação e dos testes das requisições à API.

---
## ⚙️ Configuração de Ambiente (.env do Servidor)

Defina as variáveis exclusivamente no `.env` do servidor (nunca no código-fonte nem no frontend):

### Credenciais Obrigatórias
- `GEMINI_API_KEY="sua_chave_gemini"` — Habilita a análise pericial e o Google Search Grounding.
- `APIFY_API_TOKEN="seu_token_pessoal_apify"` — Único token exigido para autenticar na API v2 do Apify e coletar dinamicamente qualquer perfil ou vídeo público do TikTok.

### Endpoints Internos Apify & Investigação
- `GET /api/integrations/apify/status/` — Diagnóstico de prontidão (`tokenConfigured`, `readyForProfiles`, `readyForVideos` e limites — sem expor segredos)
- `POST /api/tiktok/investigations/` — Inicia investigação dinâmica sob demanda para qualquer perfil ou vídeo público do TikTok (`{ input, mode: "profile"|"video"|"auto", videoLimit, asyncMode }`)
- `GET /api/tiktok/investigations/<run_id>/` — Consulta status e progresso em tempo real da execução no Apify até a entrega dos dados normalizados + checagem factual
- `POST /api/tiktok/profile/` — Consulta unificada síncrona de perfil/vídeo via Apify ou transcrição manual
