---
status: accepted
---

# npm 배포를 main push에서 실행한다

`model`·`io`·`core`·`react` 4개 패키지의 npm 배포는 `main` push로 실행되는 GitHub Actions(`.github/workflows/release.yml`)에서만 한다. 인증은 ADR-0020의 trusted publishing(OIDC)을 그대로 쓴다. 이 ADR은 ADR-0020의 결정 1과 결정 2의 태그 조건을 대체한다. 나머지 결정(배포 도구, 인증, trusted publisher 등록)은 ADR-0020이 유지한다.

ADR-0020은 사용자가 `v<버전>` 태그를 직접 push해야 배포했다. 버전 커밋을 `main`에 병합한 뒤 태그를 한 번 더 만들고 push하는 단계가 따로 있었다.

## 결정

1. 트리거는 `main` push 하나다. 태그 push, `pull_request`, 다른 브랜치 push는 배포를 일으키지 않는다. `dev` 같은 작업 브랜치 push도 마찬가지다.
2. 배포 여부는 npm에 있는 버전으로 정한다. 4개 패키지 중 하나라도 `package.json`의 버전이 npm에 없으면 배포한다. 4개 모두 있으면 검증과 배포 step을 건너뛰고 성공으로 끝난다. 버전을 올리지 않은 `main` push는 배포하지 않는다.
3. 배포 전에 다음을 확인한다. 하나라도 실패하면 배포하지 않는다.
   - 4개 `package.json` 버전이 모두 같다(ADR-0018 lockstep).
   - `pnpm verify:quick`이 통과한다. e2e는 포함하지 않는다.
4. 배포 도구는 ADR-0020 결정 3 그대로다. `scripts/publish-release.mjs`가 `pnpm pack`과 `npm publish <tarball> --provenance --access public`으로 올린다. 이미 npm에 있는 버전은 건너뛴다.
5. 배포가 끝나면 workflow가 해당 커밋에 `v<버전>` 태그를 만들어 push한다. 같은 이름의 태그가 이미 있으면 건너뛴다. 태그는 기록용이다. 태그 push는 배포를 일으키지 않는다. 이 step 때문에 workflow 권한이 `contents: write`다.
6. 같은 `release` 그룹의 workflow는 한 번에 하나만 돈다. 진행 중인 배포를 취소하지 않는다.
7. workflow 파일명은 `release.yml`로 유지한다. npmjs.com의 trusted publisher 등록을 바꾸지 않는다.

## Consequences

- 버전 커밋(`pnpm changeset:version` 결과)이 `main`에 올라가는 push가 npm 공개 배포를 일으킨다. 되돌릴 수 없다. 그 push 전에 로컬에서 `pnpm test:e2e`(또는 `pnpm verify`)를 통과시킨다. workflow는 e2e를 강제하지 않는다. e2e는 약 10분이 걸려 릴리스 실행을 늘린다(ADR-0020).
- `main` push는 기본 CI(`ci.yml`, e2e 포함)와 release workflow를 동시에 시작한다. release는 CI 결과를 기다리지 않는다. CI가 실패해도 배포는 진행될 수 있다.
- changeset만 쌓인 `main` push는 배포하지 않는다. 버전이 바뀌지 않았기 때문이다.
- 이미 배포된 버전과 같은 버전의 코드 변경이 `main`에 올라가도 npm에는 반영되지 않는다. 새 버전을 올려야 한다.
- `contents: write` 권한이 배포 job에 생긴다. 태그 step 때문이다. 태그를 포기하면 `contents: read`로 낮출 수 있다.
- 4개 패키지 중 하나라도 trusted publisher가 등록되지 않으면 그 패키지에서 배포가 멈춘다. 앞선 패키지는 이미 올라가 있을 수 있다. 등록을 마친 뒤 workflow를 다시 실행하면 나머지만 올라간다. 다시 실행은 같은 커밋의 Actions 화면에서 한다.
- OIDC 인증과 provenance는 GitHub Actions 안에서만 동작한다. 로컬에서는 판정(`--check`, `--pending`)만 확인할 수 있다.
