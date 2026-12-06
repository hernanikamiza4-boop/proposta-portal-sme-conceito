'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { Check, FileCheck2, Files, MapPin, Search, X } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
type RequestItem = { id: string; reference: string; status: string; paymentRef: string | null; submittedAt: string | null; createdAt: string; owner: { id: string; nif: string; fullName: string }; service: { id: string; name: string; category: string }; post: { id: string; name: string; province: string; municipality: string } | null };
const statusNames: Record<string, string> = { DRAFT: 'Rascunho', SUBMITTED: 'Submetido', PAID: 'Pago', UNDER_REVIEW: 'Em análise', DOCUMENTS_REQUESTED: 'Documentos solicitados', APPROVED: 'Aprovado', SCHEDULED: 'Agendado', COMPLETED: 'Concluído', REJECTED: 'Rejeitado' };

export default function AdminRequestsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [documentRequest, setDocumentRequest] = useState<{ id: string; message: string } | null>(null);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['admin-requests', status], queryFn: () => api<RequestItem[]>(`/requests/admin${status ? `?status=${status}` : ''}`), retry: false });
  const action = useMutation({
    mutationFn: ({ requestId, path, body }: { requestId: string; path: string; body?: object }) => api(`/requests/${requestId}/${path}`, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) }),
    onSuccess: async () => { setDocumentRequest(null); await Promise.all([client.invalidateQueries({ queryKey: ['admin-requests'] }), client.invalidateQueries({ queryKey: ['admin-summary'] })]); },
  });
  const visible = query.data?.filter((item) => `${item.reference} ${item.owner.fullName} ${item.owner.nif} ${item.service.name}`.toLowerCase().includes(search.toLowerCase())) ?? [];
  const statusOptions = ['', 'PAID', 'UNDER_REVIEW', 'DOCUMENTS_REQUESTED', 'APPROVED', 'SCHEDULED', 'COMPLETED', 'REJECTED'];

  return <AppShell title="Gestão de pedidos"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Análise de pedidos</h2><p className="mt-2 text-sm text-muted">Valide pagamentos, solicite documentos e registe decisões.</p></div>
    <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]"><label className="relative"><Search size={16} className="absolute left-3 top-3.5 text-muted" /><Input className="pl-9" placeholder="Pesquisar processo, utente ou serviço" value={search} onChange={(event) => setSearch(event.target.value)} /></label><select value={status} onChange={(event) => setStatus(event.target.value)} className="h-11 rounded-md border border-line bg-white px-3 text-sm"><option value="">Todos os estados</option>{statusOptions.filter(Boolean).map((value) => <option value={value} key={value}>{statusNames[value] ?? value}</option>)}</select></div>
    {query.isError && <p role="alert" className="mt-5 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error.message}</p>}
    <div className="mt-5 space-y-3">{query.isLoading ? <p className="text-sm text-muted">A carregar pedidos...</p> : visible.length ? visible.map((item) => <article key={item.id} className="rounded-lg border border-line bg-white p-5"><div className="flex flex-col justify-between gap-4 md:flex-row md:items-start"><div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#edf1e4] text-forest"><Files size={17} /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{item.service.name}</h3><span className="rounded-full bg-paper px-2.5 py-1 text-[10px] font-semibold">{statusNames[item.status] ?? item.status}</span></div><p className="mt-1 text-xs text-muted">{item.reference} · {format(new Date(item.createdAt), 'd MMM yyyy', { locale: pt })}</p><p className="mt-2 text-sm">{item.owner.fullName} <span className="text-xs text-muted">· NIF {item.owner.nif}</span></p>{item.post && <p className="mt-1 flex items-center gap-1 text-xs text-muted"><MapPin size={12} />{item.post.name}, {item.post.municipality}</p>}</div></div><div className="flex flex-wrap gap-2">{item.status === 'PAID' && <Button size="sm" onClick={() => action.mutate({ requestId: item.id, path: 'start-review' })}><FileCheck2 size={14} />Iniciar análise</Button>}{item.status === 'UNDER_REVIEW' && <><Button size="sm" onClick={() => action.mutate({ requestId: item.id, path: 'approve' })}><Check size={14} />Aprovar</Button><Button size="sm" variant="secondary" onClick={() => setDocumentRequest({ id: item.id, message: '' })}><Files size={14} />Pedir documentos</Button><Button size="sm" variant="coral" onClick={() => { const reason = window.prompt('Indique o motivo da rejeição:'); if (reason?.trim()) action.mutate({ requestId: item.id, path: 'reject', body: { reason } }); }}><X size={14} />Rejeitar</Button></>}{item.status === 'DOCUMENTS_REQUESTED' && <span className="self-center text-xs text-muted">A aguardar documentos do utente</span>}</div></div>
      {documentRequest?.id === item.id && <form className="mt-4 border-t border-line pt-4" onSubmit={(event) => { event.preventDefault(); if (documentRequest.message.trim().length >= 5) action.mutate({ requestId: item.id, path: 'request-documents', body: { message: documentRequest.message } }); }}><label className="block text-xs font-semibold">Documentos necessários<textarea value={documentRequest.message} onChange={(event) => setDocumentRequest({ id: item.id, message: event.target.value })} rows={3} minLength={5} maxLength={1000} required placeholder="Indique os documentos em falta e instruções para envio." className="mt-2 w-full rounded-md border border-line bg-white p-3 text-sm outline-none focus:border-forest" /></label><div className="mt-3 flex justify-end gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => setDocumentRequest(null)}>Cancelar</Button><Button size="sm" disabled={action.isPending}><Files size={14} />Enviar solicitação</Button></div></form>}
      </article>) : <div className="rounded-lg border border-line bg-white p-10 text-center text-sm text-muted">Não há pedidos neste filtro.</div>}{action.isError && <p role="alert" className="text-sm text-coral">{action.error.message}</p>}
    </div>
  </AppShell>;
}
