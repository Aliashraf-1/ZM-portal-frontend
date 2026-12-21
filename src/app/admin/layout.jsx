import AuthGuard from "@/components/AuthGuard";
import AdminNav from "@/components/AdminNav";

export default function AdminLayout({ children }) {
  return (
    <AuthGuard adminOnly>
      <section className="mx-auto min-h-[65vh] max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Zameen Dost</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">Admin workspace</h1>
          </div>
          <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">Laravel · MySQL</span>
        </div>
        <AdminNav />
        {children}
      </section>
    </AuthGuard>
  );
}
