// dsh-todo-extract — TODO/FIXME 提取（DeepSeek Harness）。纯 Node。
import { defineTool } from "@deepseek-ai/dsh-tools";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const name = "TODO 提取";
const inject = ["tools"];

const SKIP = new Set(["node_modules", ".git", "dist", "build", "out", ".next", ".nuxt", "coverage", "__pycache__", ".venv", "venv", ".cache", ".idea", ".vscode"]);
const TODO_RE = /\b(TODO|FIXME|HACK|XXX|BUG|OPTIMIZE)\b[：:\s]*(.*)/i;

async function walk(root, out) {
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    const full = join(root, e.name);
    if (e.isDirectory()) { if (SKIP.has(e.name)) continue; await walk(full, out); }
    else if (/\.(js|ts|jsx|tsx|py|go|java|rb|rs|php|c|cpp|h|cs|swift|kt|vue|md)$/i.test(e.name)) out.push(full);
  }
}

async function apply(ctx, _config) {
  ctx.tools.register(defineTool({
    name: "extract_todos",
    description:
      "扫描项目代码中的 TODO/FIXME/HACK/XXX/BUG/OPTIMIZE 注释，返回文件、行号、类型与内容。`root` 传项目根目录，默认当前工作目录；`type` 过滤类型（如 TODO）。",
    parameters: {
      root: { type: "string", description: "项目根目录。" },
      type: { type: "string", description: "只提取指定类型（如 TODO）。" },
    },
    output: {
      schema: {
        type: "object", additionalProperties: false,
        properties: {
          count: { type: "integer", required: true },
          todos: {
            type: "array", required: true,
            items: {
              type: "object", additionalProperties: false,
              properties: { file: { type: "string", required: true }, line: { type: "integer", required: true }, type: { type: "string", required: true }, text: { type: "string", required: true } },
            },
          },
        },
      },
      render: (_a, v) => [{ type: "text", text: `共 ${v.count} 处：\n${v.todos.slice(0, 50).map((t) => `  [${t.type}] ${t.file}:${t.line} — ${t.text}`).join("\n")}` }],
    },
    execute: async (args) => {
      const files = [];
      await walk(args.root || process.cwd(), files);
      const todos = [];
      for (const file of files) {
        let text;
        try { text = await readFile(file, "utf8"); } catch { continue; }
        const ls = text.split(/\r?\n/);
        ls.forEach((l, i) => {
          const m = TODO_RE.exec(l);
          if (m) {
            if (args.type && m[1].toUpperCase() !== args.type.toUpperCase()) return;
            todos.push({ file, line: i + 1, type: m[1].toUpperCase(), text: (m[2] || "").trim().slice(0, 200) });
          }
        });
      }
      return { count: todos.length, todos: todos.slice(0, 200) };
    },
  }));
}

export { apply, inject, name };
