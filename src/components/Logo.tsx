"use client";
import { useEffect, useState } from "react";

/** Mostra /public/logo.png. Enquanto o arquivo não existir, mostra "BRK" em texto. */
export function Logo({ altura = 32 }: { altura?: number }) {
  const [existe, setExiste] = useState<boolean | null>(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setExiste(true);
    img.onerror = () => setExiste(false);
    img.src = "/logo.png";
  }, []);

  if (existe) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/logo.png" alt="BRK" style={{ height: altura }} className="w-auto" />;
  }
  return (
    <span
      className="font-bold tracking-[0.25em] text-dourado"
      style={{ fontSize: altura * 0.7, visibility: existe === null ? "hidden" : "visible" }}
    >
      BRK
    </span>
  );
}
