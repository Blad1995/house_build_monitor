import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { MortgageSummary } from "@/lib/mortgages";
import { addAmounts, compareAmounts, formatCzk } from "@/lib/money";

type MortgageSummaryCardsProps = {
  summary: MortgageSummary;
};

const REMAINING_ITEMS: {
  key: keyof Pick<
    MortgageSummary,
    | "remaining_principal_actual"
    | "remaining_principal_full"
    | "remaining_to_pay_actual"
    | "remaining_to_pay_full"
  >;
  title: string;
  description: string;
  fullVariant: boolean;
}[] = [
  {
    key: "remaining_principal_actual",
    title: "Remaining principal (actual)",
    description: "On the drawn balance",
    fullVariant: false,
  },
  {
    key: "remaining_principal_full",
    title: "Remaining principal (full)",
    description: "On the contract principal",
    fullVariant: true,
  },
  {
    key: "remaining_to_pay_actual",
    title: "Remaining to pay (actual)",
    description: "Future payments on drawn schedule",
    fullVariant: false,
  },
  {
    key: "remaining_to_pay_full",
    title: "Remaining to pay (full)",
    description:
      "Principal plus interest if the whole contract were drawn today. Approximate until annuity payments have started.",
    fullVariant: true,
  },
];

function SummaryGroup({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{intro}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

export function MortgageSummaryCards({ summary }: MortgageSummaryCardsProps) {
  const fullyDrawn = compareAmounts(summary.undrawn_amount, "0") === 0;
  const paidSoFar = addAmounts(summary.interest_paid, summary.principal_paid);
  const remainingItems = fullyDrawn
    ? REMAINING_ITEMS.filter((item) => !item.fullVariant)
    : REMAINING_ITEMS;

  return (
    <div className="flex flex-col gap-8">
      <SummaryGroup
        title="Paid"
        intro="These totals count months you marked paid."
      >
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Paid so far</CardTitle>
            <CardDescription>
              Interest and principal on marked months
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <p className="text-2xl font-semibold tabular-nums">
              {formatCzk(paidSoFar)}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {formatCzk(summary.interest_paid)} interest ·{" "}
              {formatCzk(summary.principal_paid)} principal
            </p>
          </CardContent>
        </Card>
      </SummaryGroup>
      <SummaryGroup
        title="Remaining"
        intro="These figures follow the schedule as of today, whether or not a month is marked paid."
      >
        {remainingItems.map((item) => (
          <Card key={item.key}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                {item.title}
              </CardTitle>
              <CardDescription>{item.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">
                {formatCzk(summary[item.key])}
              </p>
            </CardContent>
          </Card>
        ))}
      </SummaryGroup>
    </div>
  );
}
