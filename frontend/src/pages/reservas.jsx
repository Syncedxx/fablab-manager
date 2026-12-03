import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'
import { Link } from 'react-router-dom'

function obterDataHoje() {
  const data = new Date()
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')

  return `${ano}-${mes}-${dia}`
}

function formatarHora(valor) {
  return new Date(valor).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Cores de cada situação do equipamento
const ESTILOS_SITUACAO = {
  livre: 'bg-emerald-100 text-emerald-700',
  uso: 'bg-amber-100 text-amber-700',
  manutencao: 'bg-rose-100 text-rose-700',
  inativo: 'bg-slate-100 text-slate-600'
}

// Selo das reservas que não estão mais confirmadas
const STATUS_RESERVA = {
  cancelada: { rotulo: 'Cancelada', estilo: 'bg-slate-100 text-slate-600' },
  nao_compareceu: { rotulo: 'Não compareceu', estilo: 'bg-amber-100 text-amber-700' },
  concluida: { rotulo: 'Concluída', estilo: 'bg-blue-100 text-blue-700' }
}

// Situação atual de cada máquina.
// "Em uso" vem das reservas confirmadas que cobrem o momento atual.
function prepararEquipamento(item, reservas, agora) {
  let situacao = 'livre'
  let rotulo = 'Livre'

  if (item.status === 'inativo') {
    situacao = 'inativo'
    rotulo = 'Inativo'
  } else if (item.status === 'manutencao') {
    situacao = 'manutencao'
    rotulo = 'Manutenção'
  } else {
    const reservaAtual = reservas.find(
      reserva =>
        reserva.equipamento_id === item.id &&
        reserva.status === 'confirmada' &&
        Date.parse(reserva.inicio) <= agora &&
        agora < Date.parse(reserva.fim)
    )

    if (reservaAtual) {
      situacao = 'uso'
      rotulo = `Em uso até ${formatarHora(reservaAtual.fim)}`
    }
  }

  return {
    id: item.id,
    nome: item.nome,
    reservavel: item.status === 'disponivel',
    situacao,
    rotulo
  }
}

// Transforma uma reserva da API no formato usado na tela.
function prepararReserva(item, agora) {
  const inicio = new Date(item.inicio)
  const ehHoje = inicio.toDateString() === new Date(agora).toDateString()

  return {
    id: item.id,
    usuarioId: String(item.usuario_id),
    equipamentoNome: item.equipamento_nome,
    usuarioNome: item.usuario_nome,
    finalidade: item.finalidade,
    status: item.status,
    inicioMs: inicio.getTime(),
    futura: Date.parse(item.fim) >= agora,
    horario: `${formatarHora(item.inicio)} - ${formatarHora(item.fim)}`,
    dia: ehHoje ? 'Hoje' : inicio.toLocaleDateString('pt-BR')
  }
}

function Reservas() {
  const { usuario, perfil } = usePerfil()

  const [hoje] = useState(() => obterDataHoje())

  // Dados que vêm da API
  const [reservas, setReservas] = useState([])
  const [equipamentos, setEquipamentos] = useState([])
  const [projetos, setProjetos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')

  // Muda de valor para pedir os dados de novo depois de uma ação.
  const [versao, setVersao] = useState(0)

  const [filtro, setFiltro] = useState('proximas')
  const [aviso, setAviso] = useState('')

  // Popup de nova reserva
  const [modalAberto, setModalAberto] = useState(false)
  const [maquina, setMaquina] = useState('')
  const [data, setData] = useState(hoje)
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [finalidade, setFinalidade] = useState('')
  const [projeto, setProjeto] = useState('')
  const [erroModal, setErroModal] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Janela de cancelamento
  const [reservaParaCancelar, setReservaParaCancelar] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [erroAcao, setErroAcao] = useState('')

  // Guardam o botão que abre o popup e o primeiro campo dele.
  const botaoAbrirRef = useRef(null)
  const campoMaquinaRef = useRef(null)
  const campoMotivoRef = useRef(null)

  // Busca os dados reais quando a tela abre e depois de cada ação.
  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/reservas'),
      api('/equipamentos'),
      // Os projetos são opcionais na reserva: se falhar, a tela abre sem eles.
      api('/projetos').catch(() => [])
    ])
      .then(([listaReservas, listaEquipamentos, listaProjetos]) => {
        if (!ativo) return

        const agora = Date.now()

        setReservas(listaReservas.map(item => prepararReserva(item, agora)))
        setEquipamentos(
          listaEquipamentos.map(item =>
            prepararEquipamento(item, listaReservas, agora)
          )
        )
        setProjetos(listaProjetos)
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

  // Esconde o aviso de sucesso depois de 6 segundos.
  useEffect(() => {
    if (!aviso) return

    const temporizador = setTimeout(() => {
      setAviso('')
    }, 6000)

    return () => clearTimeout(temporizador)
  }, [aviso])

  // Com o popup aberto: foca o primeiro campo e fecha com Esc.
  // Ao fechar, o foco volta para o botão que abriu.
  useEffect(() => {
    if (!modalAberto) return

    const botaoQueAbriu = botaoAbrirRef.current

    campoMaquinaRef.current.focus()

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

  // Com a janela de cancelamento aberta: foca o campo e fecha com Esc.
  useEffect(() => {
    if (!reservaParaCancelar) return

    const elementoQueAbriu = document.activeElement

    campoMotivoRef.current?.focus()

    function aoApertarTecla(event) {
      if (event.key === 'Escape') {
        setReservaParaCancelar(null)
      }
    }

    window.addEventListener('keydown', aoApertarTecla)

    return () => {
      window.removeEventListener('keydown', aoApertarTecla)
      elementoQueAbriu?.focus?.()
    }
  }, [reservaParaCancelar])

  const equipeDoLab = perfil === 'instrutor' || perfil === 'administrador'

  // Só o dono da reserva, ou a equipe do laboratório, pode cancelar.
  function podeCancelar(reserva) {
    return (
      reserva.status === 'confirmada' &&
      reserva.futura &&
      (equipeDoLab || reserva.usuarioId === String(usuario?.id))
    )
  }

  const reservasVisiveis = (
    filtro === 'proximas'
      ? reservas
        .filter(reserva => reserva.status === 'confirmada' && reserva.futura)
        .sort((a, b) => a.inicioMs - b.inicioMs)
      : reservas
        .filter(
          reserva => !(reserva.status === 'confirmada' && reserva.futura)
        )
        .sort((a, b) => b.inicioMs - a.inicioMs)
  )

  function abrirModal() {
    setErroModal('')
    setModalAberto(true)
  }

  function fecharModal() {
    setModalAberto(false)
    setErroModal('')
  }

  // Envia a nova reserva para a API. O conflito de horário é decidido pelo banco.
  async function criarReserva(event) {
    event.preventDefault()

    setErroModal('')

    const inicioData = new Date(`${data}T${inicio}`)
    const fimData = new Date(`${data}T${fim}`)

    if (fimData <= inicioData) {
      setErroModal('O horário final precisa ser depois do inicial.')
      return
    }

    // Aceita até 5 minutos de tolerância para reservar "agora".
    if (inicioData.getTime() < Date.now() - 5 * 60 * 1000) {
      setErroModal('O horário de início já passou.')
      return
    }

    setEnviando(true)

    try {
      await api('/reservas', {
        method: 'POST',
        body: {
          equipamento_id: Number(maquina),
          projeto_id: projeto ? Number(projeto) : undefined,
          finalidade,
          inicio: inicioData.toISOString(),
          fim: fimData.toISOString()
        }
      })

      const equipamento = equipamentos.find(
        item => String(item.id) === maquina
      )

      setAviso(
        `Reserva confirmada: ${equipamento.nome}, ${data.split('-').reverse().join('/')} das ${inicio} às ${fim}.`
      )

      // Restaura os valores iniciais do formulário
      setMaquina('')
      setData(hoje)
      setInicio('')
      setFim('')
      setFinalidade('')
      setProjeto('')

      fecharModal()
      setVersao(atual => atual + 1)
    } catch (err) {
      setErroModal(err.message)
    } finally {
      setEnviando(false)
    }
  }

  function abrirCancelamento(reserva) {
    setMotivo('')
    setReservaParaCancelar(reserva)
  }

  // Cancela a reserva pela API.
  async function confirmarCancelamento() {
    const reserva = reservaParaCancelar

    setReservaParaCancelar(null)
    setErroAcao('')

    try {
      await api(`/reservas/${reserva.id}/cancelar`, {
        method: 'PATCH',
        body: { motivo_cancelamento: motivo.trim() || undefined }
      })

      setVersao(atual => atual + 1)
    } catch (err) {
      setErroAcao(err.message)
    }
  }

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">

      {/* Cabeçalho */}
      <header className="flex justify-between items-center pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/projetos"
            className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-3.5 py-2 rounded-xl transition-colors"
          >
            Projetos
          </Link>

          {(perfil === 'instrutor' || perfil === 'administrador') && (
            <Link
              to="/relatorios"
              className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-3.5 py-2 rounded-xl transition-colors"
            >
              Relatórios
            </Link>
          )}

          <button
            type="button"
            ref={botaoAbrirRef}
            onClick={abrirModal}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer"
          >
            <Icone nome="mais" className="w-4 h-4" />
            Nova Reserva
          </button>
        </div>
      </header>

      {/* Aviso de reserva confirmada (a área fica sempre na tela para o leitor de tela anunciar) */}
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
          Não foi possível carregar as reservas: {erroCarga}
        </p>
      )}

      {erroAcao && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          {erroAcao}
        </p>
      )}

      {/* Status rápido das máquinas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

        {!carregando && equipamentos.length === 0 && (
          <p className="text-xs text-slate-500 sm:col-span-3">
            Nenhum equipamento cadastrado. Cadastre em Equipamentos para poder reservar.
          </p>
        )}

        {equipamentos.map(equipamento => (
          <div
            key={equipamento.id}
            className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1"
          >
            <p className="font-bold text-slate-800">
              {equipamento.nome}
            </p>

            <span
              className={`inline-block px-2 py-0.5 font-bold rounded-full text-[10px] ${ESTILOS_SITUACAO[equipamento.situacao]}`}
            >
              {equipamento.rotulo}
            </span>
          </div>
        ))}

      </div>

      {/* Filtro da tabela */}
      <div className="flex items-center gap-3">
        <label
          htmlFor="filtroReservas"
          className="text-xs font-semibold text-slate-700"
        >
          Mostrar
        </label>

        <select
          id="filtroReservas"
          value={filtro}
          onChange={event => setFiltro(event.target.value)}
          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
        >
          <option value="proximas">Próximas reservas</option>
          <option value="anteriores">Anteriores e canceladas</option>
        </select>
      </div>

      {/* Tabela de agendamentos */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Agendamentos do laboratório</caption>

          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
            <tr>
              <th scope="col" className="p-4">Horário</th>
              <th scope="col" className="p-4">Máquina</th>
              <th scope="col" className="p-4">Reservado por</th>
              <th scope="col" className="p-4">Finalidade</th>
              <th scope="col" className="p-4">Ação</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {carregando && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  Carregando reservas...
                </td>
              </tr>
            )}

            {!carregando && reservasVisiveis.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  Nenhuma reserva encontrada.
                </td>
              </tr>
            )}

            {reservasVisiveis.map(reserva => {
              const selo = STATUS_RESERVA[reserva.status]

              return (
                <tr key={reserva.id}>
                  <td className="p-4 font-bold">
                    {reserva.horario}

                    <span className="block text-[10px] font-normal text-slate-500">
                      {reserva.dia}
                    </span>
                  </td>

                  <td className="p-4">
                    {reserva.equipamentoNome}

                    {selo && (
                      <span
                        className={`block w-fit mt-1 px-2 py-0.5 font-bold rounded-full text-[10px] ${selo.estilo}`}
                      >
                        {selo.rotulo}
                      </span>
                    )}
                  </td>

                  <td className="p-4">
                    {reserva.usuarioNome}
                  </td>

                  <td className="p-4 text-slate-500">
                    {reserva.finalidade}
                  </td>

                  <td className="p-4">
                    {podeCancelar(reserva) && (
                      <button
                        type="button"
                        onClick={() => abrirCancelamento(reserva)}
                        aria-label={`Cancelar reserva de ${reserva.equipamentoNome} das ${reserva.horario}`}
                        className="text-rose-600 font-bold hover:underline"
                      >
                        Cancelar
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>

        </table>
      </div>

      {/* Popup: nova reserva */}
      <div
        className={`${modalAberto ? 'flex' : 'hidden'} fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tituloModalReserva"
          className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
        >

          {/* Cabeçalho do modal */}
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <div>
              <h3
                id="tituloModalReserva"
                className="font-bold text-slate-900 text-sm"
              >
                Nova reserva
              </h3>

              <p className="text-[11px] text-slate-500">
                Escolha a máquina, a data e o horário.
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

          {/* Formulário */}
          <form
            onSubmit={criarReserva}
            className="flex flex-col gap-3"
          >

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoMaquina"
                className="text-xs font-semibold text-slate-700"
              >
                Máquina
              </label>

              <select
                id="campoMaquina"
                ref={campoMaquinaRef}
                value={maquina}
                onChange={event => setMaquina(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione a máquina</option>

                {equipamentos.map(equipamento => (
                  <option
                    key={equipamento.id}
                    value={equipamento.id}
                    disabled={!equipamento.reservavel}
                  >
                    {equipamento.nome}
                    {equipamento.situacao === 'manutencao' && ' (em manutenção)'}
                    {equipamento.situacao === 'inativo' && ' (inativo)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoData"
                className="text-xs font-semibold text-slate-700"
              >
                Data
              </label>

              <input
                id="campoData"
                type="date"
                min={hoje}
                value={data}
                onChange={event => setData(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoInicio"
                  className="text-xs font-semibold text-slate-700"
                >
                  Início
                </label>

                <input
                  id="campoInicio"
                  type="time"
                  value={inicio}
                  onChange={event => setInicio(event.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoFim"
                  className="text-xs font-semibold text-slate-700"
                >
                  Fim
                </label>

                <input
                  id="campoFim"
                  type="time"
                  value={fim}
                  onChange={event => setFim(event.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoFinalidade"
                className="text-xs font-semibold text-slate-700"
              >
                Finalidade
              </label>

              <input
                id="campoFinalidade"
                type="text"
                value={finalidade}
                onChange={event => setFinalidade(event.target.value)}
                required
                placeholder="Ex.: impressão da peça do protótipo"
                className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {projetos.length > 0 && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoProjeto"
                  className="text-xs font-semibold text-slate-700"
                >
                  Projeto (opcional)
                </label>

                <select
                  id="campoProjeto"
                  value={projeto}
                  onChange={event => setProjeto(event.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Sem projeto</option>

                  {projetos.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.titulo}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Aviso de conflito ou erro de horário */}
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
                {enviando ? 'Reservando...' : 'Confirmar'}
              </button>

            </div>

          </form>
        </div>
      </div>

      {/* Janela de cancelamento */}
      {reservaParaCancelar && (
        <div className="flex fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tituloCancelamento"
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
          >

            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3
                  id="tituloCancelamento"
                  className="font-bold text-slate-900 text-sm"
                >
                  Cancelar reserva
                </h3>

                <p className="text-[11px] text-slate-500">
                  {reservaParaCancelar.equipamentoNome} · {reservaParaCancelar.dia}, {reservaParaCancelar.horario}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setReservaParaCancelar(null)}
                aria-label="Fechar"
                className="text-slate-500 hover:text-slate-700 text-sm font-bold p-2"
              >
                <Icone nome="fechar" className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={event => {
                event.preventDefault()
                confirmarCancelamento()
              }}
              className="flex flex-col gap-3"
            >
              <p className="text-xs text-slate-600">
                O horário volta a ficar livre para outras pessoas.
              </p>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoMotivoCancelamento"
                  className="text-xs font-semibold text-slate-700"
                >
                  Motivo (opcional)
                </label>

                <input
                  id="campoMotivoCancelamento"
                  ref={campoMotivoRef}
                  type="text"
                  maxLength={200}
                  value={motivo}
                  onChange={event => setMotivo(event.target.value)}
                  placeholder="Ex.: imprevisto, não vou mais precisar"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReservaParaCancelar(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 font-medium"
                >
                  Voltar
                </button>

                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                >
                  Cancelar reserva
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  )
}

export default Reservas