"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { commissionsApi } from "../api/commissions-api";
import type {
  CancelReason,
  CommissionDetail,
  CommissionFilters,
  CommissionListQuery,
} from "../types";

export const COMMISSIONS_KEY = "commissions";

export function useCommissionList(query: CommissionListQuery) {
  return useQuery({
    queryKey: [COMMISSIONS_KEY, "list", query],
    queryFn: () => commissionsApi.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useCommissionTotals(filters: CommissionFilters) {
  return useQuery({
    queryKey: [COMMISSIONS_KEY, "totals", filters],
    queryFn: () => commissionsApi.totals(filters),
    placeholderData: keepPreviousData,
  });
}

export function useCommission(id: string | null) {
  return useQuery({
    queryKey: [COMMISSIONS_KEY, "detail", id],
    queryFn: () => commissionsApi.get(id ?? ""),
    enabled: id !== null,
  });
}

/** Every write refreshes the lists, totals and dashboards. */
function useCommissionWrite<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (result) => {
      const detail = result as Partial<CommissionDetail>;
      if (detail.id && detail.history) {
        queryClient.setQueryData(
          [COMMISSIONS_KEY, "detail", detail.id],
          result,
        );
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [COMMISSIONS_KEY] }),
        queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["deals"] }),
      ]);
    },
  });
}

export const useApproveCommissions = () =>
  useCommissionWrite((ids: string[]) => commissionsApi.approve(ids));

export const usePayCommissions = () =>
  useCommissionWrite(
    (input: { ids: string[]; paidAt: string; paymentReference: string }) =>
      commissionsApi.pay(input),
  );

export const useAdjustCommission = (id: string) =>
  useCommissionWrite((input: { amount: string; reason: string }) =>
    commissionsApi.adjust(id, input),
  );

export const useCancelCommission = (id: string) =>
  useCommissionWrite((input: { reason: CancelReason; note?: string }) =>
    commissionsApi.cancel(id, input),
  );
