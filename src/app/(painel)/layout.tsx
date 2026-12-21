import { Menu } from "@/components/Menu";

export default function LayoutPainel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Menu />
      <main className="min-w-0 flex-1 px-5 py-8 md:px-12 md:py-10">{children}</main>
    </div>
  );
}
