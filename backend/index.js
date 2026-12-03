require('dotenv').config();
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');

const pool = require('./db');
const authRoutes = require('./routes/auth');
const { autenticar, exigirPerfil } = require('./middleware/auth');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET não definido. Configure no .env (local) ou nas variáveis da Vercel.');
}

const app = express();
app.use(helmet());

const origensPermitidas = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(origem => origem.trim()).filter(Boolean)
  : true;

app.use(cors({
  origin: origensPermitidas
}));
app.use(express.json({ limit: '100kb' }));

const limitadorAuth = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }
});

const limitadorApi = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Limite de requisições excedido.' }
});

app.use('/api/auth', limitadorAuth, authRoutes);
app.use('/api', limitadorApi);

// Nome usado pelas rotas abaixo; agora aponta para o middleware seguro
const verificarToken = autenticar;

function validarId(req, res, next) {
  const idNum = Number(req.params.id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    return res.status(400).json({ erro: 'ID inválido.' });
  }
  req.idNum = idNum;
  next();
}

// Grava trilha imutável na tabela logs_auditoria (Fase 3)
async function registrarAuditoria(client, { ator_id, acao, entidade_tipo, entidade_id, estado_anterior, estado_novo, motivo, detalhes }) {
  const db = client || pool;
  await db.query(
    `INSERT INTO logs_auditoria 
     (ator_id, acao, entidade_tipo, entidade_id, estado_anterior, estado_novo, motivo, detalhes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      ator_id || null,
      acao,
      entidade_tipo,
      entidade_id || null,
      estado_anterior || null,
      estado_novo || null,
      motivo || null,
      detalhes ? JSON.stringify(detalhes) : null
    ]
  );
}

// Administrador cria usuário (senha com bcrypt)
app.post('/api/usuarios', autenticar, exigirPerfil('administrador'), async (req, res) => {
  const { nome, email, senha, perfil } = req.body;

  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Preencha nome, e-mail e senha.' });
  }
  if (senha.length < 8) {
    return res.status(400).json({ erro: 'A senha precisa ter pelo menos 8 caracteres.' });
  }
  if (perfil && !['aluno', 'instrutor', 'administrador'].includes(perfil)) {
    return res.status(400).json({ erro: 'Perfil inválido.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const senhaHash = await bcrypt.hash(senha, 10);
    const result = await client.query(
      `INSERT INTO usuarios (nome, email, senha_hash, perfil)
       VALUES ($1, $2, $3, $4) RETURNING id, nome, email, perfil, ativo`,
      [nome, email.toLowerCase(), senhaHash, perfil || 'aluno']
    );
    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: 'usuario.criado',
      entidade_tipo: 'usuarios',
      entidade_id: result.rows[0].id,
      estado_novo: perfil || 'aluno'
    });
    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Este e-mail já está cadastrado.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível criar o usuário.' });
  } finally {
    client.release();
  }
});

// Administrador lista todos os usuários (nunca devolve senha_hash)
app.get('/api/usuarios', autenticar, exigirPerfil('administrador'), async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, nome, email, perfil, ativo FROM usuarios ORDER BY nome ASC'
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar usuários.' });
  }
});

// Administrador ativa ou desativa o acesso de um usuário
app.patch('/api/usuarios/:id', autenticar, exigirPerfil('administrador'), validarId, async (req, res) => {
  const id = req.idNum;
  const { ativo } = req.body;

  if (typeof ativo !== 'boolean') {
    return res.status(400).json({ erro: 'Informe "ativo" como verdadeiro ou falso.' });
  }
  if (id === Number(req.usuario.id) && ativo === false) {
    return res.status(400).json({ erro: 'Você não pode desativar a sua própria conta.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const atual = await client.query('SELECT ativo FROM usuarios WHERE id = $1', [id]);
    if (atual.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Usuário não encontrado.' });
    }

    const result = await client.query(
      `UPDATE usuarios SET ativo = $1 WHERE id = $2
       RETURNING id, nome, email, perfil, ativo`,
      [ativo, id]
    );

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: ativo ? 'usuario.ativado' : 'usuario.desativado',
      entidade_tipo: 'usuarios',
      entidade_id: id,
      estado_anterior: String(atual.rows[0].ativo),
      estado_novo: String(ativo)
    });

    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível atualizar o usuário.' });
  } finally {
    client.release();
  }
});

// FASE 1: PROJETOS

app.get('/api/projetos', verificarToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.*, u.nome AS criador_nome, t.nome AS turma_nome
      FROM projetos p
      JOIN usuarios u ON p.criado_por = u.id
      LEFT JOIN turmas t ON p.turma_id = t.id
      ORDER BY p.id DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar projetos.' });
  }
});

app.post('/api/projetos', verificarToken, async (req, res) => {
  const { codigo, titulo, descricao, turma_id } = req.body;
  if (!codigo || !String(codigo).trim() || !titulo || !String(titulo).trim()) {
    return res.status(400).json({ erro: 'Informe código e título do projeto.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO projetos (codigo, titulo, descricao, turma_id, criado_por)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [String(codigo).trim(), String(titulo).trim(), descricao || null, turma_id || null, req.usuario.id]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe um projeto com este código.' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ erro: 'Turma informada não encontrada.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível criar o projeto.' });
  }
});

// FASE 1: EQUIPAMENTOS E RESERVAS (Bloqueio GIST)

app.get('/api/equipamentos', verificarToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM equipamentos ORDER BY nome ASC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar equipamentos.' });
  }
});

app.post('/api/equipamentos', autenticar, exigirPerfil('instrutor', 'administrador'), async (req, res) => {
  const { codigo, nome, categoria, descricao, status, intervalo_manutencao_dias } = req.body;

  if (!codigo || !nome || !categoria) {
    return res.status(400).json({ erro: 'Informe código, nome e categoria.' });
  }

  if (status && !['disponivel', 'manutencao', 'inativo'].includes(status)) {
    return res.status(400).json({ erro: 'Status inválido.' });
  }

  const intervalo = intervalo_manutencao_dias ? Number(intervalo_manutencao_dias) : null;
  if (intervalo !== null && (!Number.isInteger(intervalo) || intervalo <= 0)) {
    return res.status(400).json({ erro: 'O intervalo de manutenção deve ser um número inteiro de dias.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO equipamentos
         (codigo, nome, categoria, descricao, status, intervalo_manutencao_dias, proxima_manutencao_em)
       VALUES
         ($1, $2, $3, $4, $5, $6::int,
          CASE WHEN $6::int IS NULL THEN NULL ELSE NOW() + ($6::int * INTERVAL '1 day') END)
       RETURNING *`,
      [
        String(codigo).trim(),
        String(nome).trim(),
        String(categoria).trim(),
        descricao || null,
        status || 'disponivel',
        intervalo
      ]
    );

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: 'equipamento.criado',
      entidade_tipo: 'equipamentos',
      entidade_id: result.rows[0].id,
      estado_novo: result.rows[0].status
    });

    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe um equipamento com este código.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível cadastrar o equipamento.' });
  } finally {
    client.release();
  }
});

