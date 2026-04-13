import ChatWorkbench from "@/components/ChatWorkbench";
import { fetchModels, fetchThreadMessages, fetchThreads } from "@/lib/api";

export default async function Page() {
  const modelsPromise = fetchModels().catch(() => []);
  const threadsPromise = fetchThreads().catch(() => []);
  const initialMessagesPromise = threadsPromise.then((threads) => (
    threads[0]?.id ? fetchThreadMessages(threads[0].id).catch(() => []) : []
  ));
  const [models, threads, initialMessages] = await Promise.all([modelsPromise, threadsPromise, initialMessagesPromise]);
  const initialThreadId = threads[0]?.id || "";

  return (
    <ChatWorkbench
      initialModels={models}
      initialThreads={threads}
      initialThreadId={initialThreadId}
      initialMessages={initialMessages}
    />
  );
}
