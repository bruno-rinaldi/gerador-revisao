import type { Metadata } from "next";
import "./globals.css";

const APP_ORIGIN =
  process.env.APP_URL?.trim() || "https://gerador-revisao.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_ORIGIN),
  title: {
    default: "Gerador de Revisão",
    template: "%s | Gerador de Revisão",
  },
  description:
    "Planejamento, revisão espaçada orientada a incidência e análise estatística para Residência Médica.",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Gerador de Revisão",
    title: "Gerador de Revisão",
    description:
      "Revisão espaçada adaptativa (FSRS), 6 Grandes Áreas e predição de desempenho nas suas provas-alvo de Residência Médica.",
    url: APP_ORIGIN,
  },
  twitter: {
    card: "summary_large_image",
    title: "Gerador de Revisão",
    description:
      "Revisão espaçada adaptativa (FSRS), 6 Grandes Áreas e predição de desempenho nas suas provas-alvo de Residência Médica.",
  },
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
