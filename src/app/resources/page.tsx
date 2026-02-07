import { getResources, getCostSummary } from "@/queries/resources";
import { getActiveCurriculumsForFilter } from "@/queries/schedule";
import { CostTracker } from "@/components/resources/cost-tracker";
import { ResourceList } from "@/components/resources/resource-list";

export default async function ResourcesPage() {
  const [resources, costSummary, curriculums] = await Promise.all([
    getResources(),
    getCostSummary(),
    getActiveCurriculumsForFilter(),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="font-mono text-2xl font-bold tracking-tight mb-2">Resources</h1>
      <p className="text-sm text-muted-foreground mb-8">All courses, books, and resources across your curriculums</p>

      <CostTracker costSummary={costSummary} />
      <ResourceList resources={resources} curriculums={curriculums} />
    </div>
  );
}
