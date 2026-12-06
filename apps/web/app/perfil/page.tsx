'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { pt } from 'date-fns/locale';
import { KeyRound, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
type Profile = { id: string; nif: string; fullName: string; phone: string; email: string; createdAt: string; roles: { code: string; name: string }[] };

export default function ProfilePage() {
  const token = useAuthStore((state) => state.accessToken);
  const query = useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/auth/me'), enabled: Boolean(token), retry: false });
  const profile = query.data;
  return <AppShell title="O meu perfil"><div><p className="text-xs font-semibold uppercase text-forest">Conta</p><h2 className="mt-2 font-display text-4xl">O meu perfil</h2><p className="mt-2 text-sm text-muted">Dados associados à sua conta de atendimento.</p></div>
    {query.isLoading ? <div className="mt-7 h-52 animate-pulse rounded-lg bg-white" /> : query.isError || !profile ? <p role="alert" className="mt-6 rounded-md bg-[#fff4f1] p-4 text-sm text-coral">{query.error?.message ?? 'Não foi possível carregar o perfil.'}</p> : <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,.8fr)]"><Card><CardHeader><CardTitle>Dados pessoais</CardTitle></CardHeader><CardContent className="space-y-5 pt-1"><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-full bg-[#edf1e4] text-forest"><UserRound size={19} /></span><div><p className="text-[11px] text-muted">Nome completo</p><p className="mt-1 text-sm font-semibold">{profile.fullName}</p></div></div><div className="grid gap-5 border-t border-line pt-5 sm:grid-cols-2"><div><p className="text-[11px] text-muted">NIF</p><p className="mt-1 text-sm font-medium">{profile.nif}</p></div><div><p className="text-[11px] text-muted">Telemóvel</p><p className="mt-1 flex items-center gap-2 text-sm font-medium"><Phone size={14} className="text-muted" />{profile.phone}</p></div><div className="sm:col-span-2"><p className="text-[11px] text-muted">Email</p><p className="mt-1 flex items-center gap-2 text-sm font-medium"><Mail size={14} className="text-muted" />{profile.email}</p></div></div><p className="border-t border-line pt-4 text-xs text-muted">Conta criada em {format(new Date(profile.createdAt), 'd MMMM yyyy', { locale: pt })}</p></CardContent></Card>
      <div className="space-y-5"><Card><CardHeader><CardTitle>Acesso e segurança</CardTitle></CardHeader><CardContent className="pt-0"><span className="grid size-10 place-items-center rounded-md bg-paper text-forest"><ShieldCheck size={18} /></span><p className="mt-3 text-sm font-medium">Palavra-passe</p><p className="mt-1 text-xs leading-5 text-muted">Se precisar de actualizar a palavra-passe, solicite um link seguro para o email associado.</p><Button asChild size="sm" variant="secondary" className="mt-4"><Link href="/recuperar-senha"><KeyRound size={14} />Recuperar palavra-passe</Link></Button></CardContent></Card><Card><CardHeader><CardTitle>Perfis de acesso</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2 pt-0">{profile.roles.map((role) => <span key={role.code} className="rounded-full bg-[#edf1e4] px-3 py-1.5 text-xs font-semibold text-forest">{role.name}</span>)}</CardContent></Card></div>
    </div>}
  </AppShell>;
}
