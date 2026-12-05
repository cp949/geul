/**
 * `main` push로 실행되는 `.github/workflows/release.yml`이 4개 npm 패키지를 배포한다
 * (ADR-0022). 4개 패키지 중 npm에 없는 버전이 있을 때만 배포하고, 모두 있으면 아무것도 하지 않는다.
 *
 * 사람이 로컬에서 부르는 도구가 아니다. 인증은 GitHub Actions의 OIDC 토큰(npm trusted
 * publishing)이 맡으므로, npm 토큰이 없는 로컬에서는 `--dry-run`만 의미가 있다.
 *
 * ## 왜 `pnpm publish`가 아니라 `pnpm pack` + `npm publish <tarball>`인가
 *
 * - `workspace:*` 내부 의존은 `pnpm pack`이 실제 버전으로 치환한다(ADR-0018).
 * - OIDC 교환은 npm CLI(11.5.1 이상)가 한다. `pnpm publish`가 같은 교환을 하는지는
 *   확인하지 못했으므로 npm CLI가 직접 올리게 한다.
 *
 * ## 순서와 재실행
 *
 * 내부 의존 그래프(`io -> model`, `core -> model, io`, `react -> core`) 순서로 올린다.
 * 중간에 실패해 workflow를 다시 돌리면, 이미 npm에 있는 버전은 건너뛰고 나머지만 올린다.
 */

import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { workspacePackageDirectories } from "./workspace-roots.mjs";

const workspaceRoot = resolve(import.meta.dirname, "..");

/**
 * lockstep 4개 패키지 이름. 내부 의존 순서(의존 대상이 앞)를 지킨다.
 * 디렉터리는 이름으로 workspace 열거에서 찾는다. 경로 리터럴을 두면
 * `scripts/workspace-roots.mjs`의 단독 소유 계약(`tests/workspace-roots.test.ts`)과 겹친다.
 */
export const RELEASE_PACKAGE_NAMES = [
  "@cp949/geul-model",
  "@cp949/geul-io",
  "@cp949/geul-core",
  "@cp949/geul-react",
];

/**
 * 태그 이름과 패키지 버전이 모두 `v<버전>`으로 맞는지 검사하고, 어긋난 항목을 돌려준다.
 * 빈 배열이면 통과다. 하나라도 어긋나면 일부만 배포되는 사고가 되므로 호출자는 중단한다.
 *
 * @param {string} tag 예: `v0.4.0`
 * @param {{ name: string; version: string }[]} manifests
 * @returns {string[]}
 */
export function findVersionMismatches(tag, manifests) {
  const problems = [];
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
    problems.push(`태그 이름이 v<major>.<minor>.<patch> 형식이 아니다: ${tag}`);
  }
  const versions = new Set(manifests.map((manifest) => manifest.version));
  if (versions.size > 1) {
    problems.push(
      `패키지 버전이 서로 다르다(ADR-0018 lockstep 위반): ${manifests
        .map((manifest) => `${manifest.name}@${manifest.version}`)
        .join(", ")}`,
    );
  }
  for (const manifest of manifests) {
    if (tag !== `v${manifest.version}`) {
      problems.push(
        `태그 ${tag}가 ${manifest.name}의 버전 ${manifest.version}과 다르다`,
      );
    }
  }
  return problems;
}

/**
 * `npm view <name> versions --json` 결과로 해당 버전이 이미 배포됐는지 판정한다.
 * 버전이 하나뿐인 패키지는 배열이 아니라 문자열 하나로 나오므로 둘 다 받는다.
 *
 * @param {unknown} versionsJson
 * @param {string} version
 */
export function isVersionPublished(versionsJson, version) {
  if (typeof versionsJson === "string") return versionsJson === version;
  if (Array.isArray(versionsJson)) return versionsJson.includes(version);
  return false;
}

/**
 * @param {string} name
 * @returns {unknown} 한 번도 배포된 적 없는 패키지(E404)는 `[]`
 */
