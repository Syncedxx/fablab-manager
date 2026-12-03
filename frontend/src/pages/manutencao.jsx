import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

function obterDataHoje() {
  const data = new Date()
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')

  return `${ano}-${mes}-${dia}`
}

function formatarData(valor) {
  return new Date(valor).toLocaleDateString('pt-BR')
}

const TIPOS = {
  preventiva: 'Preventiva',
  corretiva: 'Corretiva'
}

// Como cada status do banco aparece na tela
const STATUS = {
  agendada: { rotulo: 'Agendada', estilo: 'bg-blue-50 text-blue-700' },
  aberta: { rotulo: 'Problema aberto', estilo: 'bg-amber-50 text-amber-700' },
  em_andamento: { rotulo: 'Em andamento', estilo: 'bg-amber-50 text-amber-700' },
  concluida: { rotulo: 'Concluída', estilo: 'bg-emerald-50 text-emerald-700' },
  cancelada: { rotulo: 'Cancelada', estilo: 'bg-slate-100 text-slate-600' }
}

const RESULTADOS = {
  liberado: 'Equipamento liberado',
  mantido_indisponivel: 'Equipamento mantido indisponível'
}

// Transforma uma manutenção da API no formato usado na tela.
// "Atrasada" é calculada: agendada e com a data já vencida.
function prepararManutencao(item, agora) {
  const agendada = item.agendada_para ? Date.parse(item.agendada_para) : null

  return {
    id: item.id,
    equipamentoNome: item.equipamento_nome,
    tipo: item.tipo,
    status: item.status,
    descricao: item.descricao,
    resultado: item.resultado,
    resumo: item.resumo,
    executor: item.executor,
    aberta: ['agendada', 'aberta', 'em_andamento'].includes(item.status),
    atrasada:
      item.status === 'agendada' && agendada !== null && agendada < agora,
    agendadaMs: agendada,
    criadoMs: Date.parse(item.criado_em),
    concluidaMs: item.concluida_em ? Date.parse(item.concluida_em) : null,
    dataTexto: agendada
      ? formatarData(agendada)
      : formatarData(item.criado_em)
  }
}

