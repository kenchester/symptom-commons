import AuthedNav from "@/components/AuthedNav";
import TrendsExplorer from "./TrendsExplorer";

export default function TrendsPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Symptom trends</h1>
        <AuthedNav current="trends" />
      </div>

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Search a city, region, or country to see what&apos;s being reported
        there. Aggregated only — no individual reports are ever shown, and
        nothing displays for areas with too few reporters to protect
        anonymity.
      </p>

      <TrendsExplorer />
    </div>
  );
}