app.get('/api/reservas', verificarToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*, e.nome AS equipamento_nome, u.nome AS usuario_nome, p.titulo AS projeto_titulo
      FROM reservas r
      JOIN equipamentos e ON r.equipamento_id = e.id
      JOIN usuarios u ON r.usuario_id = u.id
      LEFT JOIN projetos p ON r.projeto_id = p.id
      ORDER BY r.inicio DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar reservas.' });
  }
});

app.post('/api/reservas', verificarToken, async (req, res) => {
  const { equipamento_id, projeto_id, turma_id, finalidade, inicio, fim } = req.body;

  if (!equipamento_id || !finalidade || !inicio || !fim) {
    return res.status(400).json({ erro: 'Informe equipamento, finalidade, início e fim.' });
  }

  const dataInicio = new Date(inicio);
  const dataFim = new Date(fim);

  if (Number.isNaN(dataInicio.getTime()) || Number.isNaN(dataFim.getTime())) {
    return res.status(400).json({ erro: 'Datas inválidas.' });
  }
  if (dataFim <= dataInicio) {
    return res.status(400).json({ erro: 'O horário final precisa ser depois do inicial.' });
  }
  if (dataInicio.getTime() < Date.now() - 5 * 60 * 1000) {
    return res.status(400).json({ erro: 'O horário de início já passou.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const equipamento = await client.query(
      'SELECT status FROM equipamentos WHERE id = $1',
      [equipamento_id]
    );
    if (equipamento.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Equipamento não encontrado.' });
    }
    if (equipamento.rows[0].status !== 'disponivel') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        erro: 'Este equipamento não está disponível para reserva (em manutenção ou inativo).'
      });
    }

    const result = await client.query(
      `INSERT INTO reservas (equipamento_id, usuario_id, projeto_id, turma_id, finalidade, inicio, fim)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [equipamento_id, req.usuario.id, projeto_id || null, turma_id || null, finalidade, inicio, fim]
    );

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: 'reserva.criada',
      entidade_tipo: 'reservas',
      entidade_id: result.rows[0].id,
      estado_novo: 'confirmada'
    });

    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23P01') {
      return res.status(409).json({
        erro: 'Conflito de horário: este equipamento já está reservado neste período.'
      });
    }
    if (err.code === '23503') {
      return res.status(400).json({ erro: 'Equipamento, projeto ou turma inexistente.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível criar a reserva.' });
  } finally {
    client.release();
  }
});

app.patch('/api/reservas/:id/cancelar', verificarToken, validarId, async (req, res) => {
  const id = req.idNum;
  const { motivo_cancelamento } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const atual = await client.query(
      'SELECT usuario_id, status FROM reservas WHERE id = $1',
      [id]
    );
    if (atual.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Reserva não encontrada.' });
    }

    const reserva = atual.rows[0];
    const ehDono = String(reserva.usuario_id) === String(req.usuario.id);
    const ehEquipe = ['instrutor', 'administrador'].includes(req.usuario.perfil);

    if (!ehDono && !ehEquipe) {
      await client.query('ROLLBACK');
      return res.status(403).json({ erro: 'Você só pode cancelar as suas próprias reservas.' });
    }
    if (reserva.status !== 'confirmada') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Só é possível cancelar reservas confirmadas.' });
    }

    const result = await client.query(
      `UPDATE reservas SET status = 'cancelada', motivo_cancelamento = $1 
       WHERE id = $2 RETURNING *`,
      [motivo_cancelamento || 'Cancelada pelo usuário', id]
    );

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: 'reserva.cancelada',
      entidade_tipo: 'reservas',
      entidade_id: id,
      estado_anterior: 'confirmada',
      estado_novo: 'cancelada',
      motivo: motivo_cancelamento
    });

    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível cancelar a reserva.' });
  } finally {
    client.release();
  }
});

// FASE 1 & 2: INVENTÁRIO E MOVIMENTAÇÕES DE ESTOQUE

app.get('/api/inventario', verificarToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        id, codigo, nome, categoria, descricao, unidade,
        quantidade_total,
        quantidade_reservada,
        (quantidade_total - quantidade_reservada) AS quantidade_livre,
        estoque_minimo,
        ativo
      FROM insumos
      WHERE ativo = true
      ORDER BY nome ASC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar inventário.' });
  }
});

app.get('/api/movimentacoes', verificarToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.id, m.tipo, m.quantidade, m.motivo, m.ocorrido_em,
             i.nome AS insumo_nome, i.unidade,
             p.titulo AS projeto
      FROM movimentacoes_estoque m
      JOIN insumos i ON i.id = m.insumo_id
      LEFT JOIN requisicoes r ON r.id = m.requisicao_id
      LEFT JOIN projetos p ON p.id = r.projeto_id
      ORDER BY m.ocorrido_em DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar movimentações.' });
  }
});

app.post('/api/inventario', verificarToken, async (req, res) => {
  if (req.usuario.perfil === 'aluno') {
    return res.status(403).json({ erro: 'Sem permissão para cadastrar insumos.' });
  }
  const { codigo, nome, categoria, descricao, unidade, quantidade_total, estoque_minimo } = req.body;
  if (!codigo || !nome || !categoria || !unidade) {
    return res.status(400).json({ erro: 'Informe código, nome, categoria e unidade.' });
  }
  const qtdTotal = Number(quantidade_total ?? 0);
  const minEstoque = Number(estoque_minimo ?? 0);
  if (!Number.isFinite(qtdTotal) || qtdTotal < 0 || !Number.isFinite(minEstoque) || minEstoque < 0) {
    return res.status(400).json({ erro: 'Quantidades inválidas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO insumos (codigo, nome, categoria, descricao, unidade, quantidade_total, estoque_minimo)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [codigo, nome, categoria, descricao || null, unidade, qtdTotal, minEstoque]
    );
    const insumo = result.rows[0];

    if (qtdTotal > 0) {
      await client.query(
        `INSERT INTO movimentacoes_estoque (insumo_id, tipo, quantidade, motivo, realizado_por)
         VALUES ($1, 'entrada', $2, 'Cadastro inicial de estoque', $3)`,
        [insumo.id, qtdTotal, req.usuario.id]
      );
    }
    await client.query('COMMIT');
    res.status(201).json(insumo);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe um insumo com este código.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível cadastrar o insumo.' });
  } finally {
    client.release();
  }
});

// FASE 1 & 2: REQUISIÇÕES (Solicitar, Avaliar e Entregar)

app.get('/api/requisicoes', verificarToken, async (req, res) => {
  const soAsMinhas = req.usuario.perfil === 'aluno';

  try {
    const result = await pool.query(`
      SELECT 
        req.id, req.finalidade, req.status, req.comentario_avaliador, req.criado_em,
        u.nome AS solicitante,
        p.titulo AS projeto,
        COALESCE(
          json_agg(
            json_build_object(
              'item_id', ri.id,
              'insumo_id', i.id,
              'insumo_nome', i.nome,
              'unidade', i.unidade,
              'qtd_solicitada', ri.qtd_solicitada,
              'qtd_entregue', ri.qtd_entregue
            )
          ) FILTER (WHERE ri.id IS NOT NULL), '[]'
        ) AS itens
      FROM requisicoes req
      JOIN usuarios u ON req.usuario_id = u.id
      JOIN projetos p ON req.projeto_id = p.id
      LEFT JOIN requisicao_itens ri ON req.id = ri.requisicao_id
      LEFT JOIN insumos i ON ri.insumo_id = i.id
      WHERE ($1::boolean = false OR req.usuario_id = $2)
      GROUP BY req.id, u.nome, p.titulo
      ORDER BY req.criado_em DESC
    `, [soAsMinhas, req.usuario.id]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar requisições.' });
  }
});

app.post('/api/requisicoes', verificarToken, async (req, res) => {
  const { projeto_id, finalidade, itens } = req.body;

  const projetoId = Number(projeto_id);
  if (!Number.isInteger(projetoId) || projetoId <= 0 || !finalidade || !String(finalidade).trim()) {
    return res.status(400).json({ erro: 'Informe um projeto válido e a finalidade.' });
  }
  if (!Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({ erro: 'Informe pelo menos um insumo na requisição.' });
  }
  for (const item of itens) {
    const insumoId = Number(item.insumo_id);
    const qtd = Number(item.qtd_solicitada);
    if (!Number.isInteger(insumoId) || insumoId <= 0 || !Number.isFinite(qtd) || qtd <= 0) {
      return res.status(400).json({ erro: 'Item ou quantidade inválida na requisição.' });
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reqResult = await client.query(
      `INSERT INTO requisicoes (usuario_id, projeto_id, finalidade)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.usuario.id, projetoId, String(finalidade).trim()]
    );
    const novaRequisicao = reqResult.rows[0];

    for (const item of itens) {
      await client.query(
        `INSERT INTO requisicao_itens (requisicao_id, insumo_id, qtd_solicitada)
         VALUES ($1, $2, $3)`,
        [novaRequisicao.id, Number(item.insumo_id), Number(item.qtd_solicitada)]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ mensagem: 'Requisição criada com sucesso', requisicao: novaRequisicao });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23503') {
      return res.status(400).json({ erro: 'Projeto ou insumo informado não encontrado.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível criar a requisição.' });
  } finally {
    client.release();
  }
});

