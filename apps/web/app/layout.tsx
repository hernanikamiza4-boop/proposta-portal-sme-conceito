import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'Proposta SME | Portfólio independente',
  description: 'Protótipo de portfólio independente, não oficial e sem afiliação ao Serviço de Migração e Estrangeiros.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-AO">
      <body>
        <Providers>
          <div role="note" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs text-amber-950">
            ⚠️ Versão de Demonstração / Proposta Conceitual Independente — Site Não Oficial
          </div>
          {children}
        </Providers>
      </body>
    </html>
  );
}
