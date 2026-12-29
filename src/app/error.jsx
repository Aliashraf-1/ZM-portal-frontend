"use client";

import Link from "next/link";

export default function PageError({ reset }) {
  return (
    <section className="mx-auto flex min-h-[55vh] max-w-xl items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-amber-200 bg-white p-7 text-center shadow-sm" role="alert">
        <h1 className="text-2xl font-bold text-slate-900">This page could not be displayed</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Please try loading it again. Your saved learning progress is kept on your account.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white">Try again</button>
          <Link href="/training" className="rounded-xl border border-slate-200 px-5 py-3 font-semibold text-slate-700">Back to training</Link>
        </div>
      </div>
    </section>
  );
}
