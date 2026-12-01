"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { type TaskListQuery, tasksApi } from "../api/tasks-api";
import type { TaskInput, TaskStatus } from "../types";

const KEY = "tasks";
const PAGE_SIZE = 20;

/** A group of /tasks or one record's tasks, 20 at a time ("Show more"). */
export function useTaskList(query: Omit<TaskListQuery, "page" | "pageSize">) {
  return useInfiniteQuery({
    queryKey: [KEY, "list", query],
    queryFn: ({ pageParam }) =>
      tasksApi.list({ ...query, page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
}

/**
 * Every write refreshes every task list, the dashboard's "due today" and
 * its pipeline (a deal's next step is its earliest open task).
 */
function useTaskWrite<Input, Output>(write: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [KEY] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
}

export const useCreateTask = () => useTaskWrite(tasksApi.create);

export const useUpdateTask = () =>
  useTaskWrite((input: { id: string; changes: Partial<TaskInput> }) =>
    tasksApi.update(input.id, input.changes),
  );

export const useChangeTaskStatus = () =>
  useTaskWrite((input: { id: string; status: TaskStatus }) =>
    tasksApi.changeStatus(input.id, input.status),
  );

export const useDeleteTask = () => useTaskWrite(tasksApi.remove);
