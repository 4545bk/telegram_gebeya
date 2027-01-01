import { HuluTeraLogo } from "@/components/HuluTeraLogo";

export default function CategoriesLoading() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="h-15 bg-brand sm:h-[68px]" />
      <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-2">
        <HuluTeraLogo variant="badge" animated className="h-14 w-14" />
        <span
          className="font-display text-xs font-bold tracking-tight text-brand"
          translate="no"
        >
          HuluTera
        </span>
      </div>
    </div>
  );
}
