import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

export default function Projetos() {
  const { usuario } = usePerfil()
  const [projetos, setProjetos] = useState([])
  const [turmas, setTurmas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [aviso, setAviso] = useState('')

  const [codigo, setCodigo] = useState('')
  const [titulo, setTitulo] = useState('')
  const [descricao, setDescricao] = useState('')
  const [turmaId, setTurmaId] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function carregarDados() {
    setCarregando(true)
    setErroCarga('')
    try {
      const [dadosProjetos, dadosTurmas] = await Promise.all([
        api('/projetos'),
        api('/turmas').catch(() => [])
      ])
      setProjetos(Array.isArray(dadosProjetos) ? dadosProjetos : [])
      setTurmas(Array.isArray(dadosTurmas) ? dadosTurmas : [])
    } catch (err) {
      setErroCarga(err.message || 'Não foi possível carregar os projetos.')
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarDados()
  }, [])

  useEffect(() => {
    if (!aviso) return
    const temporizador = setTimeout(() => setAviso(''), 6000)
    return () => clearTimeout(temporizador)
  }, [aviso])

  async function handleCriarProjeto(event) {
    event.preventDefault()
    setErroCarga('')
    setAviso('')

    if (!codigo.trim() || !titulo.trim()) {
      setErroCarga('Informe o código e o título do projeto.')
      return
    }

    setSalvando(true)
    try {
      await api('/projetos', {
        method: 'POST',
        body: {
          codigo: codigo.trim(),
          titulo: titulo.trim(),
          descricao: descricao.trim() || null,
          turma_id: turmaId ? Number(turmaId) : null
        }
      })

      setCodigo('')
      setTitulo('')
      setDescricao('')
      setTurmaId('')
      setAviso('Projeto cadastrado com sucesso.')
      await carregarDados()
    } catch (err) {
      setErroCarga(err.message || 'Erro ao criar projeto.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">

      {/* Cabeçalho */}
      <header className="flex flex-wrap justify-between items-center gap-4 pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            LABORATÓRIO · PROJETOS
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Projetos
          </h1>

          <p className="text-xs text-slate-500">
            Cadastre e consulte os projetos vinculados a reservas e requisições.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700">
          <Icone nome="documento" className="w-4 h-4 text-blue-600" />
          {projetos.length} {projetos.length === 1 ? 'projeto' : 'projetos'}
        </span>
      </header>

      {/* Avisos */}
      <div role="status" className="empty:hidden">
        {aviso && (
          <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3">
            {aviso}
          </p>
        )}
      </div>

      {/* Erros */}
      {erroCarga && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          {erroCarga}
        </p>
      )}

      {/* Formulário de novo projeto */}
      <form
        onSubmit={handleCriarProjeto}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4"
      >
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-sm font-bold text-slate-900">
            Novo projeto
          </h2>
          <p className="text-[11px] text-slate-500">
            Escolha o código, o título e, se desejar, a turma ou descrição.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="campoCodigoProjeto" className="text-xs font-semibold text-slate-700">
              Código
            </label>
            <input
              id="campoCodigoProjeto"
              type="text"
              value={codigo}
              onChange={event => setCodigo(event.target.value)}
              required
              placeholder="Ex.: PRJ-01"
              className="w-full border border-slate-200 rounded-lg p-2 text-xs text-slate-800 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="sm:col-span-2 flex flex-col gap-1">
            <label htmlFor="campoTituloProjeto" className="text-xs font-semibold text-slate-700">
              Título
            </label>
            <input
              id="campoTituloProjeto"
              type="text"
              value={titulo}
              onChange={event => setTitulo(event.target.value)}
              required
              placeholder="Ex.: Braço robótico articulado"
              className="w-full border border-slate-200 rounded-lg p-2 text-xs text-slate-800 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="campoTurmaProjeto" className="text-xs font-semibold text-slate-700">
              Turma (opcional)
            </label>
            <select
              id="campoTurmaProjeto"
              value={turmaId}
              onChange={event => setTurmaId(event.target.value)}
              className="w-full border border-slate-200 rounded-lg p-2 text-xs text-slate-700 bg-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
            >
              <option value="">Sem turma vinculada</option>
              {turmas.map(turma => (
                <option key={turma.id} value={turma.id}>
                  {turma.codigo ? `${turma.codigo} - ${turma.nome}` : turma.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="campoDescricaoProjeto" className="text-xs font-semibold text-slate-700">
              Descrição (opcional)
            </label>
            <input
              id="campoDescricaoProjeto"
              type="text"
              value={descricao}
              onChange={event => setDescricao(event.target.value)}
              placeholder="Resumo do objetivo ou insumos previstos"
              className="w-full border border-slate-200 rounded-lg p-2 text-xs text-slate-800 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <span className="text-xs text-slate-500">
            {usuario?.nome ? `Responsável: ${usuario.nome}` : ''}
          </span>

          <button
            type="submit"
            disabled={salvando}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors"
          >
            {salvando ? 'Salvando...' : 'Criar Projeto'}
          </button>
        </div>
      </form>

      {/* Tabela de projetos */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Projetos cadastrados no laboratório</caption>

          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
            <tr>
              <th scope="col" className="p-4">Código</th>
              <th scope="col" className="p-4">Projeto</th>
              <th scope="col" className="p-4">Turma</th>
              <th scope="col" className="p-4">Criado por</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {carregando && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-slate-500">
                  Carregando projetos...
                </td>
              </tr>
            )}

            {!carregando && projetos.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-slate-500">
                  Nenhum projeto cadastrado.
                </td>
              </tr>
            )}

            {projetos.map(projeto => (
              <tr key={projeto.id}>
                <td className="p-4 font-bold text-slate-800 whitespace-nowrap">
                  {projeto.codigo || '—'}
                </td>

                <td className="p-4">
                  <p className="font-bold text-slate-800">{projeto.titulo}</p>
                  {projeto.descricao && (
                    <p className="text-[11px] text-slate-500 mt-0.5">{projeto.descricao}</p>
                  )}
                </td>

                <td className="p-4 text-slate-700">
                  {projeto.turma_nome || '—'}
                </td>

                <td className="p-4 text-slate-700">
                  {projeto.criador_nome || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  )
}