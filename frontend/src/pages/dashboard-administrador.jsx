import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

// Iniciais do nome para o círculo do cabeçalho.
function iniciais(nome = '') {
  const partes = nome.trim().split(/\s+/).filter(Boolean)

  if (partes.length === 0) return '?'

  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''

  return (primeira + ultima).toUpperCase()
}

// "Há 8 min", "Há 2 h", "Há 3 dias"
function tempoDesde(valor, agora) {
  const minutos = Math.max(0, Math.round((agora - Date.parse(valor)) / 60000))

  if (minutos < 1) return 'Agora'
  if (minutos < 60) return `Há ${minutos} min`

  const horas = Math.round(minutos / 60)

  if (horas < 24) return `Há ${horas} h`

  const dias = Math.round(horas / 24)

  return `Há ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

const STATUS_PEDIDO = {
  pendente: 'solicitou',
  aprovada: 'teve aprovado o pedido',
  entrega_parcial: 'teve entrega parcial do pedido',
  entregue: 'recebeu o pedido',
  recusada: 'teve recusado o pedido',
  cancelada: 'cancelou o pedido'
}

function percentual(parte, total) {
  return total === 0 ? 0 : Math.round((parte / total) * 100)
}

function DashboardAdministrador() {
  const { usuario } = usePerfil()

  // Tudo que a tela mostra é calculado quando os dados chegam da API.
  const [resumo, setResumo] = useState(null)
  const [erroCarga, setErroCarga] = useState('')

  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/equipamentos'),
      api('/inventario'),
      api('/manutencoes'),
      api('/requisicoes'),
      // Se a rota de usuários ainda não existir, só os cards de usuários ficam vazios.
      api('/usuarios').catch(() => null)
    ])
      .then(([equipamentos, insumos, manutencoes, pedidos, usuarios]) => {
        if (!ativo) return

        const agora = Date.now()

        const ativos = equipamentos.filter(e => e.status !== 'inativo')
        const operacionais = ativos.filter(e => e.status === 'disponivel')

        const criticos = insumos.filter(
          i => Number(i.quantidade_livre) <= Number(i.estoque_minimo)
        ).length

        // Alerta de manutenção: problema aberto, em andamento ou agendada vencida.
        const alertasManutencao = manutencoes.filter(
          m =>
            m.status === 'aberta' ||
            m.status === 'em_andamento' ||
            (m.status === 'agendada' &&
              m.agendada_para &&
              Date.parse(m.agendada_para) < agora)
        ).length

        const eventos = [
          ...pedidos.map(pedido => ({
            quando: Date.parse(pedido.criado_em),
            icone: 'prancheta',
            estilo: 'bg-slate-50 text-slate-500 border-slate-100',
            descricao: `${pedido.solicitante} ${STATUS_PEDIDO[pedido.status] ?? 'atualizou o pedido'} REQ-${String(pedido.id).padStart(3, '0')}`
          })),
          ...manutencoes.map(m => ({
            quando: Date.parse(m.criado_em),
            icone: m.status === 'concluida' ? 'check' : 'alerta',
            estilo:
              m.status === 'concluida'
                ? 'bg-emerald-50 text-emerald-500 border-emerald-100'
                : 'bg-rose-50 text-rose-500 border-rose-100',
            descricao: `Manutenção ${m.tipo}: ${m.equipamento_nome} (${m.status.replace('_', ' ')})`
          }))
        ]
          .sort((a, b) => b.quando - a.quando)
          .slice(0, 4)
          .map(evento => ({
            ...evento,
            tempo: tempoDesde(evento.quando, agora)
          }))

        const contagem = perfil =>
          usuarios ? usuarios.filter(u => u.ativo && u.perfil === perfil).length : null
        const totalAtivos = usuarios ? usuarios.filter(u => u.ativo).length : null

        setResumo({
          totalEquipamentos: ativos.length,
          operacionais: operacionais.length,
          pctOperacional: percentual(operacionais.length, ativos.length),
          alertasEstoque: criticos,
          alertasManutencao,
          atividades: eventos,
          totalAtivos,
          alunos: contagem('aluno'),
          instrutores: contagem('instrutor'),
          administradores: contagem('administrador')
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
  const numero = valor =>
    carregando || valor === null || valor === undefined ? '–' : valor
  const atividades = resumo?.atividades ?? []
  const totalAlertas = carregando
    ? 0
    : resumo.alertasEstoque + resumo.alertasManutencao
  const base = resumo?.totalAtivos ?? 0

  const modulos = [
    {
      icone: 'pacote',
      titulo: 'Inventário e alertas',
      descricao: 'Saldos e materiais críticos',
      destino: '/inventario'
    },
    {
      icone: 'calendario',
      titulo: 'Agenda de equipamentos',
      descricao: 'Reservas de todos os usuários',
      destino: '/reservas'
    },
    {
      icone: 'prancheta',
      titulo: 'Requisições',
      descricao: 'Audite pedidos e aprovações',
      destino: '/pedidos'
    }
  ]

  return (
    <div className="h-screen overflow-y-auto p-8 flex flex-col gap-6 bg-slate-50 text-slate-800 antialiased font-sans">

      {/* Header principal */}
      <header className="flex justify-between items-center pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            ADMINISTRAÇÃO DO SISTEMA
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Visão administrativa
          </h1>

          <p className="text-sm text-slate-600">
            Gerencie acessos, monitore a operação e acompanhe a integridade da plataforma.
          </p>
        </div>

        {/* Avatar do usuário */}
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shadow-sm"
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
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-200 w-fit">
            <Icone nome="escudo" className="w-4 h-4" />
            Ambiente protegido e operacional
          </span>

          <h2 className="text-xl font-bold text-white">
            Controle geral do FabLab
          </h2>

          <p className="text-xs text-blue-100">
            {carregando
              ? 'Carregando a situação do laboratório...'
              : totalAlertas === 0
                ? 'Nenhum alerta operacional no momento.'
                : `Há ${totalAlertas} alerta(s) operacional(is) que merecem acompanhamento.`}
          </p>
        </div>

        <Link
          to="/notificacoes"
          className="bg-[#60a5fa] hover:bg-[#3b82f6] text-slate-950 font-bold text-xs px-5 py-3 rounded-xl transition-all flex items-center gap-2 cursor-pointer shrink-0"
        >
          Ver alertas <Icone nome="seta" className="w-4 h-4" />
        </Link>
      </div>

      {/* Minicards resumo */}
      <div id="cardsResumo" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Usuários ativos */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="usuario" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {numero(resumo?.totalAtivos)}
            </span>

            <h2 className="text-xs font-bold text-slate-800">
              Usuários ativos
            </h2>

            <p className="text-[11px] text-slate-500">
              {numero(resumo?.alunos)} alunos - {numero(resumo?.instrutores)} instrutores
            </p>
          </div>
        </div>

        {/* Equipamentos */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="w-9 h-9 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="impressora" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {numero(resumo?.totalEquipamentos)}
            </span>

            <h2 className="text-xs font-bold text-slate-800">
              Equipamentos
            </h2>

            <p className="text-[11px] text-slate-500">
              {numero(resumo?.operacionais)} operacionais
            </p>
          </div>
        </div>

        {/* Alertas ativos */}
        <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-xs flex flex-col justify-between">
          <div className="w-9 h-9 bg-rose-50 text-rose-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="alerta" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {carregando ? '–' : totalAlertas}
            </span>

            <h2 className="text-xs font-bold text-slate-800">
              Alertas ativos
            </h2>

            <p className="text-[11px] text-slate-500">
              {numero(resumo?.alertasEstoque)} estoque - {numero(resumo?.alertasManutencao)} manutenção
            </p>
          </div>
        </div>

        {/* Disponibilidade */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="w-9 h-9 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0 mb-3">
            <Icone nome="tendencia" className="w-4 h-4" />
          </div>

          <div>
            <span className="text-2xl font-bold text-slate-900 block leading-none mb-1">
              {carregando ? '–' : `${resumo.pctOperacional}%`}
            </span>

            <h2 className="text-xs font-bold text-slate-800">
              Máquinas operacionais
            </h2>

            <p className="text-[11px] text-slate-500">
              Disponíveis agora
            </p>
          </div>
        </div>

      </div>

      {/* Seção intermediária */}
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">

        {/* Atividade recente */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col space-y-4">

          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Atividade recente
              </h2>

              <p className="text-xs text-slate-500">
                Eventos relevantes registrados no sistema
              </p>
            </div>

            <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full uppercase tracking-wider">
              <span aria-hidden="true" className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              Ao vivo
            </span>
          </div>

          <div className="space-y-4 mt-2">
            {!carregando && atividades.length === 0 && (
              <p className="text-xs text-slate-500">Nenhuma atividade registrada.</p>
            )}

            {atividades.map((atividade, indice) => (
              <div
                key={indice}
                className="flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${atividade.estilo}`}>
                    <Icone nome={atividade.icone} className="w-4 h-4" />
                  </div>

                  <span className="text-xs font-medium text-slate-700">
                    {atividade.descricao}
                  </span>
                </div>

                <span className="text-[11px] text-slate-500">
                  {atividade.tempo}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Perfis e acessos */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4">

          <div>
            <h2 className="text-base font-bold text-slate-900">
              Perfis e acessos
            </h2>

            <p className="text-xs text-slate-500">
              Distribuição dos usuários ativos
            </p>
          </div>

          <div className="space-y-4 mt-2">

            {/* Alunos */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-semibold text-slate-700">
                  Alunos
                </span>

                <span className="text-xs font-bold text-slate-900">
                  {numero(resumo?.alunos)}
                </span>
              </div>

              <div aria-hidden="true" className="w-full bg-slate-100 rounded-full h-1.5">
                <div
                  className="bg-blue-600 h-1.5 rounded-full"
                  style={{ width: `${percentual(resumo?.alunos ?? 0, base)}%` }}
                ></div>
              </div>
            </div>

            {/* Instrutores */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-semibold text-slate-700">
                  Instrutores
                </span>

                <span className="text-xs font-bold text-slate-900">
                  {numero(resumo?.instrutores)}
                </span>
              </div>

              <div aria-hidden="true" className="w-full bg-slate-100 rounded-full h-1.5">
                <div
                  className="bg-blue-400 h-1.5 rounded-full"
                  style={{ width: `${percentual(resumo?.instrutores ?? 0, base)}%` }}
                ></div>
              </div>
            </div>

            {/* Administradores */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-semibold text-slate-700">
                  Administradores
                </span>

                <span className="text-xs font-bold text-slate-900">
                  {numero(resumo?.administradores)}
                </span>
              </div>

              <div aria-hidden="true" className="w-full bg-slate-100 rounded-full h-1.5">
                <div
                  className="bg-slate-800 h-1.5 rounded-full"
                  style={{ width: `${percentual(resumo?.administradores ?? 0, base)}%` }}
                ></div>
              </div>
            </div>

          </div>

          {/* Box de informação */}
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 mt-4 text-[11px] text-blue-800">
            O controle de usuários é demonstrativo nesta versão. Em produção, novos administradores exigem autorização institucional.
          </div>
        </div>

      </div>

      {/* Gestão dos módulos */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4 mb-4">

        <div>
          <h2 className="text-base font-bold text-slate-900">
            Gestão dos módulos
          </h2>

          <p className="text-xs text-slate-500">
            Acesso rápido às áreas administrativas
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {modulos.map((modulo) => (
            <Link
              key={modulo.titulo}
              to={modulo.destino}
              className="p-4 rounded-xl flex items-center gap-3 hover:bg-slate-50 transition border border-slate-100 group"
            >
              <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                <Icone nome={modulo.icone} className="w-5 h-5" />
              </div>

              <div className="flex-1">
                <h3 className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition">
                  {modulo.titulo}
                </h3>

                <p className="text-[10px] text-slate-500">
                  {modulo.descricao}
                </p>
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

export default DashboardAdministrador