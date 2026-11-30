import { DEMO } from "@/lib/api";

export default function DemoBanner() {
  if (!DEMO) return null;
  return (
    <div className="bg-amber-100 px-3 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
      Read-only demo with made-up sample data. Nothing here is a real person&apos;s information, and buttons that change
      data are turned off. &quot;Tailor a resume&quot; shows a canned example.
    </div>
  );
}
