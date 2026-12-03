import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

const TIPOS_NOTIFICACAO = {
  estoque: {
    icone: 'pacote',
    cor: 'bg-rose-50 text-rose-700',
    link: '/inventario',
    textoLink: 'Ver inventário'
  },
  conflito: {
    icone: 'calendario',
    cor: 'bg-amber-50 text-amber-700',
    link: '/reservas',
    textoLink: 'Ver reservas'
  },
  manutencao: {
    icone: 'alerta',
    cor: 'bg-rose-50 text-rose-700',
    link: '/manutencao',
    textoLink: 'Ver manutenções'
  }
}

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

function formatarHora(valor) {
  return new Date(valor).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

// As notificações são calculadas a partir dos dados do sistema.
// Cada uma tem um id estável para lembrar quais já foram lidas.
function montarNotificacoes({ insumos, reservas, equipamentos, manutencoes }, agora) {
  const lista = []

  insumos
    .filter(i => Number(i.quantidade_livre) <= Number(i.estoque_minimo))
    .forEach(i => {
      const unidade = UNIDADES[i.unidade] ?? i.unidade

      lista.push({
        id: `estoque-${i.id}`,
        tipo: 'estoque',
        titulo: `Estoque crítico: ${i.nome}`,
        texto: `Restam apenas ${formatarNumero(i.quantidade_livre)} ${unidade}. Solicite reposição.`,
        hora: 'Situação atual'
      })
    })

  // Reserva confirmada em máquina que está em manutenção
  const emManutencao = new Set(
    equipamentos.filter(e => e.status === 'manutencao').map(e => e.id)
  )

  reservas
    .filter(
      r =>
        r.status === 'confirmada' &&
        Date.parse(r.fim) >= agora &&
        emManutencao.has(r.equipamento_id)
    )
    .forEach(r => {
      lista.push({
        id: `conflito-${r.id}`,
        tipo: 'conflito',
        titulo: `Conflito de reserva: ${r.equipamento_nome}`,
        texto: `Existe uma reserva em uma máquina em manutenção (${new Date(r.inicio).toLocaleDateString('pt-BR')}, ${formatarHora(r.inicio)}).`,
        hora: new Date(r.inicio).toLocaleDateString('pt-BR')
      })
    })

  manutencoes
    .filter(
      m =>
        m.status === 'aberta' ||
        m.status === 'em_andamento' ||
        (m.status === 'agendada' &&
          m.agendada_para &&
          Date.parse(m.agendada_para) < agora)
    )
    .forEach(m => {
      lista.push({
        id: `manutencao-${m.id}`,
        tipo: 'manutencao',
        titulo:
          m.status === 'agendada'
            ? `Manutenção atrasada: ${m.equipamento_nome}`
            : `Manutenção em aberto: ${m.equipamento_nome}`,
        texto: m.descricao || `Manutenção ${m.tipo} ainda não concluída.`,
        hora: new Date(m.criado_em).toLocaleDateString('pt-BR')
      })
    })

  return lista
}

function Notificacoes() {
  const { usuario } = usePerfil()

  const [itens, setItens] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [filtro, setFiltro] = useState('')

  // Guarda neste navegador quais alertas já foram marcados como lidos.
  const chaveLidas = `fablab:notificacoes-lidas:${usuario?.id}`

  const [lidas, setLidas] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(chaveLidas)) ?? []
    } catch {
      return []
    }
  })

  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/inventario'),
      api('/reservas'),
      api('/equipamentos'),
      api('/manutencoes')
    ])
      .then(([insumos, reservas, equipamentos, manutencoes]) => {
        if (!ativo) return

        setItens(
          montarNotificacoes(
            { insumos, reservas, equipamentos, manutencoes },
            Date.now()
          )
        )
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
  }, [])

  const notificacoes = itens.map(item => ({
    ...item,
    lida: lidas.includes(item.id)
  }))

  const naoLidas = notificacoes.filter(
    (notificacao) => !notificacao.lida
  ).length

  const notificacoesFiltradas = notificacoes.filter(
    (notificacao) => filtro === '' || notificacao.tipo === filtro
  )

  function marcarTodasComoLidas() {
    const todas = Array.from(
      new Set([...lidas, ...itens.map(item => item.id)])
    )

    setLidas(todas)

    try {
      localStorage.setItem(chaveLidas, JSON.stringify(todas))
    } catch {
      // Sem armazenamento disponível: os alertas ficam lidos só nesta visita.
    }
  }

  return (
    <div className="w-full min-h-screen p-8 flex flex-col gap-6 bg-slate-50 text-slate-800 antialiased font-sans">

      {/* Cabeçalho */}
      <header className="flex justify-between items-center pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            ALERTAS DO SISTEMA
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Notificações
          </h1>

          <p role="status" className="text-xs text-slate-500">
            {carregando
              ? 'Carregando alertas...'
              : naoLidas === 0
                ? 'Tudo em dia.'
                : `${naoLidas} alerta(s) não lido(s).`}
          </p>
        </div>

        <div>
          <button
            type="button"
            onClick={marcarTodasComoLidas}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl"
          >
            Marcar todas como lidas
          </button>
        </div>
      </header>

      {/* Filtro */}
      <div className="flex gap-3">
        <select
          aria-label="Filtrar por tipo de alerta"
          value={filtro}
          onChange={(event) => setFiltro(event.target.value)}
          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Todos os alertas</option>
          <option value="estoque">Estoque crítico</option>
          <option value="conflito">Conflito de reserva</option>
          <option value="manutencao">Manutenção</option>
        </select>
      </div>

      {erroCarga && (
        <p role="alert" className="text-xs text-red-600 font-medium">
          Não foi possível carregar os alertas: {erroCarga}
        </p>
      )}

      {/* Lista de notificações */}
      <div className="flex flex-col gap-3">
        {notificacoesFiltradas.length > 0 ? (
          notificacoesFiltradas.map((notificacao) => {
            const tipo = TIPOS_NOTIFICACAO[notificacao.tipo]

            return (
              <div
                key={notificacao.id}
                className={`border border-slate-200 rounded-2xl p-5 flex items-center justify-between gap-4 ${
                  notificacao.lida ? 'bg-slate-50' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-4">
                  <div
                    aria-hidden="true"
                    className={`w-10 h-10 rounded-lg ${tipo.cor} flex items-center justify-center shrink-0`}
                  >
                    <Icone nome={tipo.icone} className="w-5 h-5" />
                  </div>

                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm font-semibold text-slate-800">
                      {!notificacao.lida && (
                        <span className="sr-only">Não lida: </span>
                      )}

                      {notificacao.titulo}

                      {!notificacao.lida && (
                        <span
                          aria-hidden="true"
                          className="inline-block w-2 h-2 rounded-full bg-blue-600 ml-2"
                        />
                      )}
                    </p>

                    <p className="text-xs text-slate-500">
                      {notificacao.texto}
                    </p>

                    <p className="text-[10px] text-slate-500">
                      {notificacao.hora}
                    </p>
                  </div>
                </div>

                <Link
                  to={tipo.link}
                  aria-label={`${tipo.textoLink}: ${notificacao.titulo}`}
                  className="text-xs font-semibold text-blue-600 hover:underline shrink-0"
                >
                  {tipo.textoLink}
                </Link>
              </div>
            )
          })
        ) : (
          <p className="text-sm text-slate-500 text-center py-10">
            {carregando ? 'Carregando...' : 'Nenhum alerta por aqui.'}
          </p>
        )}
      </div>

    </div>
  )
}

export default Notificacoes