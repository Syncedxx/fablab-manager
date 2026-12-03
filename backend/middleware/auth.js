const jwt = require('jsonwebtoken')
const pool = require('../db')

async function autenticar(req, res, next) {
  const cabecalho = req.headers.authorization || ''
  const [tipo, token] = cabecalho.split(' ')

  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ erro: 'Faça login para continuar.' })
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    const consulta = await pool.query(
      'SELECT id, perfil, ativo FROM usuarios WHERE id = $1',
      [payload.id]
    )
    const usuario = consulta.rows[0]

    if (!usuario || !usuario.ativo) {
      return res.status(401).json({ erro: 'Sessão inválida ou usuário inativo.' })
    }

    req.usuario = { id: usuario.id, perfil: usuario.perfil }
    next()
  } catch {
    res.status(401).json({ erro: 'Sessão inválida ou expirada.' })
  }
}

function exigirPerfil(...perfis) {
  return (req, res, next) => {
    if (!perfis.includes(req.usuario.perfil)) {
      return res.status(403).json({ erro: 'Você não tem permissão para isso.' })
    }
    next()
  }
}

module.exports = { autenticar, exigirPerfil }