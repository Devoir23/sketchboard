import type { Stage } from "@/lib/plan/schema";

export function GuidancePanel({ stage, index, total }: { stage: Stage; index: number; total: number }) {
  return (
    <section className="guidance" aria-live="polite">
      <p className="step-count">{`Step ${index + 1} of ${total}`}</p>
      <h2>{stage.title}</h2>
      <p>{stage.guidance}</p>
    </section>
  );
}
