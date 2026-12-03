import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

// Abreviações das unidades guardadas no banco
const UNIDADES = {
  unidade: 'un.',
  grama: 'g',
  metro: 'm',
  mililitro: 'ml'
}

// Como cada status do banco aparece na tela
const STATUS = {
  pendente: {
    rotulo: 'Aguardando',
    estilo: 'bg-amber-50 text-amber-700 border-amber-200/60'
  },
  aprovada: {
    rotulo: 'Aprovado',
    estilo: 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
  },
  entrega_parcial: {
    rotulo: 'Entrega parcial',
    estilo: 'bg-blue-50 text-blue-700 border-blue-200/60'
  },
  entregue: {
    rotulo: 'Entregue',
    estilo: 'bg-blue-50 text-blue-700 border-blue-200/60'
  },
  recusada: {
    rotulo: 'Recusado',
    estilo: 'bg-rose-50 text-rose-700 border-rose-200/60'
  },
  cancelada: {
    rotulo: 'Cancelado',
    estilo: 'bg-slate-100 text-slate-600 border-slate-200'
  }
}

const FILTROS = [
  { valor: 'pendente', rotulo: 'Aguardando' },
  { valor: 'aprovada', rotulo: 'Aprovados (aguardando entrega)' },
  { valor: 'entregue', rotulo: 'Entregues' },
  { valor: 'recusada', rotulo: 'Recusados' },
  { valor: 'todos', rotulo: 'Todos' }
]

// Textos e cor do botão da janela de confirmação, para cada ação
const ACOES = {
  aprovar: {
    titulo: 'Aprovar pedido',
    mensagem: 'O estoque dos materiais será reservado para este pedido.',
    botao: 'Aprovar',
    estiloBotao: 'bg-emerald-700 hover:bg-emerald-800'
  },
  recusar: {
    titulo: 'Recusar pedido',
    mensagem: 'Se quiser, informe o motivo da recusa. O aluno poderá vê-lo.',
    botao: 'Recusar',
    estiloBotao: 'bg-rose-600 hover:bg-rose-700'
  },
  entregar: {
    titulo: 'Registrar entrega',
    mensagem: 'Os materiais serão baixados do estoque e a movimentação será registrada.',
    botao: 'Registrar entrega',
    estiloBotao: 'bg-blue-600 hover:bg-blue-700'
  }
}

// O banco devolve números como texto ("2.000"); aqui vira "2".
function formatarNumero(valor) {
  return Number(valor).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}

function codigoPedido(id) {
  return `REQ-${String(id).padStart(3, '0')}`
}

function textoItem(item) {
  const unidade = UNIDADES[item.unidade] ?? item.unidade

  return `${item.insumo_nome} · ${formatarNumero(item.qtd_solicitada)} ${unidade}`
}

// Iniciais do nome para o círculo do cabeçalho.
function iniciais(nome = '') {
  const partes = nome.trim().split(/\s+/).filter(Boolean)

  if (partes.length === 0) return '?'

  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''

  return (primeira + ultima).toUpperCase()
}

