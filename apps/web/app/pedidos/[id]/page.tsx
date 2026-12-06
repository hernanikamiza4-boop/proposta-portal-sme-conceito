'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { ArrowDownToLine, ArrowLeft, Check, Circle, FileText, MapPin, Upload } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { downloadDocument } from '@/lib/download';
import { useAuthStore } from '@/lib/auth-store';

type RequestDetail = { id: string; reference: string; status: string; paymentRef: string | null; paymentAmount: string | null; rejectionReason: string | null; createdAt: string; service: { name: string; description: string | null }; post: { name: string; province: string; municipality: string; address: string } | null; statusHistory: { status: string; note: string | null; createdAt: string }[]; documents: { id: string; originalName: string; mimeType: string; sizeBytes: string; createdAt: string }[] };
const milestones = ['DRAFT', 'SUBMITTED', 'PAID', 'UNDER_REVIEW', 'APPROVED', 'SCHEDULED', 'COMPLETED'];
const labels: Record<string, string> = { DRAFT: 'Rascunho', SUBMITTED: 'Submetido', PAYMENT_PENDING: 'Pagamento pendente', PAID: 'Pago', UNDER_REVIEW: 'Em análise', DOCUMENTS_REQUESTED: 'Documentos solicitados', APPROVED: 'Aprovado', SCHEDULED: 'Agendado', COMPLETED: 'Concluído', REJECTED: 'Rejeitado' };

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const token = useAuthStore((state) => state.accessToken);
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const query = useQuery({ queryKey: ['request', id], queryFn: () => api<RequestDetail>(`/requests/${id}`), enabled: Boolean(token && id), retry: false });
  const upload = useMutation({
    mutationFn: async (selectedFile: File) => {
      const body = new FormData();
      body.append('file', selectedFile);
      return api(`/requests/${id}/documents`, { method: 'POST', body });
    },
    onSuccess: async () => { setFile(null); await client.invalidateQueries({ queryKey: ['request', id] }); },
  });
  const payment = useMutation({
    mutationFn: () => api(`/requests/${id}/pay-simulated`, { method: 'POST' }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['request', id] }); await client.invalidateQueries({ queryKey: ['requests'] }); },
  });
  const submitDraft = useMutation({
    mutationFn: () => api(`/requests/${id}/submit`, { method: 'POST' }),
    onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['request', id] }), client.invalidateQueries({ queryKey: ['requests'] })]); },
  });
  const resubmitDocuments = useMutation({
    mutationFn: () => api(`/requests/${id}/resubmit-documents`, { method: 'POST' }),
    onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['request', id] }), client.invalidateQueries({ queryKey: ['requests'] })]); },
  });
  const download = useMutation({ mutationFn: ({ documentId, fileName }: { documentId: string; fileName: string }) => downloadDocument(documentId, fileName) });
  const currentIndex = query.data ? milestones.indexOf(query.data.status) : -1;
  return <AppShell title="Acompanhamento do pedido"><div className="mx-auto max-w-[920px]"><Link href="/pedidos" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} />Voltar aos pedidos</Link>
    {query.isLoading ? <div className="mt-6 h-64 animate-pulse rounded-lg bg-white" /> : query.isError || !query.data ? <div role="alert" className="mt-6 rounded-md border border-[#ebc3bc] bg-[#fff4f1] p-4 text-sm text-coral">{query.error?.message ?? 'Pedido não encontrado.'}</div> : <>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase text-forest">Acompanhamento</p><h2 className="mt-2 font-display text-4xl">{query.data.service.name}</h2><p className="mt-2 text-sm text-muted">Referência {query.data.reference}</p></div><span className="rounded-full bg-[#edf1e4] px-3 py-1.5 text-xs font-semibold text-forest">{labels[query.data.status] ?? query.data.status}</span></div>
      <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(270px,.7fr)]"><Card><CardHeader><CardTitle>Etapas do processo</CardTitle></CardHeader><CardContent className="pt-1"><ol className="space-y-0">{query.data.statusHistory.map((event, index) => <li key={`${event.status}-${event.createdAt}`} className="relative flex gap-4 pb-6 last:pb-0"><span className="relative grid size-7 shrink-0 place-items-center rounded-full bg-[#edf1e4] text-forest">{index <= currentIndex ? <Check size={14} /> : <Circle size={11} />}{index < query.data.statusHistory.length - 1 && <span className="absolute left-1/2 top-7 h-[calc(100%+1px)] w-px -translate-x-1/2 bg-line" />}</span><span className="min-w-0 flex-1"><b className="block text-sm">{labels[event.status] ?? event.status}</b><span className="mt-1 block text-xs text-muted">{format(new Date(event.createdAt), "d MMM yyyy 'às' HH:mm", { locale: pt })}</span>{event.note && <span className="mt-2 block text-xs leading-5 text-muted">{event.note}</span>}</span></li>)}</ol>{query.data.status === 'REJECTED' && query.data.rejectionReason && <div className="mt-5 rounded-md bg-[#fff4f1] p-3 text-sm text-coral"><b>Motivo da rejeição</b><p className="mt-1">{query.data.rejectionReason}</p></div>}</CardContent></Card>
        <div className="space-y-5"><Card><CardHeader><CardTitle>Resumo</CardTitle></CardHeader><CardContent className="space-y-4 pt-0"><div><span className="text-xs text-muted">Serviço</span><p className="mt-1 text-sm font-medium">{query.data.service.name}</p></div>{query.data.post && <div><span className="text-xs text-muted">Posto</span><p className="mt-1 flex items-start gap-2 text-sm font-medium"><MapPin size={15} className="mt-0.5 shrink-0 text-forest" />{query.data.post.name}, {query.data.post.municipality}</p></div>}<div><span className="text-xs text-muted">Data de criação</span><p className="mt-1 text-sm">{format(new Date(query.data.createdAt), 'd MMMM yyyy', { locale: pt })}</p></div>{query.data.paymentRef && <div className="rounded-md bg-paper p-3"><span className="text-xs text-muted">Referência de pagamento</span><p className="mt-1 break-all font-mono text-xs font-semibold">{query.data.paymentRef}</p>{query.data.paymentAmount && <p className="mt-1 text-xs text-muted">{Number(query.data.paymentAmount).toLocaleString('pt-AO')} AOA</p>}{query.data.status === 'SUBMITTED' && <><p className="mt-2 text-[10px] leading-4 text-muted">Esta confirmação é apenas de demonstração e não realiza um pagamento real.</p><Button size="sm" className="mt-3 w-full" onClick={() => payment.mutate()} disabled={payment.isPending}>{payment.isPending ? 'A confirmar...' : 'Confirmar pagamento de demonstração'}</Button>{payment.isError && <p role="alert" className="mt-2 text-xs text-coral">{payment.error.message}</p>}</>}</div>}{query.data.status === 'DRAFT' && <div><Button size="sm" className="w-full" onClick={() => submitDraft.mutate()} disabled={submitDraft.isPending}>{submitDraft.isPending ? 'A submeter...' : 'Submeter pedido'}</Button>{submitDraft.isError && <p role="alert" className="mt-2 text-xs text-coral">{submitDraft.error.message}</p>}</div>}{query.data.status === 'DOCUMENTS_REQUESTED' && <div><Button size="sm" className="w-full" onClick={() => resubmitDocuments.mutate()} disabled={!query.data.documents.length || resubmitDocuments.isPending}>{resubmitDocuments.isPending ? 'A reenviar...' : 'Reenviar documentos para análise'}</Button>{resubmitDocuments.isError && <p role="alert" className="mt-2 text-xs text-coral">{resubmitDocuments.error.message}</p>}</div>}</CardContent></Card>
        <Card><CardHeader><CardTitle>Documentos</CardTitle></CardHeader><CardContent className="pt-0">{query.data.documents.length ? query.data.documents.map((document) => <div key={document.id} className="flex items-center gap-2 py-2 text-sm"><FileText size={15} className="shrink-0 text-forest" /><span className="min-w-0 flex-1 truncate">{document.originalName}</span><button type="button" title="Transferir documento" onClick={() => download.mutate({ documentId: document.id, fileName: document.originalName })} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-paper"><ArrowDownToLine size={15} /></button></div>) : <p className="text-xs leading-5 text-muted">Ainda não foram anexados documentos a este pedido.</p>}
          {['DRAFT', 'DOCUMENTS_REQUESTED'].includes(query.data.status) && <form className="mt-3 border-t border-line pt-4" onSubmit={(event) => { event.preventDefault(); if (file) upload.mutate(file); }}><label className="block text-xs font-semibold">Anexar documento<input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs text-muted file:mr-3 file:rounded-md file:border-0 file:bg-paper file:px-3 file:py-2 file:text-xs file:font-semibold file:text-ink" /></label><p className="mt-2 text-[10px] text-muted">PDF, JPEG ou PNG · máximo 10 MB</p>{(upload.isError || download.isError) && <p role="alert" className="mt-2 text-xs text-coral">{upload.error?.message ?? download.error?.message}</p>}<Button type="submit" size="sm" variant="secondary" className="mt-3 w-full" disabled={!file || upload.isPending}><Upload size={14} />{upload.isPending ? 'A enviar...' : 'Enviar documento'}</Button></form>}
          {upload.isSuccess && <p role="status" className="mt-2 text-xs text-forest">Documento enviado com sucesso.</p>}</CardContent></Card></div>
      </div>
      <div className="mt-6"><Button asChild variant="secondary"><Link href="/agendamentos">Consultar agendamentos</Link></Button></div>
    </>}
  </div></AppShell>;
}