function Manutencao() {
  const { perfil } = usePerfil()

  const equipe = perfil === 'instrutor' || perfil === 'administrador'

  const [hoje] = useState(() => obterDataHoje())

  // Dados que vêm da API
  const [manutencoes, setManutencoes] = useState([])
  const [equipamentos, setEquipamentos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')

  // Muda de valor para pedir os dados de novo depois de uma ação.
  const [versao, setVersao] = useState(0)

  const [filtro, setFiltro] = useState('abertas')
  const [aviso, setAviso] = useState('')

  // Popup de nova manutenção
  const [modalAberto, setModalAberto] = useState(false)
  const [equipamentoId, setEquipamentoId] = useState('')
  const [tipo, setTipo] = useState('corretiva')
  const [descricao, setDescricao] = useState('')
  const [dataAgendada, setDataAgendada] = useState(hoje)
  const [erroModal, setErroModal] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Janela de conclusão
  const [paraConcluir, setParaConcluir] = useState(null)
  const [resultado, setResultado] = useState('liberado')
  const [resumo, setResumo] = useState('')
  const [executor, setExecutor] = useState('')
  const [erroConclusao, setErroConclusao] = useState('')
  const [concluindo, setConcluindo] = useState(false)

  const botaoAbrirRef = useRef(null)
  const campoEquipamentoRef = useRef(null)
  const campoResultadoRef = useRef(null)

  // Busca os dados reais quando a tela abre e depois de cada ação.
  useEffect(() => {
    let ativo = true

    Promise.all([api('/manutencoes'), api('/equipamentos')])
      .then(([listaManutencoes, listaEquipamentos]) => {
        if (!ativo) return

        const agora = Date.now()

        setManutencoes(
          listaManutencoes.map(item => prepararManutencao(item, agora))
        )
        setEquipamentos(listaEquipamentos)
        setErroCarga('')
      })
      .catch(err => {
        if (ativo) setErroCarga(err.message)
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })

    return () => {
      ativo = false
    }
  }, [versao])

  // Esconde o aviso de sucesso depois de 8 segundos.
  useEffect(() => {
    if (!aviso) return

    const temporizador = setTimeout(() => {
      setAviso('')
    }, 8000)

    return () => clearTimeout(temporizador)
  }, [aviso])

  // Com o popup aberto: foca o primeiro campo e fecha com Esc.
  // Ao fechar, o foco volta para o botão que abriu.
  useEffect(() => {
    if (!modalAberto) return

    const botaoQueAbriu = botaoAbrirRef.current

    campoEquipamentoRef.current.focus()

    function aoApertarTecla(event) {
      if (event.key === 'Escape') {
        setModalAberto(false)
      }
    }

    window.addEventListener('keydown', aoApertarTecla)

    return () => {
      window.removeEventListener('keydown', aoApertarTecla)
      botaoQueAbriu.focus()
    }
  }, [modalAberto])

  // Com a janela de conclusão aberta: foca o primeiro campo e fecha com Esc.
  useEffect(() => {
    if (!paraConcluir) return

    const elementoQueAbriu = document.activeElement

    campoResultadoRef.current?.focus()

    function aoApertarTecla(event) {
      if (event.key === 'Escape') {
        setParaConcluir(null)
      }
    }

    window.addEventListener('keydown', aoApertarTecla)

    return () => {
      window.removeEventListener('keydown', aoApertarTecla)
      elementoQueAbriu?.focus?.()
    }
  }, [paraConcluir])

  const atrasadas = manutencoes.filter(item => item.atrasada).length

  const problemasAbertos = manutencoes.filter(
    item => item.tipo === 'corretiva' && item.aberta
  ).length

  const preventivasAgendadas = manutencoes.filter(
    item => item.tipo === 'preventiva' && item.status === 'agendada'
  ).length

  // Abertas: as atrasadas primeiro, depois por data. As demais: mais recentes primeiro.
  const manutencoesVisiveis = (() => {
    if (filtro === 'abertas') {
      return manutencoes
        .filter(item => item.aberta)
        .sort((a, b) => {
          if (a.atrasada !== b.atrasada) return a.atrasada ? -1 : 1

          return (a.agendadaMs ?? a.criadoMs) - (b.agendadaMs ?? b.criadoMs)
        })
    }

    if (filtro === 'concluidas') {
      return manutencoes
        .filter(item => !item.aberta)
        .sort((a, b) => (b.concluidaMs ?? b.criadoMs) - (a.concluidaMs ?? a.criadoMs))
    }

    return [...manutencoes].sort((a, b) => b.criadoMs - a.criadoMs)
  })()

  function abrirModal() {
    setErroModal('')
    setModalAberto(true)
  }

  function fecharModal() {
    setModalAberto(false)
    setErroModal('')
  }

  // Registra a manutenção na API.
  async function registrarManutencao(event) {
    event.preventDefault()

    setErroModal('')
    setEnviando(true)

    try {
      const corpo = {
        equipamento_id: Number(equipamentoId),
        tipo,
        descricao: descricao.trim()
      }

      // Fim do dia: a manutenção só fica atrasada depois da data escolhida.
      if (tipo === 'preventiva') {
        corpo.agendada_para = new Date(`${dataAgendada}T23:59:00`).toISOString()
      }

      const resposta = await api('/manutencoes', {
        method: 'POST',
        body: corpo
      })

      const equipamento = equipamentos.find(
        item => String(item.id) === equipamentoId
      )

      if (tipo === 'corretiva') {
        let texto = `Problema registrado. ${equipamento.nome} foi marcado como em manutenção.`

        if (resposta.reservas_futuras > 0) {
          texto += ` Atenção: existem ${resposta.reservas_futuras} reserva(s) futura(s) desta máquina para rever.`
        }

        setAviso(texto)
      } else {
        setAviso(
          `Manutenção preventiva de ${equipamento.nome} agendada para ${formatarData(corpo.agendada_para)}.`
        )
      }

      setEquipamentoId('')
      setTipo(equipe ? tipo : 'corretiva')
      setDescricao('')
      setDataAgendada(hoje)

      fecharModal()
      setVersao(atual => atual + 1)
    } catch (err) {
      setErroModal(err.message)
    } finally {
      setEnviando(false)
    }
  }

  function abrirConclusao(manutencao) {
    setResultado('liberado')
    setResumo('')
    setExecutor('')
    setErroConclusao('')
    setParaConcluir(manutencao)
  }

  // Conclui a manutenção na API.
  async function confirmarConclusao(event) {
    event.preventDefault()

    setErroConclusao('')
    setConcluindo(true)

    try {
      await api(`/manutencoes/${paraConcluir.id}/concluir`, {
        method: 'PATCH',
        body: {
          resultado,
          resumo: resumo.trim() || undefined,
          executor: executor.trim() || undefined
        }
      })

      setAviso(`Manutenção de ${paraConcluir.equipamentoNome} concluída.`)
      setParaConcluir(null)
      setVersao(atual => atual + 1)
    } catch (err) {
      setErroConclusao(err.message)
    } finally {
      setConcluindo(false)
    }
  }

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">

      {/* Cabeçalho */}
      <header className="flex justify-between items-center pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            CUIDADO COM AS MÁQUINAS
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Manutenção
          </h1>

          <p className="text-xs text-slate-500">
            Preventivas agendadas e problemas reportados nos equipamentos.
          </p>
        </div>

        <button
          type="button"
          ref={botaoAbrirRef}
          onClick={abrirModal}
          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl flex items-center gap-2"
        >
          <Icone nome="mais" className="w-4 h-4" />
          {equipe ? 'Nova manutenção' : 'Reportar problema'}
        </button>
      </header>

      {/* Aviso de sucesso (a área fica sempre na tela para o leitor de tela anunciar) */}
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
          Não foi possível carregar as manutenções: {erroCarga}
        </p>
      )}

      {/* Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

        <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-800">Atrasadas</p>

          <p className={`text-2xl font-bold ${atrasadas > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {atrasadas}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-800">Problemas abertos</p>

          <p className={`text-2xl font-bold ${problemasAbertos > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {problemasAbertos}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-800">Preventivas agendadas</p>

          <p className="text-2xl font-bold text-slate-900">
            {preventivasAgendadas}
          </p>
        </div>

      </div>

      {/* Filtro da tabela */}
      <div className="flex items-center gap-3">
        <label
          htmlFor="filtroManutencao"
          className="text-xs font-semibold text-slate-700"
        >
          Mostrar
        </label>

        <select
          id="filtroManutencao"
          value={filtro}
          onChange={event => setFiltro(event.target.value)}
          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
        >
          <option value="abertas">Em aberto</option>
          <option value="concluidas">Concluídas e canceladas</option>
          <option value="todas">Todas</option>
        </select>
      </div>

      {/* Tabela de manutenções */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Manutenções dos equipamentos</caption>

            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
              <tr>
                <th scope="col" className="p-4">Equipamento</th>
                <th scope="col" className="p-4">Tipo</th>
                <th scope="col" className="p-4">Descrição</th>
                <th scope="col" className="p-4">Data</th>
                <th scope="col" className="p-4">Status</th>
                <th scope="col" className="p-4">Ação</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {carregando && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-500">
                    Carregando manutenções...
                  </td>
                </tr>
              )}

              {!carregando && manutencoesVisiveis.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-500">
                    Nenhuma manutenção encontrada.
                  </td>
                </tr>
              )}

              {manutencoesVisiveis.map(item => {
                const status = item.atrasada
                  ? { rotulo: 'Atrasada', estilo: 'bg-rose-50 text-rose-700' }
                  : STATUS[item.status]

                return (
                  <tr key={item.id}>
                    <td className="p-4 font-semibold text-slate-800">
                      {item.equipamentoNome}
                    </td>

                    <td className="p-4">
                      {TIPOS[item.tipo] ?? item.tipo}
                    </td>

                    <td className="p-4 text-slate-500">
                      {item.descricao}

                      {item.status === 'concluida' && (
                        <span className="block text-[10px] mt-1">
                          {RESULTADOS[item.resultado] ?? item.resultado}
                          {item.executor && ` · por ${item.executor}`}
                          {item.resumo && ` · ${item.resumo}`}
                        </span>
                      )}
                    </td>

                    <td className="p-4">
                      {item.dataTexto}
                    </td>

                    <td className="p-4">
                      <span
                        className={`inline-block px-2 py-0.5 font-bold rounded-full text-[10px] ${status.estilo}`}
                      >
                        {status.rotulo}
                      </span>
                    </td>

                    <td className="p-4">
                      {equipe && item.aberta && (
                        <button
                          type="button"
                          onClick={() => abrirConclusao(item)}
                          aria-label={`Concluir manutenção de ${item.equipamentoNome}`}
                          className="text-blue-600 font-bold hover:underline"
                        >
                          Concluir
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Popup: nova manutenção */}
      <div
        className={`${modalAberto ? 'flex' : 'hidden'} fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tituloModalManutencao"
          className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
        >

          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <div>
              <h3
                id="tituloModalManutencao"
                className="font-bold text-slate-900 text-sm"
              >
                {equipe ? 'Nova manutenção' : 'Reportar problema'}
              </h3>

              <p className="text-[11px] text-slate-500">
                {tipo === 'corretiva'
                  ? 'O equipamento fica em manutenção até alguém concluir o reparo.'
                  : 'A manutenção fica agendada e gera alerta quando vence.'}
              </p>
            </div>

            <button
              type="button"
              onClick={fecharModal}
              aria-label="Fechar"
              className="text-slate-500 hover:text-slate-700 text-sm font-bold p-2"
            >
              <Icone nome="fechar" className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={registrarManutencao}
            className="flex flex-col gap-3"
          >

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoEquipamento"
                className="text-xs font-semibold text-slate-700"
              >
                Equipamento
              </label>

              <select
                id="campoEquipamento"
                ref={campoEquipamentoRef}
                value={equipamentoId}
                onChange={event => setEquipamentoId(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione o equipamento</option>

                {equipamentos.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.nome} ({item.codigo})
                  </option>
                ))}
              </select>
            </div>

            {equipe && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoTipo"
                  className="text-xs font-semibold text-slate-700"
                >
                  Tipo
                </label>

                <select
                  id="campoTipo"
                  value={tipo}
                  onChange={event => setTipo(event.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="corretiva">Corretiva (problema no equipamento)</option>
                  <option value="preventiva">Preventiva (agendada)</option>
                </select>
              </div>
            )}

            {tipo === 'preventiva' && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoDataManutencao"
                  className="text-xs font-semibold text-slate-700"
                >
                  Data da manutenção
                </label>

                <input
                  id="campoDataManutencao"
                  type="date"
                  min={hoje}
                  value={dataAgendada}
                  onChange={event => setDataAgendada(event.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoDescricaoManutencao"
                className="text-xs font-semibold text-slate-700"
              >
                {tipo === 'corretiva' ? 'O que aconteceu?' : 'O que será feito?'}
              </label>

              <textarea
                id="campoDescricaoManutencao"
                rows={3}
                maxLength={300}
                value={descricao}
                onChange={event => setDescricao(event.target.value)}
                required
                placeholder={
                  tipo === 'corretiva'
                    ? 'Ex.: bico entupido, a peça sai com falhas'
                    : 'Ex.: lubrificar os eixos e limpar a mesa'
                }
                className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div role="alert" className="empty:hidden">
              {erroModal && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg p-2">
                  {erroModal}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={fecharModal}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 font-medium"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={enviando}
                className="px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
              >
                {enviando ? 'Registrando...' : 'Registrar'}
              </button>
            </div>

          </form>
        </div>
      </div>

      {/* Janela de conclusão */}
      {paraConcluir && (
        <div className="flex fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tituloConclusao"
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
          >

            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3
                  id="tituloConclusao"
                  className="font-bold text-slate-900 text-sm"
                >
                  Concluir manutenção
                </h3>

                <p className="text-[11px] text-slate-500">
                  {paraConcluir.equipamentoNome} · {TIPOS[paraConcluir.tipo]}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setParaConcluir(null)}
                aria-label="Fechar"
                className="text-slate-500 hover:text-slate-700 text-sm font-bold p-2"
              >
                <Icone nome="fechar" className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={confirmarConclusao}
              className="flex flex-col gap-3"
            >

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoResultado"
                  className="text-xs font-semibold text-slate-700"
                >
                  Resultado
                </label>

                <select
                  id="campoResultado"
                  ref={campoResultadoRef}
                  value={resultado}
                  onChange={event => setResultado(event.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="liberado">Liberar o equipamento para uso</option>
                  <option value="mantido_indisponivel">Manter indisponível</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoExecutor"
                  className="text-xs font-semibold text-slate-700"
                >
                  Quem executou (opcional)
                </label>

                <input
                  id="campoExecutor"
                  type="text"
                  maxLength={100}
                  value={executor}
                  onChange={event => setExecutor(event.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoResumo"
                  className="text-xs font-semibold text-slate-700"
                >
                  Resumo do que foi feito (opcional)
                </label>

                <textarea
                  id="campoResumo"
                  rows={3}
                  maxLength={300}
                  value={resumo}
                  onChange={event => setResumo(event.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div role="alert" className="empty:hidden">
                {erroConclusao && (
                  <p className="text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg p-2">
                    {erroConclusao}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setParaConcluir(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 font-medium"
                >
                  Voltar
                </button>

                <button
                  type="submit"
                  disabled={concluindo}
                  className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60"
                >
                  {concluindo ? 'Concluindo...' : 'Concluir manutenção'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  )
}

export default Manutencao