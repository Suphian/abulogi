import { EditParcelScreen } from "@/features/shop/EditParcelScreen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditParcelScreen id={id} />;
}
