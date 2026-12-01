---
status: accepted
---

# lint와 ES 호환성 게이트를 ESLint 대신 oxlint로 실행한다

Geul은 `pnpm lint`와 `pnpm check:escompat`을 oxlint로 실행한다. ESLint, `typescript-eslint`, `eslint-plugin-react-hooks`는 설치하지 않는다. `typescript-eslint`는 TypeScript 컴파일러 API에 의존해 TypeScript 업그레이드를 막았다(ADR 0010).

oxlint에 없는 두 검사는 JS 플러그인으로 읽는다.

- Chrome 75 게이트: `eslint-plugin-es-x`
- 전역 DOM 생성자 `instanceof` 금지: `scripts/oxlint/dom-instanceof-plugin.mjs`

## Consequences

- JS 플러그인은 alpha이고 semver를 보장하지 않는다. oxlint 버전을 올리면 `tests/check-escompat.test.ts`와 `tests/oxlint-config.test.ts`로 두 플러그인의 검출력을 확인한다.
- oxlint에는 인라인 disable 주석을 끄는 옵션이 없다. `check:escompat`은 dist의 임시 사본에서 지시어를 깨뜨린 뒤 검사한다.
- `check:escompat`은 oxlint가 검사했다고 보고한 파일 수가 대상 수와 다르면 실패한다.
- `eslint-plugin-es-x`와 그 의존성의 `eslint` peer는 `pnpm-workspace.yaml`의 `packageExtensions`로 optional 처리한다.
- `.oxlintrc.json`은 카테고리를 끄고 규칙을 하나씩 적는다. 규칙 목록은 교체 시점의 ESLint 유효 설정에서 옮겼다. `no-octal`, `no-dupe-args`는 oxlint에 없다. ES module과 TypeScript에서는 파서나 tsc가 거절하는 구문이다.
- 소스의 `eslint-disable-next-line` 주석은 oxlint가 그대로 읽는다.
- ADR 0010의 `typescript` 6.x 고정은 해제한다. `typescript` 7은 `import`할 수 있는 안정 컴파일러 API가 없다. 저장소는 `tsc` CLI만 쓴다.
