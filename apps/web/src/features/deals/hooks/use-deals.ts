"use client";

import {
  keepPreviousData,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError } from "@/lib/api-error";
import type { DealStage } from "@/lib/status-colors";
import { dealsApi } from "../api/deals-api";
import type {
  DealBoard,
  DealCard,
  DealDetail,
  DealFilters,
  DealInput,
  DealListQuery,
  LostReason,
  MoveRequest,
} from "../types";

export const DEALS_KEY = "deals";
const BOARD_KEY = [DEALS_KEY, "board"] as const;

export function useDealBoard(filters: DealFilters) {
  return useQuery({
    queryKey: [...BOARD_KEY, filters],
    queryFn: () => dealsApi.board(filters),
    placeholderData: keepPreviousData,
  });
}

export function useDealList(query: DealListQuery, enabled = true) {
  return useQuery({
    queryKey: [DEALS_KEY, "list", query],
    queryFn: () => dealsApi.list(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useDeal(id: string) {
  return useQuery({
    queryKey: [DEALS_KEY, "detail", id],
    queryFn: () => dealsApi.get(id),
  });
}

/** Lists, the board and the dashboard pipeline all change with a deal. */
async function refreshAfter(queryClient: QueryClient, result?: DealDetail) {
  if (result) {
    queryClient.setQueryData([DEALS_KEY, "detail", result.id], result);
  }
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: [DEALS_KEY, "list"] }),
    queryClient.invalidateQueries({ queryKey: BOARD_KEY }),
    queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    // Stage moves change listings (under offer, available again).
    queryClient.invalidateQueries({ queryKey: ["properties"] }),
  ]);
}

/** On DEAL_CONFLICT the deal is reloaded, so the next try uses its version. */
async function reloadOnConflict(
  queryClient: QueryClient,
  error: unknown,
  id: string,
) {
  if (error instanceof ApiError && error.code === "DEAL_CONFLICT") {
    await queryClient.invalidateQueries({
      queryKey: [DEALS_KEY, "detail", id],
    });
  }
}

/**
 * Moves a card to another column in every cached board, for the optimistic
 * update of a drag; the column counts and totals follow.
 */
function moveCard(board: DealBoard, deal: DealCard, to: DealStage): DealBoard {
  const amount = deal.value ? Number(deal.value.amount) : 0;
  const counts = (currency: string) =>
    deal.value?.currency === currency ? amount : 0;
  return {
    columns: board.columns.map((column) => {
      if (column.stage === deal.stage) {
        return {
          ...column,
          count: column.count - 1,
          total: {
            ...column.total,
            amount: String(
              Number(column.total.amount) - counts(column.total.currency),
            ),
          },
          deals: column.deals.filter((card) => card.id !== deal.id),
        };
      }
      if (column.stage === to) {
        return {
          ...column,
          count: column.count + 1,
          total: {
            ...column.total,
            amount: String(
              Number(column.total.amount) + counts(column.total.currency),
            ),
          },
          // No moves while the server confirms; it sends the real ones.
          deals: [
            {
              ...deal,
              stage: to,
              moves: { ...deal.moves, forward: null, back: null },
            },
            ...column.deals,
          ],
        };
      }
      return column;
    }),
  };
}

/**
 * A stage change from the board or the deal page. The board moves the card
 * at once and rolls back if the API refuses (e.g. 409 on a stale version).
 */
function useStageMutation<TInput extends { deal: DealCard }>(
  target: (input: TInput) => DealStage | null,
  request: (input: TInput) => Promise<DealDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onMutate: async (input) => {
      const to = target(input);
      if (!to) return { snapshot: [] };
      await queryClient.cancelQueries({ queryKey: BOARD_KEY });
      const snapshot = queryClient.getQueriesData<DealBoard>({
        queryKey: BOARD_KEY,
      });
      queryClient.setQueriesData<DealBoard>({ queryKey: BOARD_KEY }, (board) =>
        board ? moveCard(board, input.deal, to) : board,
      );
      return { snapshot };
    },
    onError: async (error, input, context) => {
      for (const [key, data] of context?.snapshot ?? []) {
        queryClient.setQueryData(key, data);
      }
      await reloadOnConflict(queryClient, error, input.deal.id);
      await queryClient.invalidateQueries({ queryKey: BOARD_KEY });
    },
    onSuccess: (result) => refreshAfter(queryClient, result),
  });
}

export const useMoveDeal = () =>
  useStageMutation(
    ({ request }: { deal: DealCard; request: MoveRequest }) => request.to,
    ({ deal, request }) =>
      dealsApi.move(deal.id, {
        stage: request.to,
        ...(request.kind === "back" ? { note: request.note } : {}),
        version: deal.version,
      }),
  );

export const useLoseDeal = () =>
  useStageMutation(
    () => "LOST",
    ({
      deal,
      reason,
      note,
    }: {
      deal: DealCard;
      reason: LostReason;
      note: string;
    }) =>
      dealsApi.lose(deal.id, {
        reason,
        ...(note.trim() ? { note: note.trim() } : {}),
        version: deal.version,
      }),
  );

export const useReopenDeal = () =>
  useStageMutation(
    () => null,
    ({ deal }: { deal: DealCard }) =>
      dealsApi.reopen(deal.id, { version: deal.version }),
  );

/** Any write that answers with the deal (offers, contracts). */
export function useDealWrite<TInput>(
  mutationFn: (input: TInput) => Promise<DealDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result) => refreshAfter(queryClient, result),
  });
}

export function useCreateDeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DealInput) => dealsApi.create(input),
    onSuccess: (result) => refreshAfter(queryClient, result),
  });
}

export function useUpdateDeal(deal: DealDetail) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (expectedValue: string) =>
      dealsApi.update(deal.id, { expectedValue, version: deal.version }),
    onSuccess: (result) => refreshAfter(queryClient, result),
    onError: (error) => reloadOnConflict(queryClient, error, deal.id),
  });
}
