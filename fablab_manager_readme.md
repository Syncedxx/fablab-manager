# FabLab Manager

Sistema de gestão de laboratório (**FabLab**) desenvolvido no contexto do **SENAI** para administrar equipamentos, reservas com prevenção de conflitos, inventário e movimentações de estoque, requisições de materiais, projetos, turmas, manutenções, alertas, trilha de auditoria e conformidade com a LGPD.

---

## Sumário

- [Visão Geral e Perfis de Acesso](#visão-geral-e-perfis-de-acesso)
- [Funcionalidades Principais](#funcionalidades-principais)
- [Arquitetura e Stack Tecnológica](#arquitetura-e-stack-tecnológica)
- [Segurança e Privacidade (LGPD)](#segurança-e-privacidade-lgpd)
- [Como Executar Localmente](#como-executar-localmente)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Estrutura do Projeto](#estrutura-do-projeto)

---

## Visão Geral e Perfis de Acesso

O **FabLab Manager** centraliza a rotina operacional e acadêmica do laboratório com controle de acesso baseado em perfil (`aluno`, `instrutor` e `administrador`):

- **Aluno (`aluno`)**: consulta equipamentos, inventário e projetos; cria reservas e solicita requisições de insumos; acompanha notificações; registra ciência de privacidade, solicitações de titular e incidentes LGPD.
- **Instrutor (`instrutor`)**: além das funções do aluno, cadastra equipamentos e insumos, avalia (aprova/recusa) e entrega requisições, gerencia turmas e matrículas, agenda/conclui manutenções e acessa relatórios de consumo e previsão de compras.
- **Administrador (`administrador`)**: possui acesso administrativo completo, incluindo gestão de usuários (criação, ativação/desativação), logs de auditoria e visualização de solicitações de titulares LGPD.

---

## Funcionalidades Principais

- **Autenticação e Sessão**: login e cadastro via JWT com senha hash em `bcryptjs`, verificação contínua de status ativo do usuário (`ativo = true`) e tela de orientação para recuperação de senha.
- **Equipamentos e Reservas**: cadastro de equipamentos com status (`disponivel`, `manutencao`, `inativo`) e intervalos de manutenção; reservas com validação de horários e proteção contra sobreposição/conflito no banco de dados.
- **Inventário, Requisições e Estoque**: controle de quantidade total, reservada e livre; fluxo completo de requisição (`pendente` → `aprovada` → `entregue`) com movimentações registradas em transação.
- **Projetos e Turmas**: cadastro de projetos vinculados a criadores e turmas, além de criação de turmas e matrícula de alunos.
- **Manutenções Preventivas e Corretivas**: registro de manutenções, atualização automática do status de disponibilidade/próxima manutenção e conclusão com liberação ou manutenção do bloqueio.
- **Alertas e Relatórios**: visão de insumos críticos, manutenções atrasadas, notificações do usuário e relatórios de movimentação/consumo.
- **Auditoria e LGPD**: registro de eventos críticos em trilha de auditoria e central de privacidade (ciência de termos, solicitações de acesso/correção/exclusão e registro de incidentes).

---

## Arquitetura e Stack Tecnológica

### Frontend
- **React** + **Vite**
- **React Router DOM** (rotas protegidas por autenticação e perfil)
- **Tailwind CSS**

### Backend
- **Node.js** + **Express**
- **PostgreSQL** (via **Supabase** / `pg`)
- **JWT (`jsonwebtoken`)** e **`bcryptjs`**
- **Segurança HTTP**: `helmet`, `cors` configurável, limite de payload JSON (`100kb`), `express-rate-limit` e validação de parâmetros/entradas.

---

## Segurança e Privacidade (LGPD)

- **Controle de acesso e sessão**: rotas protegidas por token Bearer, checagem de perfil (`exigirPerfil`) e bloqueio imediato de usuários desativados.
- **Proteção contra abusos e falhas**: limitadores de taxa (`rateLimit`) em rotas de autenticação e API, cabeçalhos de segurança com `helmet`, validação de identificadores inteiros positivos e respostas de erro sanitizadas sem expor detalhes internos de SQL.
- **LGPD**: endpoints e interface dedicados à ciência de versões de privacidade, solicitações do titular e registro de incidentes de privacidade.

---

## Como Executar Localmente

### 1. Clonar o repositório

```bash
git clone <url-do-repositorio>
cd <pasta-do-projeto>
```

### 2. Configurar e iniciar o Backend

```bash
cd backend # ou pasta correspondente da API
npm install
```

Crie o arquivo `.env` com base na seção de [Variáveis de Ambiente](#variáveis-de-ambiente) e execute o banco/migrations conforme o script SQL do projeto. Em seguida, inicie o servidor:

```bash
node index.js
```

### 3. Configurar e iniciar o Frontend

Em outro terminal, na pasta do frontend:

```bash
npm install
npm run dev
```

Acesse a URL exibida no terminal (geralmente `http://localhost:5173`).

---

## Variáveis de Ambiente

### Backend (`.env`)

```env
PORT=3000
DATABASE_URL=postgresql://usuario:senha@host:porta/banco
JWT_SECRET=gere_uma_chave_secreta_forte_aqui
CORS_ORIGIN=http://localhost:5173
```

> **Atenção:** nunca versione arquivos `.env` ou segredos reais no controle de versão.

---

## Estrutura do Projeto

```text
├── backend/
│   ├── db.js
│   ├── index.js
│   ├── middleware/
│   │   └── auth.js
│   └── routes/
│       └── auth.js
└── src/
    ├── App.jsx
    ├── api.js
    ├── perfilcontext.jsx
    ├── sidebar.jsx
    ├── icones.jsx
    └── pages/
        ├── login.jsx
        ├── cadastro.jsx
        ├── recuperacao-senha.jsx
        ├── dashboard-aluno.jsx
        ├── dashboard-instrutor.jsx
        ├── dashboard-administrador.jsx
        ├── equipamentos.jsx
        ├── inventario.jsx
        ├── reservas.jsx
        ├── pedidos.jsx
        ├── projetos.jsx
        ├── turmas.jsx
        ├── manutencao.jsx
        ├── relatorios.jsx
        ├── notificacoes.jsx
        ├── auditoria.jsx
        ├── privacidade-lgpd.jsx
        ├── privacidade.jsx
        ├── usuarios.jsx
        └── 403.jsx
```