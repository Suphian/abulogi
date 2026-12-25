import { Placeholder } from "@/components/Placeholder";

export function ManifestScreen({ driverId }: { driverId: string }) {
  return <Placeholder screen="manifest" reference={driverId} />;
}
