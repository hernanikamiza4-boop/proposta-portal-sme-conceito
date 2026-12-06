import Link from 'next/link';
import { ArrowLeft, MapPinOff } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-4">
      <div className="w-full max-w-md rounded-lg border border-line bg-white p-8 text-center shadow-quiet">
        <span className="mx-auto grid size-12 place-items-center rounded-md bg-[#edf1e4] text-forest">
          <MapPinOff size={22} />
        </span>
        <p className="mt-5 text-xs font-bold uppercase text-forest">Erro 404</p>
        <h1 className="mt-2 font-display text-3xl text-ink">Página não encontrada</h1>
        <p className="mt-3 text-sm leading-6 text-muted">O endereço solicitado não existe ou foi removido.</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-forest px-4 text-sm font-semibold text-white hover:bg-[#244938]">
          <ArrowLeft size={16} />Voltar ao início
        </Link>
      </div>
    </main>
  );
}
