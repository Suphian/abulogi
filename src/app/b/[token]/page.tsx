import { BuyerProvider } from "@/data";
import { BuyerScreen } from "@/features/buyer/BuyerScreen";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <BuyerProvider token={token}>
      <BuyerScreen token={token} />
    </BuyerProvider>
  );
}
