import { UnitSession } from "@/components/openings/unit-session";
export default async function P({ params }: { params: Promise<{ slug: string; unit: string }> }) {
  const { slug, unit } = await params;
  return <UnitSession key={unit} course={slug} unit={unit} />;
}
