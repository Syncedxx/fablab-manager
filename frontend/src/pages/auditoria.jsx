import { useEffect, useState } from 'react'
import { api } from '../api.js'

export default function Auditoria() {
  const [logs, setLogs] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState('')

  useEffect(() => {
    let ativo = true
    api('/auditoria')
      .then(dados => {
        if (!ativo) return
        setLogs(Array.isArray(dados) ? dados : [])
        setErroCarga('')
      })
      .catch(err => {
        if (ativo) setErroCarga(err.message || 'Erro ao carregar logs de auditoria.')
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })

    return () => {
      ativo = false
    }
  }, [])

  return (
    <div className="h-screen overflow-y-auto p-8 space-y-6 bg-slate-50 text-slate-800 font-sans antialiased">
      <header className="pb-4 border-b border-slate-200 flex flex-col gap-0.5">
        <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
          SEGURANÇA · TRILHA DE AUDITORIA
        </p>
        <h1 className="text-2xl font-bold text-slate-900">
          Logs de Auditoria
        </h1>
        <p className="text-xs text-slate-500">
          Registro de ações críticas executadas no sistema (últimos 100 eventos).
        </p>
      </header>

      {erroCarga && (
        <p
          role="alert"
          className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3"
        >
          {erroCarga}
        </p>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Logs de auditoria</caption>
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
            <tr>
              <th scope="col" className="p-4">Data/Hora</th>
              <th scope="col" className="p-4">Ação</th>
              <th scope="col" className="p-4">Entidade</th>
              <th scope="col" className="p-4">Ator</th>
              <th scope="col" className="p-4">Transição / Motivo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {carregando && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  Carregando registros...
                </td>
              </tr>
            )}
            {!carregando && logs.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  Nenhum registro encontrado.
                </td>
              </tr>
            )}
            {logs.map(log => (
              <tr key={log.id}>
                <td className="p-4 text-slate-500 whitespace-nowrap">
                  {log.ocorrido_em
                    ? new Date(log.ocorrido_em).toLocaleString('pt-BR')
                    : '—'}
                </td>
                <td className="p-4 font-bold text-slate-800">{log.acao}</td>
                <td className="p-4 text-slate-600">
                  {log.entidade_tipo}
                  {log.entidade_id ? ` #${log.entidade_id}` : ''}
                </td>
                <td className="p-4 text-slate-700">{log.ator_nome || 'Sistema'}</td>
                <td className="p-4 text-slate-500">
                  {(log.estado_anterior || log.estado_novo) && (
                    <span className="block font-semibold text-slate-700">
                      {log.estado_anterior || '—'} → {log.estado_novo || '—'}
                    </span>
                  )}
                  {log.motivo && <span>{log.motivo}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}