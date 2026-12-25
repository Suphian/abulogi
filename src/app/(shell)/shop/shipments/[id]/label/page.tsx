import { LabelScreen } from "@/features/shop/LabelScreen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LabelScreen id={id} />;
}
