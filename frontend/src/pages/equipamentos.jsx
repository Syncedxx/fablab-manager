import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { usePerfil } from '../perfilcontext.jsx'
import { Icone } from '../icones.jsx'

// Sugestões que aparecem no campo de categoria (dá para digitar outra).
const CATEGORIAS_SUGERIDAS = [
  'Impressora 3D',
  'Corte a laser',
  'Eletrônica',
  'CNC'
]

// Cores de cada situação do equipamento
const ESTILOS_SITUACAO = {
  livre: 'text-emerald-700 bg-emerald-50',
  uso: 'text-amber-700 bg-amber-50',
  manutencao: 'text-rose-700 bg-rose-50',
  inativo: 'text-slate-600 bg-slate-100'
}

// Remove acentos e transforma o texto em minúsculas.
function simplificarTexto(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

// Transforma um equipamento da API no formato usado na tela.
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
      const hora = new Date(reservaAtual.fim).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      })

      situacao = 'uso'
      rotulo = `Em uso até ${hora}`
    }
  }

  const proxima = item.proxima_manutencao_em

  return {
    id: item.id,
    codigo: item.codigo,
    nome: item.nome,
    categoria: item.categoria,
    situacao,
    rotulo,
    proximaManutencao: proxima
      ? new Date(proxima).toLocaleDateString('pt-BR')
      : '-',
    manutencaoVencida: proxima ? Date.parse(proxima) < agora : false
  }
}

