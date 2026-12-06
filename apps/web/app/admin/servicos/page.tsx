'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Power, Tags } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
type Service = { id: string; code: string; name: string; description: string | null; category: string; fee: string; estimatedDurationMinutes: number; posts: { post: { id: string; name: string; province: string; municipality: string } }[] };
const categories = ['PASSPORT', 'VISA', 'RESIDENCE', 'OTHER'] as const;
const categoryNames: Record<(typeof categories)[number], string> = { PASSPORT: 'Passaporte', VISA: 'Visto', RESIDENCE: 'Residência', OTHER: 'Outro acto' };
const schema = z.object({ code: z.string().trim().min(3).max(40), name: z.string().trim().min(3).max(120), description: z.string().max(2000), category: z.enum(categories), fee: z.coerce.number().min(0).max(100000000), estimatedDurationMinutes: z.coerce.number().int().min(5).max(480) });
type FormValues = z.infer<typeof schema>;

export default function AdminServicesPage() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['services'], queryFn: () => api<Service[]>('/services'), retry: false });
  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { code: '', name: '', description: '', category: 'PASSPORT', fee: 0, estimatedDurationMinutes: 15 } });
  const create = useMutation({ mutationFn: (values: FormValues) => api('/services', { method: 'POST', body: JSON.stringify(values) }), onSuccess: async () => { reset(); await client.invalidateQueries({ queryKey: ['services'] }); } });
  const setActive = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api(`/services/${id}/active`, { method: 'PATCH', body: JSON.stringify({ isActive }) }), onSuccess: () => client.invalidateQueries({ queryKey: ['services'] }) });

  return <AppShell title="Gestão de serviços"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Tipos de serviço</h2><p className="mt-2 text-sm text-muted">Configure actos, emolumentos e tempos médios para gestão da fila.</p></div>
    <div className="mt-7 grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]"><section className="space-y-3">{query.isLoading && <p className="text-sm text-muted">A carregar serviços...</p>}{query.isError && <p role="alert" className="rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error.message}</p>}{query.data?.map((service) => <article key={service.id} className="rounded-lg border border-line bg-white p-5"><div className="flex items-start justify-between gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#edf1e4] text-forest"><Tags size={18} /></span><Button variant="secondary" size="icon" title="Desactivar serviço" onClick={() => setActive.mutate({ id: service.id, isActive: false })} disabled={setActive.isPending}><Power size={15} /></Button></div><p className="mt-4 text-[10px] font-bold uppercase text-forest">{categoryNames[service.category as keyof typeof categoryNames] ?? service.category} · {service.code}</p><h3 className="mt-1 text-base font-semibold">{service.name}</h3>{service.description && <p className="mt-2 text-xs leading-5 text-muted">{service.description}</p>}<div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-3 text-xs"><span><b>{Number(service.fee).toLocaleString('pt-AO')} AOA</b> <span className="text-muted">emolumento</span></span><span><b>{service.estimatedDurationMinutes} min</b> <span className="text-muted">tempo médio</span></span></div><p className="mt-3 text-[11px] text-muted">{service.posts.map(({ post }) => `${post.name} · ${post.municipality}`).join(' / ') || 'Sem posto associado'}</p></article>)}</section>
      <section className="h-fit rounded-lg border border-line bg-white p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid size-9 place-items-center rounded-md bg-paper text-forest"><Plus size={17} /></span><div><h3 className="text-sm font-semibold">Registar serviço</h3><p className="mt-1 text-xs text-muted">O serviço fica disponível após associação a um posto.</p></div></div><form className="mt-5 space-y-4" onSubmit={handleSubmit((values) => create.mutate(values))}>
        <label className="block text-xs font-semibold">Código<input className="mt-1.5 h-10 w-full rounded-md border border-line px-3 text-sm font-normal uppercase outline-none focus:border-forest" placeholder="Ex.: VISTO-ORDINARIO" {...register('code')} />{errors.code && <span className="mt-1 block text-xs text-coral">{errors.code.message}</span>}</label>
        <label className="block text-xs font-semibold">Nome<Input className="mt-1.5" placeholder="Nome do serviço" {...register('name')} />{errors.name && <span className="mt-1 block text-xs text-coral">{errors.name.message}</span>}</label>
        <label className="block text-xs font-semibold">Categoria<select className="mt-1.5 h-10 w-full rounded-md border border-line bg-white px-3 text-sm font-normal" {...register('category')}>{categories.map((category) => <option key={category} value={category}>{categoryNames[category]}</option>)}</select></label>
        <label className="block text-xs font-semibold">Descrição<textarea rows={3} className="mt-1.5 w-full rounded-md border border-line p-3 text-sm font-normal outline-none focus:border-forest" placeholder="Resumo e requisitos do acto" {...register('description')} /></label>
        <div className="grid grid-cols-2 gap-3"><label className="block text-xs font-semibold">Emolumento (AOA)<Input className="mt-1.5" type="number" min="0" step="0.01" {...register('fee')} />{errors.fee && <span className="mt-1 block text-xs text-coral">{errors.fee.message}</span>}</label><label className="block text-xs font-semibold">Duração (min)<Input className="mt-1.5" type="number" min="5" max="480" {...register('estimatedDurationMinutes')} />{errors.estimatedDurationMinutes && <span className="mt-1 block text-xs text-coral">{errors.estimatedDurationMinutes.message}</span>}</label></div>
        {create.isError && <p role="alert" className="text-xs text-coral">{create.error.message}</p>}{setActive.isError && <p role="alert" className="text-xs text-coral">{setActive.error.message}</p>}{create.isSuccess && <p role="status" className="text-xs text-forest">Serviço registado.</p>}<Button className="w-full" disabled={create.isPending}><Plus size={15} />{create.isPending ? 'A registar...' : 'Registar serviço'}</Button>
      </form></section>
    </div>
  </AppShell>;
}
