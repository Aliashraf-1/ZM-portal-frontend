import CourseClient from "@/app/training/[slug]/CourseClient";
import { trainingCourses, trainingFields } from "@/lib/trainingData";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

export function generateStaticParams() {
  // These established routes can be prebuilt; dynamically-created admin modules also work.
  return trainingFields.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = trainingCourses[slug];
  return { title: course ? `${course.title} Training` : "Training" };
}

export default async function CoursePage({ params }) {
  const { slug } = await params;
  return <CourseClient slug={slug} />;
}
