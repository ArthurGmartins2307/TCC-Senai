# Fato ou Farsa — Documentação Completa do MVP Backend em Django (TCC)

Este documento descreve integralmente a arquitetura, modelos, endpoints, regras de negócio e procedimentos de execução do backend **Python + Django 5 + Django REST Framework (DRF)** da plataforma **Fato ou Farsa — Plataforma de Verificação de Conteúdos do TikTok**.

---

## 1. Visão Geral da Arquitetura

O backend em Django foi desenvolvido para atender às exigências metodológicas de pesquisa acadêmica e Trabalho de Conclusão de Curso (TCC). Ele provê persistência relacional com Django ORM, endpoints RESTful padronizados, separação de camadas de serviço (business logic), coleta dinâmica sob demanda via **Apify (API v2)** e integração com Inteligência Artificial forense.

```
/ (Workspace Root)
│
├── manage.py                          # Utilitário central de comandos administrativos do Django
├── requirements.txt                   # Dependências Python (Django 5, DRF, requests, google-genai)
├── db.sqlite3                         # Banco de dados relacional SQLite do Django ORM
│
├── fato_backend/                      # Configurações do Projeto Central Django
│   ├── __init__.py
│   ├── settings.py                    # Configuração de apps, CORS, DRF, banco, Gemini e Apify
│   ├── urls.py                        # Roteamento raiz (/healthz, /admin/, /api/)
│   ├── wsgi.py                        # Ponto de entrada WSGI para servidores de produção
│   └── asgi.py                        # Ponto de entrada ASGI
│
└── verification/                      # App Principal de Auditoria e Verificação Forense
    ├── admin.py                       # Configuração avançada do Django Admin com inlines
    ├── apps.py                        # Registro do app VerificationConfig
    ├── models.py                      # Modelos relacionais (Profile, Video, Report, Claim, Source)
    ├── serializers.py                 # Serializadores DRF bidirecionais
    ├── urls.py                        # Roteador de endpoints REST (/api/status, /api/tiktok/investigations/, etc.)
    ├── views.py                       # Controllers/Views baseadas em @api_view
    ├── tests.py                       # Suíte completa de testes unitários e de integração Apify
    │
    └── services/                      # Camada de Serviços Desacoplados
        ├── apify_client.py            # Cliente HTTP Apify v2 (Bearer APIFY_API_TOKEN, polling, cache, erros)
        ├── apify_normalizer.py        # Normalização de datasets preservando 0 vs None e validação de alvo
        ├── apify_tiktok_profiles.py   # Parsing e coleta dinâmica de qualquer @perfil público
        ├── apify_tiktok_videos.py     # Parsing, anti-SSRF para links curtos e coleta de vídeo individual
        ├── tiktok_investigation.py    # Orquestrador assíncrono/síncrono com estágios de progresso
        ├── tiktok_service.py          # Fachada unificada via Apify + entrada manual sem métricas falsas
        ├── statistics_service.py      # Cálculos determinísticos, médias, medianas, IQR e taxas
        ├── fact_check_service.py      # Checagem de alegações com Base Forense Nacional e Gemini
        └── ai_analysis_service.py     # Classificação pericial nas 5 categorias oficiais pt-BR
```

---

## 2. Modelagem do Banco de Dados Relacional (Django ORM)

O banco de dados armazena o histórico completo das investigações realizadas, permitindo posterior análise estatística agregada para a pesquisa acadêmica.

### 2.1. `TikTokProfile` (Perfis e Criadores)
Armazena os metadados do criador auditado:
- `username`: Identificador único (@)
- `full_name`: Nome de exibição
- `avatar_url`: Imagem de perfil
- `is_verified`: Selo de verificação oficial do TikTok
- `followers_count`: Total de seguidores (`0` quando indisponível no payload)
- `following_count`: Total de contas seguidas
- `likes_received_count`: Total de curtidas recebidas no perfil
- `videos_count`: Total de vídeos publicados
- `biography`: Texto da bio
- `category`: Categoria temática
- `profile_url`: Link direto para o perfil

