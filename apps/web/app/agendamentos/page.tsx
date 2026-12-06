'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, eachDayOfInterval, endOfMonth, endOfWeek, format, formatISO, isSameDay, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { pt } from 'date-fns/locale';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, MapPin, Repeat2, X } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

type RequestItem = { id: string; reference: string; status: string; service: { id: string; name: string }; post: { id: string; name: string; municipality: string } | null };
type Slot = { id: string; startsAt: string; endsAt: string; capacity: number; reservedCount: number };
type AppointmentItem = { id: string; confirmationCode: string; status: string; slot: { startsAt: string; endsAt: string; post: { id: string; name: string; address: string; municipality: string }; service: { id: string; name: string } }; request: { reference: string } };
const activeAppointmentStatuses = ['SCHEDULED', 'CONFIRMED'];

export default function AppointmentsPage() {
  const token = useAuthStore((state) => state.accessToken);
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [rescheduleAppointmentId, setRescheduleAppointmentId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const approvedRequests = useQuery({ queryKey: ['requests'], queryFn: () => api<RequestItem[]>('/requests'), enabled: Boolean(token), retry: false });
  const appointments = useQuery({ queryKey: ['appointments'], queryFn: () => api<AppointmentItem[]>('/appointments/me'), enabled: Boolean(token), retry: false });
  const eligibleRequests = approvedRequests.data?.filter((item) => item.status === 'APPROVED' && item.post) ?? [];
  const selectedRequest = eligibleRequests.find((item) => item.id === selectedRequestId);
  const selectedAppointment = appointments.data?.find((item) => item.id === rescheduleAppointmentId);
  const slotContext = selectedAppointment ? { postId: selectedAppointment.slot.post.id, serviceId: selectedAppointment.slot.service.id, postName: selectedAppointment.slot.post.name } : selectedRequest?.post ? { postId: selectedRequest.post.id, serviceId: selectedRequest.service.id, postName: selectedRequest.post.name } : null;
  const slots = useQuery({
    queryKey: ['slots', slotContext?.postId, slotContext?.serviceId, month.toISOString()],
    queryFn: () => api<Slot[]>(`/appointments/slots?postId=${slotContext!.postId}&serviceId=${slotContext!.serviceId}&from=${encodeURIComponent(formatISO(monthStart))}&to=${encodeURIComponent(formatISO(addDays(monthEnd, 1)))}`),
    enabled: Boolean(token && slotContext),
    retry: false,
  });
  const book = useMutation({
    mutationFn: (slotId: string) => rescheduleAppointmentId
      ? api(`/appointments/${rescheduleAppointmentId}/reschedule`, { method: 'POST', body: JSON.stringify({ slotId }) })
      : api('/appointments', { method: 'POST', body: JSON.stringify({ requestId: selectedRequestId, slotId }) }),
    onSuccess: async () => { setRescheduleAppointmentId(null); await Promise.all([queryClient.invalidateQueries({ queryKey: ['appointments'] }), queryClient.invalidateQueries({ queryKey: ['requests'] }), queryClient.invalidateQueries({ queryKey: ['queues'] })]); },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/appointments/${id}/cancel`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['appointments'] }), queryClient.invalidateQueries({ queryKey: ['requests'] }), queryClient.invalidateQueries({ queryKey: ['queues'] }), queryClient.invalidateQueries({ queryKey: ['slots'] })]); },
  });

  const days = eachDayOfInterval({ start: startOfWeek(monthStart, { weekStartsOn: 1 }), end: endOfWeek(monthEnd, { weekStartsOn: 1 }) });
  const slotsForDay = (day: Date) => slots.data?.filter((slot) => isSameDay(new Date(slot.startsAt), day)) ?? [];
  const daySlots = slotsForDay(selectedDate);
  const activeAppointments = appointments.data?.filter((item) => activeAppointmentStatuses.includes(item.status)) ?? [];

  return <AppShell title="Agendamentos"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase text-forest">Presenças</p><h2 className="mt-2 font-display text-4xl">Agendamentos</h2><p className="mt-2 text-sm text-muted">Escolha uma data disponível ou consulte as suas marcações.</p></div><div className="flex items-center gap-2 text-xs text-muted"><span className="size-2 rounded-full bg-[#668d56]" />Horário disponível <span className="ml-2 size-2 rounded-full bg-coral" />Sem vagas</div></div>
    {!token ? <div className="mt-8 rounded-md border border-line bg-white p-8 text-center"><p className="text-sm font-medium">Inicie sessão para consultar a sua agenda.</p><Button asChild className="mt-4"><Link href="/login">Iniciar sessão</Link></Button></div> : <div className="mt-7 grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
      <div className="space-y-6">
        <Card><CardHeader className="flex flex-row items-center justify-between"><div><CardTitle>Escolher horário</CardTitle><p className="mt-1 text-xs text-muted">A disponibilidade depende da aprovação do pedido.</p></div><CalendarDays size={18} className="text-forest" /></CardHeader><CardContent className="pt-0">
          <label className="block text-xs font-semibold">Pedido aprovado<select value={selectedRequestId} onChange={(event) => setSelectedRequestId(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-line bg-white px-3 text-sm font-normal outline-none focus:border-forest"><option value="">Seleccione um pedido</option>{eligibleRequests.map((item) => <option key={item.id} value={item.id}>{item.service.name} · {item.reference}</option>)}</select></label>
          {approvedRequests.isError && <p role="alert" className="mt-3 text-sm text-coral">{approvedRequests.error.message}</p>}
          {approvedRequests.isSuccess && !eligibleRequests.length && !rescheduleAppointmentId && <div className="mt-4 rounded-md bg-paper px-4 py-4 text-sm"><p className="font-medium">Não há pedidos prontos para agendar.</p><p className="mt-1 text-xs leading-5 text-muted">Os horários ficam disponíveis depois da aprovação. Consulte o estado em <Link href="/pedidos" className="font-semibold text-forest underline">Os meus pedidos</Link>.</p></div>}
          {rescheduleAppointmentId && <div className="mt-4 flex items-center justify-between gap-3 rounded-md bg-[#f3f7e9] px-3 py-2 text-xs text-forest"><span>A reagendar {selectedAppointment?.slot.service.name}</span><button type="button" className="font-semibold underline" onClick={() => setRescheduleAppointmentId(null)}>Voltar</button></div>}
          <div className="mt-5 flex items-center justify-between"><div><p className="text-sm font-semibold capitalize">{format(month, 'MMMM yyyy', { locale: pt })}</p>{selectedRequest?.post && <p className="mt-1 flex items-center gap-1 text-[11px] text-muted"><MapPin size={12} />{selectedRequest.post.name}</p>}</div><div className="flex gap-1"><button type="button" title="Mês anterior" onClick={() => setMonth((value) => startOfMonth(addDays(value, -1)))} className="grid size-9 place-items-center rounded-md border border-line hover:bg-paper"><ChevronLeft size={16} /></button><button type="button" title="Mês seguinte" onClick={() => setMonth((value) => startOfMonth(addDays(endOfMonth(value), 1)))} className="grid size-9 place-items-center rounded-md border border-line hover:bg-paper"><ChevronRight size={16} /></button></div></div>
          <div className="mt-4 grid grid-cols-7 gap-1 text-center">{['2.ª','3.ª','4.ª','5.ª','6.ª','Sáb','Dom'].map((day) => <span key={day} className="py-2 text-[10px] font-semibold text-muted">{day}</span>)}{days.map((day) => { const count = slotsForDay(day).length; const selected = isSameDay(day, selectedDate); return <button type="button" key={day.toISOString()} onClick={() => setSelectedDate(day)} className={`relative mx-auto grid aspect-square w-full max-w-11 place-items-center rounded-md text-sm transition ${selected ? 'bg-forest text-white' : isSameMonth(day, month) ? 'text-ink hover:bg-paper' : 'text-[#b8beb9]'} ${count && !selected ? 'font-bold' : ''}`} aria-label={`${format(day, 'd MMMM', { locale: pt })}${count ? `, ${count} horários` : ''}`}><span>{format(day, 'd')}</span>{count > 0 && <span className={`absolute bottom-1 size-1 rounded-full ${selected ? 'bg-[#c5dd83]' : 'bg-[#668d56]'}`} />}</button>; })}</div>
          {slots.isLoading && slotContext && <p className="mt-4 text-center text-xs text-muted">A consultar disponibilidade...</p>}
          {slots.isError && <p role="alert" className="mt-4 text-xs text-coral">{slots.error.message}</p>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Horários de {format(selectedDate, "d 'de' MMMM", { locale: pt })}</CardTitle></CardHeader><CardContent className="pt-0">{!slotContext ? <p className="text-sm text-muted">Seleccione um pedido aprovado para consultar a disponibilidade.</p> : slots.isLoading ? <p className="text-sm text-muted">A carregar horários...</p> : daySlots.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{daySlots.map((slot) => <button key={slot.id} type="button" disabled={book.isPending} onClick={() => book.mutate(slot.id)} className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-line bg-white px-3 text-sm font-semibold transition hover:border-forest hover:bg-[#f3f7e9] disabled:opacity-50"><Clock3 size={15} className="text-forest" />{format(new Date(slot.startsAt), 'HH:mm')}</button>)}</div> : <div className="rounded-md bg-paper p-4 text-center text-sm text-muted">Sem horários disponíveis nesta data.</div>}{book.isError && <p role="alert" className="mt-3 text-sm text-coral">{book.error.message}</p>}{book.isSuccess && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-forest"><Check size={16} />{rescheduleAppointmentId ? 'Agendamento reagendado.' : 'Horário reservado com sucesso.'}</p>}</CardContent></Card>
      </div>
      <Card><CardHeader><CardTitle>As minhas marcações</CardTitle><p className="mt-1 text-xs text-muted">Confirme o posto, hora e código de presença.</p></CardHeader><CardContent className="pt-0">{appointments.isLoading ? <p className="py-5 text-sm text-muted">A carregar marcações...</p> : activeAppointments.length ? <div className="divide-y divide-line">{activeAppointments.map((item) => <div key={item.id} className="py-4 first:pt-1"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-forest">{format(new Date(item.slot.startsAt), 'EEE, d MMM yyyy', { locale: pt })}</p><p className="mt-1 text-lg font-semibold">{format(new Date(item.slot.startsAt), 'HH:mm')}</p></div><div className="flex gap-1"><button type="button" title="Reagendar" onClick={() => { setSelectedRequestId(''); setRescheduleAppointmentId(item.id); setSelectedDate(new Date(item.slot.startsAt)); setMonth(startOfMonth(new Date(item.slot.startsAt))); }} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-[#f3f7e9] hover:text-forest"><Repeat2 size={15} /></button><button type="button" title="Cancelar agendamento" onClick={() => cancel.mutate(item.id)} disabled={cancel.isPending} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-[#fff4f1] hover:text-coral disabled:opacity-50"><X size={16} /></button></div></div><p className="mt-2 text-sm font-medium">{item.slot.service.name}</p><p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><MapPin size={13} />{item.slot.post.name}, {item.slot.post.municipality}</p><div className="mt-3 flex justify-between rounded-md bg-paper px-3 py-2 text-xs"><span className="text-muted">Código de confirmação</span><b>{item.confirmationCode}</b></div></div>)}</div> : <div className="py-8 text-center"><CalendarDays size={22} className="mx-auto text-muted" /><p className="mt-3 text-sm font-medium">Sem marcações activas</p><p className="mt-1 text-xs text-muted">As suas reservas vão aparecer aqui.</p></div>}{cancel.isError && <p role="alert" className="mt-3 text-xs text-coral">{cancel.error.message}</p>}{cancel.isSuccess && <p role="status" className="mt-3 text-xs text-forest">Agendamento cancelado e vaga libertada.</p>}</CardContent></Card>
    </div>}
  </AppShell>;
}
