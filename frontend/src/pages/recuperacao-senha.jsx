import { useState } from 'react'
import { Link } from 'react-router-dom'

export default function RecuperacaoSenha() {
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    setErro('')

    if (!email.trim() || !email.includes('@')) {
      setErro('Informe um e-mail válido para registrar a orientação.')
      return
    }

    setEnviado(true)
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 text-slate-800 font-sans antialiased">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-0.5 border-b border-slate-100 pb-3">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            ACESSO DO LABORATÓRIO
          </p>
          <h1 className="text-xl font-bold text-slate-900">
            Recuperação de senha
          </h1>
          <p className="text-xs text-slate-500">
            A redefinição de senha é realizada pela coordenação ou administração do FabLab.
          </p>
        </div>

        {erro && (
          <p
            role="alert"
            className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
          >
            {erro}
          </p>
        )}

        {enviado ? (
          <div className="flex flex-col gap-4">
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex flex-col gap-1"
            >
              <p className="font-bold">Procure a coordenação do FabLab</p>
              <p>
                Informe o e-mail <strong>{email.trim()}</strong> a um administrador para solicitar a redefinição de senha.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEnviado(false)
                setEmail('')
              }}
              className="w-full rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Informar outro e-mail
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoEmailRecuperacao"
                className="text-xs font-semibold text-slate-700"
              >
                E-mail cadastrado
              </label>
              <input
                id="campoEmailRecuperacao"
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
                placeholder="nome@instituicao.edu.br"
                className="w-full border border-slate-200 rounded-lg p-2 text-xs text-slate-800 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2.5 transition-colors"
            >
              Ver orientação de redefinição
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-100 text-center">
          <Link
            to="/login"
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Voltar para o login
          </Link>
        </div>
      </div>
    </div>
  )
}