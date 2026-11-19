import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const agentFile = path.join(root, '.kiro/agents/exorcist.json');

describe('workspace agent exorcist', () => {
  const agent = JSON.parse(readFileSync(agentFile, 'utf8'));

  it('is the only agent file and parses with the expected fields', () => {
    expect(readdirSync(path.join(root, '.kiro/agents'))).toEqual(['exorcist.json']);
    expect(agent.name).toBe('exorcist');
    expect(typeof agent.description).toBe('string');
    expect(agent.prompt).toMatch(/hexorcist-judge/);
    expect(agent.prompt).toMatch(/possessed/);
    expect(agent.prompt).toMatch(/approximate/);
    expect(agent.tools).toEqual(['read', '@hexorcist-judge', '@hexorcist-records']);
    expect(agent.allowedTools).toEqual(['read', '@hexorcist-judge', '@hexorcist-records']);
  });

  it('registers both servers with node, an existing relative script and no env', () => {
    expect(Object.keys(agent.mcpServers).sort()).toEqual(['hexorcist-judge', 'hexorcist-records']);
    expect(agent.mcpServers['hexorcist-judge'].args).toEqual(['packages/mcp/bin/judge.js']);
    expect(agent.mcpServers['hexorcist-records'].args).toEqual(['packages/mcp/bin/records.js']);
    for (const [name, server] of Object.entries(agent.mcpServers)) {
      expect(server.command, name).toBe('node');
      expect(server.env, name).toBeUndefined();
      expect(server.disabled, name).toBeUndefined();
      const script = server.args[0];
      expect(path.isAbsolute(script)).toBe(false);
      expect(existsSync(path.join(root, script)), script).toBe(true);
    }
  });
});
