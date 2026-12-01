/**
 * 배포 산출물(dist) ES 호환성 게이트(cp949/geul#122, ADR-0009).
 *
 * `packages/*`의 dist JS 전량(목록은 workspace-roots 열거에서 파생)을 공식
 * browser floor Chrome 75(ADR-0008) 기준으로 검사한다. 1순위 도구였던
 * check-es-compat은 npm에서 deprecated이고 EOL인 eslint@8에 고정돼 있으며
 * ESM 산출물을 지원하지 않아(업스트림 issue #69), 계획서의 폴백대로 린터 +
 * eslint-plugin-es-x 직접 구성을 쓴다. 린터는 oxlint이고 es-x는 oxlint의 JS
 * 플러그인(alpha, semver 비보장)으로 읽는다. oxlint 버전을 올리면
 * `tests/check-escompat.test.ts`로 검출력을 확인한다.
 *
 * "Chrome >= 75" 기준의 인코딩: es-x의 restrict-to-es2019 프리셋(Chrome
 * 73+가 ES2019 전량을 지원하므로 floor의 안전 하한)을 기본으로 깔고,
 * ES2020+ 분류라서 프리셋이 막지만 Chrome 75 이하에서 이미 지원되는
 * 기능의 규칙만 개별 해제한다. 소스 문법은 tsc `target: "ES2019"`
 * (`tsconfig.base.json`; react 배포 산출물만 esbuild `--target=chrome75`를
 * 추가로 거친다)가 이미 downlevel하므로 이 게이트가 실제로 잡는 것은
 * 런타임 API 사용이다(예: Array.prototype.findLast — Chrome 97+).
 *
 * 범위: es-x는 **ECMAScript 표준** 문법·API만 검사한다. Web API 격차(예:
 * crypto.randomUUID — Chrome 92+)는 이 게이트 밖이고 Issue #121이 소유한다.
 *
 * PIT-0027: 검사 대상이 0건이면 게이트가 조용히 무력화되므로, 패키지별로
 * dist의 JS 파일이 1건도 없으면 실패한다. dist는 빌드 산출물이라 `pnpm
 * build` 뒤에 실행해야 한다(scripts/verify.mjs가 build 뒤에 배선한다).
 *
 * 게이트 자신의 계약 — 대상 파생이 조용히 좁아지지 않는가, 검출력(aggressive
 * 모드·규칙 구성)이 죽지 않는가 — 은 `tests/check-escompat.test.ts`가 진다.
 * 그래서 대상 파생과 lint 함수를 export하고, 직접 실행일 때만 게이트를
 * 돌린다.
 */

import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import esX from "eslint-plugin-es-x";

import { workspacePackageDirectories } from "./workspace-roots.mjs";

const workspaceRoot = resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);

/**
 * 검사 대상 dist 디렉터리 — 배포 라이브러리(`packages/*`)의 dist 전량이다.
 * 목록은 `workspace-roots.mjs`의 열거에서 파생한다 — 패키지 목록의 단독
 * 소유 계약(`tests/workspace-roots.test.ts`)이라 로컬 리터럴 사본을 두지
 * 않는다. `apps/*`·`fixtures/*`의 dist는 디펜던시까지 번들된 앱 산출물이라
 * 대상이 아니다 — 디펜던시의 런타임 API는 사용처 core-js 책임이고
 * (ADR-0009) 이 게이트의 대상은 자기 소스뿐이다.
 *
 * @param {string} repoRoot 저장소 루트 경로
 * @returns {string[]} dist 디렉터리 절대 경로 목록(정렬됨)
 */
export const escompatDistDirectories = (repoRoot) => {
  const packagesRoot = join(repoRoot, "packages");
  return workspacePackageDirectories(repoRoot)
    .filter((directory) => directory.startsWith(packagesRoot + sep))
    .map((directory) => join(directory, "dist"));
};

/**
 * ES2020+ 분류라 restrict-to-es2019가 막지만 Chrome 75 이하가 이미
 * 지원하는 기능 — floor 기준으로는 허용이 맞아 규칙을 해제한다.
 * 값은 MDN browser-compat-data의 최초 지원 Chrome 버전이다.
 *
 * @type {Record<string, "off">}
 */