// Avaliar (Aprovar ou Recusar)
app.post('/api/requisicoes/:id/avaliar', verificarToken, validarId, async (req, res) => {
  if (req.usuario.perfil === 'aluno') {
    return res.status(403).json({ erro: 'Apenas instrutores ou administradores podem avaliar requisições.' });
  }

  const id = req.idNum;
  const { status, comentario_avaliador } = req.body;
  if (!['aprovada', 'recusada'].includes(status)) {
    return res.status(400).json({ erro: 'Status inválido. Use "aprovada" ou "recusada".' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updateReq = await client.query(
      `UPDATE requisicoes 
       SET status = $1, avaliador_id = $2, comentario_avaliador = $3, decidida_em = NOW()
       WHERE id = $4 AND status = 'pendente' RETURNING *`,
      [status, req.usuario.id, comentario_avaliador || null, id]
    );

    if (updateReq.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Requisição não encontrada ou já avaliada.' });
    }

    if (status === 'aprovada') {
      const itens = await client.query(
        'SELECT insumo_id, qtd_solicitada FROM requisicao_itens WHERE requisicao_id = $1',
        [id]
      );
      for (const item of itens.rows) {
        await client.query(
          `UPDATE insumos SET quantidade_reservada = quantidade_reservada + $1 WHERE id = $2`,
          [item.qtd_solicitada, item.insumo_id]
        );
      }
    }

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: `requisicao.${status}`,
      entidade_tipo: 'requisicoes',
      entidade_id: id,
      estado_anterior: 'pendente',
      estado_novo: status,
      motivo: comentario_avaliador
    });

    await client.query('COMMIT');
    res.json({ mensagem: `Requisição ${status} com sucesso!`, requisicao: updateReq.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23514') {
      return res.status(400).json({ erro: 'Estoque insuficiente para aprovar este pedido.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível avaliar a requisição.' });
  } finally {
    client.release();
  }
});

// Entregar material fisicamente (Baixa real no estoque + Movimentação)
app.post('/api/requisicoes/:id/entregar', verificarToken, validarId, async (req, res) => {
  if (req.usuario.perfil === 'aluno') {
    return res.status(403).json({ erro: 'Apenas instrutores ou administradores registram entregas.' });
  }

  const id = req.idNum;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const reqCheck = await client.query('SELECT status FROM requisicoes WHERE id = $1', [id]);
    if (reqCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Requisição não encontrada.' });
    }
    if (reqCheck.rows[0].status !== 'aprovada') {
      await client.query('ROLLBACK');
      return res.status(409).json({ erro: 'Apenas requisições aprovadas podem ser entregues.' });
    }

    const itens = await client.query(
      'SELECT id, insumo_id, qtd_solicitada FROM requisicao_itens WHERE requisicao_id = $1',
      [id]
    );

    for (const item of itens.rows) {
      const insumoResult = await client.query(
        `SELECT quantidade_total, quantidade_reservada
     FROM insumos
     WHERE id = $1
     FOR UPDATE`,
        [item.insumo_id]
      );

      if (insumoResult.rows.length === 0) {
        throw new Error('INSUMO_NAO_ENCONTRADO');
      }

      const { quantidade_total, quantidade_reservada } = insumoResult.rows[0];
      if (
        Number(quantidade_total) < Number(item.qtd_solicitada) ||
        Number(quantidade_reservada) < Number(item.qtd_solicitada)
      ) {
        throw new Error('SALDO_INSUFICIENTE');
      }

      await client.query(
        `UPDATE requisicao_itens SET qtd_entregue = $1 WHERE id = $2`,
        [item.qtd_solicitada, item.id]
      );

      await client.query(
        `UPDATE insumos
     SET quantidade_total = quantidade_total - $1,
         quantidade_reservada = quantidade_reservada - $1
     WHERE id = $2`,
        [item.qtd_solicitada, item.insumo_id]
      );

      await client.query(
        `INSERT INTO movimentacoes_estoque (insumo_id, requisicao_id, tipo, quantidade, motivo, realizado_por)
     VALUES ($1, $2, 'entrega', $3, 'Entrega de requisição aprovada', $4)`,
        [item.insumo_id, id, item.qtd_solicitada, req.usuario.id]
      );
    }

    const updated = await client.query(
      `UPDATE requisicoes SET status = 'entregue' WHERE id = $1 RETURNING *`,
      [id]
    );

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: 'requisicao.entregue',
      entidade_tipo: 'requisicoes',
      entidade_id: id,
      estado_anterior: 'aprovada',
      estado_novo: 'entregue'
    });

    await client.query('COMMIT');
    res.json({ mensagem: 'Materiais entregues e estoque atualizado!', requisicao: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.message === 'INSUMO_NAO_ENCONTRADO') {
      return res.status(404).json({ erro: 'Insumo da requisição não encontrado.' });
    }
    if (err.message === 'SALDO_INSUFICIENTE') {
      return res.status(409).json({ erro: 'Saldo ou reserva insuficiente para concluir a entrega.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível registrar a entrega.' });
  } finally {
    client.release();
  }
});

// FASE 2: TURMAS (Painel do Instrutor)

app.get('/api/turmas', verificarToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM turmas ORDER BY criado_em DESC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar turmas.' });
  }
});

