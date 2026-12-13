import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { MortgageSummary } from "@/lib/mortgages";
import { formatCzk } from "@/lib/money";

type MortgageSummaryCardsProps = {
  summary: MortgageSummary;
};

const PAID_ITEMS: {
  key: keyof Pick<
    MortgageSummary,
    "interest_paid" | "principal_paid" | "annuity_paid"
  >;
  title: string;
  description: string;
}[] = [
  {
    key: "interest_paid",
    title: "Interest paid",
    description: "Interest-only and annuity months",
  },
  {
    key: "principal_paid",
    title: "Principal paid",
    description: "Principal on marked months",
  },
  {
    key: "annuity_paid",
    title: "Annuity paid",
    description: "Full payment on annuity months only",
  },
];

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
}[] = [
  {
    key: "remaining_principal_actual",
    title: "Remaining principal (actual)",
    description: "On the drawn balance",
  },
  {
    key: "remaining_principal_full",
    title: "Remaining principal (full)",
    description: "On the contract principal",
  },
  {
    key: "remaining_to_pay_actual",
    title: "Remaining to pay (actual)",
    description: "Future payments on drawn schedule",
  },
  {
    key: "remaining_to_pay_full",
    title: "Remaining to pay (full)",
    description:
      "Principal plus interest if the whole contract were drawn today. Approximate until annuity payments have started.",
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
  return (
    <div className="flex flex-col gap-8">
      <SummaryGroup
        title="Paid"
        intro="These totals count months you marked paid."
      >
        {PAID_ITEMS.map((item) => (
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
      <SummaryGroup
        title="Remaining"
        intro="These figures follow the schedule as of today, whether or not a month is marked paid."
      >
        {REMAINING_ITEMS.map((item) => (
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