function readPublishedVersions(name) {
  try {
    const output = execFileSync("npm", ["view", name, "versions", "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return output.trim() === "" ? [] : JSON.parse(output);
  } catch (error) {
    const stderr =
      error !== null && typeof error === "object" && "stderr" in error
        ? String(error.stderr)
        : "";
    if (stderr.includes("E404")) return [];
    throw error;
  }
}

/**
 * @param {{
 *   tag?: string;
 *   dryRun: boolean;
 *   checkOnly?: boolean;
 *   pendingOnly?: boolean;
 * }} options
 *   `tag`를 생략하면 4개 패키지의 버전에서 `v<버전>`을 만든다. 서로 다른 버전이 있으면
 *   그 차이가 lockstep 위반으로 보고된다.
 *   `checkOnly`는 태그·버전 일치만 확인하고 끝낸다. 긴 검증 전에 빨리 실패하게 한다.
 *   `pendingOnly`는 일치를 확인한 뒤 npm에 아직 없는 패키지 이름만 돌려주고 끝낸다.
 * @returns {{ tag: string; unpublished: string[] }}
 */
export function publishRelease({
  tag: requestedTag,
  dryRun,
  checkOnly = false,
  pendingOnly = false,
}) {
  const byName = new Map(
    workspacePackageDirectories(workspaceRoot).map((directory) => [
      JSON.parse(readFileSync(resolve(directory, "package.json"), "utf8")).name,
      directory,
    ]),
  );
  const manifests = RELEASE_PACKAGE_NAMES.map((name) => {
    const directory = byName.get(name);
    if (directory === undefined) {
      throw new Error(`workspace에서 ${name}을 찾지 못했다. 배포를 중단한다.`);
    }
    return {
      directory,
      ...JSON.parse(readFileSync(resolve(directory, "package.json"), "utf8")),
    };
  });

  const tag = requestedTag ?? `v${manifests[0]?.version}`;
  const problems = findVersionMismatches(tag, manifests);
  if (problems.length > 0) {
    throw new Error(`배포를 중단한다.\n- ${problems.join("\n- ")}`);
  }

  if (checkOnly) return { tag, unpublished: [] };

  if (pendingOnly) {
    const unpublished = manifests
      .filter(
        ({ name, version }) =>
          !isVersionPublished(readPublishedVersions(name), version),
      )
      .map(({ name }) => name);
    return { tag, unpublished };
  }

  const packDirectory = mkdtempSync(join(tmpdir(), "geul-release-"));
  try {
    for (const manifest of manifests) {
      const { name, version, directory } = manifest;
      if (isVersionPublished(readPublishedVersions(name), version)) {
        console.log(`건너뜀: ${name}@${version}은 이미 npm에 있다.`);
        continue;
      }

      execFileSync("pnpm", ["pack", "--pack-destination", packDirectory], {
        cwd: directory,
        stdio: "inherit",
      });
      const tarballs = readdirSync(packDirectory).filter(
        (file) =>
          file.endsWith(".tgz") &&
          file.startsWith(`${name.replace("@", "").replace("/", "-")}-`),
      );
      if (tarballs.length !== 1 || tarballs[0] === undefined) {
        throw new Error(
          `${name}의 tarball을 하나로 특정하지 못했다: ${tarballs.join(", ")}`,
        );
      }

      // dry-run은 provenance 서명을 요구하지 않도록 옵션에서 뺀다(로컬에는 OIDC 토큰이 없다).
      const args = [
        "publish",
        join(packDirectory, tarballs[0]),
        "--access",
        "public",
        ...(dryRun ? ["--dry-run"] : ["--provenance"]),
      ];
      console.log(`${dryRun ? "[dry-run] " : ""}npm ${args.join(" ")}`);
      execFileSync("npm", args, { stdio: "inherit" });
    }
  } finally {
    rmSync(packDirectory, { recursive: true, force: true });
  }
  return { tag, unpublished: [] };
}

/**
 * GitHub Actions의 다음 step이 읽을 출력을 남긴다. 로컬에는 `GITHUB_OUTPUT`이 없어 아무것도 쓰지 않는다.
 *
 * @param {Record<string, string>} values
 */
function writeGithubOutput(values) {
  const file = process.env.GITHUB_OUTPUT;
  if (file === undefined || file === "") return;
  appendFileSync(
    file,
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}\n`)
      .join(""),
  );
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(
      "사용법: node scripts/publish-release.mjs [v태그] [--check | --pending | --dry-run]",
    );
    process.exit(2);
  }
  const tag = args.find((argument) => !argument.startsWith("--"));
  const flags = args.filter((argument) => argument.startsWith("--"));
  try {
    const result = publishRelease({
      ...(tag === undefined ? {} : { tag }),
      dryRun: flags.includes("--dry-run"),
      checkOnly: flags.includes("--check"),
      pendingOnly: flags.includes("--pending"),
    });
    if (flags.includes("--pending")) {
      const pending = result.unpublished.length > 0;
      console.log(
        pending
          ? `배포 대기: ${result.tag} — ${result.unpublished.join(", ")}`
          : `배포할 것이 없다: ${result.tag}은 4개 패키지 모두 npm에 있다.`,
      );
      writeGithubOutput({ tag: result.tag, pending: String(pending) });
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

if (
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  main();
}
