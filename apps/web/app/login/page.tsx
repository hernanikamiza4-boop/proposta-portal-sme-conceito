'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowRight, Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuthStore, type SessionUser } from '@/lib/auth-store';

const schema = z.object({
  identifier: z.string().trim().min(6, 'Introduza o NIF ou telemóvel.'),
  password: z.string().min(1, 'Introduza a palavra-passe.'),
});
type FormValues = z.infer<typeof schema>;
interface AuthResponse { accessToken: string; user: SessionUser }

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const login = useMutation({
    mutationFn: (values: FormValues) => api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: (session) => { setSession(session); router.replace('/'); },
  });

  return (
    <main className="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,.95fr)]">
      <section className="relative hidden overflow-hidden bg-[#183a2c] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-36 -top-32 size-[520px] rounded-full border border-white/10" />
        <div className="absolute -right-16 -top-12 size-[340px] rounded-full border border-white/10" />
        <div className="relative flex items-center gap-3"><span className="grid size-11 place-items-center rounded-md bg-[#c5dd83] font-extrabold text-[#183a2c]">SME</span><div><b className="block text-sm">Serviço de Migração e Estrangeiros</b><span className="mt-1 block text-xs text-white/55">República de Angola</span></div></div>
        <div className="relative max-w-[540px] pb-10">
          <p className="mb-5 text-xs font-semibold uppercase text-[#c5dd83]">Portal de Atendimento</p>
          <h1 className="font-display text-5xl leading-[1.05]">O seu próximo passo, com hora marcada.</h1>
          <p className="mt-6 max-w-md text-sm leading-6 text-white/70">Acompanhe pedidos, consulte a fila virtual e escolha o horário mais conveniente para o seu atendimento.</p>
          <div className="mt-10 flex items-center gap-3 border-t border-white/15 pt-5 text-xs text-white/65"><ShieldCheck size={17} className="text-[#c5dd83]" />Os seus dados são tratados com confidencialidade.</div>
        </div>
        <p className="relative max-w-[540px] text-[11px] text-white/65">Proposta independente de portfólio; não oficial nem afiliada ao Serviço de Migração e Estrangeiros.</p>
      </section>
      <section className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-12 lg:px-16 xl:px-24">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden"><span className="grid size-10 place-items-center rounded-md bg-forest text-xs font-extrabold text-white">SME</span><span className="text-sm font-semibold">Portal de Atendimento</span></div>
          <p className="text-xs font-semibold uppercase text-forest">Bem-vindo de volta</p>
          <h2 className="mt-2 font-display text-4xl text-ink">Iniciar sessão</h2>
          <p className="mt-3 text-sm text-muted">Entre com o seu NIF, email ou número de telemóvel.</p>
          <form className="mt-8 space-y-5" onSubmit={handleSubmit((values) => login.mutate(values))}>
            <label className="block text-sm font-medium">NIF, email ou telemóvel<span className="relative mt-2 block"><Fingerprint size={17} className="absolute left-3 top-3.5 text-muted" /><Input className="pl-10" placeholder="NIF, email ou +244..." autoComplete="username" {...register('identifier')} /></span>{errors.identifier && <span className="mt-1 block text-xs text-coral">{errors.identifier.message}</span>}</label>
            <label className="block text-sm font-medium">Palavra-passe<span className="relative mt-2 block"><LockKeyhole size={16} className="absolute left-3 top-3.5 text-muted" /><Input className="pl-10" type="password" autoComplete="current-password" {...register('password')} /></span>{errors.password && <span className="mt-1 block text-xs text-coral">{errors.password.message}</span>}</label>
            <div className="flex justify-end"><Link href="/recuperar-senha" className="text-xs font-semibold text-forest hover:underline">Esqueceu a palavra-passe?</Link></div>
            {login.isError && <p role="alert" className="rounded-md border border-[#ebc3bc] bg-[#fff4f1] px-3 py-2 text-sm text-coral">{login.error.message}</p>}
            <Button className="w-full" disabled={login.isPending}>{login.isPending ? 'A validar...' : <>Entrar <ArrowRight size={16} /></>}</Button>
          </form>
          <p className="mt-7 text-center text-sm text-muted">Ainda não tem conta? <Link href="/registo" className="font-semibold text-forest hover:underline">Criar conta</Link></p>
          <div className="mt-10 border-t border-line pt-5 text-center text-[11px] text-muted">Ao continuar, aceita os termos de utilização do portal.</div>
        </div>
      </section>
    </main>
  );
}
