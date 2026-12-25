import { ManifestScreen } from "@/features/dispatch/ManifestScreen";

export default async function Page({ params }: { params: Promise<{ driverId: string }> }) {
  const { driverId } = await params;
  return <ManifestScreen driverId={driverId} />;
}
