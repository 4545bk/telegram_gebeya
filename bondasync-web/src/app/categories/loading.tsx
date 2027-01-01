import { HuluTeraLoadingCard } from "@/components/HuluTeraLogo";

export default function CategoriesLoading() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="h-15 bg-brand sm:h-[68px]" />
      <div className="flex min-h-[60dvh] items-center justify-center">
        <HuluTeraLoadingCard />
      </div>
    </div>
  );
}
