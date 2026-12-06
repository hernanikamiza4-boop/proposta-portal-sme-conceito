'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Bell, CalendarDays, CircleUserRound, FilePlus2, Files, LayoutDashboard, LogOut, Menu, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '@/lib/auth-store';
import { cn } from '@/components/lib/cn';
import { api } from '@/lib/api';

type NotificationSummary = { readAt: string | null };

const navigation = [
  { href: '/', label: 'Visão geral', icon: LayoutDashboard },
  { href: '/pedidos', label: 'Os meus pedidos', icon: Files },
  { href: '/agendamentos', label: 'Agendamentos', icon: CalendarDays },
  { href: '/pedido/novo', label: 'Novo pedido', icon: FilePlus2 },
  { href: '/perfil', label: 'O meu perfil', icon: CircleUserRound },
];

export function AppShell({ children, title }: Readonly<{ children: ReactNode; title: string }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, accessToken, hasHydrated, clearSession } = useAuthStore();
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<NotificationSummary[]>('/notifications'),
    enabled: Boolean(accessToken),
    retry: false,
  });
  const unreadNotifications = notifications.data?.filter((item) => !item.readAt).length ?? 0;
  const isAdministrator = user?.roles.includes('ADMINISTRATOR') ?? false;
  const canManageBackoffice = isAdministrator || (user?.roles.includes('POST_MANAGER') ?? false);
  const canProcessRequests = canManageBackoffice || (user?.roles.includes('TECHNICIAN') ?? false);
  const isStaffPage = ['/admin/filas', '/admin/agenda', '/admin/pedidos'].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  const adminOnlyPage = ['/admin/servicos', '/admin/utilizadores'].some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  const canAccessAdmin = pathname === '/admin'
    ? canManageBackoffice
    : isStaffPage
      ? canProcessRequests
      : adminOnlyPage
        ? isAdministrator
        : pathname.startsWith('/admin/') && canManageBackoffice;

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user || !accessToken) router.replace('/login');
    else if (pathname.startsWith('/admin') && !canAccessAdmin) router.replace('/');
  }, [accessToken, canAccessAdmin, hasHydrated, pathname, router, user]);

  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      clearSession();
      router.push('/login');
    }
  }

  if (!hasHydrated || !user || !accessToken || (pathname.startsWith('/admin') && !canAccessAdmin)) {
    return <main className="grid min-h-screen place-items-center text-sm text-muted">A validar sessão...</main>;
  }

  return (
    <div className="min-h-screen md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="hidden min-h-screen flex-col bg-[#183a2c] px-4 py-5 text-white md:flex">
        <Link href="/" className="flex items-center gap-3 px-2">
          <span className="grid size-10 place-items-center rounded-md bg-[#c5dd83] text-sm font-extrabold text-[#183a2c]">SME</span>
          <span className="leading-tight"><b className="block text-sm">Portal de Atendimento</b><span className="mt-1 block text-xs text-white/60">República de Angola</span></span>
        </Link>
        <div className="mb-3 mt-10 px-3 text-[10px] font-bold uppercase text-white/45">Área do utente</div>
        <nav className="space-y-1">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== '/' && pathname.startsWith(href));
            return (
              <Link key={href} href={href} className={cn('flex h-11 items-center gap-3 rounded-md px-3 text-sm transition', active ? 'bg-white/12 text-white' : 'text-white/70 hover:bg-white/8 hover:text-white')}>
                <Icon size={17} strokeWidth={1.8} />{label}
              </Link>
            );
          })}
          {canManageBackoffice && <Link href="/admin" className="flex h-11 items-center gap-3 rounded-md px-3 text-sm text-white/70 transition hover:bg-white/8 hover:text-white"><ShieldCheck size={17} strokeWidth={1.8} />Backoffice</Link>}
          {!canManageBackoffice && canProcessRequests && <>
            <div className="mb-3 mt-8 px-3 text-[10px] font-bold uppercase text-white/45">Área de atendimento</div>
            {[['/admin/pedidos', 'Análise de pedidos', Files], ['/admin/agenda', 'Agenda do posto', CalendarDays], ['/admin/filas', 'Fila de atendimento', LayoutDashboard]].map(([href, label, Icon]) => {
              const IconComponent = Icon as typeof Files;
              return <Link key={href as string} href={href as string} className="flex h-11 items-center gap-3 rounded-md px-3 text-sm text-white/70 transition hover:bg-white/8 hover:text-white"><IconComponent size={17} strokeWidth={1.8} />{label as string}</Link>;
            })}
          </>}
        </nav>
        <div className="mt-auto border-t border-white/12 pt-4">
          <div className="flex items-center gap-3 px-2 py-2">
            <span className="grid size-9 place-items-center rounded-full bg-[#335746] text-sm font-semibold">{user?.fullName?.slice(0, 1) ?? 'U'}</span>
            <span className="min-w-0 flex-1"><b className="block truncate text-xs">{user?.fullName ?? 'Utente'}</b><span className="mt-1 block truncate text-[11px] text-white/55">{user?.email ?? 'Sessão não iniciada'}</span></span>
            <button type="button" title="Terminar sessão" onClick={signOut} className="grid size-8 place-items-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-line/80 bg-[#f7f8f4]/90 px-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-3">
            <details className="relative md:hidden">
              <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-md border border-line bg-white" aria-label="Abrir menu"><Menu size={18} /></summary>
              <nav className="absolute left-0 top-12 z-30 w-56 rounded-md border border-line bg-white p-2 shadow-quiet">
                {navigation.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className="flex h-10 items-center gap-3 rounded px-2 text-sm hover:bg-paper"><Icon size={16} />{label}</Link>)}
                {canManageBackoffice && <Link href="/admin" className="flex h-10 items-center gap-3 rounded px-2 text-sm hover:bg-paper"><ShieldCheck size={16} />Backoffice</Link>}
                {!canManageBackoffice && canProcessRequests && <>
                  <Link href="/admin/pedidos" className="flex h-10 items-center gap-3 rounded px-2 text-sm hover:bg-paper"><Files size={16} />Análise de pedidos</Link>
                  <Link href="/admin/agenda" className="flex h-10 items-center gap-3 rounded px-2 text-sm hover:bg-paper"><CalendarDays size={16} />Agenda do posto</Link>
                  <Link href="/admin/filas" className="flex h-10 items-center gap-3 rounded px-2 text-sm hover:bg-paper"><LayoutDashboard size={16} />Fila de atendimento</Link>
                </>}
                <button type="button" onClick={signOut} className="mt-1 flex h-10 w-full items-center gap-3 rounded px-2 text-sm text-coral hover:bg-paper"><LogOut size={16} />Terminar sessão</button>
              </nav>
            </details>
            <div><p className="text-[11px] font-semibold uppercase text-muted">Serviço de Migração e Estrangeiros</p><h1 className="mt-0.5 text-sm font-semibold text-ink">{title}</h1></div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/notificacoes" title="Notificações" aria-label={unreadNotifications ? `${unreadNotifications} notificações por ler` : 'Notificações'} className="relative grid size-10 place-items-center rounded-md text-muted hover:bg-white hover:text-ink"><Bell size={18} />{unreadNotifications > 0 && <span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-coral" />}</Link>
            <div className="hidden h-8 w-px bg-line sm:block" />
            <Link href="/perfil" title="Abrir o meu perfil" className="hidden items-center gap-2 rounded-md px-2 py-1 text-left sm:flex"><span className="grid size-8 place-items-center rounded-full bg-[#e2e8d7] text-forest"><CircleUserRound size={17} /></span><span className="max-w-36 truncate text-xs font-medium">{user?.fullName ?? 'A minha conta'}</span></Link>
          </div>
        </header>
        <motion.main initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .28, ease: 'easeOut' }} className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-8 md:py-8">
          {children}
        </motion.main>
      </div>
    </div>
  );
}
