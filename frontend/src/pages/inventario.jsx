import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { Icone } from '../icones.jsx'

// Abreviações das unidades guardadas no banco
const UNIDADES = {
  unidade: 'un.',
  grama: 'g',
  metro: 'm',
  mililitro: 'ml'
}

// Como cada tipo de movimentação do banco aparece na tabela
const TIPOS_MOVIMENTACAO = {
  entrada: { rotulo: 'Entrada', ehEntrada: true },
  devolucao: { rotulo: 'Devolução', ehEntrada: true },
  ajuste_entrada: { rotulo: 'Ajuste (+)', ehEntrada: true },
  entrega: { rotulo: 'Saída', ehEntrada: false },
  ajuste_saida: { rotulo: 'Ajuste (-)', ehEntrada: false },
  estorno: { rotulo: 'Estorno', ehEntrada: false }
}

// Remove acentos e transforma o texto em minúsculas.
function simplificarTexto(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

// O banco devolve números como texto ("8.000"); aqui vira "8".
function formatarNumero(valor) {
  return Number(valor).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}

// Transforma um insumo da API no formato usado na tela.
// Crítico = o que está livre é menor ou igual ao estoque mínimo.
function prepararMaterial(item) {
  const livre = Number(item.quantidade_livre)
  const minimo = Number(item.estoque_minimo)

  return {
    id: item.id,
    nome: item.nome,
    categoria: item.categoria,
    unidade: item.unidade,
    saldo: `${formatarNumero(livre)} ${UNIDADES[item.unidade] ?? item.unidade}`,
    status: livre <= minimo ? 'Crítico' : 'Disponível'
  }
}

function Inventario() {
  // Dados que vêm da API
  const [materiais, setMateriais] = useState([])
  const [movimentacoes, setMovimentacoes] = useState([])
  const [projetos, setProjetos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')

  // Busca e filtro
  const [busca, setBusca] = useState('')
  const [categoriaSelecionada, setCategoriaSelecionada] = useState('')

  // Popup de solicitação
  const [modalAberto, setModalAberto] = useState(false)
  const [materialSelecionado, setMaterialSelecionado] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [projetoSelecionado, setProjetoSelecionado] = useState('')
  const [finalidade, setFinalidade] = useState('')
  const [erroModal, setErroModal] = useState('')
  const [enviando, setEnviando] = useState(false)

  const [avisoPedido, setAvisoPedido] = useState('')

  // Guardam o botão que abre o popup e o primeiro campo dele.
  const botaoAbrirRef = useRef(null)
  const campoMaterialRef = useRef(null)

  // Busca os dados reais quando a tela abre.
  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/inventario'),
      // O histórico não é essencial: se falhar, a tela abre sem ele.
      api('/movimentacoes').catch(() => []),
      api('/projetos')
    ])
      .then(([insumos, movs, projs]) => {
        if (!ativo) return

        setMateriais(insumos.map(prepararMaterial))
        setMovimentacoes(movs)
        setProjetos(projs)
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

  // Esconde o aviso de solicitação depois de 6 segundos.
  useEffect(() => {
    if (!avisoPedido) return

    const temporizador = setTimeout(() => {
      setAvisoPedido('')
    }, 6000)

    return () => clearTimeout(temporizador)
  }, [avisoPedido])

  // Com o popup aberto: foca o primeiro campo e fecha com Esc.
  // Ao fechar, o foco volta para o botão que abriu.
  useEffect(() => {
    if (!modalAberto) return

    const botaoQueAbriu = botaoAbrirRef.current

    campoMaterialRef.current.focus()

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

  // Categorias que existem de verdade no banco.
  const categorias = [...new Set(materiais.map(material => material.categoria))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))

  // Identifica os materiais com estoque crítico.
  const materiaisCriticos = materiais.filter(
    material => material.status === 'Crítico'
  )

  // Aplica os filtros de busca e categoria.
  const materiaisFiltrados = materiais.filter(material => {
    const textoMaterial = simplificarTexto(
      `${material.nome} ${material.categoria} ${material.saldo} ${material.status}`
    )

    const textoBusca = simplificarTexto(busca)

    const buscaOk = textoMaterial.includes(textoBusca)

    const categoriaOk =
      categoriaSelecionada === '' ||
      material.categoria === categoriaSelecionada

    return buscaOk && categoriaOk
  })

  const materialEscolhido = materiais.find(
    material => String(material.id) === materialSelecionado
  )

  function abrirModal() {
    setModalAberto(true)
  }

  function fecharModal() {
    setModalAberto(false)
    setErroModal('')
  }

  function limparFormulario() {
    setMaterialSelecionado('')
    setQuantidade('1')
    setProjetoSelecionado('')
    setFinalidade('')
  }

  // Envia a requisição de verdade para a API.
  async function solicitarMaterial(event) {
    event.preventDefault()

    setErroModal('')
    setEnviando(true)

    try {
      await api('/requisicoes', {
        method: 'POST',
        body: {
          projeto_id: Number(projetoSelecionado),
          finalidade,
          itens: [
            {
              insumo_id: Number(materialSelecionado),
              qtd_solicitada: Number(quantidade)
            }
          ]
        }
      })

      const projeto = projetos.find(
        item => String(item.id) === projetoSelecionado
      )

      setAvisoPedido(
        `Solicitação enviada: ${quantidade} x ${materialEscolhido.nome} para o projeto “${projeto.titulo}”. Acompanhe em Requisições.`
      )

      limparFormulario()
      fecharModal()
    } catch (err) {
      setErroModal(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <div className="w-full min-h-screen bg-slate-50 text-slate-800 antialiased font-sans p-8 flex flex-col gap-6">

        {/* Cabeçalho */}
        <header className="flex justify-between items-center pb-4 border-b border-slate-200">
          <div className="flex flex-col gap-0.5">
            <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
              MATERIAIS E INSUMO
            </p>

            <h1 className="text-2xl font-bold text-slate-900">
              Inventário
            </h1>

            <p className="text-xs text-slate-500">
              Consulte saldos e itens que precisam de atenção.
            </p>
          </div>

          <div>
            <button
              type="button"
              ref={botaoAbrirRef}
              onClick={abrirModal}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl flex items-center gap-2"
            >
              <Icone nome="mais" className="w-4 h-4" />
              Solicitar material
            </button>
          </div>
        </header>

        {/* Aviso de solicitação registrada (a área fica sempre na tela para o leitor de tela anunciar) */}
        <div role="status" className="empty:hidden">
          {avisoPedido && (
            <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-3">
              {avisoPedido}
            </p>
          )}
        </div>

        {/* Erro ao carregar os dados */}
        {erroCarga && (
          <p
            role="alert"
            className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
          >
            Não foi possível carregar o inventário: {erroCarga}
          </p>
        )}

        {/* Aviso de estoque crítico */}
        {materiaisCriticos.length > 0 && (
          <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3">
            Estoque crítico ({materiaisCriticos.length}):{' '}
            {materiaisCriticos.map(material => material.nome).join(', ')}.
          </p>
        )}

        {/* Busca e filtros */}
        <div id="conteudoInventarioPrincipal" className="flex gap-3">
          <input
            type="search"
            aria-label="Buscar material"
            placeholder="Buscar por nome do material..."
            value={busca}
            onChange={event => setBusca(event.target.value)}
            className="flex-1 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 placeholder-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-600"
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

        {/* Tabela de materiais */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm border-collapse">
            <caption className="sr-only">Lista de materiais</caption>

            <thead className="text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th scope="col" className="py-4 px-6">Material</th>
                <th scope="col" className="py-4 px-6 text-center">Categoria</th>
                <th scope="col" className="py-4 px-6 text-center">Saldo</th>
                <th scope="col" className="py-4 px-6 text-right">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {carregando && (
                <tr>
                  <td colSpan={4} className="py-6 px-6 text-center text-slate-500">
                    Carregando materiais...
                  </td>
                </tr>
              )}

              {!carregando && materiaisFiltrados.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 px-6 text-center text-slate-500">
                    Nenhum material encontrado.
                  </td>
                </tr>
              )}

              {materiaisFiltrados.map(material => (
                <tr
                  key={material.id}
                  className="hover:bg-slate-50/50"
                >
                  <td className="py-4 px-6 flex items-center gap-3 font-semibold text-slate-800">
                    <div
                      aria-hidden="true"
                      className="size-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 text-xs font-bold"
                    >
                      <Icone nome="pacote" className="w-4 h-4" />
                    </div>

                    <span>{material.nome}</span>
                  </td>

                  <td className="py-4 px-6 text-center text-slate-500">
                    {material.categoria}
                  </td>

                  <td className="py-4 px-6 text-center font-bold text-slate-800">
                    {material.saldo}
                  </td>

                  <td className="py-4 px-6 text-right">
                    <span
                      className={
                        material.status === 'Crítico'
                          ? 'inline-block px-3 py-1 text-xs font-semibold text-rose-700 bg-rose-50 rounded-full'
                          : 'inline-block px-3 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full'
                      }
                    >
                      {material.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Histórico de movimentações */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-sm font-bold text-slate-900">
              Histórico de movimentações
            </h2>

            <p className="text-xs text-slate-500">
              Últimas entradas e saídas de material.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-sm border-collapse">
              <caption className="sr-only">
                Histórico de movimentações de material
              </caption>

              <thead className="text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th scope="col" className="py-4 px-6">Data</th>
                  <th scope="col" className="py-4 px-6">Material</th>
                  <th scope="col" className="py-4 px-6 text-center">Tipo</th>
                  <th scope="col" className="py-4 px-6 text-center">Quantidade</th>
                  <th scope="col" className="py-4 px-6 text-right">Projeto / Origem</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {!carregando && movimentacoes.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 px-6 text-center text-slate-500">
                      Nenhuma movimentação registrada.
                    </td>
                  </tr>
                )}

                {movimentacoes.map(movimentacao => {
                  const tipo = TIPOS_MOVIMENTACAO[movimentacao.tipo] ?? {
                    rotulo: movimentacao.tipo,
                    ehEntrada: false
                  }

                  return (
                    <tr
                      key={movimentacao.id}
                      className="hover:bg-slate-50/50"
                    >
                      <td className="py-4 px-6 text-slate-500">
                        {new Date(movimentacao.ocorrido_em).toLocaleDateString('pt-BR')}
                      </td>

                      <td className="py-4 px-6 font-semibold text-slate-800">
                        {movimentacao.insumo_nome}
                      </td>

                      <td className="py-4 px-6 text-center">
                        <span
                          className={
                            tipo.ehEntrada
                              ? 'inline-block px-3 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full'
                              : 'inline-block px-3 py-1 text-xs font-semibold text-blue-600 bg-blue-50 rounded-full'
                          }
                        >
                          {tipo.rotulo}
                        </span>
                      </td>

                      <td className="py-4 px-6 text-center font-bold text-slate-800">
                        {formatarNumero(movimentacao.quantidade)}{' '}
                        {UNIDADES[movimentacao.unidade] ?? movimentacao.unidade}
                      </td>

                      <td className="py-4 px-6 text-right text-slate-500">
                        {movimentacao.projeto || movimentacao.motivo || '-'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

      </div>

      {/* Popup: solicitar material */}
      <div
        className={`${
          modalAberto ? 'flex' : 'hidden'
        } fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 items-center justify-center p-4`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tituloModalSolicitar"
          className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 flex flex-col gap-4"
        >

          {/* Cabeçalho do popup */}
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <div>
              <h3
                id="tituloModalSolicitar"
                className="font-bold text-slate-900 text-sm"
              >
                Solicitar material
              </h3>

              <p className="text-[11px] text-slate-500">
                Escolha o material, a quantidade e o projeto.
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
            onSubmit={solicitarMaterial}
            className="flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoMaterial"
                className="text-xs font-semibold text-slate-700"
              >
                Material
              </label>

              <select
                id="campoMaterial"
                ref={campoMaterialRef}
                value={materialSelecionado}
                onChange={event => setMaterialSelecionado(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione o material</option>

                {materiais.map(material => (
                  <option key={material.id} value={material.id}>
                    {material.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoQuantidade"
                className="text-xs font-semibold text-slate-700"
              >
                Quantidade
                {materialEscolhido &&
                  ` (${UNIDADES[materialEscolhido.unidade] ?? materialEscolhido.unidade})`}
              </label>

              <input
                id="campoQuantidade"
                type="number"
                min="0.001"
                step="any"
                value={quantidade}
                onChange={event => setQuantidade(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="campoProjeto"
                className="text-xs font-semibold text-slate-700"
              >
                Projeto
              </label>

              <select
                id="campoProjeto"
                value={projetoSelecionado}
                onChange={event => setProjetoSelecionado(event.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Selecione o projeto</option>

                {projetos.map(projeto => (
                  <option key={projeto.id} value={projeto.id}>
                    {projeto.titulo}
                  </option>
                ))}
              </select>

              {projetos.length === 0 && !carregando && (
                <p className="text-[11px] text-slate-500">
                  Nenhum projeto cadastrado ainda. Peça ao instrutor para criar um.
                </p>
              )}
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
                placeholder="Ex.: protótipo da peça principal"
                className="w-full border border-slate-200 rounded-lg p-2 text-xs placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-600"
              />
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
                {enviando ? 'Enviando...' : 'Solicitar'}
              </button>
            </div>
          </form>

        </div>
      </div>
    </>
  )
}

export default Inventario