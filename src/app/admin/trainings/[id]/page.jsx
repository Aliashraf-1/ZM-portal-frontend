import TrainingEditor from "@/app/admin/trainings/[id]/TrainingEditor";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return { title: `Edit training ${id}` };
}

export default async function EditTrainingPage({ params }) {
  const { id } = await params;
  return <TrainingEditor identifier={id} />;
}
