import Link from "next/link";

const highlights = [
  { icon: "🧭", title: "A clear path", text: "Follow a structured, practical learning sequence built around the work." },
  { icon: "🤝", title: "Client-first service", text: "Build trust through accurate information, thoughtful follow-up, and care." },
  { icon: "📈", title: "Better every day", text: "Use standards and feedback to make each interaction more consistent." },
];

export default function HomePage() {
  return (
    <div className="overflow-hidden">
      <section className="relative mx-auto grid min-h-[650px] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-24">
        <div className="relative z-10">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/75 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-cyan-500" /> Zameen Dost Learning Portal
          </div>
          <h1 className="max-w-3xl text-5xl font-black leading-[1.05] tracking-tight text-slate-950 sm:text-6xl lg:text-7xl">
            Build your next chapter in <span className="bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 bg-clip-text text-transparent">real estate.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">
            Practical training for people who make property feel more understandable, more human, and easier to navigate.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/training" className="rounded-2xl bg-gradient-to-r from-blue-700 to-cyan-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-700/20 transition hover:-translate-y-0.5 hover:shadow-xl">
              Explore training <span aria-hidden="true">→</span>
            </Link>
            <Link href="/apply" className="rounded-2xl border border-slate-200 bg-white/75 px-6 py-3.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-blue-200 hover:text-blue-700">
              Apply to join
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm font-medium text-slate-500">
            <span className="flex items-center gap-2"><span className="text-cyan-600">✓</span> Learn at your pace</span>
            <span className="flex items-center gap-2"><span className="text-cyan-600">✓</span> One step at a time</span>
            <span className="flex items-center gap-2"><span className="text-cyan-600">✓</span> Practical by design</span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute -inset-6 rounded-[3rem] bg-gradient-to-br from-blue-200/70 via-cyan-100/50 to-indigo-100/60 blur-2xl" />
          <div className="relative rounded-[2rem] border border-white/80 bg-white/70 p-5 shadow-2xl shadow-blue-900/10 backdrop-blur-xl sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Your learning journey</p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">Start with the essentials</p>
              </div>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-2xl">🧭</span>
            </div>
            <div className="mt-5 space-y-3">
              {[
                ["01", "About Job", "Understand your role", "💼", "from-blue-600 to-blue-500"],
                ["02", "Short MBA in Real Estate", "Learn the fundamentals", "🎓", "from-cyan-600 to-teal-500"],
                ["03", "Our Projects", "Explore how we work", "🏗️", "from-indigo-600 to-blue-500"],
              ].map(([number, title, subtitle, icon, gradient], index) => (
                <div key={number} className={`flex items-center gap-4 rounded-2xl border p-4 ${index === 0 ? "border-blue-100 bg-white shadow-md shadow-blue-900/5" : "border-white/70 bg-slate-50/75"}`}>
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${gradient} text-xl text-white shadow-md`}>{icon}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-extrabold tracking-widest text-slate-400">{number}</span>
                      <p className="truncate text-sm font-bold text-slate-800">{title}</p>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
                  </div>
                  <span className={`text-lg ${index === 0 ? "text-cyan-600" : "text-slate-300"}`}>{index === 0 ? "✓" : "○"}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-2xl bg-gradient-to-r from-blue-700 to-cyan-600 p-5 text-white">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">Progress unlocks as you learn</span>
                <span className="text-lg">✦</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full w-1/5 rounded-full bg-white" /></div>
              <p className="mt-2 text-xs text-blue-50">Spend focused time in each module to open the next one.</p>
            </div>
          </div>
          <div className="absolute -right-4 -top-5 hidden rounded-2xl border border-white bg-white/90 px-4 py-3 shadow-lg shadow-blue-900/10 sm:block">
            <p className="text-xs font-bold text-slate-500">REAL KNOW-HOW</p>
            <p className="mt-0.5 text-sm font-extrabold text-blue-700">Made practical</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-3">
          {highlights.map((item) => (
            <article key={item.title} className="rounded-3xl border border-white/80 bg-white/65 p-6 shadow-lg shadow-blue-950/[0.035] backdrop-blur-sm">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-2xl">{item.icon}</span>
              <h2 className="mt-4 text-lg font-extrabold text-slate-900">{item.title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
