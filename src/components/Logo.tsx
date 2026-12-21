/** Logo da BRK (public/logo.svg), em branco. Para mudar a cor, troque "bg-white". */
export function Logo({ altura = 32 }: { altura?: number | string }) {
  return (
    <span
      role="img"
      aria-label="BRK"
      className="inline-block shrink-0 bg-white"
      style={{
        height: altura,
        aspectRatio: "3600 / 996",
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
