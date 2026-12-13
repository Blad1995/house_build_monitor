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
}[] = [
  { key: "interest_paid", title: "Interest paid" },
  { key: "principal_paid", title: "Principal paid" },
  { key: "annuity_paid", title: "Annuity paid" },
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
    description: "Projected on full contract",
  },
];

export function MortgageSummaryCards({ summary }: MortgageSummaryCardsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {PAID_ITEMS.map((item) => (
        <Card key={item.key}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{item.title}</CardTitle>
            <CardDescription>Marked schedule months</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {formatCzk(summary[item.key])}
            </p>
          </CardContent>
        </Card>
      ))}
      {REMAINING_ITEMS.map((item) => (
        <Card key={item.key}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{item.title}</CardTitle>
            <CardDescription>{item.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {formatCzk(summary[item.key])}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
