import { appendFile, mkdir, readFile } from "node:fs/promises";
import type { LearnerEvent, LearnerEventInput, LearnerHistoryStore } from "@growfun/domain";
import { learnerEventSchema } from "@growfun/domain";

function stamp(input: LearnerEventInput): LearnerEvent {
  return learnerEventSchema.parse({ ...input, id: `event-${crypto.randomUUID()}`, at: new Date().toISOString() });
}

export class InMemoryLearnerHistoryStore implements LearnerHistoryStore {
  private readonly events = new Map<string, LearnerEvent[]>();

  async append(input: LearnerEventInput) {
    const event = stamp(input);
    this.events.set(event.learnerId, [...(this.events.get(event.learnerId) ?? []), event]);
    return event;
  }

  async list(learnerId: string, limit = 50) {
    return (this.events.get(learnerId) ?? []).slice(-limit).reverse();
  }
}

/**
 * One JSON-lines file per learner. Local demo persistence only: a production
 * store needs authenticated identity, retention and deletion rules.
 */
export class FileLearnerHistoryStore implements LearnerHistoryStore {
  constructor(private readonly directory: URL) {}

  private file(learnerId: string) {
    // learnerId comes from the client today; never let it name a path.
    const safe = learnerId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
    return new URL(`${safe}.jsonl`, this.directory);
  }

  async append(input: LearnerEventInput) {
    const event = stamp(input);
    await mkdir(this.directory, { recursive: true });
    await appendFile(this.file(event.learnerId), `${JSON.stringify(event)}\n`, "utf8");
    return event;
  }

  async list(learnerId: string, limit = 50) {
    let content: string;
    try {
      content = await readFile(this.file(learnerId), "utf8");
    } catch {
      return [];
    }
    return content.split("\n").filter(Boolean).flatMap((line) => {
      const parsed = learnerEventSchema.safeParse(JSON.parse(line));
      return parsed.success && parsed.data.learnerId === learnerId ? [parsed.data] : [];
    }).slice(-limit).reverse();
  }
}
