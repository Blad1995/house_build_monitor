"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { MortgageContractForm } from "@/components/mortgages/mortgage-contract-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import {
  buildNewMortgageBody,
  createMortgage,
  emptyMortgageDraft,
  type MortgageFormDraft,
} from "@/lib/mortgages";

export default function NewMortgagePage() {
  const router = useRouter();
  const emptyDraft = React.useMemo(() => emptyMortgageDraft(), []);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function handleSubmit(draft: MortgageFormDraft) {
    setSubmitError(null);
    setPending(true);
    try {
      const saved = await createMortgage(buildNewMortgageBody(draft));
      router.push(`/mortgages/${saved.id}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
      } else {
        setSubmitError("Request failed.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">New mortgage</h1>
        <p className="text-sm text-muted-foreground">
          Enter contract terms. Drawdowns and paid marks come next on the detail
          page.
        </p>
      </div>

      {submitError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not create mortgage</AlertTitle>
          <AlertDescription>{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Contract</CardTitle>
          <CardDescription>
            Dates are checked when you save. The payment schedule appears on the
            next screen, after you record a drawdown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MortgageContractForm
            draft={emptyDraft}
            pending={pending}
            submitLabel="Create mortgage"
            onSubmit={handleSubmit}
            onCancel={() => router.push("/mortgages")}
          />
        </CardContent>
      </Card>
    </div>
  );
}
