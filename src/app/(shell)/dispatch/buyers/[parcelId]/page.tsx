import { ProfileScreen } from "@/features/people/ProfileScreen";

export default async function Page({ params }: { params: Promise<{ parcelId: string }> }) {
  const { parcelId } = await params;
  return <ProfileScreen parcelId={parcelId} />;
}
