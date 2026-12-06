'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldCheck, UserRound, UserRoundX } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
type Role = 'CITIZEN' | 'TECHNICIAN' | 'POST_MANAGER' | 'ADMINISTRATOR';
type Post = { id: string; code: string; name: string };
type User = { id: string; nif: string; fullName: string; phone: string; email: string; isActive: boolean; createdAt: string; roleLinks: { role: { code: Role; name: string } }[]; postAssignments: { post: Post }[] };
type UserPage = { items: User[]; page: number; limit: number; total: number; pages: number };
const roleNames: Record<Role, string> = { CITIZEN: 'Utente', TECHNICIAN: 'Técnico', POST_MANAGER: 'Gestor de posto', ADMINISTRATOR: 'Administrador' };

export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<Record<string, Role[]>>({});
  const [selectedPosts, setSelectedPosts] = useState<Record<string, string[]>>({});
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['admin-users', search], queryFn: () => api<UserPage>(`/users?limit=50${search ? `&search=${encodeURIComponent(search)}` : ''}`), retry: false });
  const postsQuery = useQuery({ queryKey: ['admin-post-options'], queryFn: () => api<Post[]>('/posts'), retry: false });
  const updateStatus = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-users'] }) });
  const updateRoles = useMutation({ mutationFn: ({ id, roles }: { id: string; roles: Role[] }) => api(`/users/${id}/roles`, { method: 'PATCH', body: JSON.stringify({ roles }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-users'] }) });
  const updatePosts = useMutation({ mutationFn: ({ id, postIds }: { id: string; postIds: string[] }) => api(`/users/${id}/posts`, { method: 'PATCH', body: JSON.stringify({ postIds }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-users'] }) });

  return <AppShell title="Gestão de utilizadores"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Utilizadores</h2><p className="mt-2 text-sm text-muted">Pesquise contas, atribua perfis e controle o acesso.</p></div>
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"><label className="relative max-w-md flex-1"><Search size={16} className="absolute left-3 top-3.5 text-muted" /><Input className="pl-9" placeholder="Pesquisar por nome, NIF ou email" value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className="text-xs text-muted">{query.data?.total ?? 0} utilizadores</span></div>
    {query.isError && <p role="alert" className="mt-5 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error.message}</p>}
    <div className="mt-5 overflow-hidden rounded-lg border border-line bg-white">{query.isLoading ? <p className="p-6 text-sm text-muted">A carregar utilizadores...</p> : query.data?.items.length ? <div className="divide-y divide-line">{query.data.items.map((user) => { const roles = selectedRoles[user.id] ?? user.roleLinks.map(({ role }) => role.code); const posts = selectedPosts[user.id] ?? user.postAssignments.map(({ post }) => post.id); return <div key={user.id} className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(210px,.7fr)_auto] lg:items-center"><div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#edf1e4] text-forest"><UserRound size={17} /></span><span className="min-w-0"><b className="block truncate text-sm">{user.fullName}</b><span className="mt-1 block truncate text-xs text-muted">NIF {user.nif} · {user.email}</span><span className="mt-1 block text-xs text-muted">{user.phone}</span></span></div><label className="text-[11px] font-semibold text-muted">PERFIS<select multiple value={roles} onChange={(event) => setSelectedRoles((current) => ({ ...current, [user.id]: Array.from(event.target.selectedOptions, (option) => option.value as Role) }))} className="mt-1 h-[76px] w-full rounded-md border border-line bg-white p-2 text-xs text-ink">{Object.entries(roleNames).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label><label className="text-[11px] font-semibold text-muted">POSTOS<select multiple value={posts} onChange={(event) => setSelectedPosts((current) => ({ ...current, [user.id]: Array.from(event.target.selectedOptions, (option) => option.value) }))} className="mt-1 h-[76px] w-full rounded-md border border-line bg-white p-2 text-xs text-ink">{postsQuery.data?.map((post) => <option key={post.id} value={post.id}>{post.name}</option>)}</select></label><div className="flex items-center justify-between gap-2 lg:justify-end"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${user.isActive ? 'bg-[#edf1e4] text-forest' : 'bg-[#f4e5e2] text-coral'}`}>{user.isActive ? 'Activo' : 'Inactivo'}</span><Button variant="secondary" size="sm" disabled={updateRoles.isPending} onClick={() => updateRoles.mutate({ id: user.id, roles })}><ShieldCheck size={14} />Guardar perfis</Button><Button variant="secondary" size="sm" disabled={updatePosts.isPending} onClick={() => updatePosts.mutate({ id: user.id, postIds: posts })}><ShieldCheck size={14} />Guardar postos</Button><button type="button" title={user.isActive ? 'Desactivar conta' : 'Activar conta'} onClick={() => updateStatus.mutate({ id: user.id, isActive: !user.isActive })} className="grid size-9 place-items-center rounded-md text-muted hover:bg-paper" >{user.isActive ? <UserRoundX size={16} /> : <UserRound size={16} />}</button></div></div>; })}</div> : <div className="p-10 text-center text-sm text-muted">Não foram encontrados utilizadores.</div>}</div>
    {(updateStatus.isError || updateRoles.isError || updatePosts.isError) && <p role="alert" className="mt-4 text-sm text-coral">{updateStatus.error?.message ?? updateRoles.error?.message ?? updatePosts.error?.message}</p>}
  </AppShell>;
}
