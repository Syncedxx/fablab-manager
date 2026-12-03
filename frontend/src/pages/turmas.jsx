import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'

export default function Turmas() {
  const { perfil } = usePerfil()
  const podeGerenciar = perfil === 'instrutor' || perfil === 'administrador'

  const [turmas, setTurmas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [aviso, setAviso] = useState('')

  const [codigo, setCodigo] = useState('')
  const [nome, setNome] = useState('')
  const [curso, setCurso] = useState('')
  const [periodoLetivo, setPeriodoLetivo] = useState('')
  const [salvando, setSalvando] = useState(false)

  const [turmaSelecionada, setTurmaSelecionada] = useState('')
  const [alunoId, setAlunoId] = useState('')
  const [matriculando, setMatriculando] = useState(false)

  async function carregarTurmas() {
    setCarregando(true)
    setErroCarga('')
    try {
      const dados = await api('/turmas')
      const lista = Array.isArray(dados) ? dados : []
      setTurmas(lista)
      if (lista.length > 0 && !turmaSelecionada) {
        setTurmaSelecionada(String(lista[0].id))
      }
    } catch (err) {
      setErroCarga(err.message || 'Não foi possível carregar as turmas.')
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregarTurmas()
  }, [])

  async function handleCriarTurma(event) {
    event.preventDefault()
    setErroCarga('')
    setAviso('')
    setSalvando(true)

    try {
      await api('/turmas', {
        method: 'POST',
        body: {
          codigo: codigo.trim(),
          nome: nome.trim(),
          curso: curso.trim(),
          periodo_letivo: periodoLetivo.trim()
        }
      })
      setCodigo('')
      setNome('')
      setCurso('')
      setPeriodoLetivo('')
      setAviso('Turma criada com sucesso.')
      await carregarTurmas()
    } catch (err) {
      setErroCarga(err.message || 'Erro ao criar turma.')
    } finally {
      setSalvando(false)
    }
  }

  async function handleMatricular(event) {
    event.preventDefault()
    if (!turmaSelecionada || !alunoId.trim()) return

    setErroCarga('')
    setAviso('')
    setMatriculando(true)

    try {
      await api(`/turmas/${turmaSelecionada}/matricular`, {
        method: 'POST',
        body: { aluno_id: Number(alunoId) }
      })
      setAlunoId('')
      setAviso('Aluno matriculado na turma.')
    } catch (err) {
      setErroCarga(err.message || 'Erro ao matricular aluno.')
    } finally {
      setMatriculando(false)
    }
  }

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">
      <header className="pb-4 border-b border-slate-200 flex flex-col gap-0.5">
        <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
          ACADÊMICO · TURMAS
        </p>
        <h1 className="text-2xl font-bold text-slate-900">
          Turmas e Matrículas
        </h1>
        <p className="text-xs text-slate-500">
          Gerencie turmas do laboratório e vincule alunos por ID de usuário.
        </p>
      </header>

      <div role="status" className="empty:hidden">
        {aviso && (
          <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3">
            {aviso}
          </p>
        )}
      </div>

      {erroCarga && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          {erroCarga}
        </p>
      )}

      {podeGerenciar && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleCriarTurma}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
          >
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Nova turma
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="turmaCodigo" className="text-xs font-semibold text-slate-700">
                  Código
                </label>
                <input
                  id="turmaCodigo"
                  type="text"
                  required
                  value={codigo}
                  onChange={e => setCodigo(e.target.value)}
                  placeholder="Ex.: TDS-2026-1"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="turmaPeriodo" className="text-xs font-semibold text-slate-700">
                  Período letivo
                </label>
                <input
                  id="turmaPeriodo"
                  type="text"
                  required
                  value={periodoLetivo}
                  onChange={e => setPeriodoLetivo(e.target.value)}
                  placeholder="Ex.: 2026.1"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="turmaNome" className="text-xs font-semibold text-slate-700">
                  Nome da turma
                </label>
                <input
                  id="turmaNome"
                  type="text"
                  required
                  value={nome}
                  onChange={e => setNome(e.target.value)}
                  placeholder="Ex.: Turma Manhã"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="turmaCurso" className="text-xs font-semibold text-slate-700">
                  Curso
                </label>
                <input
                  id="turmaCurso"
                  type="text"
                  required
                  value={curso}
                  onChange={e => setCurso(e.target.value)}
                  placeholder="Ex.: Técnico em DS"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={salvando}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-xl"
              >
                {salvando ? 'Salvando...' : 'Criar Turma'}
              </button>
            </div>
          </form>

          <form
            onSubmit={handleMatricular}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
          >
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Matricular aluno
            </h2>

            <div className="flex flex-col gap-1">
              <label htmlFor="matriculaTurma" className="text-xs font-semibold text-slate-700">
                Turma
              </label>
              <select
                id="matriculaTurma"
                value={turmaSelecionada}
                onChange={e => setTurmaSelecionada(e.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs bg-white outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione a turma</option>
                {turmas.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.codigo ? `${t.codigo} - ${t.nome}` : t.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="matriculaAlunoId" className="text-xs font-semibold text-slate-700">
                ID do aluno
              </label>
              <input
                id="matriculaAlunoId"
                type="number"
                min="1"
                required
                value={alunoId}
                onChange={e => setAlunoId(e.target.value)}
                placeholder="Ex.: 12"
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex justify-end pt-2 mt-auto">
              <button
                type="submit"
                disabled={matriculando}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold px-4 py-2 rounded-xl"
              >
                {matriculando ? 'Matriculando...' : 'Matricular'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Turmas cadastradas</caption>
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
            <tr>
              <th scope="col" className="p-4">Código</th>
              <th scope="col" className="p-4">Turma</th>
              <th scope="col" className="p-4">Curso</th>
              <th scope="col" className="p-4">Período</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {carregando && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-slate-500">
                  Carregando turmas...
                </td>
              </tr>
            )}
            {!carregando && turmas.length === 0 && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-slate-500">
                  Nenhuma turma cadastrada.
                </td>
              </tr>
            )}
            {turmas.map(turma => (
              <tr key={turma.id}>
                <td className="p-4 font-bold text-slate-800">{turma.codigo || '—'}</td>
                <td className="p-4 font-bold text-slate-800">{turma.nome}</td>
                <td className="p-4 text-slate-600">{turma.curso || '—'}</td>
                <td className="p-4 text-slate-500">{turma.periodo_letivo || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}