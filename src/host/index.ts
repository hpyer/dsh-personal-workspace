import { registerWorkspaceRoutes, type WebServerService } from './http.js';
import type {
  AgentDefaultModelService,
  AiRuntimeHolder,
  LlmRuntimeService,
} from './reportOptimize.js';
import { JsonWorkspaceStore } from './store.js';
import { createWorkspaceTools, type DshToolDefinition } from './tools.js';
import type { PluginConfig } from './types.js';

interface DshContext {
  tools: {
    register(tool: DshToolDefinition): (() => void) | void;
  };
  effect(fn: () => (() => void) | void): void;
  inject(
    deps: readonly string[],
    callback: (ctx: {
      webServer?: WebServerService;
      llm?: LlmRuntimeService;
      agentDefaultModel?: AgentDefaultModelService;
    }) => void,
  ): void;
}

export const inject = ['tools'] as const;

export function apply(ctx: DshContext, config: PluginConfig = {}): void {
  const store = new JsonWorkspaceStore(config?.dataFile);
  const tools = createWorkspaceTools(store);
  const aiRuntime: AiRuntimeHolder = {};

  ctx.effect(() => {
    const cleanups: Array<() => void> = [];
    for (const tool of tools) {
      const dispose = ctx.tools.register(tool);
      if (typeof dispose === 'function') {
        cleanups.push(dispose);
      }
    }
    return () => {
      for (const dispose of cleanups) {
        dispose();
      }
    };
  });

  ctx.inject(['llm'], (innerCtx) => {
    if (!innerCtx.llm) return;
    ctx.effect(() => {
      aiRuntime.llm = innerCtx.llm;
      return () => {
        aiRuntime.llm = undefined;
      };
    });
  });

  ctx.inject(['agentDefaultModel'], (innerCtx) => {
    if (!innerCtx.agentDefaultModel) return;
    ctx.effect(() => {
      aiRuntime.agentDefaultModel = innerCtx.agentDefaultModel;
      return () => {
        aiRuntime.agentDefaultModel = undefined;
      };
    });
  });

  ctx.inject(['webServer'], (innerCtx) => {
    if (!innerCtx.webServer) return;
    ctx.effect(() => registerWorkspaceRoutes(innerCtx.webServer!, store, aiRuntime));
  });
}
