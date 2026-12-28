import { Road } from "@/components/openings/road";
export default async function P({ params }: { params: Promise<{ slug: string }> }) {
  return <Road slug={(await params).slug} />;
}
