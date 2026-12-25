import { LanguageToggle } from "@/components";
import { Placeholder } from "@/components/Placeholder";

export function BuyerScreen({ token }: { token: string }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
      <div className="self-end"><LanguageToggle /></div>
      <Placeholder key={token} screen="buyer" />
    </main>
  );
}
