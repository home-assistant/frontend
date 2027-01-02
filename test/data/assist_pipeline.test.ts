import { describe, expect, it } from "vitest";
import type { PipelineRunEvent } from "../../src/data/assist_pipeline";
import {
  isAssistGreetingValid,
  toolContentFromEvents,
} from "../../src/data/assist_pipeline";

const progress = (
  chat_log_delta: Record<string, unknown>,
  timestamp = "2026-12-24T22:54:19.000Z"
): PipelineRunEvent =>
  ({
    type: "intent-progress",
    timestamp,
    data: { chat_log_delta },
  }) as PipelineRunEvent;

const toolCall = {
  id: "call_1",
  tool_name: "intent__HassTurnOn",
  tool_args: { area: "Kitchen" },
  external: false,
};

describe("toolContentFromEvents", () => {
  it("rebuilds the tool call and result, ignoring content chunks", () => {
    const events = [
      progress({ role: "assistant", content: "" }),
      progress({ content: "" }),
      progress({ content: "", tool_calls: [toolCall] }),
      progress({
        role: "tool_result",
        agent_id: "conversation.x",
        tool_call_id: "call_1",
        tool_name: "intent__HassTurnOn",
        result: { data: { response_type: "action_done" }, error: false },
        created: "2026-12-24T22:54:19.411661+00:00",
      }),
      progress({ role: "assistant", content: "Turned on" }),
      progress({ content: " the lights." }),
    ];

    const content = toolContentFromEvents(events);

    expect(content).toHaveLength(2);
    expect(content[0]).toMatchObject({
      role: "assistant",
      tool_calls: [toolCall],
    });
    expect(content[1]).toMatchObject({
      role: "tool_result",
      tool_call_id: "call_1",
      created: new Date("2026-12-24T22:54:19.411661+00:00"),
    });
  });

  it("keeps tool calls from separate assistant messages apart", () => {
    const second = { ...toolCall, id: "call_2" };
    const content = toolContentFromEvents([
      progress({ role: "assistant", tool_calls: [toolCall] }),
      progress({ role: "assistant", tool_calls: [second] }),
    ]);

    expect(
      content.map((c) => (c.role === "assistant" ? c.tool_calls?.[0].id : null))
    ).toEqual(["call_1", "call_2"]);
  });

  it("returns nothing for runs without tool events", () => {
    expect(
      toolContentFromEvents([
        progress({ role: "assistant", content: "hi" }),
        { type: "run-end", timestamp: "2026-12-24T22:54:20.000Z", data: null },
      ])
    ).toEqual([]);
  });
});

describe("isAssistGreetingValid", () => {
  it.each([undefined, null, "", "   "])(
    "allows an optional greeting (%s)",
    (value) => {
      expect(isAssistGreetingValid(value)).toBe(true);
    }
  );

  it.each([
    ["a".repeat(255), true],
    ["a".repeat(256), false],
    ["  " + "a".repeat(255) + "  ", true],
    ["  " + "a".repeat(256) + "  ", false],
    ["😀".repeat(255), true],
    ["😀".repeat(256), false],
  ])("counts Unicode code points after trimming", (value, valid) => {
    expect(isAssistGreetingValid(value)).toBe(valid);
  });
});
