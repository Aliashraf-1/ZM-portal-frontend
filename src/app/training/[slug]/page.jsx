import { notFound } from "next/navigation";
import CourseClient from "@/app/training/[slug]/CourseClient";
import { trainingCourses, trainingFields } from "@/lib/trainingData";

export const dynamicParams = false;

export function generateStaticParams() {
  return trainingFields.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const course = trainingCourses[slug];
  return { title: course ? `${course.title} Training` : "Training Not Found" };
}

export default async function CoursePage({ params }) {
  const { slug } = await params;
  if (!trainingCourses[slug]) notFound();
  return <CourseClient slug={slug} />;
}
