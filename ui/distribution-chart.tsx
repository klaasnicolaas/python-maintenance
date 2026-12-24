import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { Pack } from "../src/schema";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./chart";
import { useDetail } from "./common";
export default function DistributionChart({
  values,
  label,
}: {
  values: { p: Pack; name: string; value: number | null }[];
  label: string;
}) {
  const open = useDetail();
  return (
    <ChartContainer
      className="h-64 w-full aspect-auto"
      config={{ value: { label: label, color: "var(--purple)" } }}
    >
      <BarChart data={values} margin={{ top: 8, right: 8, left: -16 }}>
        <defs>
          <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="var(--purple)" />
            <stop offset="1" stopColor="#6152de" />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis
          dataKey="name"
          tickLine={false}
          axisLine={false}
          minTickGap={20}
          tickMargin={10}
        />
        <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Bar
          dataKey="value"
          fill="url(#barGradient)"
          radius={[4, 4, 0, 0]}
          className="cursor-pointer"
          isAnimationActive={false}
          onClick={(entry) => open("package", entry.payload.p)}
        />
      </BarChart>
    </ChartContainer>
  );
}
