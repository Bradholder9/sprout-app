import { QueryClient } from '@tanstack/react-query';

type OnUnauthorized = () => void;
let _onUnauthorized: OnUnauthorized | null = null;

export function setUnauthorizedHandler(fn: OnUnauthorized) {
  _onUnauthorized = fn;
}

function is401(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status: number }).status === 401
  );
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (is401(error)) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
    },
    mutations: {
      onError: (error) => {
        if (is401(error) && _onUnauthorized) {
          _onUnauthorized();
        }
      },
    },
  },
});

queryClient.getQueryCache().subscribe((event) => {
  if (
    event.type === "updated" &&
    event.action.type === "error" &&
    is401(event.action.error) &&
    _onUnauthorized
  ) {
    _onUnauthorized();
  }
});
