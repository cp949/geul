/**
 * `scripts/publish-release.mjs`의 배포 전 판정 계약을 고정한다.
 *
 * 태그와 버전이 어긋난 채 배포되면 npm에서 되돌릴 수 없다. 판정이 어긋남을 놓치면
 * 잘못된 버전이 공개되고, 반대로 이미 배포된 버전을 놓치면 재실행이 npm 오류로 멈춘다.
 * 네트워크와 npm 호출은 이 테스트 범위 밖이다. 순수 판정 함수만 다룬다.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RELEASE_PACKAGE_NAMES,
  findVersionMismatches,
  isVersionPublished,
  publishRelease,
} from "../scripts/publish-release.mjs";

const repositoryRoot = resolve(import.meta.dirname, "..");

const lockstep = (version: string) =>
  ["model", "io", "core", "react"].map((name) => ({
    name: `@cp949/geul-${name}`,
    version,
  }));

describe("findVersionMismatches", () => {
  it("태그와 4개 패키지 버전이 모두 같으면 빈 목록을 돌려준다", () => {
    expect(findVersionMismatches("v0.4.0", lockstep("0.4.0"))).toEqual([]);
  });

  it("태그가 패키지 버전과 다르면 패키지마다 사유를 돌려준다", () => {
    const problems = findVersionMismatches("v0.4.0", lockstep("0.3.0"));
    expect(problems).toHaveLength(4);
    expect(problems[0]).toContain("@cp949/geul-model");
  });

  it("패키지 버전이 서로 다르면 lockstep 위반으로 알린다", () => {
    const manifests = lockstep("0.4.0");
    manifests[2] = { name: "@cp949/geul-core", version: "0.3.0" };
    const problems = findVersionMismatches("v0.4.0", manifests);
    expect(problems.some((problem) => problem.includes("lockstep"))).toBe(true);
  });

  it("v로 시작하지 않거나 prerelease가 붙은 태그를 거부한다", () => {
    expect(findVersionMismatches("0.4.0", lockstep("0.4.0"))).not.toEqual([]);
    expect(
      findVersionMismatches("v0.4.0-beta.1", lockstep("0.4.0-beta.1")),
    ).not.toEqual([]);
  });
});

describe("isVersionPublished", () => {
  it("배열 응답에서 해당 버전이 있으면 true", () => {
    expect(isVersionPublished(["0.2.0", "0.3.0"], "0.3.0")).toBe(true);
  });

  it("배열 응답에 해당 버전이 없으면 false", () => {
    expect(isVersionPublished(["0.2.0", "0.3.0"], "0.4.0")).toBe(false);
  });

  it("버전이 하나뿐이면 npm이 문자열로 돌려주므로 문자열도 비교한다", () => {
    expect(isVersionPublished("0.1.0", "0.1.0")).toBe(true);
    expect(isVersionPublished("0.1.0", "0.2.0")).toBe(false);
  });

  it("배포 이력이 없으면 false", () => {
    expect(isVersionPublished([], "0.1.0")).toBe(false);
  });
});

describe("RELEASE_PACKAGE_NAMES", () => {
  it("내부 의존 순서(model, io, core, react)로 배포한다", () => {
    expect(RELEASE_PACKAGE_NAMES).toEqual([
      "@cp949/geul-model",
      "@cp949/geul-io",
      "@cp949/geul-core",
      "@cp949/geul-react",
    ]);
  });
});

describe("publishRelease 태그 생략", () => {
  it("태그를 생략하면 현재 4개 패키지 버전에서 v<버전>을 만든다", () => {
    const corePackage = JSON.parse(
      readFileSync(
        resolve(repositoryRoot, "packages/core/package.json"),
        "utf8",
      ),
    ) as { version: string };

    const result = publishRelease({ dryRun: false, checkOnly: true });

    expect(result.tag).toBe(`v${corePackage.version}`);
  });
});

/**
 * 배포가 일어나는 push를 `main`으로 고정하는 계약이다.
 * 이 trigger가 넓어지면 작업 브랜치 push가 npm 배포로 이어진다. 배포는 되돌릴 수 없다.
 * YAML 파서를 따로 두지 않아 문서 구조를 줄 단위로 읽는다.
 */
describe("release.yml trigger", () => {
  const workflow = readFileSync(
    resolve(repositoryRoot, ".github/workflows/release.yml"),
    "utf8",
  );
  // 주석 줄은 trigger 판정에서 뺀다.
  const triggerBlock = workflow
    .slice(workflow.indexOf("\non:\n"), workflow.indexOf("\npermissions:"))
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");

  it("push 한 종류만 받고 branches는 main 하나뿐이다", () => {
    expect(triggerBlock.replace(/\s+/g, " ").trim()).toBe(
      "on: push: branches: - main",
    );
  });

  it("trigger에 tags와 pull_request가 없다", () => {
    expect(triggerBlock).not.toMatch(/tags:|pull_request/);
  });

  it("배포 step은 plan 결과가 pending일 때만 돈다", () => {
    const publishStep = workflow.slice(
      workflow.indexOf("- name: Publish packages"),
    );
    expect(publishStep).toContain("if: steps.plan.outputs.pending == 'true'");
  });
});
