'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, FileCheck2, Info } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

const schema = z.object({ serviceId: z.string().uuid('Seleccione um serviço.'), postId: z.string().uuid('Seleccione um posto.') });
type FormValues = z.infer<typeof schema>;
type Service = { id: string; code: string; name: string; description: string | null; fee: string; estimatedDurationMinutes: number; posts: { post: { id: string; name: string; province: string; municipality: string } }[] };
type DraftResponse = { id: string; reference: string };

export default function NewRequestPage() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const token = useAuthStore((state) => state.accessToken);
  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const serviceId = watch('serviceId');
  const services = useQuery({ queryKey: ['services'], queryFn: () => api<Service[]>('/services') });
  const selectedService = services.data?.find((item) => item.id === serviceId);
  const createRequest = useMutation({
    mutationFn: async (values: FormValues) => {
      const draft = await api<DraftResponse>('/requests', { method: 'POST', body: JSON.stringify(values) });
      setDraftId(draft.id);
      for (const file of files) {
        const body = new FormData();
        body.append('file', file);
        await api(`/requests/${draft.id}/documents`, { method: 'POST', body });
      }
      await api(`/requests/${draft.id}/submit`, { method: 'POST' });
      return draft;
    },
    onSuccess: () => { setDraftId(null); router.push('/pedidos'); },
  });

  return <AppShell title="Novo pedido"><div className="mx-auto max-w-[820px]">
    <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} />Voltar à visão geral</Link>
    <div className="mt-5"><p className="text-xs font-semibold uppercase text-forest">Início de processo</p><h2 className="mt-2 font-display text-4xl">Novo pedido</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted">Escolha o serviço e o posto de atendimento. Poderá acompanhar a análise e marcar a presença após a aprovação.</p></div>
    {!token && <div className="mt-6 rounded-md border border-[#e4d7bb] bg-[#fff9ed] p-4 text-sm">Para registar um pedido, <Link href="/login" className="font-semibold text-forest underline">inicie sessão</Link> na sua conta.</div>}
    <form className="mt-7 overflow-hidden rounded-lg border border-line bg-white" onSubmit={handleSubmit((values) => createRequest.mutate(values))}>
      <div className="border-b border-line px-5 py-4 sm:px-7"><div className="flex items-center gap-2 text-xs font-bold uppercase text-forest"><span className="grid size-6 place-items-center rounded-full bg-[#edf1e4]">1</span>Dados do pedido</div></div>
      <div className="space-y-6 p-5 sm:p-7">
        <label className="block text-sm font-semibold">Tipo de serviço<select className="mt-2 h-12 w-full rounded-md border border-line bg-white px-3 text-sm font-normal outline-none focus:border-forest focus:ring-2 focus:ring-forest/15" defaultValue="" {...register('serviceId')}><option value="" disabled>Seleccione um acto consular</option>{services.data?.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select>{errors.serviceId && <span className="mt-1 block text-xs text-coral">{errors.serviceId.message}</span>}</label>
        <label className="block text-sm font-semibold">Posto de atendimento<select className="mt-2 h-12 w-full rounded-md border border-line bg-white px-3 text-sm font-normal outline-none focus:border-forest focus:ring-2 focus:ring-forest/15" defaultValue="" {...register('postId')} disabled={!selectedService}><option value="" disabled>{selectedService ? 'Seleccione o posto' : 'Seleccione primeiro um serviço'}</option>{selectedService?.posts.map(({ post }) => <option key={post.id} value={post.id}>{post.name} · {post.municipality}, {post.province}</option>)}</select>{errors.postId && <span className="mt-1 block text-xs text-coral">{errors.postId.message}</span>}</label>
        {selectedService && <div className="grid gap-3 rounded-md bg-paper p-4 sm:grid-cols-2"><div className="flex items-start gap-2.5"><Info size={16} className="mt-0.5 shrink-0 text-forest" /><p className="text-xs leading-5 text-muted">Após submeter, será gerada uma referência de pagamento demonstrativa. A análise começa depois da confirmação.</p></div><div className="sm:border-l sm:border-line sm:pl-4"><p className="text-xs text-muted">Emolumento indicado</p><p className="mt-1 text-base font-semibold">{new Intl.NumberFormat('pt-AO', { style: 'currency', currency: 'AOA', maximumFractionDigits: 0 }).format(Number(selectedService.fee))}</p></div></div>}
        <div className="rounded-md border border-dashed border-line p-4"><div className="flex gap-3"><FileCheck2 size={18} className="mt-0.5 shrink-0 text-muted" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">Documentos de suporte</p><p className="mt-1 text-xs leading-5 text-muted">Anexe os documentos solicitados para este serviço. Pode acrescentar outros mais tarde se forem pedidos durante a análise.</p></div></div><label className="mt-4 block text-xs font-semibold">Seleccionar ficheiros<input type="file" multiple accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="mt-2 block w-full text-xs text-muted file:mr-3 file:rounded-md file:border-0 file:bg-paper file:px-3 file:py-2 file:text-xs file:font-semibold file:text-ink" /></label><p className="mt-2 text-[10px] text-muted">PDF, JPEG ou PNG · máximo 10 MB por ficheiro · {files.length} seleccionado(s)</p>{Boolean(files.length) && <ul className="mt-2 space-y-1">{files.map((file) => <li key={`${file.name}-${file.lastModified}`} className="truncate text-xs text-muted">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</li>)}</ul>}</div>
        {services.isError && <p role="alert" className="text-sm text-coral">Não foi possível carregar os serviços. Tente novamente.</p>}
        {createRequest.isError && <div role="alert" className="rounded-md border border-[#ebc3bc] bg-[#fff4f1] px-3 py-2 text-sm text-coral"><p>{createRequest.error.message}</p>{draftId && <p className="mt-1">O rascunho ficou guardado. <Link href={`/pedidos/${draftId}`} className="font-semibold underline">Retomar o pedido</Link>.</p>}</div>}
      </div>
      <div className="flex flex-col-reverse justify-between gap-3 border-t border-line bg-[#fbfcf9] px-5 py-4 sm:flex-row sm:items-center sm:px-7"><p className="text-[11px] text-muted">A informação poderá ser revista antes da validação técnica.</p><Button type="submit" disabled={!token || !services.data?.length || createRequest.isPending}>{createRequest.isPending ? 'A submeter...' : <>Criar pedido <ArrowRight size={16} /></>}</Button></div>
    </form>
  </div></AppShell>;
}
