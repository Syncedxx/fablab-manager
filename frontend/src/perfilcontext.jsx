import { createContext, useContext, useState } from 'react'

const PerfilContext = createContext(null)

function lerSessao() {
  try {
    const salvo = localStorage.getItem('sessao')
    return salvo ? JSON.parse(salvo) : null
  } catch {
    return null
  }
}

// Guarda o token e o usuário logado e compartilha com as telas
export function PerfilProvider({ children }) {
  const [sessao, setSessao] = useState(lerSessao)

  function entrar(token, usuario) {
    const nova = { token, usuario }
    try {
      localStorage.setItem('sessao', JSON.stringify(nova))
    } catch  {
      // localStorage indisponível: a sessão vale só até recarregar
    }
    setSessao(nova)
  }

  function sair() {
    try {
      localStorage.removeItem('sessao')
    } catch {
      // localStorage indisponível: a sessão vale só até recarregar
    }
    setSessao(null)
  }

  const valor = {
    perfil: sessao?.usuario?.perfil ?? null,
    usuario: sessao?.usuario ?? null,
    token: sessao?.token ?? null,
    entrar,
    sair,
  }

  return <PerfilContext.Provider value={valor}>{children}</PerfilContext.Provider>
}

// Permite acessar o perfil nas telas e componentes
// eslint-disable-next-line react-refresh/only-export-components
export function usePerfil() {
  const contexto = useContext(PerfilContext)

  if (!contexto) {
    throw new Error('usePerfil deve ser usado dentro de PerfilProvider')
  }

  return contexto
}