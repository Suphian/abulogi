import { TrackScreen } from "@/features/tracking/TrackScreen";

export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return <TrackScreen typed={number} />;
}
