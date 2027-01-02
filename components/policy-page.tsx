import type { ReactNode } from "react";

export function PolicyPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="mx-auto max-w-3xl px-6 py-16">
      <p className="mb-3 font-mono text-xs uppercase tracking-widest text-zinc-500">
        SeatBook
      </p>
      <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-4 leading-7 text-zinc-600 dark:text-zinc-400">{intro}</p>
      <p className="mt-2 text-sm text-zinc-500">Last updated: 2 January 2027</p>
      <div className="mt-10 space-y-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:leading-7 [&_li]:text-zinc-600 [&_p]:leading-7 [&_p]:text-zinc-600 dark:[&_li]:text-zinc-400 dark:[&_p]:text-zinc-400 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6">
        {children}
      </div>
    </article>
  );
}

export const operatorLine =
  "SeatBook is operated by Kiyamuddin Ansari, Lucknow, India. You can reach us at kyamuansari549@gmail.com.";
