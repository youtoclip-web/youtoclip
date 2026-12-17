import { serverEnv } from "@/lib/env";
import { workerCycle } from "@/lib/worker/pipeline";

let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

async function main() {
  console.log(JSON.stringify({ event: "worker_started", pollIntervalMs: serverEnv.workerPollIntervalMs }));
  while (!stopping) {
    try {
      const didWork = await workerCycle();
      if (!didWork) await new Promise((resolve) => setTimeout(resolve, serverEnv.workerPollIntervalMs));
    } catch {
      console.error(JSON.stringify({ event: "worker_cycle_error", code: "WORKER_CYCLE_FAILED" }));
      await new Promise((resolve) => setTimeout(resolve, serverEnv.workerPollIntervalMs));
    }
  }
  console.log(JSON.stringify({ event: "worker_stopped" }));
}

main().catch(() => {
  console.error(JSON.stringify({ event: "worker_fatal", code: "WORKER_FATAL" }));
  process.exitCode = 1;
});
