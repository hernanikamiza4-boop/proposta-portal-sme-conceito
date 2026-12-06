'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { pt } from 'date-fns/locale';
import { Bell, Check, MailOpen } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
type Notification = { id: string; title: string; message: string; readAt: string | null; createdAt: string; channel: string; payload: { requestId?: string } | null };

export default function NotificationsPage() {
  const token = useAuthStore((state) => state.accessToken);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['notifications'], queryFn: () => api<Notification[]>('/notifications'), enabled: Boolean(token), retry: false });
  const markRead = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'PATCH' }), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) });
  const markAllRead = useMutation({ mutationFn: () => api<{ updated: number }>('/notifications/read-all', { method: 'PATCH' }), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) });
  const unread = query.data?.filter((item) => !item.readAt).length ?? 0;
  return <AppShell title="Notificações"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase text-forest">Actualizações</p><h2 className="mt-2 font-display text-4xl">Notificações</h2><p className="mt-2 text-sm text-muted">{unread ? `${unread} por ler` : 'Está a par dos seus processos.'}</p></div>{unread > 0 && <Button variant="secondary" size="sm" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending}><Check size={14} />{markAllRead.isPending ? 'A actualizar...' : 'Marcar todas como lidas'}</Button>}</div>
    {!token ? <div className="mt-7 rounded-md border border-line bg-white p-8 text-center text-sm">Inicie sessão para ver as suas notificações.<Button asChild className="mx-auto mt-4"><Link href="/login">Iniciar sessão</Link></Button></div> : query.isLoading ? <p className="mt-6 text-sm text-muted">A carregar notificações...</p> : query.isError ? <p role="alert" className="mt-6 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error.message}</p> : query.data?.length ? <div className="mt-7 divide-y divide-line border-y border-line">{query.data.map((item) => <article key={item.id} className={`flex gap-4 py-5 ${item.readAt ? 'opacity-70' : ''}`}><span className={`grid size-10 shrink-0 place-items-center rounded-md ${item.readAt ? 'bg-paper text-muted' : 'bg-[#edf1e4] text-forest'}`}><Bell size={17} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-semibold">{item.title}</h3><span className="text-[11px] text-muted">{formatDistanceToNow(new Date(item.createdAt), { addSuffix: true, locale: pt })}</span></div><p className="mt-2 text-sm leading-6 text-muted">{item.message}</p>{item.payload?.requestId && <Link href={`/pedidos/${item.payload.requestId}`} className="mt-2 inline-block text-xs font-semibold text-forest underline">Consultar pedido</Link>}</div>{!item.readAt && <button type="button" title="Marcar como lida" onClick={() => markRead.mutate(item.id)} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-paper"><MailOpen size={16} /></button>}</article>)}</div> : <div className="mt-7 rounded-lg border border-line bg-white p-12 text-center"><Check size={23} className="mx-auto text-forest" /><p className="mt-3 text-sm font-medium">Sem notificações</p><p className="mt-1 text-xs text-muted">As actualizações dos seus pedidos surgem nesta área.</p></div>}
  </AppShell>;

}
