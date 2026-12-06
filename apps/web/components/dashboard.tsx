'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { ArrowRight, CalendarClock, CheckCircle2, Clock3, FilePlus2, Files, MapPin, RotateCw, TicketCheck } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

type RequestItem = { id: string; reference: string; status: string; createdAt: string; service: { name: string }; post: { name: string; municipality: string } | null };
type AppointmentItem = { id: string; confirmationCode: string; status: string; slot: { startsAt: string; endsAt: string; post: { name: string; address: string; municipality: string }; service: { name: string } }; request: { reference: string } };
type QueueItem = { id: string; position: number; estimatedWaitMinutes: number; post: { name: string; municipality: string }; service: { name: string }; request: { reference: string } };
const statusNames: Record<string, string> = { DRAFT: 'Rascunho', SUBMITTED: 'Submetido', PAYMENT_PENDING: 'Pagamento pendente', PAID: 'Pago', UNDER_REVIEW: 'Em análise', DOCUMENTS_REQUESTED: 'Documentos solicitados', APPROVED: 'Aprovado', SCHEDULED: 'Agendado', COMPLETED: 'Concluído', REJECTED: 'Rejeitado' };

function formatWait(minutes: number) {
  if (minutes < 60) return `cerca de ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `cerca de ${hours} h ${remaining} min` : `cerca de ${hours} h`;
}

export function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.accessToken);
  const requests = useQuery({ queryKey: ['requests'], queryFn: () => api<RequestItem[]>('/requests'), enabled: Boolean(token), retry: false });
  const appointments = useQuery({ queryKey: ['appointments'], queryFn: () => api<AppointmentItem[]>('/appointments/me'), enabled: Boolean(token), retry: false });
  const queues = useQuery({ queryKey: ['queues'], queryFn: () => api<QueueItem[]>('/queues/me'), enabled: Boolean(token), retry: false });
  const nextAppointment = appointments.data?.find((item) => item.status === 'SCHEDULED' || item.status === 'CONFIRMED');
  const activeQueue = queues.data?.[0];
  const firstName = user?.fullName?.split(' ')[0] ?? 'Utente';

  return <AppShell title="Visão geral">
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div><p className="text-sm text-muted">{format(new Date(), "EEEE, d 'de' MMMM 'de' yyyy", { locale: pt })}</p><h2 className="mt-2 font-display text-4xl text-ink">Bom dia, {firstName}.</h2><p className="mt-2 text-sm text-muted">Aqui está o ponto de situação dos seus serviços.</p></div>
      <Button asChild><Link href="/pedido/novo"><FilePlus2 size={16} />Novo pedido</Link></Button>
    </div>

    {(requests.isError || appointments.isError || queues.isError) && <div role="alert" className="mt-6 flex items-center justify-between gap-4 rounded-md border border-[#ebc3bc] bg-[#fff4f1] px-4 py-3 text-sm text-coral"><span>A ligação ao serviço falhou. Confirme se a sessão está ativa.</span><Link href="/login" className="font-semibold underline">Iniciar sessão</Link></div>}

    <div className="mt-7 grid gap-4 sm:grid-cols-3">
      <Card><CardContent className="flex items-center gap-4 pt-5"><span className="grid size-11 place-items-center rounded-md bg-[#edf1e4] text-forest"><Files size={19} /></span><div><p className="text-xs text-muted">Pedidos registados</p><p className="mt-1 text-2xl font-semibold">{requests.isLoading ? '—' : requests.data?.length ?? 0}</p></div><Link title="Ver pedidos" href="/pedidos" className="ml-auto grid size-8 place-items-center rounded hover:bg-paper"><ArrowRight size={16} /></Link></CardContent></Card>
      <Card><CardContent className="flex items-center gap-4 pt-5"><span className="grid size-11 place-items-center rounded-md bg-[#f7ead8] text-[#986015]"><CalendarClock size={19} /></span><div><p className="text-xs text-muted">Próximo atendimento</p><p className="mt-1 text-sm font-semibold">{appointments.isLoading ? 'A consultar...' : nextAppointment ? format(new Date(nextAppointment.slot.startsAt), "d MMM, HH:mm", { locale: pt }) : 'Sem data marcada'}</p></div></CardContent></Card>
      <Card><CardContent className="flex items-center gap-4 pt-5"><span className="grid size-11 place-items-center rounded-md bg-[#e6edf0] text-[#355968]"><TicketCheck size={19} /></span><div><p className="text-xs text-muted">Posição na fila</p><p className="mt-1 text-sm font-semibold">{queues.isLoading ? 'A consultar...' : activeQueue ? `${activeQueue.position}.ª posição` : 'Sem espera ativa'}</p></div></CardContent></Card>
    </div>

    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,.7fr)]">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between"><div><CardTitle>Pedidos recentes</CardTitle><p className="mt-1 text-xs text-muted">Acompanhe cada etapa do processo.</p></div><Link href="/pedidos" className="text-xs font-semibold text-forest hover:underline">Ver todos</Link></CardHeader>
        <CardContent className="pt-0">
          {requests.isLoading ? <RowsSkeleton /> : requests.data?.length ? <div className="divide-y divide-line">{requests.data.slice(0, 4).map((item) => <Link href={`/pedidos/${item.id}`} key={item.id} className="flex items-center gap-3 py-4 first:pt-2 last:pb-1"><span className="grid size-9 shrink-0 place-items-center rounded-md bg-paper text-muted"><Files size={16} /></span><span className="min-w-0 flex-1"><b className="block truncate text-sm font-medium">{item.service.name}</b><span className="mt-1 block text-xs text-muted">{item.reference} · {format(new Date(item.createdAt), 'd MMM yyyy', { locale: pt })}</span></span><span className="hidden rounded-full bg-[#edf1e4] px-2.5 py-1 text-[11px] font-semibold text-forest sm:inline">{statusNames[item.status] ?? item.status}</span><ArrowRight size={15} className="text-muted" /></Link>)}</div> : <div className="py-10 text-center"><span className="mx-auto grid size-12 place-items-center rounded-full bg-paper text-muted"><Files size={20} /></span><p className="mt-3 text-sm font-medium">Ainda não tem pedidos</p><p className="mt-1 text-xs text-muted">O seu primeiro pedido fica disponível aqui.</p><Button asChild variant="secondary" size="sm" className="mt-4"><Link href="/pedido/novo">Criar pedido</Link></Button></div>}
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card className="overflow-hidden"><div className="h-1.5 bg-[#c5dd83]" /><CardHeader><CardTitle>Próximo atendimento</CardTitle></CardHeader><CardContent className="pt-0">
          {nextAppointment ? <><div className="flex gap-3"><div className="grid size-12 shrink-0 place-items-center rounded-md bg-[#edf1e4] text-center text-forest"><span className="text-[10px] font-bold uppercase">{format(new Date(nextAppointment.slot.startsAt), 'MMM', { locale: pt })}</span><span className="-mt-1 text-lg font-bold">{format(new Date(nextAppointment.slot.startsAt), 'dd')}</span></div><div className="min-w-0"><b className="block truncate text-sm">{nextAppointment.slot.service.name}</b><span className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Clock3 size={13} />{format(new Date(nextAppointment.slot.startsAt), 'EEEE, HH:mm', { locale: pt })}</span><span className="mt-1 flex items-center gap-1.5 text-xs text-muted"><MapPin size={13} />{nextAppointment.slot.post.name}</span></div></div><div className="mt-4 rounded-md bg-paper px-3 py-2 text-xs"><span className="text-muted">Código de confirmação</span><b className="float-right tracking-wide">{nextAppointment.confirmationCode}</b></div></> : <div className="py-5 text-center"><CalendarClock size={22} className="mx-auto text-muted" /><p className="mt-2 text-sm font-medium">Sem atendimento marcado</p><p className="mt-1 text-xs text-muted">Os horários disponíveis aparecem após aprovação do pedido.</p></div>}
          <Button asChild variant="secondary" size="sm" className="mt-4 w-full"><Link href="/agendamentos">Ver agendamentos</Link></Button>
        </CardContent></Card>

        {activeQueue && <Card className="bg-[#183a2c] text-white"><CardHeader><CardTitle className="text-white">A sua fila virtual</CardTitle></CardHeader><CardContent className="pt-0"><p className="text-xs text-white/65">{activeQueue.service.name} · {activeQueue.post.municipality}</p><div className="mt-3 flex items-end justify-between"><span className="font-display text-5xl">{activeQueue.position}<span className="text-2xl">.ª</span></span><span className="pb-1 text-right text-xs text-white/70">Espera estimada<br /><b className="text-sm text-[#d3e6a3]">{formatWait(activeQueue.estimatedWaitMinutes)}</b></span></div><div className="mt-4 flex items-center gap-2 border-t border-white/15 pt-3 text-[11px] text-white/65"><RotateCw size={13} />Estimativa actualizada ao consultar</div></CardContent></Card>}
      </div>
    </div>
    <div className="mt-6 flex items-center gap-3 rounded-md border border-line bg-white/70 px-4 py-3 text-xs text-muted"><CheckCircle2 size={16} className="shrink-0 text-forest" />Acompanhe as actualizações do processo nesta área. Poderá receber notificações sobre documentos, pagamentos e agendamentos.</div>
  </AppShell>;
}

function RowsSkeleton() {
  return <div className="space-y-4 py-3">{[1, 2, 3].map((row) => <div key={row} className="flex animate-pulse items-center gap-3"><span className="size-9 rounded-md bg-paper" /><span className="flex-1"><span className="block h-3 w-1/2 rounded bg-paper" /><span className="mt-2 block h-2.5 w-1/3 rounded bg-paper" /></span></div>)}</div>;
}
