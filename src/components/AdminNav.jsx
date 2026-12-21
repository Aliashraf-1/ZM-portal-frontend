import Link from "next/link";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/trainings", label: "Trainings" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/applications", label: "Applications" },
];

export default function AdminNav() {
  return (
    <div className="mb-7 rounded-2xl border border-blue-100 bg-white/75 p-2 shadow-sm shadow-blue-950/5 backdrop-blur-sm">
      <nav className="flex flex-wrap gap-1" aria-label="Admin navigation">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-blue-50 hover:text-blue-700">
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