const allowedBelowFloorRules = {
  "es-x/no-bigint": "off", // Chrome 67
  "es-x/no-dynamic-import": "off", // Chrome 63
  "es-x/no-export-ns-from": "off", // Chrome 72
  "es-x/no-global-this": "off", // Chrome 71
  "es-x/no-import-meta": "off", // Chrome 64
  "es-x/no-numeric-separators": "off", // Chrome 75
  "es-x/no-string-prototype-matchall": "off", // Chrome 73
  "es-x/no-symbol-matchall": "off", // Chrome 73
};

/**
 * aggressive 모드는 receiver를 보지 않아 이름이 겹치는 규칙이 false
 * positive를 낸다 — ES2025 Iterator helper(map/filter/some/reduce…)는
 * 배열 메서드와, ES2025 Set 메서드(union…)는 zod `z.union` 같은 도메인
 * 메서드와 겹친다(실측: dist 전량에서 오탐 169건 전부 이 두 규칙군).
 * 자기 소스의 실제 ES2025 API 사용은 tsc `lib: ["ES2022"]`
 * (tsconfig.base.json)가 빌드에서 이미 거부하므로 이 두 군을 게이트에서
 * 해제해도 잃는 것이 없다.
 */
const collisionPronePattern = /^es-x\/no-(?:iterator|set)-prototype-/;
/** @type {Record<string, "off">} */
const collisionRuleOverrides = Object.fromEntries(
  Object.keys(esX.configs["flat/restrict-to-es2019"].rules ?? {})
    .filter((ruleId) => collisionPronePattern.test(ruleId))
    .map((ruleId) => [ruleId, /** @type {const} */ ("off")]),
);

/** 게이트가 쓰는 oxlint 구성. es-x 규칙은 프리셋에서 파생한다. */
const escompatOxlintConfig = () => ({
  jsPlugins: [require.resolve("eslint-plugin-es-x")],
  // oxlint 내장 규칙은 끄고 es-x만 돌린다.
  categories: { correctness: "off" },
  // es-x의 prototype 메서드 규칙은 기본 모드에서 receiver 타입을 정적으로
  // 알 때만 보고한다 — 배열 리터럴 `[].findLast()`는 잡지만 변수 receiver
  // `transactions.findLast()`(원래 버그 패턴)는 통과시킨다(실측). dist JS엔
  // 타입 정보가 없으므로 aggressive로 모든 member call을 보고하게 한다.
  settings: { "es-x": { aggressive: true } },
  rules: {
    ...esX.configs["flat/restrict-to-es2019"].rules,
    ...collisionRuleOverrides,
    ...allowedBelowFloorRules,
  },
});

/**
 * oxlint에는 인라인 설정을 끄는 옵션이 없다. dist 안의 disable 주석(업스트림
 * 번들 잔재 포함)이 게이트를 뚫지 못하게, 검사용 사본에서 지시어를 깨뜨린다.
 * 길이를 유지해 줄·열 번호를 보존한다.
 *
 * @param {string} source
 */
const neutralizeInlineDirectives = (source) =>
  source.replace(/(eslint|oxlint)-(?=disable|enable)/g, "$1_");

/**
 * @typedef {object} EscompatDiagnostic
 * @property {string} file `rootDirectory` 상대 경로
 * @property {number} line
 * @property {number} column
 * @property {string} ruleId 파싱 오류는 빈 문자열
 * @property {string} message
 */

/**
 * 파일들을 게이트 구성으로 lint한다. `tests/check-escompat.test.ts`가 같은
 * 함수로 위반 seed를 lint해 검출력이 살아 있는지 고정한다.
 *
 * 원본 대신 임시 디렉터리의 사본을 검사한다. disable 주석을 깨뜨려야 하고,
 * dist는 `.gitignore` 대상이라 제자리에서는 oxlint가 건너뛸 수 있다.
 *
 * @param {string} rootDirectory 사본의 상대 경로 기준
 * @param {string[]} files `rootDirectory` 아래의 절대 경로
 * @returns {EscompatDiagnostic[]}
 */
