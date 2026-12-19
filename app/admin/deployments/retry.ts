// Only retry short-lived storage contention. Never replay an ambiguous HTTP request.
const transient = new Set(["EAGAIN", "EBUSY", "EINTR", "EMFILE", "ENFILE", "ETIMEDOUT"]);

export async function retryWrite<T>(write: (attempt: number) => T | Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return { value: await write(attempt), retries: attempt };
    } catch (error) {
      const issue = error as { code?: string; errcode?: number } | null;
      const sqlite = issue?.code === "ERR_SQLITE_ERROR" && [5, 6].includes((issue.errcode ?? 0) & 255);
      if (attempt >= 2 || (!sqlite && !transient.has(issue?.code ?? ""))) throw error;
      await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
}
