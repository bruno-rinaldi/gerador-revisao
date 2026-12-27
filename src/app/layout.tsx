import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gerador de Revisão",
  description:
    "Planejamento, revisão espaçada orientada a incidência e análise estatística para Residência Médica.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('gr_theme');if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      {/* Extensões de navegador (ex.: Grammarly) injetam atributos no <body> antes da hidratação */}
      <body className="antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
