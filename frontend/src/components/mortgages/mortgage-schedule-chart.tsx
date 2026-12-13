"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, Legend, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { MORTGAGE_SCHEDULE_EMPTY_MESSAGE } from "@/components/mortgages/mortgage-schedule-table";
import { formatMortgageDate, type ScheduleRow } from "@/lib/mortgages";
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
  return new Date(`${periodDate}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    year: "2-digit",
  });
}

function xAxisInterval(monthCount: number): number | "preserveStartEnd" {
  if (monthCount <= 24) {
    return 0;
  }
  return Math.ceil(monthCount / 12) - 1;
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

  const firstAnnuityDate = React.useMemo(() => {
    const row = schedule.find((item) => item.phase === "annuity");
    return row?.period_date ?? null;
  }, [schedule]);

  if (chartData.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {MORTGAGE_SCHEDULE_EMPTY_MESSAGE}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <ChartContainer
        config={scheduleChartConfig}
        className="aspect-[2/1] w-full min-h-[240px]"
        aria-label="Monthly payment split into principal and interest"
      >
        <BarChart data={chartData} margin={{ bottom: 8, left: 4, right: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="period_date"
            tickLine={false}
            tickMargin={8}
            interval={xAxisInterval(chartData.length)}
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
          <Legend content={<ChartLegendContent />} />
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
      {firstAnnuityDate !== null ? (
        <p className="text-sm text-muted-foreground">
          Annuity payments start {formatMortgageDate(firstAnnuityDate)}.
        </p>
      ) : null}
    </div>
  );
}
