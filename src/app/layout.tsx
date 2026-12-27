import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gerador de Revisão",
  description:
    "Planejamento, revisão espaçada orientada a incidência e análise estatística para Residência Médica.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      {/* Extensões de navegador (ex.: Grammarly) injetam atributos no <body> antes da hidratação */}
      <body className="antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
