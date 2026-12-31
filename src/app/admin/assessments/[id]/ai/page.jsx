import TrainingEditor from "@/app/admin/trainings/[id]/TrainingEditor";
export const dynamic = "force-dynamic";
export const metadata = { title: "AI assessment engine" };
export default async function Page({ params }) {
  const { id } = await params;
  return <TrainingEditor key={id} identifier={id} assessmentOnly initialTab="AI Assessment Engine"/>;
}
