/**
 * `scripts/check-escompat.mjs` 게이트 자신의 계약을 진다(G-WKS-004,
 * cp949/geul#122 리뷰 발견 1).
 *
 * 게이트의 PIT-0027 축(검사 대상 0건 실패)과 목록 import 축
 * (`tests/workspace-roots.test.ts`)은 이미 지는 주체가 있다. 여기서 지는
 * 것은 남은 두 축이다.
 *
 * 1. **대상 파생이 조용히 좁아지지 않는가** — `escompatDistDirectories()`가
 *    `packages/*`의 패키지 전량을 내는지, 테스트 쪽 독립 열거와 대조한다.
 *    독립 열거는 의도된 이중화다(`scripts/workspace-roots.mjs`의 "리터럴
 *    목록과 테스트 쪽 독립 파서는 의도된 이중화다"와 같은 패턴) — 구현을
 *    다시 호출해 대조하면 동어반복이라 filter가 좁아져도 지지 않는다.
 * 2. **검출력이 죽지 않는가** — 게이트와 같은 oxlint 구성으로 위반 seed를
 *    lint해 변수 receiver의 Chrome 75 미지원 API 호출이 실제로 검출되는지
 *    고정한다. es-x의 prototype 규칙은 aggressive 설정이 없으면 변수
 *    receiver를 통과시키므로(실측), 이 단언이 aggressive 제거·규칙 해제
 *    변이를 RED로 만든다.
 *    oxlint에는 인라인 설정을 끄는 옵션이 없다. dist의 disable 주석이 위반을
 *    숨기지 못하는지도 여기서 고정한다.
 */

import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  escompatDistDirectories,
  lintEscompatFiles,
} from "../scripts/check-escompat.mjs";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

describe("check:escompat 게이트의 검사 범위", () => {
  it("packages/* 패키지 전량의 dist를 대상으로 파생한다", () => {
    // 독립 열거 — 구현(workspacePackageDirectories 경유)을 되뇌지 않는다.
    const packagesRoot = join(repositoryRoot, "packages");
    const expected = readdirSync(packagesRoot)
      .filter((name) => existsSync(join(packagesRoot, name, "package.json")))
      .map((name) => join("packages", name, "dist"))
      .sort();

    // 열거가 통째로 죽으면 빈 목록 대조가 공허하게 통과한다.
    expect(expected.length).toBeGreaterThan(0);

    const derived = escompatDistDirectories(repositoryRoot).map((directory) =>
      relative(repositoryRoot, directory),
    );

    expect(derived).toEqual(expected);
  });
});

/**
 * seed 소스 하나를 임시 디렉터리에 쓰고 게이트와 같은 구성으로 lint한다.
 */
const lintSeed = async (source: string) => {
  const directory = await mkdtemp(join(tmpdir(), "geul-escompat-seed-"));
  try {
    const filePath = join(directory, "seed.js");
    await writeFile(filePath, source);
    return lintEscompatFiles(directory, [filePath]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

describe("check:escompat 게이트의 검출력", () => {
  it("변수 receiver의 Chrome 75 미지원 API 호출을 검출한다", async () => {
    // 원래 버그 패턴(@tiptap/core dispatchTransaction의
    // transactions.findLast)과 같은 변수 receiver 형태의 seed다.
    const diagnostics = await lintSeed(
      "export function probe(a) { return a.findLast((x) => x) ?? a.at(0); }\n",
    );

    const ruleIds = diagnostics.map((diagnostic) => diagnostic.ruleId);
    expect(ruleIds).toContain("es-x/no-array-prototype-findlast-findlastindex");
    expect(ruleIds).toContain("es-x/no-array-prototype-at");
  });

  it("Chrome 75가 지원하는 코드는 통과시킨다", async () => {
    // ES2019 이하 + 해제 목록의 대표(globalThis, Chrome 71)만 쓴 seed다.
    const diagnostics = await lintSeed(
      "export const ok = [[1], [2]].flat().includes(1) && globalThis;\n",
    );

    expect(diagnostics).toEqual([]);
  });

  it.each([
    "/* eslint-disable */",
    "/* oxlint-disable */",
    "// eslint-disable-next-line",
    "// oxlint-disable-next-line",
  ])("`%s` 주석으로 위반을 숨기지 못한다", async (comment) => {
    const diagnostics = await lintSeed(
      `${comment}\nexport const probe = (a) => a.findLast(Boolean);\n`,
    );

    expect(
      diagnostics.map(({ ruleId, line }) => ({ ruleId, line })),
    ).toContainEqual({
      ruleId: "es-x/no-array-prototype-findlast-findlastindex",
      line: 2,
    });
  });

  it("파싱할 수 없는 파일은 통과시키지 않는다", async () => {
    const diagnostics = await lintSeed("export const = ;\n");

    expect(diagnostics.length).toBeGreaterThan(0);
  });
});
