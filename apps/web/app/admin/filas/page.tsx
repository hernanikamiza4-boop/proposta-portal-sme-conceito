'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { pt } from 'date-fns/locale';
import { BellRing, Check, ChevronDown, UserRound, UserRoundMinus } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
type Post = { id: string; name: string; province: string; municipality: string };
type Entry = { id: string; priority: number; status: string; joinedAt: string; user: { id: string; nif: string; fullName: string }; post: { id: string; name: string; municipality: string }; service: { name: string }; request: { reference: string } };

export default function AdminQueuesPage() {
  const [postId, setPostId] = useState('');
  const [priorities, setPriorities] = useState<Record<string, number>>({});
  const client = useQueryClient();
  const posts = useQuery({ queryKey: ['posts'], queryFn: () => api<Post[]>('/posts'), retry: false });
  const queue = useQuery({ queryKey: ['admin-queue', postId], queryFn: () => api<Entry[]>(`/queues/admin${postId ? `?postId=${postId}` : ''}`), retry: false });
  const updatePriority = useMutation({ mutationFn: ({ id, priority }: { id: string; priority: number }) => api(`/queues/${id}/priority`, { method: 'PATCH', body: JSON.stringify({ priority }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-queue'] }) });
  const invite = useMutation({ mutationFn: (id: string) => api(`/queues/${id}/invite`, { method: 'POST' }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-queue'] }) });
  const release = useMutation({ mutationFn: (id: string) => api(`/queues/${id}/release`, { method: 'POST' }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-queue'] }) });

  return <AppShell title="Gestão de filas"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Filas virtuais</h2><p className="mt-2 text-sm text-muted">Organize prioridades e convoque utentes para o agendamento.</p></div>
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"><label className="flex-1 text-xs font-semibold text-muted">POSTO<select value={postId} onChange={(event) => setPostId(event.target.value)} className="mt-1 h-11 w-full rounded-md border border-line bg-white px-3 text-sm font-normal text-ink sm:max-w-sm"><option value="">Todos os postos</option>{posts.data?.map((post) => <option value={post.id} key={post.id}>{post.name} · {post.municipality}</option>)}</select></label><span className="text-xs text-muted">{queue.data?.length ?? 0} entradas activas</span></div>
    {queue.isError && <p role="alert" className="mt-5 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{queue.error.message}</p>}
    <div className="mt-5 overflow-hidden rounded-lg border border-line bg-white">{queue.isLoading ? <p className="p-6 text-sm text-muted">A carregar filas...</p> : queue.data?.length ? <div className="divide-y divide-line">{queue.data.map((entry, index) => <div key={entry.id} className="grid gap-4 p-4 xl:grid-cols-[40px_minmax(0,1.3fr)_minmax(160px,.7fr)_minmax(190px,.8fr)] xl:items-center"><div className="grid size-9 place-items-center rounded-md bg-[#edf1e4] text-sm font-bold text-forest">{index + 1}</div><div className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-paper text-muted"><UserRound size={16} /></span><span className="min-w-0"><b className="block truncate text-sm">{entry.user.fullName}</b><span className="mt-1 block text-xs text-muted">NIF {entry.user.nif} · {entry.request.reference}</span><span className="mt-1 block text-xs text-muted">{entry.service.name} · {entry.post.municipality}</span></span></div><div><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${entry.status === 'INVITED' ? 'bg-[#f7ead8] text-[#986015]' : 'bg-[#edf1e4] text-forest'}`}>{entry.status === 'INVITED' ? 'Convocado' : 'À espera'}</span><p className="mt-2 text-[11px] text-muted">Na fila {formatDistanceToNow(new Date(entry.joinedAt), { addSuffix: true, locale: pt })}</p></div><div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor={`priority-${entry.id}`}>Prioridade de {entry.user.fullName}</label><Input id={`priority-${entry.id}`} className="h-9 w-20" type="number" min={0} max={1000} value={priorities[entry.id] ?? entry.priority} onChange={(event) => setPriorities((current) => ({ ...current, [entry.id]: Number(event.target.value) }))} /><Button size="sm" variant="secondary" title="Guardar prioridade" onClick={() => updatePriority.mutate({ id: entry.id, priority: priorities[entry.id] ?? entry.priority })} disabled={updatePriority.isPending}><ChevronDown size={14} />Prioridade</Button>{entry.status === 'WAITING' && <Button size="sm" onClick={() => invite.mutate(entry.id)} disabled={invite.isPending}><BellRing size={14} /><span className="hidden sm:inline">Convocar</span></Button>}<button type="button" title="Remover da fila" onClick={() => release.mutate(entry.id)} disabled={release.isPending} className="grid size-9 place-items-center rounded-md text-muted hover:bg-[#fff4f1] hover:text-coral"><UserRoundMinus size={16} /></button></div></div>)}</div> : <div className="p-10 text-center"><Check size={22} className="mx-auto text-forest" /><p className="mt-3 text-sm font-medium">Sem utentes em espera</p><p className="mt-1 text-xs text-muted">As novas entradas aparecem aqui após aprovação dos pedidos.</p></div>}</div>
    {(updatePriority.isError || invite.isError || release.isError) && <p role="alert" className="mt-4 text-sm text-coral">{updatePriority.error?.message ?? invite.error?.message ?? release.error?.message}</p>}
  </AppShell>;
}
