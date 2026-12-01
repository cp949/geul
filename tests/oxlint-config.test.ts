/**
 * 루트 `.oxlintrc.json`의 파일 범위 계약을 고정한다.
 *
 * - 전역 DOM 생성자 `instanceof` 금지(Issue #271·#272)는 자체 JS 플러그인이다.
 *   oxlint에는 `no-restricted-syntax`가 없다. JS 플러그인은 alpha라 검출이
 *   조용히 죽을 수 있다.
 * - hooks 규칙, `no-undef`처럼 파일 종류에 따라 켜지는 규칙이 있다.
 *
 * 저장소 설정과 플러그인을 임시 디렉터리에 복사하고 seed를 lint한다.
 */
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));
const oxlintBin = join(repositoryRoot, "node_modules/oxlint/bin/oxlint");

const domInstanceof =
  "export const probe = (x: unknown) => x instanceof HTMLElement;\n";
const conditionalHook = [
  "declare const useThing: () => void;",
  "export const useProbe = (on: boolean) => {",
  "  if (on) useThing();",
  "};",
  "",
].join("\n");

/** seed 경로와 내용. 경로가 설정의 `overrides` 범위를 결정한다. */
const seeds: Record<string, string> = {
  "packages/core/src/dom.ts": domInstanceof,
  "packages/react/src/dom.tsx": domInstanceof,
  "packages/core/test/dom.ts": domInstanceof,
  "packages/core/src/event.ts":
    "export const probe = (x: unknown) => x instanceof KeyboardEvent;\n",
  "packages/core/src/own-class.ts":
    "class Foo {}\nexport const probe = (x: unknown) => x instanceof Foo;\n",
  "packages/react/src/hook.ts": conditionalHook,
  "packages/core/src/hook.ts": conditionalHook,
  "scripts/undef.mjs": "export const probe = () => missingName;\n",
  "scripts/node-global.mjs": "export const probe = () => process.cwd();\n",
  "packages/core/src/undef.ts": "export const probe = () => missingName;\n",
  "packages/core/src/unused.ts": "const _unused = 1;\nexport {};\n",
  "packages/core/src/any.ts": "export const probe = (x: any) => x;\n",
  "packages/core/src/let.ts":
    "export const probe = () => { let a = 1; return a; };\n",
};

let directory: string;
let reported: Map<string, string[]>;

describe("루트 oxlint 설정", () => {
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "geul-oxlint-config-"));
    await cp(
      join(repositoryRoot, ".oxlintrc.json"),
      join(directory, ".oxlintrc.json"),
    );
    await cp(
      join(repositoryRoot, "scripts/oxlint"),
      join(directory, "scripts/oxlint"),
      { recursive: true },
    );
    for (const [path, source] of Object.entries(seeds)) {
      await mkdir(dirname(join(directory, path)), { recursive: true });
      await writeFile(join(directory, path), source);
    }
    const result = spawnSync(
      process.execPath,
      [oxlintBin, "--format=json", ...Object.keys(seeds)],
      { cwd: directory, encoding: "utf8" },
    );
    const report = JSON.parse(result.stdout) as {
      diagnostics: { filename: string; code: string }[];
    };
    reported = new Map(Object.keys(seeds).map((path) => [path, []]));
    for (const { filename, code } of report.diagnostics) {
      reported.get(filename)?.push(code);
    }
  }, 60_000);

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it.each([
    ["packages/core/src/dom.ts", "geul(no-dom-instanceof)"],
    ["packages/react/src/dom.tsx", "geul(no-dom-instanceof)"],
    ["packages/core/src/event.ts", "geul(no-dom-instanceof)"],
    ["packages/react/src/hook.ts", "react-hooks(rules-of-hooks)"],
    ["scripts/undef.mjs", "eslint(no-undef)"],
    ["packages/core/src/unused.ts", "eslint(no-unused-vars)"],
    ["packages/core/src/any.ts", "typescript(no-explicit-any)"],
    ["packages/core/src/let.ts", "eslint(prefer-const)"],
  ])("%s에서 %s를 보고한다", (path, code) => {
    expect(reported.get(path)).toEqual([code]);
  });

  it.each([
    "packages/core/test/dom.ts",
    "packages/core/src/own-class.ts",
    "packages/core/src/hook.ts",
    "scripts/node-global.mjs",
    "packages/core/src/undef.ts",
  ])("%s는 아무것도 보고하지 않는다", (path) => {
    expect(reported.get(path)).toEqual([]);
  });
});