### 2.2. `TikTokVideo` (Publicações Individuais)
Armazena métricas públicas e transcrições dos vídeos:
- `video_id`: Identificador numérico do vídeo
- `profile`: Chave estrangeira (`ForeignKey`) para `TikTokProfile`
- `caption`: Legenda da publicação
- `transcript`: Transcrição da fala/áudio do vídeo (quando disponível no Actor ou enviada manualmente)
- `sound_title`: Título do som utilizado
- `views_count`: Contagem de visualizações/reproduções (plays)
- `likes_count`: Curtidas
- `comments_count`: Comentários
- `shares_count`: Compartilhamentos
- `is_outlier`: Flag booleana indicando desvio estatístico atípico
- `anomaly_score`: Pontuação de anomalia (0 a 100)

### 2.3. `InvestigationReport` (Dossiê de Investigação)
Registra o laudo pericial gerado a cada consulta:
- `report_id`: Código identificador do dossiê (`report_YYYYMMDD_HHMMSS`)
- `profile`: Chave estrangeira para `TikTokProfile`
- `data_source`: Fonte dos dados (`apify_api`, `sandbox_dataset`, `manual_input`)
- `is_demo`: Booleano identificando se foi executado com amostragem didática
- `sample_size`: Quantidade de vídeos auditados
- `average_views`: Média aritmética de visualizações
- `median_views`: Mediana de visualizações (resistente a outliers)
- `std_dev_views`: Desvio padrão
- `views_to_followers_ratio`: Relação percentual `(average_views / follower_count) * 100`
- `engagement_rate`: Taxa de engajamento percentual
- `overall_assessment`: Parecer final do modelo pericial
- `risk_score`: Score numérico de risco (0 a 100)
- `engine_used`: Identificação do motor utilizado (Gemini ou Base Forense)

### 2.4. `ClaimVerification` (Checagem Factual de Alegações)
Armazena afirmações isoladas extraídas do conteúdo:
- `report`: Vinculação ao dossiê
- `claim_text`: Texto da alegação analisada
- `category`: Área do conhecimento
- `verdict`: Veredito estrito entre as 6 categorias acadêmicas:
  1. *Confirmada pelas evidências consultadas*
  2. *Contradita pelas evidências consultadas*
  3. *Parcialmente correta ou fora de contexto*
  4. *Evidências conflitantes*
  5. *Não verificada*
  6. *Afirmação não verificável*
- `confidence_score`: Grau de certeza percentual
- `explanation`: Fundamentação técnica detalhada
- `scientific_consensus`: Consenso científico ou regulatório vigente

### 2.5. `EvidenceSource` (Fontes Institucionais de Evidência)
Referências primárias associadas à alegação checada (`name`, `title`, `url`, `quote`, `is_official`).

---

## 3. Catálogo de Endpoints REST (Django REST Framework)

Todos os endpoints operam sob o prefixo `/api/` e retornam respostas em JSON com suporte total a CORS.

### 3.1. `GET /api/status`
Diagnóstico e status de prontidão da infraestrutura:
```json
{
  "system": "Fato ou Farsa API Gateway (Django REST Framework Backend)",
  "version": "5.0.0 (Django Architecture / Apify)",
  "framework": "Django 5 + Django REST Framework",
  "platform": "TikTok",
  "database": "SQLite3 (Django ORM)",
  "gemini": {
    "configured": true,
    "model": "gemini-2.5-flash",
    "searchGroundingSupported": true,
    "mode": "active"
  },
  "tiktok": {
    "configured": false,
    "provider": "Apify",
    "exclusiveProvider": true,
    "mode": "awaiting_apify_configuration",
    "apiVersion": "Apify API v2",
    "investigationEndpoint": "/api/tiktok/investigations/",
    "statusEndpoint": "/api/integrations/apify/status/",
    "dynamicProfilesAndVideos": true
  }
}
```

