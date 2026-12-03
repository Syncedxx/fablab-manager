import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePerfil } from '../perfilcontext.jsx'
import { api } from '../api.js'
import { Icone } from '../icones.jsx'

// ACESSO DE DEMONSTRAÇÃO
// Os atalhos só aparecem se existir VITE_DEMO_SENHA no arquivo frontend/.env.local
// (esse arquivo não vai para o GitHub). Na Vercel a variável não existe,
// então o site publicado não mostra os atalhos.
// Troque os e-mails abaixo por contas que existam no banco com o perfil indicado.
const SENHA_DEMO = import.meta.env.VITE_DEMO_SENHA

const CONTAS_DEMO = [
  { perfil: 'aluno', rotulo: 'Aluno', email: 'joao@fablab.com' },
  { perfil: 'instrutor', rotulo: 'Professor', email: 'carla@fablab.com' },
  { perfil: 'administrador', rotulo: 'Administrador', email: 'admin@fablab.com' }
]

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  const { entrar } = usePerfil()
  const navigate = useNavigate()

  // Faz o login de verdade na API e guarda o token
  async function autenticar(emailLogin, senhaLogin) {
    setErro('')
    setCarregando(true)

    try {
      const dados = await api('/auth/login', {
        method: 'POST',
        body: { email: emailLogin, senha: senhaLogin }
      })

      entrar(dados.token, dados.usuario)
      navigate(`/dashboard-${dados.usuario.perfil}`)
    } catch (err) {
      setErro(err.message)
    } finally {
      setCarregando(false)
    }
  }

  function entrarNoSistema(ev) {
    ev.preventDefault()
    autenticar(email, senha)
  }

  return (
    <main className="min-h-screen bg-slate-100 font-sans antialiased">
      <div id="geral" className="flex min-h-screen">

        {/* Painel Esquerdo */}
        <div
          id="painelEsquerda"
          className="hidden lg:flex flex-col gap-8 justify-center items-center w-1/2 p-12 bg-blue-950 text-white border-r border-blue-900"
        >

          <div className="w-full max-w-md flex flex-col gap-8">

            <div id="logo" className="flex flex-col gap-0.5">
              <p className="text-xl font-bold tracking-wide text-white">
                FabLab Manager
              </p>

              <p className="text-xs font-semibold text-blue-300 uppercase tracking-wider">
                SENAI — SISTEMA DE GESTÃO
              </p>
            </div>

            <div id="infoEsq" className="flex flex-col gap-5">
              <p className="text-3xl font-bold text-white leading-tight">
                Laboratório Digital<br />de Fabricação
              </p>

              <p className="text-blue-200 text-sm leading-relaxed">
                Gerencie inventário, reservas de equipamentos e requisições de insumos em uma plataforma
                integrada.
              </p>

              <ul className="recursos flex flex-col gap-3 text-sm text-blue-100 mt-2">
                <li className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-blue-900/80 p-1.5 rounded text-blue-300 text-xs"
                  >
                    <Icone nome="pacote" className="w-4 h-4" />
                  </span>
                  Controle de estoque em tempo real
                </li>

                <li className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-blue-900/80 p-1.5 rounded text-blue-300 text-xs"
                  >
                    <Icone nome="impressora" className="w-4 h-4" />
                  </span>
                  Reserva de impressoras 3D, laser e CNC
                </li>

                <li className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-blue-900/80 p-1.5 rounded text-blue-300 text-xs"
                  >
                    <Icone nome="check" className="w-4 h-4" />
                  </span>
                  Fluxo de aprovação de requisições
                </li>

                <li className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-blue-900/80 p-1.5 rounded text-blue-300 text-xs"
                  >
                    <Icone nome="sino" className="w-4 h-4" />
                  </span>
                  Alertas de manutenção e estoque crítico
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Painel Direito */}
        <div
          id="painelDireita"
          className="w-full lg:w-1/2 min-h-screen bg-slate-50 p-6 md:p-12 flex flex-col justify-center items-center"
        >

          <div className="w-full max-w-sm space-y-6">

            <div id="textoIntro">
              <h1 className="text-2xl font-bold text-slate-900">
                Acesse o sistema
              </h1>

              <p className="text-xs text-slate-500 mt-1">
                Insira seu e-mail e senha para entrar.
              </p>
            </div>

            {/* Formulário */}
            <form
              id="formulario"
              className="space-y-4"
              onSubmit={entrarNoSistema}
            >

              <div className="campos flex flex-col gap-1">
                <label
                  htmlFor="txtemail"
                  className="text-xs font-semibold text-slate-700"
                >
                  E-mail institucional
                </label>

                <input
                  type="email"
                  id="txtemail"
                  name="email"
                  autoComplete="email"
                  placeholder="usuario@aluno.senai.br"
                  value={email}
                  onChange={(ev) => setEmail(ev.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                />
              </div>

              <div className="campos flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <label
                    htmlFor="txtsenha"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Senha
                  </label>

                  <Link
                    to="/recuperacao-senha"
                    className="text-xs text-blue-600 hover:underline font-medium"
                  >
                    Esqueci minha senha
                  </Link>
                </div>

                <input
                  type="password"
                  id="txtsenha"
                  name="senha"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={senha}
                  onChange={(ev) => setSenha(ev.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white"
                />
              </div>

              {erro && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {erro}
                </p>
              )}

              <button
                type="submit"
                disabled={carregando}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors shadow-sm cursor-pointer disabled:opacity-60"
              >
                {carregando ? 'Entrando...' : 'Entrar no sistema'}
              </button>

            </form>

            <div className="text-center pt-4 border-t border-slate-200 mt-4">
              <p className="text-xs text-slate-600 p-4">
                Não possui uma conta?{' '}
                <Link
                  to="/cadastro"
                  className="text-blue-600 hover:underline font-semibold"
                >
                  Fazer Cadastro
                </Link>
              </p>

              {/* Atalhos Demo (só aparecem com VITE_DEMO_SENHA configurada) */}
              {SENHA_DEMO && (
                <div
                  id="demonstracao"
                  role="group"
                  aria-labelledby="tituloDemonstracao"
                  className="border border-slate-200 rounded-xl p-3 text-center bg-white"
                >
                  <p
                    id="tituloDemonstracao"
                    className="text-[10px] font-bold text-slate-500 tracking-wider mb-2 uppercase"
                  >
                    ACESSO DE DEMONSTRAÇÃO
                  </p>

                  <div className="grid grid-cols-3 gap-2">
                    {CONTAS_DEMO.map((conta) => (
                      <button
                        key={conta.perfil}
                        type="button"
                        disabled={carregando}
                        onClick={() => autenticar(conta.email, SENHA_DEMO)}
                        aria-label={`Entrar como ${conta.rotulo} (demonstração)`}
                        className="py-1.5 px-2 text-xs text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg font-medium transition-colors border border-blue-100 disabled:opacity-60"
                      >
                        {conta.rotulo}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Política de Privacidade */}
              <p className="text-[10px] text-slate-500 mt-4">
                <Link to="/privacidade" className="hover:underline">
                  Política de Privacidade
                </Link>
              </p>

            </div>
          </div>
        </div>
      </div>
    </main>
  )
}