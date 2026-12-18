import { Context } from "@deepseek-ai/cordis";
import {
  SessionDataService,
  ArraySessionData,
} from "@deepseek-ai/dsh-session-data";
import { LlmAdapter } from "@deepseek-ai/dsh-llm";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { readFileSync } from "node:fs";
const skills = JSON.parse(
  readFileSync(new URL("./teaching.json", import.meta.url)),
);
class Memory extends SessionDataService {
  async createData(header) {
    return new ArraySessionData(
      { header, inheritedEventCount: 0, events: [] },
      this,
    );
  }
}
const plugins = await Promise.all(
  [
    "session-projection",
    "session-store",
    "llm",
    "agent",
    "system-prompt",
    "tools",
    "skill",
    "tool-registry-native",
    "agent-loop",
  ].map(async (name) => [name, await import("@deepseek-ai/dsh-" + name)]),
);
function project(m) {
  const out = {
    role: m.role,
    content: m.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n"),
  };
  if (m.role === "tool") out.tool_call_id = m.toolCallId;
  const calls = m.content.filter((b) => b.type === "tool-call");
  if (calls.length)
    out.tool_calls = calls.map(({ name, id, arguments: args }) => ({
      type: "function",
      id,
      function: { name, arguments: args },
    }));
  return out;
}
// One isolated DSH runtime per active turn. The application replays this attempt's transcript only.
export async function run({
  system,
  input,
  names,
  sessionId,
  transport,
  json = false,
  progress,
}) {
  const ctx = new Context();
  let answer = "",
    failure,
    step = 0;
  const used = [];
  try {
    await ctx.plugin(Memory);
    for (const [name, m] of plugins)
      await ctx.plugin(
        m.default || m,
        name === "system-prompt"
          ? {
              includeHarnessIdentity: false,
              includeRuntimeContext: false,
              personaPrefix: skills.principles + "\n" + system,
            }
          : {},
      );
    for (const [name, content] of Object.entries(skills))
      ctx.skills.register({
        name,
        description: name,
        content,
        source: "physics",
      });
    const read = async (name) => {
      const skill = await ctx.skills.get(name);
      if (!skill) return "无此教学方法";
      used.push(name);
      return skill.content;
    };
    ctx.tools.register(
      defineTool({
        name: "consult",
        host: "independent",
        description:
          "按需查阅教学法。energy 能量，inertia 惯性，model 建模，guide 引导",
        parameters: {
          name: {
            type: "string",
            required: true,
            description: "energy, inertia, model 或 guide",
          },
        },
        output: {
          schema: { type: "string" },
          render: (_, v) => [{ type: "text", text: v }],
        },
        async execute({ name }) {
          return read(name);
        },
      }),
    );
    const rules = (await Promise.all(names.map(read))).join("\n");
    class Model extends LlmAdapter {
      async *stream(o) {
        if (++step > 2) throw Error("turn budget");
        const messages = o.messages.map(project);
        messages[0].content += "\n" + rules;
        const tools =
          step === 1 && !json
            ? o.tools.map((t) => ({ type: "function", function: t }))
            : undefined;
        const res = await transport({ messages, tools, json, progress });
        if (res.call && tools) {
          const { id, function: fn } = res.call;
          if (fn.name !== "consult" || fn.arguments.length > 128)
            throw Error("invalid skill");
          const block = {
            type: "tool-call",
            name: "consult",
            id,
            arguments: fn.arguments,
          };
          yield { type: "block-start", index: 0, blockType: block.type };
          yield {
            type: "tool-call-delta",
            index: 0,
            id,
            name: block.name,
            argumentsDelta: block.arguments,
          };
          yield { type: "block-end", index: 0, block };
          yield { type: "finish", reason: { kind: "tool-calls" } };
          return;
        }
        answer = res.text?.trim();
        if (!answer) throw Error("no content");
        yield { type: "block-start", index: 0, blockType: "text" };
        yield { type: "text-delta", index: 0, text: answer };
        yield {
          type: "block-end",
          index: 0,
          block: { type: "text", text: answer },
        };
        yield { type: "finish", reason: { kind: "stop" } };
      }
    }
    ctx.llm.registerAdapter(["physics"], new Model());
    ctx.on("agent/error", (e) => {
      failure = e.error || Error("runtime");
    });
    const h = await ctx.agents.create({
      sessionId,
      agentOptions: { provider: "physics", model: "tutor" },
    });
    try {
      h.agent.followup({
        id: crypto.randomUUID(),
        source: { kind: "user" },
        role: "user",
        content: [{ type: "text", text: JSON.stringify(input) }],
      });
      await h.agent.whenIdle();
      if (!answer || failure) throw Error("teaching turn failed");
      return { answer, used };
    } finally {
      await h.dispose();
    }
  } finally {
    await ctx.fiber.dispose();
  }
}
