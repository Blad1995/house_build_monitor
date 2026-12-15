"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartLegendContent,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { MORTGAGE_SCHEDULE_EMPTY_MESSAGE } from "@/components/mortgages/mortgage-schedule-table";
import {
  formatMortgageDate,
  periodOnOrAfterToday,
  todayIsoDate,
  type ScheduleRow,
} from "@/lib/mortgages";
import { browserLocale, formatIsoDate } from "@/lib/locale";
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

const MONTHS_EACH_SIDE = 6;

function amountToChartValue(amount: string): number {
  return Number(toCents(amount)) / 100;
}

function chartValueToCzk(value: number): string {
  return formatCzk(centsToAmount(BigInt(Math.round(value * 100))));
}

function formatPeriodTick(periodDate: string): string {
  return formatIsoDate(periodDate, {
    month: "short",
    year: "2-digit",
  });
}

type ChartDatum = {
  period_date: string;
  principal_part: number;
  interest: number;
};

function sliceAroundToday(
  data: ChartDatum[],
  todayPeriod: string | null,
): ChartDatum[] {
  if (data.length === 0) {
    return data;
  }
  let centerIndex = data.findIndex((row) => row.period_date === todayPeriod);
  if (centerIndex < 0) {
    centerIndex = data.length - 1;
  }
  const start = Math.max(0, centerIndex - MONTHS_EACH_SIDE);
  const end = Math.min(data.length, centerIndex + MONTHS_EACH_SIDE + 1);
  return data.slice(start, end);
}

function formatShare(part: number, total: number): string {
  return new Intl.NumberFormat(browserLocale(), {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(total === 0 ? 0 : part / total);
}

type ScheduleTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload?: ChartDatum }>;
};

function ScheduleChartTooltip({ active, payload }: ScheduleTooltipProps) {
  if (!active || payload === undefined || payload.length === 0) {
    return null;
  }
  const datum = payload[0]?.payload;
  if (datum === undefined) {
    return null;
  }
  const total = datum.principal_part + datum.interest;
  const parts = [
    {
      key: "principal_part",
      label: "Principal",
      value: datum.principal_part,
      color: "var(--color-principal_part)",
    },
    {
      key: "interest",
      label: "Interest",
      value: datum.interest,
      color: "var(--color-interest)",
    },
  ];

  return (
    <div className="grid min-w-52 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <p className="font-medium">{formatMortgageDate(datum.period_date)}</p>
      {parts.map((part) => (
        <div key={part.key} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
              style={{ background: part.color }}
            />
            {part.label}
          </span>
          <span className="font-mono font-medium text-foreground tabular-nums">
            {chartValueToCzk(part.value)} ({formatShare(part.value, total)})
          </span>
        </div>
      ))}
    </div>
  );
}

function xAxisInterval(monthCount: number): number | "preserveStartEnd" {
  if (monthCount <= 24) {
    return 0;
  }
  return Math.ceil(monthCount / 12) - 1;
}

type MortgageScheduleChartProps = {
  schedule: ScheduleRow[];
};

export function MortgageScheduleChart({
  schedule,
}: MortgageScheduleChartProps) {
  const [showFullLoan, setShowFullLoan] = React.useState(false);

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

  const today = todayIsoDate();
  const todayPeriod = React.useMemo(
    () => periodOnOrAfterToday(schedule, today),
    [schedule, today],
  );

  const windowedData = React.useMemo(
    () => sliceAroundToday(chartData, todayPeriod),
    [chartData, todayPeriod],
  );

  const displayData = showFullLoan ? chartData : windowedData;
  const canToggleFullLoan = chartData.length > windowedData.length;

  if (chartData.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {MORTGAGE_SCHEDULE_EMPTY_MESSAGE}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {canToggleFullLoan ? (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowFullLoan((current) => !current)}
          >
            {showFullLoan ? "Show months around today" : "Show full loan"}
          </Button>
        </div>
      ) : null}
      <ChartContainer
        config={scheduleChartConfig}
        className="aspect-[2/1] w-full min-h-[240px]"
        aria-label="Monthly payment split into principal and interest"
      >
        <BarChart data={displayData} margin={{ bottom: 8, left: 4, right: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="period_date"
            tickLine={false}
            tickMargin={8}
            interval={xAxisInterval(displayData.length)}
            tickFormatter={formatPeriodTick}
          />
          <YAxis
            width={96}
            tickFormatter={(value: number) => chartValueToCzk(value)}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)" }}
            content={<ScheduleChartTooltip />}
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
          {todayPeriod !== null ? (
            <ReferenceLine
              x={todayPeriod}
              stroke="var(--foreground)"
              strokeWidth={2}
              label={{
                value: "Today",
                position: "insideTop",
                fill: "var(--foreground)",
                fontSize: 12,
              }}
            />
          ) : null}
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
