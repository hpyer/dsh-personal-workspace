import { registerWorkspaceRoutes, type WebServerService } from './http.js';
import { JsonWorkspaceStore } from './store.js';
import { createWorkspaceTools, type DshToolDefinition } from './tools.js';
import type { PluginConfig } from './types.js';

interface DshContext {
  tools: {
    register(tool: DshToolDefinition): (() => void) | void;
  };
  effect(fn: () => (() => void) | void): void;
  inject(deps: readonly string[], callback: (ctx: { webServer?: WebServerService }) => void): void;
}

export const inject = ['tools'] as const;

export function apply(ctx: DshContext, config: PluginConfig = {}): void {
  const store = new JsonWorkspaceStore(config?.dataFile);
  const tools = createWorkspaceTools(store);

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

  ctx.inject(['webServer'], (innerCtx) => {
    if (!innerCtx.webServer) return;
    ctx.effect(() => registerWorkspaceRoutes(innerCtx.webServer!, store));
  });
}
