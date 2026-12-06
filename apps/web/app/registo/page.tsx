'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useAuthStore, type SessionUser } from '@/lib/auth-store';

const schema = z.object({
  nif: z.string().trim().min(6, 'Introduza um NIF válido.'),
  fullName: z.string().trim().min(3, 'Introduza o nome completo.'),
  phone: z.string().regex(/^\+244\d{9}$/, 'Use o formato +244 seguido de 9 dígitos.'),
  email: z.string().email('Introduza um email válido.'),
  password: z.string().min(12, 'A palavra-passe deve ter pelo menos 12 caracteres.').max(72, 'A palavra-passe não pode exceder 72 caracteres.').regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/, 'Inclua maiúscula, minúscula, número e símbolo.'),
});
type FormValues = z.infer<typeof schema>;
interface AuthResponse { accessToken: string; user: SessionUser }

export default function RegisterPage() {
  const router = useRouter();
  const setSession = useAuthStore((state) => state.setSession);
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const createAccount = useMutation({
    mutationFn: (values: FormValues) => api<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(values) }),
    onSuccess: (session) => { setSession(session); router.replace('/'); },
  });

  const fields: { name: keyof FormValues; label: string; type?: string; placeholder?: string }[] = [
    { name: 'nif', label: 'NIF', placeholder: 'Número de identificação fiscal' },
    { name: 'fullName', label: 'Nome completo', placeholder: 'Como consta no documento' },
    { name: 'phone', label: 'Telemóvel', placeholder: '+244923000000' },
    { name: 'email', label: 'Email', type: 'email', placeholder: 'nome@exemplo.com' },
    { name: 'password', label: 'Palavra-passe', type: 'password', placeholder: 'Mínimo de 12 caracteres' },
  ];

  return <main className="min-h-screen bg-paper px-4 py-8 sm:px-8">
    <div className="mx-auto max-w-[500px]">
      <Link href="/login" className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"><ArrowLeft size={16} />Voltar ao início de sessão</Link>
      <div className="mt-8 rounded-lg border border-line bg-white p-5 shadow-quiet sm:p-8">
        <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md bg-forest text-xs font-extrabold text-white">SME</span><p className="text-xs font-semibold uppercase text-forest">Portal de Atendimento</p></div>
        <h1 className="mt-6 font-display text-4xl">Criar conta</h1>
        <p className="mt-2 text-sm text-muted">Preencha os seus dados para acompanhar pedidos e agendamentos.</p>
        <form className="mt-6 space-y-4" onSubmit={handleSubmit((values) => createAccount.mutate(values))}>
          {fields.map(({ name, label, type, placeholder }) => <label key={name} className="block text-sm font-medium">{label}<Input className="mt-2" type={type ?? 'text'} placeholder={placeholder} autoComplete={name === 'password' ? 'new-password' : name} {...register(name)} />{errors[name] && <span className="mt-1 block text-xs text-coral">{errors[name]?.message}</span>}</label>)}
          {createAccount.isError && <p role="alert" className="rounded-md border border-[#ebc3bc] bg-[#fff4f1] px-3 py-2 text-sm text-coral">{createAccount.error.message}</p>}
          <Button className="w-full" disabled={createAccount.isPending}>{createAccount.isPending ? 'A criar conta...' : <>Criar conta <ArrowRight size={16} /></>}</Button>
        </form>
        <p className="mt-5 text-xs leading-5 text-muted">Os dados de identificação serão usados para validar a sua conta e associar os pedidos ao processo correcto.</p>
      </div>
    </div>
  </main>;
}
