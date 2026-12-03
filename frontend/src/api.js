const BASE = '/api'

export async function api(caminho, { method = 'GET', body } = {}) {
  let token = null
  try {
    token = JSON.parse(localStorage.getItem('sessao'))?.token
  } catch {
    // sem sessão salva: segue sem token
  }

  const temCorpo = body !== undefined && body !== null

  const resposta = await fetch(BASE + caminho, {
    method,
    cache: 'no-store',
    headers: {
      ...(temCorpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(temCorpo ? { body: JSON.stringify(body) } : {}),
  })

  if (resposta.status === 204) {
    return null
  }

  const dados = await resposta.json().catch(() => ({}))

  if (!resposta.ok) {
    // token vencido ou inválido em rota autenticada: limpa sessão e volta para o login
    if (resposta.status === 401 && token && !caminho.startsWith('/auth/')) {
      localStorage.removeItem('sessao')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }

    const mensagemPadrao =
      resposta.status === 429
        ? 'Muitas tentativas em pouco tempo. Aguarde um instante e tente novamente.'
        : 'Erro ao falar com o servidor.'

    throw new Error(dados.erro || mensagemPadrao)
  }

  return dados
}