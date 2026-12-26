import { ProfileScreen } from "@/features/people/ProfileScreen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProfileScreen shopId={id} />;
}
