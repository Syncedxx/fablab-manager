import { useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'

const ESTILO_STATUS = {
  'Comprar em breve': 'bg-rose-100 text-rose-700',
  Atenção: 'bg-amber-100 text-amber-700',
  OK: 'bg-emerald-100 text-emerald-700'
}

export default function Relatorios() {
  const [itens, setItens] = useState([])
  const [movimentacoes, setMovimentacoes] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')

  useEffect(() => {
    let ativo = true

    Promise.all([
      api('/inventario'),
      api('/movimentacoes').catch(() => [])
    ])
      .then(([listaInventario, listaMovimentacoes]) => {
        if (!ativo) return
        setItens(Array.isArray(listaInventario) ? listaInventario : [])
        setMovimentacoes(Array.isArray(listaMovimentacoes) ? listaMovimentacoes : [])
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

  const consumoPorMes = useMemo(() => {
    const mapa = new Map()

    for (const mov of movimentacoes) {
      const tipo = String(mov.tipo || '').toLowerCase()
      const ehConsumo =
        tipo === 'entrega' ||
        tipo.includes('saida') ||
        tipo.includes('saída') ||
        tipo.includes('consumo')
      const qtd = Number(mov.quantidade ?? 0)
      const dataRaw = mov.ocorrido_em || mov.criado_em || mov.data

      if (!ehConsumo || !dataRaw || Number.isNaN(qtd) || qtd <= 0) continue

      const data = new Date(dataRaw)
      if (Number.isNaN(data.getTime())) continue

      const chave = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`
      mapa.set(chave, (mapa.get(chave) || 0) + qtd)
    }

    return Array.from(mapa.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([mes, total]) => ({ mes, total }))
  }, [movimentacoes])

  const previsaoCompras = useMemo(() => {
    const mesesComRegistro = Math.max(consumoPorMes.length, 1)

    return itens.map(item => {
      const unidade = item.unidade ? ` ${item.unidade}` : ''
      const saldoLivre = Number(item.quantidade_livre ?? item.quantidade_total ?? 0)
      const estoqueMinimo = Number(item.estoque_minimo ?? 0)

      const consumidoItem = movimentacoes
        .filter(mov => {
          const tipo = String(mov.tipo || '').toLowerCase()
          const ehConsumo =
            tipo === 'entrega' ||
            tipo.includes('saida') ||
            tipo.includes('saída') ||
            tipo.includes('consumo')
          return (
            ehConsumo &&
            String(mov.insumo_nome || '').toLowerCase() === String(item.nome || '').toLowerCase()
          )
        })
        .reduce((soma, mov) => soma + (Number(mov.quantidade) || 0), 0)

      const mediaMensal = consumidoItem > 0 ? consumidoItem / mesesComRegistro : null
      const abaixoDoMinimo = estoqueMinimo > 0 && saldoLivre <= estoqueMinimo
      const mesesRestantes =
        mediaMensal && mediaMensal > 0 ? saldoLivre / mediaMensal : null

      let sugestaoCompra = 0
      if (mediaMensal && mediaMensal > 0) {
        const metaEstoque = Math.ceil(mediaMensal + estoqueMinimo)
        sugestaoCompra = Math.max(0, metaEstoque - saldoLivre)
      } else if (abaixoDoMinimo) {
        sugestaoCompra = Math.max(1, estoqueMinimo * 2 - saldoLivre)
      }

      let status = 'OK'
      if (saldoLivre <= 0 || abaixoDoMinimo || (mesesRestantes !== null && mesesRestantes <= 1)) {
        status = 'Comprar em breve'
      } else if (mesesRestantes !== null && mesesRestantes <= 2) {
        status = 'Atenção'
      }

      return {
        id: item.id,
        nome: item.nome,
        unidade,
        saldoLivre,
        estoqueMinimo,
        mediaMensal,
        mesesRestantes,
        sugestaoCompra,
        status
      }
    })
  }, [itens, movimentacoes, consumoPorMes])

  const itensCriticos = previsaoCompras.filter(item => item.status !== 'OK').length

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">

      {/* Cabeçalho */}
      <header className="flex flex-wrap justify-between items-center gap-4 pb-4 border-b border-slate-200">
        <div className="flex flex-col gap-0.5">
          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
            ESTOQUE · INDICADORES
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Relatório de Consumo e Previsão
          </h1>

          <p className="text-xs text-slate-500">
            Saídas mensais e estimativa de reposição com base no saldo livre e no estoque mínimo.
          </p>
        </div>
      </header>

      {erroCarga && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          Não foi possível carregar os dados do relatório: {erroCarga}
        </p>
      )}

      {/* Resumo rápido */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-800">Insumos monitorados</p>
          <p className="text-lg font-bold text-slate-900">{previsaoCompras.length}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-800">Meses com consumo</p>
          <p className="text-lg font-bold text-slate-900">{consumoPorMes.length}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-800">Reposição / atenção</p>
          <p className="text-lg font-bold text-blue-600">{itensCriticos}</p>
        </div>
      </div>

      {/* Consumo mensal */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Consumo mensal (entregas e saídas)
        </h2>

        {carregando ? (
          <p className="text-xs text-slate-500">Calculando consumo...</p>
        ) : consumoPorMes.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhuma saída/entrega registrada ainda. A previsão abaixo considera saldo livre e estoque mínimo.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {consumoPorMes.map(entry => (
              <div
                key={entry.mes}
                className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1"
              >
                <p className="text-[11px] font-semibold text-slate-500">{entry.mes}</p>
                <p className="text-base font-bold text-slate-900">{entry.total}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tabela de previsão de compras */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Previsão de compras por insumo</caption>

          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
            <tr>
              <th scope="col" className="p-4">Insumo</th>
              <th scope="col" className="p-4">Saldo livre</th>
              <th scope="col" className="p-4">Mínimo</th>
              <th scope="col" className="p-4">Média / mês</th>
              <th scope="col" className="p-4">Previsão</th>
              <th scope="col" className="p-4">Qtd. sugerida</th>
              <th scope="col" className="p-4">Situação</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {carregando && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">
                  Carregando previsão...
                </td>
              </tr>
            )}

            {!carregando && previsaoCompras.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">
                  Nenhum insumo ativo encontrado.
                </td>
              </tr>
            )}

            {previsaoCompras.map(row => (
              <tr key={row.id}>
                <td className="p-4 font-bold text-slate-800">{row.nome}</td>
                <td className="p-4 text-slate-700">{row.saldoLivre}{row.unidade}</td>
                <td className="p-4 text-slate-500">{row.estoqueMinimo}{row.unidade}</td>
                <td className="p-4 text-slate-500">
                  {row.mediaMensal !== null ? `${row.mediaMensal.toFixed(1)}${row.unidade}` : '—'}
                </td>
                <td className="p-4 text-slate-500">
                  {row.mesesRestantes !== null
                    ? `${row.mesesRestantes.toFixed(1)} mês(es)`
                    : 'Base no mínimo'}
                </td>
                <td className="p-4 font-bold text-slate-800">
                  {row.sugestaoCompra}{row.unidade}
                </td>
                <td className="p-4">
                  <span
                    className={`inline-block px-2 py-0.5 font-bold rounded-full text-[10px] ${ESTILO_STATUS[row.status]}`}
                  >
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  )
}