### 3.2. `GET /api/integrations/apify/status/`
Retorna estado seguro da configuração Apify (`tokenConfigured`, `readyForProfiles`, `readyForVideos`, limites configuráveis e capacidades suportadas), sem expor `APIFY_API_TOKEN`.

### 3.3. `POST /api/tiktok/investigations/` e `GET /api/tiktok/investigations/<run_id>/`
Fluxo assíncrono/síncrono completo para investigar qualquer perfil público ou vídeo individual do TikTok via Apify:
- **Body (`POST`):** `{ "input": "@qualquer_perfil_ou_url", "mode": "auto" | "profile" | "video", "videoLimit": 10, "asyncMode": true, "includeFactCheck": true }`
- **Retorno (`POST`):** `{ "runId": "...", "status": "RUNNING" | "SUCCEEDED", "stage": "...", "stageLabel": "...", "mode": "profile" | "video" }`
- **Polling (`GET /<run_id>/`):** Atualiza o status do run no Apify (`GET /v2/actor-runs/{runId}`), coleta e normaliza os itens do dataset (`GET /v2/datasets/{datasetId}/items`) e executa checagem factual + análise pericial quando `includeFactCheck=true`.

### 3.4. `POST /api/analyze`
Executa a auditoria completa de um perfil/vídeo e persiste os dados no SQLite via Django ORM. Aceita payload direto (`profile`, `posts`, `statistics`) ou entrada de link/usuário + `manualTranscript`.

### 3.5. `POST /api/verify-claims`
Checagem pontual de alegações factuais contidas em legendas ou transcrições de vídeos (`caption`, `topic`, `profileName`).

### 3.6. `POST /api/calculate-stats`
Cálculo puro e determinístico de métricas agregadas (`average_views`, `median_views`, `std_dev_views`, `views_to_followers_ratio`, `engagement_rate`, `outlier_count` via IQR e `data_limitations`).

### 3.7. `POST /api/tiktok/profile`
Normalização de vídeos e perfil do TikTok a partir de URL ou `@username`, coletando dinamicamente via Apify (`apify_api`) ou operando sobre transcrição manual (`manual_input`).

### 3.8. `GET /api/history`
Consulta os dossiês e auditorias previamente gravados no banco de dados SQLite via Django ORM.

---

## 4. Instruções de Execução do Backend Django

### 4.1. Instalação de Dependências
```bash
pip install -r requirements.txt
```

### 4.2. Aplicação de Migrações do Banco de Dados
```bash
python manage.py migrate
```

### 4.3. Execução dos Testes Automatizados
```bash
python manage.py test verification -v 2
```

### 4.4. Inicialização do Servidor Django
```bash
python manage.py runserver 127.0.0.1:5001 --noreload
```

---

## 5. Fundamentação Teórica e Metodológica para o TCC

1. **Relação Visualizações sobre Seguidores:**
   - Fórmula: `(average_views / follower_count) * 100`
   - *Ressalva Metodológica:* Não reflete proporção de seguidores alcançados, dado que o algoritmo de recomendação do TikTok ("Para Você" / FYP) entrega conteúdos para usuários não seguidores.
2. **Classificação nos 5 Vereditos de Integridade:**
   - Previne termos sensacionalistas e garante imparcialidade conforme preceitos do Marco Civil da Internet (Lei 12.965/2014) e da Lei Geral de Proteção de Dados (LGPD).
3. **Separação Metodológica com Apify:**
   - O **Apify** é utilizado exclusivamente como camada de coleta dinâmica de dados públicos (sem contas fixas ou credenciais diretas do TikTok), preservando estritamente `0` vs `null` e mantendo o módulo de checagem factual totalmente independente das métricas de engajamento.
