'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { ArrowRight, FilePlus2, Files, MapPin } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

type RequestItem = { id: string; reference: string; status: string; createdAt: string; service: { name: string; category: string }; post: { name: string; municipality: string; province: string } | null };
const statusNames: Record<string, string> = { DRAFT: 'Rascunho', SUBMITTED: 'Submetido', PAYMENT_PENDING: 'Pagamento pendente', PAID: 'Pago', UNDER_REVIEW: 'Em análise', DOCUMENTS_REQUESTED: 'Documentos solicitados', APPROVED: 'Aprovado', SCHEDULED: 'Agendado', COMPLETED: 'Concluído', REJECTED: 'Rejeitado' };

export default function RequestsPage() {
  const token = useAuthStore((state) => state.accessToken);
  const requests = useQuery({ queryKey: ['requests'], queryFn: () => api<RequestItem[]>('/requests'), enabled: Boolean(token), retry: false });
  return <AppShell title="Os meus pedidos"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase text-forest">Processos</p><h2 className="mt-2 font-display text-4xl">Os meus pedidos</h2><p className="mt-2 text-sm text-muted">Consulte o estado e acompanhe cada etapa.</p></div><Button asChild><Link href="/pedido/novo"><FilePlus2 size={16} />Novo pedido</Link></Button></div>
    {!token ? <div className="mt-8 rounded-md border border-line bg-white p-8 text-center"><p className="font-medium">Inicie sessão para ver os seus processos.</p><Button asChild className="mt-4"><Link href="/login">Iniciar sessão</Link></Button></div> : requests.isLoading ? <div className="mt-8 animate-pulse space-y-3">{[1,2,3].map((item) => <div key={item} className="h-24 rounded-md bg-white" />)}</div> : requests.isError ? <p role="alert" className="mt-8 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{requests.error.message}</p> : requests.data?.length ? <div className="mt-7 divide-y divide-line border-y border-line">{requests.data.map((item) => <Link key={item.id} href={`/pedidos/${item.id}`} className="group flex items-center gap-4 py-5"><span className="grid size-11 shrink-0 place-items-center rounded-md bg-white text-forest"><Files size={18} /></span><span className="min-w-0 flex-1"><b className="block truncate text-sm">{item.service.name}</b><span className="mt-1 block text-xs text-muted">{item.reference} · Criado em {format(new Date(item.createdAt), 'd MMM yyyy', { locale: pt })}</span>{item.post && <span className="mt-1 flex items-center gap-1 text-xs text-muted"><MapPin size={12} />{item.post.name}, {item.post.municipality}</span>}</span><span className="hidden rounded-full bg-[#edf1e4] px-3 py-1 text-xs font-semibold text-forest sm:inline">{statusNames[item.status] ?? item.status}</span><ArrowRight size={17} className="text-muted transition group-hover:translate-x-1 group-hover:text-forest" /></Link>)}</div> : <div className="mt-8 rounded-lg border border-line bg-white px-5 py-14 text-center"><span className="mx-auto grid size-12 place-items-center rounded-full bg-paper text-muted"><Files size={20} /></span><h3 className="mt-4 text-base font-semibold">Ainda não tem pedidos</h3><p className="mt-1 text-sm text-muted">Quando criar um pedido, poderá acompanhar todo o processo nesta área.</p><Button asChild className="mt-5"><Link href="/pedido/novo">Criar primeiro pedido</Link></Button></div>}
  </AppShell>;
}
