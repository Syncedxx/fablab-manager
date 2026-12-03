import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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

function formatarHora(valor) {
  return new Date(valor).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

// Iniciais do nome para o círculo do cabeçalho.
function iniciais(nome = '') {
  const partes = nome.trim().split(/\s+/).filter(Boolean)

  if (partes.length === 0) return '?'

  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''

  return (primeira + ultima).toUpperCase()
}

function DashboardInstrutor() {
  const { usuario } = usePerfil()

  // Tudo que a tela mostra é calculado quando os dados chegam da API.
  const [resumo, setResumo] = useState(null)
  const [erroCarga, setErroCarga] = useState('')

  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/equipamentos'),
      api('/reservas'),
      api('/requisicoes'),
      api('/inventario')
    ])
      .then(([equipamentos, reservas, pedidos, insumos]) => {
        if (!ativo) return

        const agora = Date.now()
        const hojeTexto = new Date(agora).toDateString()

        const confirmadas = reservas.filter(r => r.status === 'confirmada')

        const hoje = confirmadas.filter(
          r => new Date(r.inicio).toDateString() === hojeTexto
        )

        const emAndamento = confirmadas.filter(
          r => Date.parse(r.inicio) <= agora && agora < Date.parse(r.fim)
        )

        const pendentes = pedidos
          .filter(p => p.status === 'pendente')
          .sort((a, b) => Date.parse(a.criado_em) - Date.parse(b.criado_em))

        const criticos = insumos.filter(
          i => Number(i.quantidade_livre) <= Number(i.estoque_minimo)
        )

        const proxima = [...emAndamento].sort(
          (a, b) => Date.parse(a.fim) - Date.parse(b.fim)
        )[0]

        setResumo({
          pendentes: pendentes.length,
          reservasHoje: hoje.length,
          emAndamento: emAndamento.length,
          alunosHoje: new Set(hoje.map(r => r.usuario_id)).size,
          criticos: criticos.length,
          maquinasEmUso: new Set(emAndamento.map(r => r.equipamento_id)).size,
          totalMaquinas: equipamentos.filter(e => e.status !== 'inativo')
            .length,
          proximaLiberacao: proxima
            ? `${proxima.equipamento_nome} - ${formatarHora(proxima.fim)}`
            : 'Nenhuma agora',
          prioritarios: pendentes.slice(0, 2).map(pedido => {
            const itens = pedido.itens ?? []

            return {
              codigo: codigoPedido(pedido.id),
              material:
                itens.length === 1
                  ? textoItem(itens[0])
                  : `${itens.length} materiais`,
              aluno: `${pedido.solicitante} · ${pedido.projeto}`
            }
          })
        })
        setErroCarga('')
      })
      .catch(err => {
        if (ativo) setErroCarga(err.message)
      })

    return () => {
      ativo = false
    }
  }, [])

  const carregando = resumo === null
  const numero = valor => (carregando ? '–' : valor)
  const pedidosPrioritarios = resumo?.prioritarios ?? []

  const acoesGestao = [
    {
      icone: 'prancheta',
      titulo: 'Analisar pedidos',
      descricao: `${numero(resumo?.pendentes)} aguardando decisão`,
      destino: '/pedidos'
    },
    {
      icone: 'calendario',
      titulo: 'Gerenciar agenda',
      descricao: 'Veja todas as reservas',
      destino: '/reservas'
    },
    {
      icone: 'pacote',
      titulo: 'Ver estoque crítico',
      descricao: `${numero(resumo?.criticos)} itens precisam de atenção`,
      destino: '/inventario?filtro=critico'
    }
  ]

  return (
    <div className="h-screen overflow-y-auto bg-slate-50 text-slate-800 antialiased p-8 flex flex-col gap-6">

      {/* Cabeçalho */}
      <header className="flex justify-between items-center pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            VISÃO GERAL
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Bem-vindo ao Dashboard do Instrutor
          </h1>

          <p className="text-sm text-slate-600">
            Aqui você pode gerenciar o inventário, reservas e requisições do FabLab.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="w-9 h-9 rounded-full bg-blue-100 text-blue-600 font-bold text-xs flex items-center justify-center"
        >
          {iniciais(usuario?.nome)}
        </div>
      </header>

      {erroCarga && (
        <p role="alert" className="text-xs text-red-600 font-medium">
          Não foi possível carregar os dados: {erroCarga}
        </p>
      )}

      {/* Banner principal */}
      <div className="bg-[#1b437c] text-white p-6 rounded-2xl flex justify-between items-center gap-4 shadow-xs">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-xl font-bold text-white">
            Central de operação
          </h2>

          <p className="text-xs text-blue-100">
            {carregando
              ? 'Carregando o resumo do laboratório...'
              : `${resumo.pendentes} pedido(s) para analisar e ${resumo.criticos} material(is) em nível crítico.`}
          </p>
        </div>

        <Link
          to="/pedidos"
          className="bg-[#60a5fa] hover:bg-[#3b82f6] text-slate-950 font-bold text-xs px-5 py-3 rounded-xl transition-all flex items-center gap-2 cursor-pointer shrink-0"
        >
          Analisar pedidos <Icone nome="seta" className="w-4 h-4" />
        </Link>
      </div>

      {/* Cards de resumo */}
      <div id="cardsResumo" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        <Link
          to="/pedidos"
          id="pedidoAnalise"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between hover:border-blue-300 transition group"
        >
          <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="prancheta" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {numero(resumo?.pendentes)}
            </span>

            <h2 className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition">
              Aguardando análise
            </h2>

            <p className="text-[11px] text-slate-500">
              Pedidos de materiais
            </p>
          </div>
        </Link>

        <Link
          to="/reservas"
          id="reservaHoje"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between hover:border-blue-300 transition group"
        >
          <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="calendario" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {numero(resumo?.reservasHoje)}
            </span>

            <h2 className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition">
              Reservas hoje
            </h2>

            <p className="text-[11px] text-slate-500">
              {numero(resumo?.emAndamento)} em andamento
            </p>
          </div>
        </Link>

        <div
          id="alunosAtivos"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between"
        >
          <div className="w-9 h-9 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="usuario" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {numero(resumo?.alunosHoje)}
            </span>

            <h2 className="text-xs font-bold text-slate-800">
              Usuários hoje
            </h2>

            <p className="text-[11px] text-slate-500">
              Com reserva confirmada
            </p>
          </div>
        </div>

        <Link
          to="/inventario?filtro=critico"
          id="itensCriticos"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between hover:border-rose-300 transition group"
        >
          <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="alerta" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {numero(resumo?.criticos)}
            </span>

            <h2 className="text-xs font-bold text-slate-800 group-hover:text-rose-600 transition">
              Itens críticos
            </h2>

            <p className="text-[11px] text-slate-500">
              Precisam de reposição
            </p>
          </div>
        </Link>

      </div>

      {/* Seção superior */}
      <div id="secaoSuperior" className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Pedidos prioritários */}
        <div
          id="cardPedidosPrioritarios"
          className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4"
        >
          <div id="headerPedidosPrioritarios" className="flex items-center justify-between">
            <div id="titulosPedidosPrioritarios">
              <h2 id="tituloPedidos" className="text-base font-bold text-slate-900">
                Pedidos prioritários
              </h2>

              <p id="subtituloPedidos" className="text-xs text-slate-500">
                Solicitações que precisam de decisão
              </p>
            </div>

            <Link
              to="/pedidos"
              id="linkVerTodosPedidos"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Ver todos
            </Link>
          </div>

          <div id="listaPedidosPrioritarios" className="space-y-3">
            {!carregando && pedidosPrioritarios.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">
                Nenhum pedido aguardando decisão.
              </p>
            )}

            {pedidosPrioritarios.map((pedido) => (
              <div
                key={pedido.codigo}
                className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center shrink-0">
                    <Icone nome="prancheta" className="w-4 h-4" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <strong className="text-sm font-semibold text-slate-800">
                        {pedido.material}
                      </strong>

                      <span className="text-[10px] font-mono text-slate-500 uppercase">
                        {pedido.codigo}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500">
                      {pedido.aluno}
                    </p>
                  </div>
                </div>

                <Link
                  to="/pedidos"
                  aria-label={`Revisar pedido ${pedido.codigo}`}
                  className="px-4 py-1.5 text-xs font-medium text-blue-600 border border-blue-200 rounded-full hover:bg-blue-50 transition cursor-pointer"
                >
                  Revisar
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* Agora no laboratório */}
        <div
          id="cardAgoraNoLaboratorio"
          className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4"
        >
          <div id="headerLaboratorio">
            <h2 id="tituloLaboratorio" className="text-base font-bold text-slate-900">
              Agora no laboratório
            </h2>

            <p id="subtituloLaboratorio" className="text-xs text-slate-500">
              Ocupação em tempo real
            </p>
          </div>

          <div id="painelStatusLaboratorio" className="space-y-2">
            <div
              id="linhaMaquinasEmUso"
              className="bg-slate-50 p-3 rounded-xl flex items-center justify-between"
            >
              <span id="labelMaquinasEmUso" className="text-xs font-medium text-slate-600">
                Máquinas em uso
              </span>

              <span id="valorMaquinasEmUso" className="text-base font-bold text-slate-900">
                {carregando ? '–' : `${resumo.maquinasEmUso}/${resumo.totalMaquinas}`}
              </span>
            </div>

            <div
              id="linhaProximaLiberacao"
              className="bg-slate-50 p-3 rounded-xl flex items-center justify-between"
            >
              <span id="labelProximaLiberacao" className="text-xs font-medium text-slate-600">
                Próxima liberação
              </span>

              <span id="valorProximaLiberacao" className="text-xs font-bold text-slate-800">
                {numero(resumo?.proximaLiberacao)}
              </span>
            </div>
          </div>

          <Link
            to="/reservas"
            id="btnAbrirAgendaCompleta"
            className="w-full py-2.5 px-4 border border-slate-200 rounded-xl flex items-center justify-between text-xs font-semibold text-blue-600 hover:bg-slate-50 transition"
          >
            <span>Abrir agenda completa</span>
            <span id="iconeSetaAgenda" aria-hidden="true"><Icone nome="seta" className="w-4 h-4" /></span>
          </Link>
        </div>

      </div>

      {/* Ações de gestão */}
      <div
        id="cardAcoesGestao"
        className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 mb-4"
      >
        <div id="headerAcoesGestao">
          <h2 id="tituloAcoesGestao" className="text-base font-bold text-slate-900">
            Ações de gestão
          </h2>

          <p id="subtituloAcoesGestao" className="text-xs text-slate-500">
            Atalhos para a rotina do instrutor
          </p>
        </div>

        <div id="gridAtalhosGestao" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {acoesGestao.map((acao) => (
            <Link
              key={acao.titulo}
              to={acao.destino}
              className="bg-slate-50 p-4 rounded-xl flex items-center justify-between hover:bg-slate-100 transition group border border-slate-100"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                  <Icone nome={acao.icone} className="w-4 h-4" />
                </div>

                <div>
                  <h3 className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition">
                    {acao.titulo}
                  </h3>

                  <p className="text-[10px] text-slate-500">
                    {acao.descricao}
                  </p>
                </div>
              </div>

              <span
                aria-hidden="true"
                className="text-slate-300 group-hover:text-blue-600 text-xs transition"
              >
                <Icone nome="seta" className="w-4 h-4" />
              </span>
            </Link>
          ))}
        </div>
      </div>

    </div>
  )
}

export default DashboardInstrutor