function Pedidos() {
  const { usuario } = usePerfil()

  const [pedidos, setPedidos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [erroAcao, setErroAcao] = useState('')
  const [filtro, setFiltro] = useState('pendente')

  // Muda de valor para pedir os dados de novo depois de uma ação.
  const [versao, setVersao] = useState(0)

  // Guarda o pedido que está sendo enviado, para travar os botões dele.
  const [pedidoOcupado, setPedidoOcupado] = useState(null)

  // Janela de confirmação: guarda o pedido e a ação escolhida.
  const [acaoAberta, setAcaoAberta] = useState(null)
  const [motivo, setMotivo] = useState('')

  const campoMotivoRef = useRef(null)
  const botaoConfirmarRef = useRef(null)

  // Busca os pedidos reais quando a tela abre e depois de cada ação.
  useEffect(() => {
    let ativo = true

    api('/requisicoes')
      .then(dados => {
        if (!ativo) return

        setPedidos(dados)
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

  // Com a janela aberta: foca o campo certo e fecha com Esc.
  // Ao fechar, o foco volta para o botão que abriu a janela.
  useEffect(() => {
    if (!acaoAberta) return

    const elementoQueAbriu = document.activeElement

    if (acaoAberta.tipo === 'recusar') {
      campoMotivoRef.current?.focus()
    } else {
      botaoConfirmarRef.current?.focus()
    }

    function aoApertarTecla(event) {
      if (event.key === 'Escape') {
        setAcaoAberta(null)
      }
    }

    window.addEventListener('keydown', aoApertarTecla)

    return () => {
      window.removeEventListener('keydown', aoApertarTecla)
      elementoQueAbriu?.focus?.()
    }
  }, [acaoAberta])

  function abrirAcao(pedido, tipo) {
    setMotivo('')
    setAcaoAberta({ pedido, tipo })
  }

  function fecharAcao() {
    setAcaoAberta(null)
  }

  // Envia a ação escolhida para a API.
  async function confirmarAcao() {
    const { pedido, tipo } = acaoAberta

    let caminho
    let corpo = {}

    if (tipo === 'entregar') {
      caminho = `/requisicoes/${pedido.id}/entregar`
    } else {
      caminho = `/requisicoes/${pedido.id}/avaliar`

      corpo =
        tipo === 'aprovar'
          ? { status: 'aprovada' }
          : {
              status: 'recusada',
              comentario_avaliador: motivo.trim() || undefined
            }
    }

    setAcaoAberta(null)
    setErroAcao('')
    setPedidoOcupado(pedido.id)

    try {
      await api(caminho, { method: 'POST', body: corpo })
      setVersao(atual => atual + 1)
    } catch (err) {
      setErroAcao(err.message)
    } finally {
      setPedidoOcupado(null)
    }
  }

  function contar(valor) {
    if (valor === 'todos') return pedidos.length

    return pedidos.filter(pedido => pedido.status === valor).length
  }

  const pedidosVisiveis =
    filtro === 'todos'
      ? pedidos
      : pedidos.filter(pedido => pedido.status === filtro)

  const textosAcao = acaoAberta ? ACOES[acaoAberta.tipo] : null

  return (
    <>
      <div className="h-screen overflow-y-auto p-8 flex flex-col gap-6 bg-slate-50 text-slate-800 antialiased font-sans">

        {/* Header Principal */}
        <header className="flex justify-between items-center pb-4 border-b border-slate-200">
          <div className="flex flex-col gap-0.5">
            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
              FLUXO DE MATERIAIS
            </p>

            <h1 className="text-2xl font-bold text-slate-900">
              Pedidos para análise
            </h1>

            <p className="text-sm text-slate-600">
              Aprove ou recuse solicitações dos alunos e registre as entregas.
            </p>
          </div>

          <div
            aria-hidden="true"
            className="size-9 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center"
          >
            {iniciais(usuario?.nome)}
          </div>
        </header>

        {/* Filtro por status */}
        <div className="flex items-center gap-3">
          <label
            htmlFor="filtroStatus"
            className="text-xs font-semibold text-slate-700"
          >
            Mostrar
          </label>

          <select
            id="filtroStatus"
            value={filtro}
            onChange={event => setFiltro(event.target.value)}
            className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
          >
            {FILTROS.map(opcao => (
              <option key={opcao.valor} value={opcao.valor}>
                {opcao.rotulo} ({contar(opcao.valor)})
              </option>
            ))}
          </select>
        </div>

        {/* Erros */}
        {erroCarga && (
          <p
            role="alert"
            className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
          >
            Não foi possível carregar os pedidos: {erroCarga}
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

        {carregando && (
          <p role="status" className="text-sm text-slate-500">
            Carregando pedidos...
          </p>
        )}

        {!carregando && !erroCarga && pedidosVisiveis.length === 0 && (
          <p className="text-sm text-slate-500">Nenhum pedido encontrado.</p>
        )}

        {/* Lista de pedidos */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">

          {pedidosVisiveis.map(pedido => {
            const status = STATUS[pedido.status] ?? {
              rotulo: pedido.status,
              estilo: 'bg-slate-100 text-slate-600 border-slate-200'
            }

            const itens = pedido.itens ?? []
            const ocupado = pedidoOcupado === pedido.id

            return (
              <div
                key={pedido.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between space-y-4"
              >

                {/* Informações do pedido */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">

                    <div className="size-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 border border-blue-100">
                      <Icone nome="pacote" className="w-5 h-5" />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {itens.length === 1
                          ? textoItem(itens[0])
                          : `${itens.length} materiais`}
                      </h3>

                      <p className="text-xs text-slate-500">
                        {pedido.solicitante} · {codigoPedido(pedido.id)} ·{' '}
                        {new Date(pedido.criado_em).toLocaleDateString('pt-BR')}
                      </p>
                    </div>

                  </div>

                  {/* Status */}
                  <span
                    className={`px-3 py-1 rounded-full text-[10px] font-bold border shrink-0 ${status.estilo}`}
                  >
                    {status.rotulo}
                  </span>
                </div>

                {/* Lista de materiais (quando há mais de um) */}
                {itens.length > 1 && (
                  <ul className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-600 flex flex-col gap-1">
                    {itens.map(item => (
                      <li key={item.item_id}>{textoItem(item)}</li>
                    ))}
                  </ul>
                )}

                {/* Projeto e finalidade */}
                <div className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-500 flex flex-col gap-1">
                  <p>
                    <strong className="font-bold text-slate-800">
                      Projeto:
                    </strong>{' '}
                    {pedido.projeto}
                  </p>

                  <p>
                    <strong className="font-bold text-slate-800">
                      Finalidade:
                    </strong>{' '}
                    {pedido.finalidade}
                  </p>
                </div>

                {/* Ações ou resultado */}
                {pedido.status === 'pendente' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">

                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => abrirAcao(pedido, 'recusar')}
                      aria-label={`Recusar pedido ${codigoPedido(pedido.id)}`}
                      className="w-full py-2.5 px-4 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                    >
                      Recusar
                    </button>

                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => abrirAcao(pedido, 'aprovar')}
                      aria-label={`Aprovar pedido ${codigoPedido(pedido.id)}`}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                    >
                      Aprovar pedido
                    </button>

                  </div>
                )}

                {pedido.status === 'aprovada' && (
                  <div className="flex flex-col gap-3 pt-1">
                    <div className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-500">
                      Pedido aprovado. A baixa no estoque é registrada após a entrega.
                    </div>

                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => abrirAcao(pedido, 'entregar')}
                      aria-label={`Registrar entrega do pedido ${codigoPedido(pedido.id)}`}
                      className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                    >
                      Registrar entrega
                    </button>
                  </div>
                )}

                {pedido.status === 'entregue' && (
                  <div className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-500">
                    Material entregue e baixa registrada no estoque.
                  </div>
                )}

                {pedido.status === 'entrega_parcial' && (
                  <div className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-500">
                    Entrega parcial registrada.
                  </div>
                )}

                {pedido.status === 'recusada' && (
                  <div className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-500">
                    Pedido recusado.
                    {pedido.comentario_avaliador &&
                      ` Motivo: ${pedido.comentario_avaliador}`}
                  </div>
                )}

                {pedido.status === 'cancelada' && (
                  <div className="bg-slate-50/80 rounded-xl p-3 text-xs text-slate-500">
                    Pedido cancelado.
                  </div>
                )}

              </div>
            )
          })}

        </div>

      </div>

      {/* Janela de confirmação */}
      {acaoAberta && (
        <div className="flex fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tituloAcao"
            className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
          >

            {/* Cabeçalho da janela */}
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <h3
                  id="tituloAcao"
                  className="font-bold text-slate-900 text-sm"
                >
                  {textosAcao.titulo}
                </h3>

                <p className="text-[11px] text-slate-500">
                  {codigoPedido(acaoAberta.pedido.id)} · {acaoAberta.pedido.solicitante}
                </p>
              </div>

              <button
                type="button"
                onClick={fecharAcao}
                aria-label="Fechar"
                className="text-slate-500 hover:text-slate-700 text-sm font-bold p-2"
              >
                <Icone nome="fechar" className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={event => {
                event.preventDefault()
                confirmarAcao()
              }}
              className="flex flex-col gap-3"
            >
              <p className="text-xs text-slate-600">
                {textosAcao.mensagem}
              </p>

              {acaoAberta.tipo === 'recusar' && (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="campoMotivo"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Motivo (opcional)
                  </label>

                  <textarea
                    id="campoMotivo"
                    ref={campoMotivoRef}
                    rows={3}
                    maxLength={300}
                    value={motivo}
                    onChange={event => setMotivo(event.target.value)}
                    placeholder="Ex.: material indisponível no momento"
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={fecharAcao}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 font-medium"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  ref={botaoConfirmarRef}
                  className={`px-3 py-2 rounded-lg text-white text-xs font-semibold ${textosAcao.estiloBotao}`}
                >
                  {textosAcao.botao}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
    </>
  )
}

export default Pedidos