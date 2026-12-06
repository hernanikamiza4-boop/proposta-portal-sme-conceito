'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Save, Tags } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
type Post = { id: string; code: string; name: string; province: string; municipality: string; address: string; dailyCapacity: number; services: { service: { id: string; name: string } }[] };
type Service = { id: string; name: string };
type PostForm = { code: string; name: string; province: string; municipality: string; address: string; dailyCapacity: number };
const emptyPost: PostForm = { code: '', name: '', province: '', municipality: '', address: '', dailyCapacity: 30 };

export default function AdminPostsPage() {
  const user = useAuthStore((state) => state.user);
  const [values, setValues] = useState<Record<string, number>>({});
  const [serviceSelections, setServiceSelections] = useState<Record<string, string[]>>({});
  const [newPost, setNewPost] = useState(emptyPost);
  const [showForm, setShowForm] = useState(false);
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['posts'], queryFn: () => api<Post[]>('/posts'), retry: false });
  const services = useQuery({ queryKey: ['services'], queryFn: () => api<Service[]>('/services'), retry: false });
  const updateCapacity = useMutation({ mutationFn: ({ id, dailyCapacity }: { id: string; dailyCapacity: number }) => api(`/posts/${id}/capacity`, { method: 'PATCH', body: JSON.stringify({ dailyCapacity }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['posts'] }) });
  const createPost = useMutation({ mutationFn: (post: PostForm) => api('/posts', { method: 'POST', body: JSON.stringify({ ...post, code: post.code.toUpperCase(), dailyCapacity: Number(post.dailyCapacity) }) }), onSuccess: async () => { setNewPost(emptyPost); setShowForm(false); await client.invalidateQueries({ queryKey: ['posts'] }); } });
  const assignServices = useMutation({ mutationFn: ({ id, serviceIds }: { id: string; serviceIds: string[] }) => api(`/posts/${id}/services`, { method: 'PATCH', body: JSON.stringify({ serviceIds }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['posts'] }) });
  const canCreate = user?.roles.includes('ADMINISTRATOR');
  const canManage = Boolean(user?.roles.some((role) => ['POST_MANAGER', 'ADMINISTRATOR'].includes(role)));
  const fields: { key: keyof PostForm; label: string; placeholder: string; type?: string }[] = [
    { key: 'code', label: 'Código', placeholder: 'Ex.: HUAMBO-CENTRAL' }, { key: 'name', label: 'Nome do posto', placeholder: 'Designação oficial' }, { key: 'province', label: 'Província', placeholder: 'Província' }, { key: 'municipality', label: 'Município', placeholder: 'Município' }, { key: 'address', label: 'Endereço', placeholder: 'Morada completa' }, { key: 'dailyCapacity', label: 'Capacidade diária', placeholder: '30', type: 'number' },
  ];

  return <AppShell title="Gestão de postos"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Postos de atendimento</h2><p className="mt-2 text-sm text-muted">Mantenha os locais e a capacidade actualizados.</p></div>{canCreate && <Button onClick={() => setShowForm((open) => !open)}><Plus size={16} />{showForm ? 'Fechar formulário' : 'Novo posto'}</Button>}</div>
    {showForm && <form className="mt-6 rounded-lg border border-line bg-white p-5" onSubmit={(event) => { event.preventDefault(); createPost.mutate(newPost); }}><h3 className="text-sm font-semibold">Registar posto</h3><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(({ key, label, placeholder, type }) => <label key={key} className="text-xs font-semibold">{label}<Input className="mt-1.5 font-normal" type={type ?? 'text'} placeholder={placeholder} min={type === 'number' ? 1 : undefined} value={newPost[key]} onChange={(event) => setNewPost((current) => ({ ...current, [key]: type === 'number' ? Number(event.target.value) : event.target.value }))} /></label>)}</div>{createPost.isError && <p role="alert" className="mt-3 text-sm text-coral">{createPost.error.message}</p>}<Button type="submit" className="mt-4" disabled={createPost.isPending}><Plus size={15} />{createPost.isPending ? 'A registar...' : 'Registar posto'}</Button></form>}
    {query.isError && <p role="alert" className="mt-5 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error.message}</p>}
    <div className="mt-6 space-y-3">{query.data?.map((post) => <article key={post.id} className="rounded-lg border border-line bg-white p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#edf1e4] text-forest"><MapPin size={18} /></span><div><h3 className="text-sm font-semibold">{post.name}</h3><p className="mt-1 text-xs text-muted">{post.code} · {post.municipality}, {post.province}</p><p className="mt-1 text-xs text-muted">{post.address}</p></div></div><div className="flex items-end gap-2"><label className="text-[11px] font-semibold text-muted">CAPACIDADE DIÁRIA<Input className="mt-1 h-9 w-28 text-sm" type="number" min={1} max={2000} value={values[post.id] ?? post.dailyCapacity} onChange={(event) => setValues((current) => ({ ...current, [post.id]: Number(event.target.value) }))} /></label>{canManage && <Button size="sm" variant="secondary" disabled={updateCapacity.isPending || (values[post.id] ?? post.dailyCapacity) < 1} onClick={() => updateCapacity.mutate({ id: post.id, dailyCapacity: values[post.id] ?? post.dailyCapacity })}><Save size={14} /><span className="hidden sm:inline">Guardar</span></Button>}</div></div>
      {canCreate && <div className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"><label className="text-[11px] font-semibold text-muted">SERVIÇOS DISPONÍVEIS<select multiple value={serviceSelections[post.id] ?? post.services.map(({ service }) => service.id)} onChange={(event) => setServiceSelections((current) => ({ ...current, [post.id]: Array.from(event.target.selectedOptions, (option) => option.value) }))} className="mt-1 h-20 w-full rounded-md border border-line bg-white p-2 text-xs text-ink">{services.data?.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label><Button size="sm" variant="secondary" onClick={() => assignServices.mutate({ id: post.id, serviceIds: serviceSelections[post.id] ?? post.services.map(({ service }) => service.id) })} disabled={assignServices.isPending}><Tags size={14} />Guardar serviços</Button></div>}
    </article>)}{query.isLoading && <p className="text-sm text-muted">A carregar postos...</p>}{query.isSuccess && !query.data.length && <div className="rounded-lg border border-line bg-white p-8 text-center text-sm text-muted">Ainda não existem postos activos.</div>}</div>
    {(updateCapacity.isError || createPost.isError || assignServices.isError) && !showForm && <p role="alert" className="mt-4 text-sm text-coral">{updateCapacity.error?.message ?? createPost.error?.message ?? assignServices.error?.message}</p>}
  </AppShell>;
}
