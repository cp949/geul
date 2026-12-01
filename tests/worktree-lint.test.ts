/**
 * .oxlintrc.json의 `.worktrees` 무시 패턴이 git worktree 격리 작업에서도
 * 올바르게 동작하는지 확인하는 테스트(구 biome.json 대상 테스트를 도구
 * 교체에 맞춰 옮김).
 * 워크트리 자신의 내부에서 실행한 lint가 자기 파일을 정상적으로 검사하는지,
 * 그리고 메인 저장소에서 실행한 lint가 여전히 워크트리 하위를 제외하는지
 * 두 방향을 함께 다룬다.
 */
import { execFile } from "node:child_process";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

// 저장소 전체 lint는 단독 실행이 몇 초다. 전체 테스트와 동시에 돌면 CPU
// 경합으로 몇 배 걸린다.
const lintTestTimeoutMs = 90_000;

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const oxlintBin = fileURLToPath(
  new URL("../node_modules/oxlint/bin/oxlint", import.meta.url),
);
const fixturePath = fileURLToPath(
  new URL(
    `../.worktrees/worktree-lint-fixture-${process.pid}/`,
    import.meta.url,
  ),
);
// 회귀(#191) 재현용 fixture: git status가 untracked 디렉터리를 재귀 없이
// `?? dirname/` 한 줄로 접는 조건(파일 2개 이상)을 만든다.
const untrackedFixtureDirPath = fileURLToPath(
  new URL(`untracked-dir-fixture-${process.pid}/`, import.meta.url),
);

/**
 * 지정한 cwd에서 저장소 lint를 실행하고 exit code, 검사한 파일 수와 진단이
 * 난 파일 목록을 돌려준다. oxlint는 lint 위반이 있으면 exit code 1로
 * 끝나므로, 이를 예외가 아니라 정상적인 결과값으로 다룬다.
 */
const runLintCheck = async (cwd: string) => {
  const run = async () => {
    try {
      const { stdout } = await execFileAsync(
        process.execPath,
        [oxlintBin, "--format=json"],
        { cwd, maxBuffer: 64 * 1024 * 1024 },
      );
      return { exitCode: 0, stdout };
    } catch (error) {
      const commandError = error as { code: number; stdout: string };
      return { exitCode: commandError.code, stdout: commandError.stdout };
    }
  };
  const { exitCode, stdout } = await run();
  const report = JSON.parse(stdout) as {
    number_of_files: number;
    diagnostics: { filename: string }[];
  };
  return {
    exitCode,
    fileCount: report.number_of_files,
    diagnosticFiles: report.diagnostics.map(({ filename }) => filename),
  };
};

describe("워크트리 안에서 실행하는 oxlint lint", () => {
  beforeAll(async () => {
    await execFileAsync(
      "git",
      ["worktree", "add", "--detach", fixturePath, "HEAD"],
      { cwd: repoRoot },
    );
    // #191 회귀 재현: 파일 2개 이상을 가진 새 untracked 디렉터리를 만든다.
    // --untracked-files=all 없이 git status를 호출하면 이 디렉터리가
    // `?? dirname/` 한 줄로 접혀 아래 동기화 루프가 copyFile 대상으로
    // 착각하고 EISDIR로 실패한다.
    await mkdir(untrackedFixtureDirPath, { recursive: true });
    await writeFile(join(untrackedFixtureDirPath, "a.txt"), "a");
    await writeFile(join(untrackedFixtureDirPath, "b.txt"), "b");
    // git worktree는 커밋된 상태(HEAD)만 체크아웃한다. 아직 커밋하지 않은
    // 변경도 곧바로 검증할 수 있도록, 현재 작업 트리와 HEAD의 차이를
    // 그대로 픽스처 워크트리에 덮어써 동기화한다.
    const { stdout } = await execFileAsync(
      "git",
      [
        "status",
        "--porcelain=v1",
        "--no-renames",
        "--untracked-files=all",
        "-z",
      ],
      { cwd: repoRoot },
    );
    const entries = stdout.split("\0").filter((entry) => entry.length > 0);
    for (const entry of entries) {
      const status = entry.slice(0, 2);
      const relativePath = entry.slice(3);
      const source = join(repoRoot, relativePath);
      const destination = join(fixturePath, relativePath);
      if (status.includes("D")) {
        await rm(destination, { force: true });
        continue;
      }
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(source, destination);
    }
  }, 30_000);

  afterAll(async () => {
    // 워크트리 제거와 fixture 디렉터리 삭제는 서로 독립된 정리 대상이다.
    // 하나가 실패해도 나머지가 실행되도록 finally로 분리한다 — 앞이
    // 실패하면 뒤가 건너뛰어져 untracked-dir-fixture-*가 저장소에 남는다.
    try {
      await execFileAsync(
        "git",
        ["worktree", "remove", "--force", fixturePath],
        { cwd: repoRoot },
      );
    } finally {
      await rm(untrackedFixtureDirPath, { recursive: true, force: true });
    }
  }, 30_000);

  it(
    "워크트리 자신의 루트에서 실행하면 워크트리 파일을 정상적으로 검사한다",
    async () => {
      const result = await runLintCheck(fixturePath);

      // 대상 0건이면 검사 없이 통과한다.
      expect(result.fileCount).toBeGreaterThan(1_000);
      expect(result.exitCode).toBe(0);
    },
    lintTestTimeoutMs,
  );

  it(
    "메인 저장소 루트에서 실행하면 워크트리 하위를 계속 제외한다",
    async () => {
      // 워크트리에 위반 파일을 두어, 제외가 풀리면 진단이 나게 한다.
      await writeFile(join(fixturePath, "lint-violation.ts"), "debugger;\n");

      const result = await runLintCheck(repoRoot);

      expect(
        result.diagnosticFiles.filter((file) => file.includes(".worktrees")),
      ).toEqual([]);
      expect(result.exitCode).toBe(0);
    },
    lintTestTimeoutMs,
  );
});
