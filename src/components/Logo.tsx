/** Logo da BRK (public/logo.svg). A cor vem do CSS: troque "bg-dourado" para mudar. */
const PROPORCAO = 3600 / 996;

export function Logo({ altura = 32 }: { altura?: number }) {
  return (
    <span
      role="img"
      aria-label="BRK"
      className="inline-block shrink-0 bg-dourado"
      style={{
        height: altura,
        width: altura * PROPORCAO,
        maskImage: "url(/logo.svg)",
        WebkitMaskImage: "url(/logo.svg)",
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      }}
    />
  );
}
