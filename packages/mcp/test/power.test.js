import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const power = path.join(root, 'power/hexorcist');
const files = {
  plugin: path.join(power, 'plugin.json'),
  skill: path.join(power, 'skills/judge-accessibility-fix/SKILL.md'),
  mcp: path.join(power, 'mcp.json'),
};

describe('power/hexorcist', () => {
  it('has the three files, outside .kiro/, and the JSON parses', () => {
    for (const f of Object.values(files)) expect(existsSync(f), f).toBe(true);
    expect(path.relative(root, power).startsWith('.kiro')).toBe(false);
    expect(() => JSON.parse(readFileSync(files.plugin, 'utf8'))).not.toThrow();
    expect(() => JSON.parse(readFileSync(files.mcp, 'utf8'))).not.toThrow();
  });

  it('plugin.json has a name, a one-line description and non-empty activation keywords', () => {
    const plugin = JSON.parse(readFileSync(files.plugin, 'utf8'));
    expect(plugin.name).toBe('hexorcist');
    expect(typeof plugin.description).toBe('string');
    expect(plugin.description.length).toBeGreaterThan(10);
    expect(plugin.description).not.toMatch(/\n/);
    expect(Array.isArray(plugin.keywords)).toBe(true);
    expect(plugin.keywords.length).toBeGreaterThan(0);
    for (const k of plugin.keywords) {
      expect(typeof k).toBe('string');
      expect(k.trim()).not.toBe('');
    }
    const lower = plugin.keywords.map((/** @type {string} */ k) => k.toLowerCase());
    for (const k of ['accessibility', 'a11y', 'aria', 'aria-label', 'screen reader', 'wcag', 'alt text']) expect(lower).toContain(k);
  });

  it('mcp.json registers hexorcist-judge with node, a relative path of an existing file, no env and no secret', () => {
    const text = readFileSync(files.mcp, 'utf8');
    const mcp = JSON.parse(text);
    expect(Object.keys(mcp.mcpServers)).toEqual(['hexorcist-judge']);
    const server = mcp.mcpServers['hexorcist-judge'];
    expect(server.command).toBe('node');
    expect(server.args).toEqual(['packages/mcp/bin/judge.js']);
    expect(path.isAbsolute(server.args[0])).toBe(false);
    expect(existsSync(path.join(root, server.args[0]))).toBe(true);
    expect(server.env).toBeUndefined();
    expect(text).not.toMatch(/token|secret|password|api[_-]?key|authorization/i);
  });

  it('the skill has front matter that names it, and tells the agent what to do', () => {
    const text = readFileSync(files.skill, 'utf8');
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
    expect(front).not.toBeNull();
    expect(front?.[1]).toMatch(/^name: judge-accessibility-fix$/m);
    expect(front?.[1]).toMatch(/^description: .{20,}$/m);
    expect(text).toMatch(/check_html/);
    expect(text).toMatch(/`check`/);
    expect(text).toMatch(/Never say a fix is done while a possessed finding remains/);
    expect(text).toMatch(/approximate/i);
    expect(text).toMatch(/not a recording of NVDA/);
  });
});
