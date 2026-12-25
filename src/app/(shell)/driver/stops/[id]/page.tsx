import { StopScreen } from "@/features/driver/StopScreen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StopScreen id={id} />;
}
