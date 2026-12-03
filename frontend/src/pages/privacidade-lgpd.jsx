import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'

export default function PrivacidadeLGPD() {
  const { perfil } = usePerfil()
  const ehAdmin = perfil === 'administrador'

  const [versaoId, setVersaoId] = useState('1')
  const [tipoSolicitacao, setTipoSolicitacao] = useState('acesso')
  const [resumoIncidente, setResumoIncidente] = useState('')
  const [categoriasAfetadas, setCategoriasAfetadas] = useState('')
  const [acoesContencao, setAcoesContencao] = useState('')

  const [solicitacoesAdmin, setSolicitacoesAdmin] = useState([])
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')

  async function carregarSolicitacoesAdmin() {
    if (!ehAdmin) return
    try {
      const dados = await api('/privacidade/solicitacoes')
      setSolicitacoesAdmin(Array.isArray(dados) ? dados : [])
    } catch {
      setSolicitacoesAdmin([])
    }
  }

  useEffect(() => {
    carregarSolicitacoesAdmin()
  }, [ehAdmin])

  async function registrarCiencia(event) {
    event.preventDefault()
    setErro('')
    setAviso('')
    try {
      await api('/privacidade/ciencia', {
        method: 'POST',
        body: { versao_id: Number(versaoId) }
      })
      setAviso('Ciência do aviso de privacidade registrada.')
    } catch (err) {
      setErro(err.message || 'Erro ao registrar ciência.')
    }
  }

  async function enviarSolicitacaoTitular(event) {
    event.preventDefault()
    setErro('')
    setAviso('')
    try {
      await api('/privacidade/solicitacoes', {
        method: 'POST',
        body: { tipo: tipoSolicitacao }
      })
      setAviso('Solicitação do titular enviada.')
      await carregarSolicitacoesAdmin()
    } catch (err) {
      setErro(err.message || 'Erro ao enviar solicitação.')
    }
  }

  async function reportarIncidente(event) {
    event.preventDefault()
    setErro('')
    setAviso('')
    try {
      await api('/privacidade/incidentes', {
        method: 'POST',
        body: {
          resumo: resumoIncidente.trim(),
          categorias_afetadas: categoriasAfetadas.trim() || null,
          acoes_contencao: acoesContencao.trim() || null
        }
      })
      setResumoIncidente('')
      setCategoriasAfetadas('')
      setAcoesContencao('')
      setAviso('Incidente de privacidade registrado.')
    } catch (err) {
      setErro(err.message || 'Erro ao reportar incidente.')
    }
  }

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">
      <header className="pb-4 border-b border-slate-200 flex flex-col gap-0.5">
        <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
          LGPD · PRIVACIDADE E DADOS PESSOAIS
        </p>
        <h1 className="text-2xl font-bold text-slate-900">
          Central de Privacidade (LGPD)
        </h1>
        <p className="text-xs text-slate-500">
          Registre ciência de termos, solicite direitos de titular e reporte incidentes.
        </p>
      </header>

      <div role="status" className="empty:hidden">
        {aviso && (
          <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3">
            {aviso}
          </p>
        )}
      </div>

      {erro && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          {erro}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={registrarCiencia}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
        >
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Ciência do termo de privacidade
          </h2>
          <div className="flex flex-col gap-1">
            <label htmlFor="lgpdVersao" className="text-xs font-semibold text-slate-700">
              ID da versão do termo
            </label>
            <input
              id="lgpdVersao"
              type="number"
              min="1"
              required
              value={versaoId}
              onChange={e => setVersaoId(e.target.value)}
              className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="flex justify-end pt-2 mt-auto">
            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl"
            >
              Registrar Ciência
            </button>
          </div>
        </form>

        <form
          onSubmit={enviarSolicitacaoTitular}
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
        >
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Solicitação do titular
          </h2>
          <div className="flex flex-col gap-1">
            <label htmlFor="lgpdTipoSolicitacao" className="text-xs font-semibold text-slate-700">
              Tipo de solicitação
            </label>
            <select
              id="lgpdTipoSolicitacao"
              value={tipoSolicitacao}
              onChange={e => setTipoSolicitacao(e.target.value)}
              className="w-full border border-slate-200 rounded-lg p-2 text-xs bg-white outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="acesso">Acesso aos dados</option>
              <option value="correcao">Correção de dados</option>
              <option value="exclusao">Exclusão de dados</option>
            </select>
          </div>
          <div className="flex justify-end pt-2 mt-auto">
            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl"
            >
              Enviar Solicitação
            </button>
          </div>
        </form>
      </div>

      <form
        onSubmit={reportarIncidente}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
      >
        <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
          Reportar incidente de privacidade
        </h2>
        <div className="flex flex-col gap-1">
          <label htmlFor="lgpdResumo" className="text-xs font-semibold text-slate-700">
            Resumo do incidente
          </label>
          <input
            id="lgpdResumo"
            type="text"
            required
            value={resumoIncidente}
            onChange={e => setResumoIncidente(e.target.value)}
            placeholder="Descreva brevemente o ocorrido"
            className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="lgpdCategorias" className="text-xs font-semibold text-slate-700">
              Categorias afetadas (opcional)
            </label>
            <input
              id="lgpdCategorias"
              type="text"
              value={categoriasAfetadas}
              onChange={e => setCategoriasAfetadas(e.target.value)}
              placeholder="Ex.: e-mail, cadastro"
              className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="lgpdContencao" className="text-xs font-semibold text-slate-700">
              Ações de contenção (opcional)
            </label>
            <input
              id="lgpdContencao"
              type="text"
              value={acoesContencao}
              onChange={e => setAcoesContencao(e.target.value)}
              placeholder="Ex.: bloqueio de acesso, revisão de logs"
              className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl"
          >
            Registrar Incidente
          </button>
        </div>
      </form>

      {ehAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Solicitações de titulares (Administração)
            </h2>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th scope="col" className="p-4">Titular</th>
                <th scope="col" className="p-4">Tipo</th>
                <th scope="col" className="p-4">Recebida em</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {solicitacoesAdmin.length === 0 ? (
                <tr>
                  <td colSpan={3} className="p-6 text-center text-slate-500">
                    Nenhuma solicitação registrada.
                  </td>
                </tr>
              ) : (
                solicitacoesAdmin.map(item => (
                  <tr key={item.id}>
                    <td className="p-4 font-bold text-slate-800">
                      {item.titular_nome || `Usuário #${item.usuario_id}`}
                    </td>
                    <td className="p-4 text-slate-700">{item.tipo}</td>
                    <td className="p-4 text-slate-500">
                      {item.recebida_em
                        ? new Date(item.recebida_em).toLocaleString('pt-BR')
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}