'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { CalendarPlus, Check, Clock3, MapPin, UserRoundX } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
type Post = { id: string; name: string; province: string; municipality: string };
type Service = { id: string; name: string; posts: { post: { id: string } }[] };
type Appointment = { id: string; confirmationCode: string; status: string; slot: { startsAt: string; endsAt: string; post: { id: string; name: string; municipality: string }; service: { name: string } }; user: { id: string; nif: string; fullName: string; phone: string }; request: { reference: string } };
type SlotForm = { postId: string; serviceId: string; startsAt: string; endsAt: string; capacity: number };
const initialForm: SlotForm = { postId: '', serviceId: '', startsAt: '', endsAt: '', capacity: 1 };

export default function AdminAgendaPage() {
  const user = useAuthStore((state) => state.user);
  const [form, setForm] = useState(initialForm);
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [postId, setPostId] = useState('');
  const client = useQueryClient();
  const posts = useQuery({ queryKey: ['posts'], queryFn: () => api<Post[]>('/posts'), retry: false });
  const services = useQuery({ queryKey: ['services'], queryFn: () => api<Service[]>('/services'), retry: false });
  const appointments = useQuery({ queryKey: ['admin-appointments', date, postId], queryFn: () => api<Appointment[]>(`/appointments/admin?date=${date}${postId ? `&postId=${postId}` : ''}`), retry: false });
  const createSlot = useMutation({
    mutationFn: (values: SlotForm) => api('/appointments/slots', { method: 'POST', body: JSON.stringify({ ...values, startsAt: new Date(values.startsAt).toISOString(), endsAt: new Date(values.endsAt).toISOString(), capacity: Number(values.capacity) }) }),
    onSuccess: async () => { setForm(initialForm); await client.invalidateQueries({ queryKey: ['slots'] }); },
  });
  const updateAppointment = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'complete' | 'no-show' }) => api(`/appointments/${id}/${action}`, { method: 'POST' }),
    onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['admin-appointments'] }), client.invalidateQueries({ queryKey: ['admin-summary'] }), client.invalidateQueries({ queryKey: ['appointments'] })]); },
  });
  const canCreate = user?.roles.some((role) => ['ADMINISTRATOR', 'POST_MANAGER'].includes(role));
  const servicesForPost = services.data?.filter((service) => service.posts.some(({ post }) => post.id === form.postId)) ?? [];

  return <AppShell title="Agenda do posto"><div><p className="text-xs font-semibold uppercase text-coral">Administração</p><h2 className="mt-2 font-display text-4xl">Agenda do posto</h2><p className="mt-2 text-sm text-muted">Crie horários e registe o resultado dos atendimentos presenciais.</p></div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(300px,.8fr)_minmax(0,1.2fr)]">
      {canCreate && <section className="h-fit rounded-lg border border-line bg-white p-5"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-md bg-[#edf1e4] text-forest"><CalendarPlus size={17} /></span><div><h3 className="text-sm font-semibold">Criar horários</h3><p className="mt-1 text-xs text-muted">Defina uma sessão e a sua capacidade.</p></div></div><form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); createSlot.mutate(form); }}>
        <label className="block text-xs font-semibold">Posto<select required value={form.postId} onChange={(event) => setForm((value) => ({ ...value, postId: event.target.value, serviceId: '' }))} className="mt-1.5 h-10 w-full rounded-md border border-line bg-white px-3 text-sm font-normal"><option value="">Seleccione um posto</option>{posts.data?.map((post) => <option key={post.id} value={post.id}>{post.name} · {post.municipality}</option>)}</select></label>
        <label className="block text-xs font-semibold">Serviço<select required value={form.serviceId} onChange={(event) => setForm((value) => ({ ...value, serviceId: event.target.value }))} disabled={!form.postId} className="mt-1.5 h-10 w-full rounded-md border border-line bg-white px-3 text-sm font-normal disabled:bg-paper"><option value="">Seleccione um serviço</option>{servicesForPost.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
        <label className="block text-xs font-semibold">Início<Input required className="mt-1.5" type="datetime-local" value={form.startsAt} onChange={(event) => setForm((value) => ({ ...value, startsAt: event.target.value }))} /></label>
        <label className="block text-xs font-semibold">Fim<Input required className="mt-1.5" type="datetime-local" value={form.endsAt} onChange={(event) => setForm((value) => ({ ...value, endsAt: event.target.value }))} /></label>
        <label className="block text-xs font-semibold">Vagas neste horário<Input required className="mt-1.5" type="number" min="1" max="100" value={form.capacity} onChange={(event) => setForm((value) => ({ ...value, capacity: Number(event.target.value) }))} /></label>
        {createSlot.isError && <p role="alert" className="text-xs text-coral">{createSlot.error.message}</p>}{createSlot.isSuccess && <p role="status" className="text-xs text-forest">Horário criado.</p>}<Button className="w-full" disabled={createSlot.isPending}><CalendarPlus size={15} />{createSlot.isPending ? 'A criar...' : 'Criar horário'}</Button>
      </form></section>}
      <section><div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold text-muted">DATA<Input className="mt-1 h-10" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label className="block text-xs font-semibold text-muted">POSTO<select value={postId} onChange={(event) => setPostId(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-line bg-white px-3 text-sm font-normal text-ink"><option value="">Todos os postos</option>{posts.data?.map((post) => <option key={post.id} value={post.id}>{post.name}</option>)}</select></label></div>
        <div className="mt-4 overflow-hidden rounded-lg border border-line bg-white">{appointments.isLoading ? <p className="p-6 text-sm text-muted">A carregar agenda...</p> : appointments.isError ? <p role="alert" className="p-4 text-sm text-coral">{appointments.error.message}</p> : appointments.data?.length ? <div className="divide-y divide-line">{appointments.data.map((item) => <article key={item.id} className="p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs font-semibold uppercase text-forest">{format(parseISO(item.slot.startsAt), 'HH:mm')} · {item.slot.service.name}</p><h3 className="mt-1 text-sm font-semibold">{item.user.fullName}</h3><p className="mt-1 text-xs text-muted">NIF {item.user.nif} · {item.request.reference}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted"><MapPin size={12} />{item.slot.post.name}, {item.slot.post.municipality}</p></div><div className="flex gap-2"><Button size="sm" onClick={() => updateAppointment.mutate({ id: item.id, action: 'complete' })} disabled={updateAppointment.isPending}><Check size={14} />Concluído</Button><Button size="sm" variant="secondary" title="Registar ausência" onClick={() => updateAppointment.mutate({ id: item.id, action: 'no-show' })} disabled={updateAppointment.isPending}><UserRoundX size={14} /><span className="hidden sm:inline">Ausente</span></Button></div></div></article>)}</div> : <div className="p-10 text-center"><Clock3 size={22} className="mx-auto text-muted" /><p className="mt-3 text-sm font-medium">Sem atendimentos nesta data</p><p className="mt-1 text-xs text-muted">Crie horários e aguarde reservas para preencher a agenda.</p></div>}</div>{updateAppointment.isError && <p role="alert" className="mt-3 text-sm text-coral">{updateAppointment.error.message}</p>}{updateAppointment.isSuccess && <p role="status" className="mt-3 text-sm text-forest">Estado do atendimento actualizado.</p>}</section>
    </div>
  </AppShell>;
}
