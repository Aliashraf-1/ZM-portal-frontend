import { notFound } from "next/navigation";
import TrainingEditor from "@/app/admin/trainings/[slug]/TrainingEditor";
import { trainingCourses, trainingFields } from "@/lib/trainingData";

export const dynamicParams = false;

export function generateStaticParams() {
  return trainingFields.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = trainingCourses[slug];
  return { title: course ? `Edit ${course.title}` : "Training Editor" };
}

export default async function EditTrainingPage({ params }) {
  const { slug } = await params;
  if (!trainingCourses[slug]) notFound();
  return <TrainingEditor slug={slug} />;
}
