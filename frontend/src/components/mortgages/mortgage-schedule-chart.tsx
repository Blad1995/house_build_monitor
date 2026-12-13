"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ScheduleRow } from "@/lib/mortgages";
import { centsToAmount, formatCzk, toCents } from "@/lib/money";

const scheduleChartConfig = {
  principal_part: {
    label: "Principal",
    color: "var(--chart-1)",
  },
  interest: {
    label: "Interest",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

function amountToChartValue(amount: string): number {
  return Number(toCents(amount)) / 100;
}

function chartValueToCzk(value: number): string {
  return formatCzk(centsToAmount(BigInt(Math.round(value * 100))));
}

function formatPeriodTick(periodDate: string): string {
  return new Date(`${periodDate}T12:00:00`).toLocaleDateString("cs-CZ", {
    month: "short",
    year: "2-digit",
  });
}

type ChartDatum = {
  period_date: string;
  principal_part: number;
  interest: number;
};

type MortgageScheduleChartProps = {
  schedule: ScheduleRow[];
};

export function MortgageScheduleChart({
  schedule,
}: MortgageScheduleChartProps) {
  const chartData = React.useMemo<ChartDatum[]>(
    () =>
      schedule.map((row) => ({
        period_date: row.period_date,
        principal_part: amountToChartValue(row.principal_part),
        interest: amountToChartValue(row.interest),
      })),
    [schedule],
  );

  if (chartData.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No schedule rows yet. Add a drawdown to generate payments.
      </p>
    );
  }

  return (
    <ChartContainer
      config={scheduleChartConfig}
      className="aspect-[2/1] w-full min-h-[240px]"
    >
      <BarChart data={chartData} margin={{ bottom: 8, left: 4, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="period_date"
          tickLine={false}
          tickMargin={8}
          interval="preserveStartEnd"
          tickFormatter={formatPeriodTick}
        />
        <YAxis
          width={96}
          tickFormatter={(value: number) => chartValueToCzk(value)}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const row = payload?.[0]?.payload as ChartDatum | undefined;
                if (row === undefined) {
                  return "";
                }
                return formatPeriodTick(row.period_date);
              }}
              formatter={(value) => chartValueToCzk(Number(value))}
            />
          }
        />
        <Bar
          dataKey="principal_part"
          stackId="payment"
          fill="var(--color-principal_part)"
          radius={[0, 0, 0, 0]}
        />
        <Bar
          dataKey="interest"
          stackId="payment"
          fill="var(--color-interest)"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ChartContainer>
  );
}
