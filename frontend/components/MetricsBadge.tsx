import { MessageMetrics } from "@/lib/types";

/** Format a latency metric for display. */
function formatDuration(value: number) {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}s`;
  }
  return `${Math.round(value)}ms`;
}

/** Format dollar-denominated cost estimates for display. */
function formatCost(value: number) {
  if (!value) {
    return "$0.00";
  }
  if (value < 0.01) {
    return `$${value.toFixed(4)}`;
  }
  return `$${value.toFixed(2)}`;
}

/** Render normalized latency, token, and cost metrics for a response. */
export default function MetricsBadge({ metrics }: { metrics: MessageMetrics }) {
  const m = metrics;
  return (
    <div className="metric-row">
      <span className="stat-chip">TTFT {formatDuration(m.ttft_ms)}</span>
      <span className="stat-chip">Latency {formatDuration(m.total_latency_ms)}</span>
      <span className="stat-chip">Input {m.input_tokens.toLocaleString()}</span>
      <span className="stat-chip">Output {m.output_tokens.toLocaleString()}</span>
      <span className="stat-chip">Cost {formatCost(m.estimated_cost_usd)}</span>
    </div>
  );
}
