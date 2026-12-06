'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

const schema = z.object({ password: z.string().min(12, 'Use pelo menos 12 caracteres.').max(72, 'Não exceda 72 caracteres.').regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/, 'Inclua maiúscula, minúscula, número e símbolo.') });
type FormValues = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-paper text-sm text-muted">A carregar...</main>}><ResetPasswordForm /></Suspense>;
}

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const reset = useMutation({
    mutationFn: (values: FormValues) => api<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ ...values, token }) }),
    onSuccess: () => router.replace('/login?passwordUpdated=1'),
  });

  return <main className="grid min-h-screen place-items-center bg-paper px-4 py-10"><section className="w-full max-w-[440px] rounded-lg border border-line bg-white p-6 shadow-quiet sm:p-8">
    <span className="grid size-10 place-items-center rounded-md bg-forest text-xs font-extrabold text-white">SME</span><h1 className="mt-6 font-display text-3xl">Definir nova palavra-passe</h1><p className="mt-2 text-sm text-muted">Escolha uma palavra-passe forte para proteger a sua conta.</p>
    {!token ? <p role="alert" className="mt-6 rounded-md border border-[#ebc3bc] bg-[#fff4f1] p-3 text-sm text-coral">O link não contém um token válido. Solicite uma nova recuperação.</p> : <form className="mt-6 space-y-4" onSubmit={handleSubmit((values) => reset.mutate(values))}>
      <label className="block text-sm font-medium">Nova palavra-passe<Input className="mt-2" type="password" autoComplete="new-password" {...register('password')} />{errors.password && <span className="mt-1 block text-xs text-coral">{errors.password.message}</span>}</label>
      {reset.isError && <p role="alert" className="rounded-md border border-[#ebc3bc] bg-[#fff4f1] px-3 py-2 text-sm text-coral">{reset.error.message}</p>}
      <Button className="w-full" disabled={reset.isPending}>{reset.isPending ? 'A actualizar...' : 'Actualizar palavra-passe'}</Button>
    </form>}
    <Link href="/login" className="mt-5 block text-center text-sm font-semibold text-forest hover:underline">Voltar ao início de sessão</Link>
  </section></main>;
}
