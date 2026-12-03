import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

// Cores de cada situação do equipamento
const ESTILOS_SITUACAO = {
  livre: 'text-emerald-700 bg-emerald-50',
  uso: 'text-amber-700 bg-amber-50',
  manutencao: 'text-red-700 bg-red-50',
  inativo: 'text-slate-600 bg-slate-100'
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
    tipo: item.categoria,
    situacao,
    rotulo
  }
}

function DashboardAluno() {
  const { usuario } = usePerfil()

  // Tudo que a tela mostra é calculado quando os dados chegam da API.
  const [resumo, setResumo] = useState(null)
  const [erroCarga, setErroCarga] = useState('')

  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/equipamentos'),
      api('/reservas'),
      // Os pedidos só alimentam um card: se falhar, o resto da tela abre.
      api('/requisicoes').catch(() => [])
    ])
      .then(([equipamentos, reservas, pedidos]) => {
        if (!ativo) return

        const agora = Date.now()
        const hojeTexto = new Date(agora).toDateString()

        const maquinas = equipamentos
          .filter(item => item.status !== 'inativo')
          .map(item => prepararEquipamento(item, reservas, agora))

        const reservasHoje = reservas.filter(
          reserva =>
            reserva.status === 'confirmada' &&
            new Date(reserva.inicio).toDateString() === hojeTexto
        )

        const pedidosAbertos = pedidos.filter(pedido =>
          ['pendente', 'aprovada', 'entrega_parcial'].includes(pedido.status)
        )

        setResumo({
          maquinas,
          livres: maquinas.filter(m => m.situacao === 'livre').length,
          reservasHoje: reservasHoje.length,
          minhasHoje: reservasHoje.filter(
            reserva => String(reserva.usuario_id) === String(usuario?.id)
          ).length,
          pedidosAbertos: pedidosAbertos.length,
          pedidosAguardando: pedidosAbertos.filter(p => p.status === 'pendente')
            .length
        })
        setErroCarga('')
      })
      .catch(err => {
        if (ativo) setErroCarga(err.message)
      })

    return () => {
      ativo = false
    }
  }, [usuario?.id])

  const carregando = resumo === null
  const maquinas = resumo?.maquinas ?? []
  const numero = valor => (carregando ? '–' : valor)

  const acoesRapidas = [
    {
      icone: 'calendario',
      titulo: 'Reservar máquina',
      descricao: 'Escolha uma data e horário',
      destino: '/reservas'
    },
    {
      icone: 'pacote',
      titulo: 'Solicitar material',
      descricao: 'Crie um novo pedido',
      destino: '/inventario'
    },
    {
      icone: 'busca',
      titulo: 'Consultar estoque',
      descricao: 'Confira saldos disponíveis',
      destino: '/inventario'
    }
  ]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-8 flex flex-col gap-6">

        {/* Header principal */}
        <header className="flex justify-between items-center pb-4 border-b border-slate-200">
          <div className="flex flex-col gap-0.5">
            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
              VISÃO GERAL
            </p>

            <h1 className="text-2xl font-bold text-slate-900">
              Olá, {usuario?.nome?.split(' ')[0] ?? 'aluno'}
            </h1>

            <p className="text-xs text-slate-500">
              Aqui está o resumo do laboratório hoje.
            </p>
          </div>

          {/* Avatar do usuário */}
          <div
            aria-hidden="true"
            className="size-9 rounded-full bg-blue-100 text-blue-600 font-bold text-xs flex items-center justify-center"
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
        <div className="bg-[#1b437c] text-white p-6 rounded-2xl flex justify-between items-center relative overflow-hidden">
          <div className="flex flex-col gap-2 z-10">
            <span className="inline-flex items-center gap-2 text-[11px] bg-emerald-500/20 text-emerald-300 font-medium px-2.5 py-0.5 rounded-full w-fit">
              <span className="size-1.5 rounded-full bg-emerald-400"></span>
              Laboratório aberto
            </span>

            <h2 className="text-xl font-bold">
              Pronto para criar?
            </h2>

            <p className="text-xs text-blue-100">
              {carregando
                ? 'Carregando o resumo do laboratório...'
                : `Há ${resumo.livres} máquina(s) disponível(is) agora e você tem ${resumo.minhasHoje} reserva(s) hoje.`}
            </p>
          </div>

          <Link
            to="/reservas"
            className="bg-blue-400 hover:bg-blue-300 text-slate-900 font-semibold text-xs px-4 py-2.5 rounded-lg transition-colors z-10 flex items-center gap-1.5 cursor-pointer"
          >
            <Icone nome="mais" className="w-4 h-4" /> Nova reserva
          </Link>
        </div>

        {/* Cards de estatísticas */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto">

          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-xs flex flex-col items-center text-center gap-1">
            <Icone nome="calendario" className="w-4 h-4 text-blue-500" />
            <span className="text-2xl font-bold text-slate-900 mt-1">{numero(resumo?.reservasHoje)}</span>
            <span className="text-xs font-semibold text-slate-800">Reservas hoje</span>
            <span className="text-[10px] text-slate-500">{numero(resumo?.minhasHoje)} são suas</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-xs flex flex-col items-center text-center gap-1">
            <Icone nome="prancheta" className="w-4 h-4 text-amber-500" />
            <span className="text-2xl font-bold text-slate-900 mt-1">{numero(resumo?.pedidosAbertos)}</span>
            <span className="text-xs font-semibold text-slate-800">Pedidos abertos</span>
            <span className="text-[10px] text-slate-500">{numero(resumo?.pedidosAguardando)} aguardando análise</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-xs flex flex-col items-center text-center gap-1">
            <Icone nome="impressora" className="w-4 h-4 text-emerald-500" />
            <span className="text-2xl font-bold text-slate-900 mt-1">{numero(resumo?.livres)}</span>
            <span className="text-xs font-semibold text-slate-800">Máquinas livres</span>
            <span className="text-[10px] text-slate-500">de {numero(maquinas.length)} equipamentos</span>
          </div>

        </div>

        {/* Seção inferior */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Status das máquinas */}
          <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-100 shadow-xs flex flex-col gap-4">

            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Status das máquinas
                </h2>

                <p className="text-[11px] text-slate-500">
                  {carregando ? 'Carregando...' : 'Atualizado agora'}
                </p>
              </div>

              <Link
                to="/reservas"
                className="text-xs text-blue-600 font-semibold hover:underline"
              >
                Ver agenda
              </Link>
            </div>

            <div className="flex flex-col divide-y divide-slate-100">
              {maquinas.map((maquina) => (
                <div
                  key={maquina.nome}
                  className="py-3 flex justify-between items-center"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="p-2 bg-slate-50 rounded-lg text-slate-500"
                    >
                      <Icone nome="impressora" className="w-4 h-4" />
                    </span>

                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        {maquina.nome}
                      </p>

                      <p className="text-[10px] text-slate-500">
                        {maquina.tipo}
                      </p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-semibold px-2.5 py-1 rounded-full ${ESTILOS_SITUACAO[maquina.situacao]}`}>
                    {maquina.rotulo}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Ações rápidas */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-xs flex flex-col gap-4">

            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Ações rápidas
              </h2>

              <p className="text-[11px] text-slate-500">
                Acesse o que mais usa
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              {acoesRapidas.map((acao) => (
                <Link
                  key={acao.titulo}
                  to={acao.destino}
                  className="p-3 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="p-2 bg-blue-50 text-blue-600 rounded-lg"
                    >
                      <Icone nome={acao.icone} className="w-4 h-4" />
                    </span>

                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        {acao.titulo}
                      </p>

                      <p className="text-[10px] text-slate-500">
                        {acao.descricao}
                      </p>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className="text-slate-300 text-xs group-hover:translate-x-0.5 transition-transform"
                  >
                    <Icone nome="seta" className="w-4 h-4" />
                  </span>
                </Link>
              ))}
            </div>
          </div>

        </div>
    </div>
  )
}

export default DashboardAluno