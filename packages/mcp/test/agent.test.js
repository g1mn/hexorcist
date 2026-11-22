import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const agentFile = path.join(root, '.kiro/agents/exorcist.json');

describe('workspace agent exorcist', () => {
  const agent = JSON.parse(readFileSync(agentFile, 'utf8'));

  it('is the only agent file and parses with the expected fields', () => {
    // kiro-cli leaves `*.bak` copies when it upgrades an agent; they are ignored by git.
    expect(readdirSync(path.join(root, '.kiro/agents')).filter((f) => !f.endsWith('.bak'))).toEqual(['exorcist.json']);
    expect(agent.name).toBe('exorcist');
    expect(typeof agent.description).toBe('string');
    expect(agent.prompt).toMatch(/hexorcist-judge/);
    expect(agent.prompt).toMatch(/possessed/);
    expect(agent.prompt).toMatch(/approximate/);
    expect(agent.prompt).toMatch(/\bcheck_html\b|\bcheck\b/);
    expect(agent.prompt).toMatch(/receipt/);
    expect(agent.prompt).toMatch(/Never call an accessibility fix done while a possessed finding remains/);
    expect([...agent.tools].sort()).toEqual(['@hexorcist-judge', '@hexorcist-records', 'read']);
    expect([...agent.allowedTools].sort()).toEqual(['@hexorcist-judge', '@hexorcist-records', 'read']);
  });

  it('keeps permissions minimal: file reads and the two servers, no skill rule', () => {
    const caps = agent.permissions.rules.map((/** @type {{ capability: string }} */ r) => r.capability).sort();
    expect(caps).toEqual(['fs_read', 'mcp']);
    const mcp = agent.permissions.rules.find((/** @type {{ capability: string }} */ r) => r.capability === 'mcp');
    expect(mcp.match).toEqual(['hexorcist-judge/*', 'hexorcist-records/*']);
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
