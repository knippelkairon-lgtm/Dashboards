import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// Uma família só, com eixo de largura: títulos estreitos (como etiqueta de roupa), texto em largura normal.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "BRK — Assistente de Compras",
  description: "Painéis de compras e trade da BRK, com dados do Sankhya.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
