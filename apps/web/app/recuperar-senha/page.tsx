'use client';

import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

const schema = z.object({ email: z.string().email('Introduza um email válido.') });
type FormValues = z.infer<typeof schema>;
interface ForgotPasswordResponse { message: string; developmentResetUrl?: string }

export default function ForgotPasswordPage() {
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const request = useMutation({
    mutationFn: (values: FormValues) => api<ForgotPasswordResponse>('/auth/forgot-password', { method: 'POST', body: JSON.stringify(values) }),
  });

  return <main className="grid min-h-screen place-items-center bg-paper px-4 py-10">
    <section className="w-full max-w-[440px] rounded-lg border border-line bg-white p-6 shadow-quiet sm:p-8">
      <Link href="/login" className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} />Voltar ao início de sessão</Link>
      <span className="mt-8 grid size-11 place-items-center rounded-md bg-[#edf1e4] text-forest"><MailCheck size={20} /></span>
      <h1 className="mt-5 font-display text-3xl">Recuperar palavra-passe</h1>
      <p className="mt-2 text-sm leading-6 text-muted">Indique o email associado à sua conta. Se existir, receberá um link válido durante 60 minutos.</p>
      {request.isSuccess ? <div role="status" className="mt-6 rounded-md border border-[#d1dfbd] bg-[#f3f7e9] p-4 text-sm leading-6 text-forest"><p>{request.data.message}</p>{request.data.developmentResetUrl && <p className="mt-3"><Link className="font-semibold underline" href={request.data.developmentResetUrl}>Abrir link local de redefinição</Link></p>}</div> : <form className="mt-6 space-y-4" onSubmit={handleSubmit((values) => request.mutate(values))}>
        <label className="block text-sm font-medium">Email<Input className="mt-2" type="email" autoComplete="email" {...register('email')} />{errors.email && <span className="mt-1 block text-xs text-coral">{errors.email.message}</span>}</label>
        {request.isError && <p role="alert" className="rounded-md border border-[#ebc3bc] bg-[#fff4f1] px-3 py-2 text-sm text-coral">{request.error.message}</p>}
        <Button className="w-full" disabled={request.isPending}>{request.isPending ? 'A enviar...' : 'Enviar instruções'}</Button>
      </form>}
    </section>
  </main>;
}