app.post('/api/turmas', verificarToken, async (req, res) => {
  if (req.usuario.perfil === 'aluno') {
    return res.status(403).json({ erro: 'Alunos não podem criar turmas.' });
  }
  const { codigo, nome, curso, periodo_letivo } = req.body;
  if (!codigo || !nome || !curso || !periodo_letivo) {
    return res.status(400).json({ erro: 'Informe código, nome, curso e período letivo.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO turmas (codigo, nome, curso, periodo_letivo, criado_por)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [codigo, nome, curso, periodo_letivo, req.usuario.id]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Já existe uma turma com este código.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível criar a turma.' });
  }
});

app.post('/api/turmas/:id/matricular', verificarToken, validarId, async (req, res) => {
  if (req.usuario.perfil === 'aluno') {
    return res.status(403).json({ erro: 'Sem permissão para matricular alunos.' });
  }
  const id = req.idNum;
  const alunoId = Number(req.body.aluno_id);
  if (!Number.isInteger(alunoId) || alunoId <= 0) {
    return res.status(400).json({ erro: 'Informe um ID de aluno válido.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO turma_matriculas (turma_id, aluno_id) VALUES ($1, $2) RETURNING *`,
      [id, alunoId]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erro: 'Aluno já matriculado nesta turma.' });
    }
    if (err.code === '23503') {
      return res.status(400).json({ erro: 'Turma ou aluno não encontrado.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível matricular o aluno.' });
  }
});

