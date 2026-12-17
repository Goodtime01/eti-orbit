import { BriefWorkspace } from "@/components/BriefWorkspace";

export default async function BriefPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BriefWorkspace briefId={id} />;
}