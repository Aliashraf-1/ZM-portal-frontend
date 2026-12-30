"use client";

import { useParams } from "next/navigation";
import CourseClient from "@/app/training/[slug]/CourseClient";

export default function SectionLearningPage() {
  const params = useParams();
  return <CourseClient slug={String(params.slug || "")} sectionSlug={String(params.sectionSlug || "")} />;
}
