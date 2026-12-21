import { BarChart3, BookOpenCheck, Briefcase, Building2, GraduationCap, Monitor } from "lucide-react";

const ICONS = {
  briefcase: Briefcase,
  "graduation-cap": GraduationCap,
  "building-2": Building2,
  "chart-no-axes-combined": BarChart3,
  monitor: Monitor,
  "book-open-check": BookOpenCheck,
};

export function CourseIcon({ name, className = "h-7 w-7" }) {
  const Icon = ICONS[name] || BookOpenCheck;
  return <Icon className={className} strokeWidth={1.8} aria-hidden="true" />;
}

export const courseIconOptions = Object.keys(ICONS);
