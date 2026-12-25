import { ShipmentScreen } from "@/features/shop/ShipmentScreen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShipmentScreen id={id} />;
}