export default function Equipamentos() {
  const { perfil } = usePerfil()

  // Dados que vêm da API
  const [equipamentos, setEquipamentos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')

  // Muda de valor para pedir os dados de novo depois de cadastrar.
  const [versao, setVersao] = useState(0)

  // Busca e filtro
  const [busca, setBusca] = useState('')
  const [categoriaSelecionada, setCategoriaSelecionada] = useState('')

  // Popup de cadastro
  const [modalAberto, setModalAberto] = useState(false)
  const [novoCodigo, setNovoCodigo] = useState('')
  const [novoNome, setNovoNome] = useState('')
  const [novaCategoria, setNovaCategoria] = useState('')
  const [novoStatus, setNovoStatus] = useState('disponivel')
  const [novoIntervalo, setNovoIntervalo] = useState('')
  const [erroModal, setErroModal] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Guardam o botão que abre o popup e o primeiro campo dele.
  const botaoAbrirRef = useRef(null)
  const campoCodigoRef = useRef(null)

  // Busca os equipamentos reais quando a tela abre e depois de cadastrar.
  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/equipamentos'),
      // As reservas só servem para mostrar "Em uso": se falhar, a tela abre sem isso.
      api('/reservas').catch(() => [])
    ])
      .then(([lista, reservas]) => {
        if (!ativo) return

        const agora = Date.now()

        setEquipamentos(
          lista.map(item => prepararEquipamento(item, reservas, agora))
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
  }, [versao])

  // Com o popup aberto: foca o primeiro campo e fecha com Esc.
  // Ao fechar, o foco volta para o botão que abriu.
  useEffect(() => {
    if (!modalAberto) return

    const botaoQueAbriu = botaoAbrirRef.current

    campoCodigoRef.current.focus()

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

  const podeCadastrar =
    perfil === 'instrutor' || perfil === 'administrador'

  // Categorias que existem de verdade no banco.
  const categorias = [
    ...new Set(equipamentos.map(equipamento => equipamento.categoria))
  ].sort((a, b) => a.localeCompare(b, 'pt-BR'))

  // Sugestões do campo de categoria do cadastro.
  const sugestoesCategoria = [
    ...new Set([...CATEGORIAS_SUGERIDAS, ...categorias])
  ]

  const equipamentosFiltrados = equipamentos.filter(equipamento => {
    const textoEquipamento = simplificarTexto(
      `${equipamento.nome} ${equipamento.codigo} ${equipamento.categoria} ${equipamento.rotulo}`
    )

    const correspondeBusca = textoEquipamento.includes(
      simplificarTexto(busca)
    )

    const correspondeCategoria =
      categoriaSelecionada === '' ||
      equipamento.categoria === categoriaSelecionada

    return correspondeBusca && correspondeCategoria
  })

  function abrirModal() {
    setErroModal('')
    setModalAberto(true)
  }

  function fecharModal() {
    setModalAberto(false)
    setErroModal('')
  }

  // Envia o novo equipamento para a API.
  async function cadastrarEquipamento(event) {
    event.preventDefault()

    setErroModal('')
    setEnviando(true)

    try {
      await api('/equipamentos', {
        method: 'POST',
        body: {
          codigo: novoCodigo.trim(),
          nome: novoNome.trim(),
          categoria: novaCategoria.trim(),
          status: novoStatus,
          intervalo_manutencao_dias: novoIntervalo || undefined
        }
      })

      setNovoCodigo('')
      setNovoNome('')
      setNovaCategoria('')
      setNovoStatus('disponivel')
      setNovoIntervalo('')

      setModalAberto(false)
      setVersao(atual => atual + 1)
    } catch (err) {
      setErroModal(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div
      id="painelDireita"
      className="flex-1 min-h-screen p-8 flex flex-col gap-6 bg-slate-50 text-slate-800 antialiased font-sans"
    >

      {/* Cabeçalho */}
      <header className="flex justify-between items-center pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            MÁQUINAS DO LABORATÓRIO
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Equipamentos
          </h1>

          <p className="text-xs text-slate-500">
            Consulte a disponibilidade das máquinas.
          </p>
        </div>

        {podeCadastrar && (
          <div>
            <button
              type="button"
              ref={botaoAbrirRef}
              onClick={abrirModal}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl flex items-center gap-2"
            >
              <Icone nome="mais" className="w-4 h-4" />
              Cadastrar equipamento
            </button>
          </div>
        )}
      </header>

      {/* Erro ao carregar os dados */}
      {erroCarga && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          Não foi possível carregar os equipamentos: {erroCarga}
        </p>
      )}

      {/* Busca e filtro */}
      <div
        id="conteudoEquipamentosPrincipal"
        className="flex gap-3"
      >
        <input
          type="search"
          aria-label="Buscar equipamento"
          value={busca}
          onChange={event => setBusca(event.target.value)}
          placeholder="Buscar por nome ou código do equipamento..."
          className="flex-1 min-w-0 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
        />

        <select
          aria-label="Filtrar por categoria"
          value={categoriaSelecionada}
          onChange={event => setCategoriaSelecionada(event.target.value)}
          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
        >
          <option value="">Todas as categorias</option>

          {categorias.map(categoria => (
            <option key={categoria} value={categoria}>
              {categoria}
            </option>
          ))}
        </select>
      </div>

      {/* Tabela de Equipamentos */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <caption className="sr-only">Lista de equipamentos</caption>

            <thead className="text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th scope="col" className="py-4 px-6">Equipamento</th>

                <th scope="col" className="py-4 px-6 text-center">
                  Categoria
                </th>

                <th scope="col" className="py-4 px-6 text-center">
                  Próxima manutenção
                </th>

                <th scope="col" className="py-4 px-6 text-right">
                  Status
                </th>
              </tr>
            </thead>

            <tbody
              id="listaEquipamentos"
              className="divide-y divide-slate-100"
            >
              {carregando && (
                <tr>
                  <td colSpan={4} className="py-6 px-6 text-center text-slate-500">
                    Carregando equipamentos...
                  </td>
                </tr>
              )}

              {!carregando && equipamentosFiltrados.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 px-6 text-center text-slate-500">
                    Nenhum equipamento encontrado.
                  </td>
                </tr>
              )}

              {equipamentosFiltrados.map(equipamento => (
                <tr
                  key={equipamento.id}
                  className="linha hover:bg-slate-50/50"
                >
                  <td className="py-4 px-6 font-semibold text-slate-800">
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden="true"
                        className="size-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 text-xs font-bold"
                      >
                        <Icone nome="impressora" className="w-4 h-4" />
                      </div>

                      <div className="flex flex-col">
                        <span>{equipamento.nome}</span>

                        <span className="text-[11px] font-normal text-slate-500">
                          {equipamento.codigo}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className="py-4 px-6 text-center text-slate-500">
                    {equipamento.categoria}
                  </td>

                  <td
                    className={`py-4 px-6 text-center font-bold ${
                      equipamento.manutencaoVencida
                        ? 'text-rose-700'
                        : 'text-slate-800'
                    }`}
                  >
                    {equipamento.proximaManutencao}
                    {equipamento.manutencaoVencida && (
                      <span className="block text-[10px] font-semibold">
                        Vencida
                      </span>
                    )}
                  </td>

                  <td className="py-4 px-6 text-right">
                    <span
                      className={`inline-block px-3 py-1 text-xs font-semibold rounded-full ${ESTILOS_SITUACAO[equipamento.situacao]}`}
                    >
                      {equipamento.rotulo}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Popup: cadastrar equipamento */}
      <div
        className={`fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4 ${
          modalAberto ? 'flex' : 'hidden'
        }`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tituloModalEquipamento"
          className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
        >

          {/* Cabeçalho */}
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <div>
              <h2
                id="tituloModalEquipamento"
                className="font-bold text-slate-900 text-sm"
              >
                Cadastrar equipamento
              </h2>

              <p className="text-[11px] text-slate-500">
                Informe os dados da máquina.
              </p>
            </div>

            <button
              type="button"
              onClick={fecharModal}
              className="text-slate-500 hover:text-slate-700 text-sm font-bold p-2"
              aria-label="Fechar"
            >
              <Icone nome="fechar" className="w-4 h-4" />
            </button>
          </div>

          {/* Formulário */}
          <form
            onSubmit={cadastrarEquipamento}
            className="flex flex-col gap-3"
          >

            <div className="grid grid-cols-2 gap-2">

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoCodigo"
                  className="text-xs font-semibold text-slate-700"
                >
                  Código
                </label>

                <input
                  id="campoCodigo"
                  ref={campoCodigoRef}
                  type="text"
                  value={novoCodigo}
                  onChange={event => setNovoCodigo(event.target.value)}
                  required
                  placeholder="Ex.: IMP-001"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoCategoria"
                  className="text-xs font-semibold text-slate-700"
                >
                  Categoria
                </label>

                <input
                  id="campoCategoria"
                  type="text"
                  list="sugestoesCategoria"
                  value={novaCategoria}
                  onChange={event => setNovaCategoria(event.target.value)}
                  required
                  placeholder="Ex.: Impressora 3D"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
                />

                <datalist id="sugestoesCategoria">
                  {sugestoesCategoria.map(sugestao => (
                    <option key={sugestao} value={sugestao} />
                  ))}
                </datalist>
              </div>

            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoNome"
                className="text-xs font-semibold text-slate-700"
              >
                Nome
              </label>

              <input
                id="campoNome"
                type="text"
                value={novoNome}
                onChange={event => setNovoNome(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoStatus"
                  className="text-xs font-semibold text-slate-700"
                >
                  Status
                </label>

                <select
                  id="campoStatus"
                  value={novoStatus}
                  onChange={event => setNovoStatus(event.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="disponivel">Disponível</option>
                  <option value="manutencao">Manutenção</option>
                  <option value="inativo">Inativo</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="campoIntervalo"
                  className="text-xs font-semibold text-slate-700"
                >
                  Manutenção a cada (dias)
                </label>

                <input
                  id="campoIntervalo"
                  type="number"
                  min="1"
                  step="1"
                  value={novoIntervalo}
                  onChange={event => setNovoIntervalo(event.target.value)}
                  placeholder="Opcional"
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

            </div>

            {erroModal && (
              <p role="alert" className="text-xs text-red-600 font-medium">
                {erroModal}
              </p>
            )}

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
                {enviando ? 'Cadastrando...' : 'Cadastrar'}
              </button>
            </div>

          </form>
        </div>
      </div>

    </div>
  )
}