export const lintEscompatFiles = (rootDirectory, files) => {
  const scratch = mkdtempSync(join(tmpdir(), "geul-escompat-"));
  try {
    const sources = join(scratch, "sources");
    for (const file of files) {
      const copy = join(sources, relative(rootDirectory, file));
      mkdirSync(dirname(copy), { recursive: true });
      writeFileSync(
        copy,
        neutralizeInlineDirectives(readFileSync(file, "utf8")),
      );
    }
    const configPath = join(scratch, "oxlintrc.json");
    writeFileSync(configPath, JSON.stringify(escompatOxlintConfig()));

    const result = spawnSync(
      process.execPath,
      [
        join(dirname(require.resolve("oxlint/package.json")), "bin", "oxlint"),
        "--config",
        configPath,
        "--disable-nested-config",
        "--no-ignore",
        "--format=json",
        ".",
      ],
      { cwd: sources, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
    );

    /** @type {{ number_of_files: number, diagnostics: any[] }} */
    let report;
    try {
      report = JSON.parse(result.stdout);
    } catch {
      throw new Error(
        `oxlint 출력을 읽지 못했다.\n${result.stdout}${result.stderr}`,
      );
    }
    // PIT-0027 — oxlint가 일부를 건너뛰면 검사 없이 통과한다.
    if (report.number_of_files !== files.length) {
      throw new Error(
        `oxlint가 ${files.length}개 중 ${report.number_of_files}개만 검사했다.`,
      );
    }
    if (result.status !== 0 && report.diagnostics.length === 0) {
      throw new Error(`oxlint가 진단 없이 실패했다.\n${result.stderr}`);
    }
    return report.diagnostics.map((diagnostic) => ({
      file: diagnostic.filename,
      line: diagnostic.labels[0]?.span.line ?? 0,
      column: diagnostic.labels[0]?.span.column ?? 0,
      ruleId: String(diagnostic.code ?? "").replace(
        /^es-x\((.*)\)$/,
        "es-x/$1",
      ),
      message: diagnostic.message,
    }));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
};

/**
 * dist 아래의 배포 JS 파일(.js/.mjs/.cjs)을 재귀 열거한다.
 * 디렉터리가 없으면(미빌드) 0건으로 취급해 호출부의 PIT-0027 검사가
 * 실패하게 둔다.
 *
 * @param {string} directory
 * @returns {string[]}
 */
function listDistJsFiles(directory) {
  /** @type {string[]} */
  let entries;
  try {
    entries = readdirSync(directory, { recursive: true, encoding: "utf8" });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => /\.(?:js|mjs|cjs)$/.test(entry))
    .map((entry) => join(directory, entry))
    .sort();
}

const runGate = () => {
  /** @type {string[]} */
  const targetFiles = [];
  let missingDist = false;
  for (const directory of escompatDistDirectories(workspaceRoot)) {
    const files = listDistJsFiles(directory);
    const label = relative(workspaceRoot, directory);
    if (files.length === 0) {
      // PIT-0027 — 대상 0건은 통과가 아니라 게이트 무력화다.
      console.error(`[check:escompat] ${label}: 검사할 JS가 0건이다 — 실패`);
      missingDist = true;
      continue;
    }
    console.log(`[check:escompat] ${label}: ${files.length}개 파일`);
    targetFiles.push(...files);
  }
  if (missingDist || targetFiles.length === 0) {
    console.error(
      "[check:escompat] dist 산출물이 비어 있다. `pnpm build` 뒤에 실행한다.",
    );
    process.exit(1);
  }

  const diagnostics = lintEscompatFiles(workspaceRoot, targetFiles);
  if (diagnostics.length > 0) {
    for (const { file, line, column, ruleId, message } of diagnostics) {
      console.error(`${file}:${line}:${column} ${message} ${ruleId}`);
    }
    console.error(
      `[check:escompat] Chrome 75 미지원 사용 ${diagnostics.length}건 — 실패`,
    );
    process.exit(1);
  }
  console.log(
    `[check:escompat] ${targetFiles.length}개 파일 Chrome >= 75 기준 통과` +
      " (ES 표준 문법·API 기준 — Web API 격차는 게이트 밖, Issue #121 소유)",
  );
};

// vitest 등이 이 모듈을 import할 때 게이트가 돌지 않도록, 직접 실행일 때만
// 실행한다. engines.node가 >=24.18.0로 올라 import.meta.main도 쓸 수 있지만
// (cp949/geul#157), 기존 realpathSync 비교 방식을 그대로 둔다 — 동작이
// 동등해 바꿀 이유가 없다.
const isDirectRun =
  process.argv[1] !== undefined &&
  realpathSync(process.argv[1]) ===
    realpathSync(fileURLToPath(import.meta.url));
if (isDirectRun) {
  runGate();
}