// FASE 2: MANUTENÇÃO E CHECKLISTS

app.get('/api/manutencoes', verificarToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*, e.nome AS equipamento_nome
      FROM manutencoes m
      JOIN equipamentos e ON m.equipamento_id = e.id
      ORDER BY m.criado_em DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar manutenções.' });
  }
});

app.post('/api/manutencoes', verificarToken, async (req, res) => {
  const { equipamento_id, tipo, descricao, agendada_para } = req.body;
  const tipoManutencao = tipo || 'corretiva';
  const equipe = ['instrutor', 'administrador'].includes(req.usuario.perfil);
  const equipamentoId = Number(equipamento_id);

  if (!Number.isInteger(equipamentoId) || equipamentoId <= 0 || !descricao || !String(descricao).trim()) {
    return res.status(400).json({ erro: 'Informe um equipamento válido e a descrição.' });
  }
  if (!['preventiva', 'corretiva'].includes(tipoManutencao)) {
    return res.status(400).json({ erro: 'Tipo de manutenção inválido.' });
  }
  if (tipoManutencao === 'preventiva' && !equipe) {
    return res.status(403).json({ erro: 'Apenas instrutores ou administradores agendam manutenção preventiva.' });
  }
  if (tipoManutencao === 'preventiva' && !agendada_para) {
    return res.status(400).json({ erro: 'Informe a data da manutenção preventiva.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO manutencoes (equipamento_id, tipo, status, descricao, agendada_para, reportada_por, criada_por)
       VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING *`,
      [
        equipamentoId,
        tipoManutencao,
        tipoManutencao === 'preventiva' ? 'agendada' : 'aberta',
        String(descricao).trim(),
        agendada_para || null,
        req.usuario.id
      ]
    );

    let reservasFuturas = 0;

    if (tipoManutencao === 'corretiva') {
      await client.query(
        `UPDATE equipamentos SET status = 'manutencao' WHERE id = $1 AND status = 'disponivel'`,
        [equipamentoId]
      );

      const afetadas = await client.query(
        `SELECT COUNT(*)::int AS total FROM reservas
         WHERE equipamento_id = $1 AND status = 'confirmada' AND fim > NOW()`,
        [equipamentoId]
      );
      reservasFuturas = afetadas.rows[0].total;
    }

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: `manutencao.${tipoManutencao}.registrada`,
      entidade_tipo: 'manutencoes',
      entidade_id: result.rows[0].id,
      estado_novo: result.rows[0].status,
      motivo: String(descricao).trim()
    });

    await client.query('COMMIT');
    res.status(201).json({ ...result.rows[0], reservas_futuras: reservasFuturas });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23503') {
      return res.status(400).json({ erro: 'Equipamento inexistente.' });
    }
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível registrar a manutenção.' });
  } finally {
    client.release();
  }
});

app.patch('/api/manutencoes/:id/concluir', verificarToken, validarId, async (req, res) => {
  if (req.usuario.perfil === 'aluno') {
    return res.status(403).json({ erro: 'Apenas instrutores ou administradores concluem manutenções.' });
  }

  const id = req.idNum;
  const { resumo, executor } = req.body;
  const resultado = req.body.resultado || 'liberado';

  if (!['liberado', 'mantido_indisponivel'].includes(resultado)) {
    return res.status(400).json({ erro: 'Resultado inválido.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `UPDATE manutencoes 
       SET status = 'concluida', concluida_em = NOW(), resultado = $1, resumo = $2, executor = $3
       WHERE id = $4 AND status IN ('agendada', 'aberta', 'em_andamento')
       RETURNING *`,
      [resultado, resumo || null, executor || null, id]
    );

    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erro: 'Manutenção não encontrada ou já finalizada.' });
    }

    const manutencao = result.rows[0];

    if (resultado === 'liberado') {
      await client.query(
        `UPDATE equipamentos
         SET ultima_manutencao_em = NOW(),
             proxima_manutencao_em = CASE
               WHEN intervalo_manutencao_dias IS NULL THEN proxima_manutencao_em
               ELSE NOW() + (intervalo_manutencao_dias * INTERVAL '1 day')
             END,
             status = CASE
               WHEN status = 'inativo' THEN status
               WHEN EXISTS (
                 SELECT 1 FROM manutencoes
                 WHERE equipamento_id = $1 AND tipo = 'corretiva'
                   AND status IN ('aberta', 'em_andamento')
               ) THEN status
               ELSE 'disponivel'
             END
         WHERE id = $1`,
        [manutencao.equipamento_id]
      );
    } else {
      await client.query(
        `UPDATE equipamentos SET status = 'manutencao', ultima_manutencao_em = NOW()
         WHERE id = $1 AND status = 'disponivel'`,
        [manutencao.equipamento_id]
      );
    }

    await registrarAuditoria(client, {
      ator_id: req.usuario.id,
      acao: 'manutencao.concluida',
      entidade_tipo: 'manutencoes',
      entidade_id: id,
      estado_anterior: manutencao.tipo,
      estado_novo: resultado,
      motivo: resumo
    });

    await client.query('COMMIT');
    res.json(manutencao);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível concluir a manutenção.' });
  } finally {
    client.release();
  }
});

// FASE 2 & 3: ALERTAS (VIEWS) E NOTIFICAÇÕES

app.get('/api/alertas', verificarToken, async (req, res) => {
  try {
    const insumosCriticos = await pool.query('SELECT * FROM insumos_criticos');
    const manutencoesAtrasadas = await pool.query('SELECT * FROM manutencoes_atrasadas');
    const notificacoes = await pool.query(
      'SELECT * FROM notificacoes WHERE usuario_id = $1 ORDER BY criado_em DESC LIMIT 20',
      [req.usuario.id]
    );

    res.json({
      insumos_criticos: insumosCriticos.rows,
      manutencoes_atrasadas: manutencoesAtrasadas.rows,
      notificacoes: notificacoes.rows
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar alertas.' });
  }
});

// FASE 3: AUDITORIA AVANÇADA (Logs Imutáveis)

app.get('/api/auditoria', verificarToken, async (req, res) => {
  if (req.usuario.perfil !== 'administrador') {
    return res.status(403).json({ erro: 'Acesso restrito aos administradores.' });
  }
  try {
    const result = await pool.query(`
      SELECT l.*, u.nome AS ator_nome
      FROM logs_auditoria l
      LEFT JOIN usuarios u ON l.ator_id = u.id
      ORDER BY l.ocorrido_em DESC
      LIMIT 100
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar logs de auditoria.' });
  }
});

// FASE 4: PRIVACIDADE / LGPD

app.post('/api/privacidade/ciencia', verificarToken, async (req, res) => {
  const versaoId = Number(req.body.versao_id);
  if (!Number.isInteger(versaoId) || versaoId <= 0) {
    return res.status(400).json({ erro: 'Informe uma versão válida do termo.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO avisos_privacidade_ciencias (versao_id, usuario_id)
       VALUES ($1, $2) ON CONFLICT (versao_id, usuario_id) DO NOTHING RETURNING *`,
      [versaoId, req.usuario.id]
    );
    res.status(201).json({ mensagem: 'Ciência registrada com sucesso.', registro: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível registrar a ciência.' });
  }
});

app.post('/api/privacidade/solicitacoes', verificarToken, async (req, res) => {
  const { tipo } = req.body;
  if (!['acesso', 'correcao', 'exclusao'].includes(tipo)) {
    return res.status(400).json({ erro: 'Tipo de solicitação inválido.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO solicitacoes_titular (usuario_id, tipo)
       VALUES ($1, $2) RETURNING *`,
      [req.usuario.id, tipo]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível enviar a solicitação.' });
  }
});

app.get('/api/privacidade/solicitacoes', verificarToken, async (req, res) => {
  if (req.usuario.perfil !== 'administrador') {
    return res.status(403).json({ erro: 'Acesso restrito aos administradores.' });
  }
  try {
    const result = await pool.query(`
      SELECT s.*, u.nome AS titular_nome, u.email AS titular_email
      FROM solicitacoes_titular s
      LEFT JOIN usuarios u ON s.usuario_id = u.id
      ORDER BY s.recebida_em DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: 'Erro ao buscar solicitações.' });
  }
});

app.post('/api/privacidade/incidentes', verificarToken, async (req, res) => {
  const { resumo, categorias_afetadas, acoes_contencao } = req.body;
  if (!resumo || !String(resumo).trim()) {
    return res.status(400).json({ erro: 'Informe o resumo do incidente.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO incidentes_privacidade (resumo, categorias_afetadas, acoes_contencao, reportado_por)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [String(resumo).trim(), categorias_afetadas || null, acoes_contencao || null, req.usuario.id]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(400).json({ erro: 'Não foi possível registrar o incidente.' });
  }
});

// INICIALIZAÇÃO DO SERVIDOR

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor FabLab Manager rodando na porta ${PORT}`);
});

module.exports = app;