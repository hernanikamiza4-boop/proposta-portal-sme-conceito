'use client';

import { Download, FileSpreadsheet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
type Summary = { generatedAt: string; activeUsers: number; appointmentsToday: number; waitingInQueue: number; averageQueueAgeMinutes: number; requestsByStatus: Record<string, number>; posts: { code: string; name: string; province: string; municipality: string; scheduledCapacity: number; reserved: number; occupancyPercent: number }[] };
const labels: Record<string, string> = { DRAFT: 'Rascunhos', SUBMITTED: 'Submetidos', PAID: 'Pagos', UNDER_REVIEW: 'Em análise', DOCUMENTS_REQUESTED: 'Documentos pedidos', APPROVED: 'Aprovados', SCHEDULED: 'Agendados', COMPLETED: 'Concluídos', REJECTED: 'Rejeitados' };

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export default function ReportsPage() {
  const query = useQuery({ queryKey: ['admin-summary'], queryFn: () => api<Summary>('/dashboard/summary'), retry: false });
  const summary = query.data;
  function downloadReport() {
    if (!summary) return;
    const rows = [
      ['Relatório SME', new Date(summary.generatedAt).toLocaleString('pt-AO')],
      [],
      ['Pedidos por estado', 'Quantidade'],
      ...Object.entries(summary.requestsByStatus).map(([status, count]) => [labels[status] ?? status, count]),
      [],
      ['Posto', 'Província', 'Município', 'Vagas abertas', 'Reservas', 'Ocupação (%)'],
      ...summary.posts.map((post) => [post.name, post.province, post.municipality, post.scheduledCapacity, post.reserved, post.occupancyPercent]),
      [],
      ['Utilizadores activos', summary.activeUsers],
      ['Atendimentos hoje', summary.appointmentsToday],
      ['Utentes em fila', summary.waitingInQueue],
      ['Antiguidade média da fila (min)', summary.averageQueueAgeMinutes],
    ];
    const content = `\uFEFF${rows.map((row) => row.map((cell) => csvCell(cell ?? '')).join(';')).join('\r\n')}`;
    const objectUrl = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `relatorio-sme-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(objectUrl);
  }

  return <AppShell title="Relatórios"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Relatórios</h2><p className="mt-2 text-sm text-muted">Indicadores de pedidos, filas e capacidade de atendimento.</p></div><Button onClick={downloadReport} disabled={!summary}><Download size={15} />Exportar CSV</Button></div>
    {query.isError && <p role="alert" className="mt-6 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error.message}</p>}
    {summary && <><div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[['Utentes activos', summary.activeUsers], ['Atendimentos hoje', summary.appointmentsToday], ['Utentes em fila', summary.waitingInQueue], ['Antiguidade média da fila', `${summary.averageQueueAgeMinutes} min`]].map(([label, value]) => <Card key={String(label)}><CardContent className="pt-5"><p className="text-xs text-muted">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p></CardContent></Card>)}</div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card><CardHeader><CardTitle>Pedidos por estado</CardTitle></CardHeader><CardContent className="pt-0"><table className="w-full text-left text-sm"><thead className="border-b border-line text-xs text-muted"><tr><th className="py-2 font-medium">Estado</th><th className="py-2 text-right font-medium">Pedidos</th></tr></thead><tbody>{Object.entries(summary.requestsByStatus).map(([status, count]) => <tr key={status} className="border-b border-line last:border-0"><td className="py-3">{labels[status] ?? status}</td><td className="py-3 text-right font-semibold">{count}</td></tr>)}</tbody></table></CardContent></Card>
        <Card><CardHeader><CardTitle>Capacidade por posto</CardTitle></CardHeader><CardContent className="pt-0"><div className="divide-y divide-line">{summary.posts.map((post) => <div key={post.code} className="flex items-center justify-between gap-4 py-4"><span className="min-w-0"><b className="block truncate text-sm">{post.name}</b><span className="mt-1 block text-xs text-muted">{post.municipality}, {post.province}</span><span className="mt-1 block text-[11px] text-muted">{post.reserved} reservas em {post.scheduledCapacity} vagas</span></span><span className="min-w-12 text-right text-lg font-semibold">{post.occupancyPercent}%</span></div>)}</div></CardContent></Card></div><p className="mt-4 flex items-center gap-2 text-[11px] text-muted"><FileSpreadsheet size={14} />Os dados reflectem a consulta feita em {new Date(summary.generatedAt).toLocaleString('pt-AO')}.</p></>}
  </AppShell>;
}
