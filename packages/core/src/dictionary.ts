// spec §8(EXT-009), RD-001-DELTA-01 — core/react 전역 하드코딩 영어 문구를
// 키로 추출하는 최상위 계약이다. BlockNote의 key 구조·문구는 그대로
// 가져오지 않는다(spec §8.2, geul UI 컴포넌트 구성이 달라 1:1 매핑이
// 성립하지 않는다) — geul 자체 문구 목록을 기준으로 새로 설계한다.
//
// `placeholder`는 이 DELTA가 채우는 첫 네임스페이스다(core 하드코딩 지점이
// placeholder-extension.ts 하나뿐이라 실측됨, spec §8.1). react 쪽 문구
// (block-type-options.ts/slash-menu.tsx/toolbar aria-label 등, RD-002)는
// 이 타입에 네임스페이스를 추가하는 방식으로 확장한다 — 기존 필드를
// 바꾸지 않는 한 하위 호환 확장이다.
export type Dictionary = {
  placeholder: {
    paragraph: string;
    // "{level}" 토큰을 실제 heading 레벨(1~6) 숫자로 치환해 쓴다
    // (placeholder-extension.ts). 함수 타입 대신 토큰 문자열을 쓰는 이유는
    // Dictionary 전체를 순수 데이터로 유지해 locale 파일(en/ko, RD-003)이
    // 평범한 객체 literal로 남게 하기 위해서다.
    heading: string;
    quote: string;
    callout: string;
    codeBlock: string;
    listItem: string;
    // "{kind}" 토큰을 `toolbar.kindNames`로 치환한다(media-block-extension.ts
    // MediaEmptyLabelExtension, 2026-09-12 — Notion 스타일 빈 이미지 블록
    // UI parity). heading의 "{level}"과 같은 문자열 치환 관용구.
    media: string;
  };
  // RD-002-DELTA-01 — react `EditorContent`의 contenteditable 호스트 aria-label.
  // 수십 개 react 테스트가 `getByRole("textbox", { name: "Editor" })`로 이
  // 값을 셀렉터로 쓴다 — 기본값을 바꾸면 이 DELTA 범위 밖에서 무더기
  // 회귀가 난다(의도된 회귀 가드, RD-002-DELTA-01.md 참고).
  editor: {
    ariaLabel: string;
  };
  // RD-002-DELTA-02 — react `block-type-options.ts`의 `BLOCK_TYPE_OPTIONS`
  // 19항목(label·description). key는 그 배열의 `id` 문자열을 그대로 쓴다
  // (별도 camelCase 매핑 없음 — react `blockTypeText()` 헬퍼가
  // `dictionary.blockType[id]`로 직접 인덱싱한다). `BLOCK_TYPE_OPTIONS`
  // 자신의 `label`/`description`은 검색 매칭(`slash-menu.tsx`의
  // `matchesQuery`) 전용으로 남고 dictionary와 무관하게 고정 영어를
  // 유지한다 — 이 네임스페이스는 렌더 텍스트만 담당한다(RD-002-DELTA-02.md
  // "결정").
  blockType: {
    paragraph: { label: string; description: string };
    "heading-1": { label: string; description: string };
    "heading-2": { label: string; description: string };
    "heading-3": { label: string; description: string };
    "heading-4": { label: string; description: string };
    "heading-5": { label: string; description: string };
    "heading-6": { label: string; description: string };
    quote: { label: string; description: string };
    callout: { label: string; description: string };
    code: { label: string; description: string };
    "bullet-list": { label: string; description: string };
    "numbered-list": { label: string; description: string };
    "check-list": { label: string; description: string };
    "toggle-list": { label: string; description: string };
  };
  // RD-002-DELTA-03 — react `slash-menu.tsx` 자체 문구. `file`/`image`/
  // `video`/`audio` key는 `MediaBlockKind`(core `media-block-kind.ts`) 리터럴과
  // 정확히 일치한다 — react가 `item.mediaKind`로 직접 인덱싱한다.
  // `TABLE_SLASH_ITEM` 등 slash-menu.tsx 모듈 상수의 `label`/`description`은
  // blockType과 동일 이유로 검색 매칭 전용으로 남고 dictionary와 무관하다.
  slashMenu: {
    ariaLabel: string;
    noMatches: string;
    table: { label: string; description: string };
    divider: { label: string; description: string };
    file: { label: string; description: string };
    image: { label: string; description: string };
    video: { label: string; description: string };
    audio: { label: string; description: string };
    // CUS-001~004(iframe, spec docs/specs/2026-09-19-iframe-block-design.md
    // §5) — media 4종과 달리 별도 `kind: "insertIframe"` 태그를 쓰지만
    // (업로드 탭 개념이 없어 URL 입력 단일 흐름), 문구 네임스페이스는 같은
    // slashMenu 자리에 둔다.
    iframe: { label: string; description: string };
  };
  // RD-002-DELTA-04 — `block-side-menu-menu.tsx`/`table-handle-menu.tsx`/
  // `table-cell-format-menu.tsx`의 색상 무관 문구. `align*`/`cellFormattingAriaLabel`
  // 등은 세 컴포넌트가 지금 각자 하드코딩으로 중복 소유하던 것을 하나로
  // 합친 key다(실측, RD-002-DELTA-04.md 참고). 색상 이름·"Text color"/
  // "Background color" property 라벨은 `color.*`(DELTA-05) 소관이라 여기
  // 없다.
  menu: {
    blockMenuAriaLabel: string;
    turnInto: string;
    indent: string;
    outdent: string;
    duplicate: string;
    delete: string;
    align: string;
    alignLeft: string;
    alignCenter: string;
    alignRight: string;
    alignNone: string;
    tableRowMenuAriaLabel: string;
    tableColumnMenuAriaLabel: string;
    insertRowAbove: string;
    insertRowBelow: string;
    insertColumnLeft: string;
    insertColumnRight: string;
    deleteRow: string;
    deleteColumn: string;
    headerRow: string;
    headerColumn: string;
    cellFormattingAriaLabel: string;
    // Issue #174 RD-003 — 표 그립 버튼 클릭 시 여는 TableGripMenu의
    // aria-label. tableRowMenuAriaLabel/tableColumnMenuAriaLabel과 같은
    // 자리다. duplicate/headerRow/headerColumn은 새로 만들지 않고 기존 키를
    // 그대로 재사용한다(같은 커맨드, 같은 라벨).
    tableGripMenuAriaLabel: string;
    // Issue #174 RD-003 — 너비에 맞추기 placeholder 항목. 클릭하면
    // console.log만 남긴다(실제 구현은 별도 Issue #176).
    fitTableWidth: string;
  };
  // RD-002-DELTA-05 — 색상 이름 8종과 "Text color"/"Background color"
  // property 라벨. `names`의 key는 react `table-cell-colors.ts`의
  // `TableCellColorId`와 정확히 일치한다. 3곳(`table-cell-color-palettes.tsx`,
  // `block-side-menu-menu.tsx`, `formatting-toolbar.tsx`)이 각자
  // `${textLabel} ${names[id]}` 형태로 조합해 aria-label을 만든다 — 이
  // 네임스페이스는 조합 전 조각만 소유한다.
  color: {
    textLabel: string;
    backgroundLabel: string;
    none: string;
    names: {
      gray: string;
      red: string;
      orange: string;
      yellow: string;
      green: string;
      blue: string;
      purple: string;
      pink: string;
    };
    // Issue #209(BLK-020) RD-004 DELTA-03 — callout 블록 메뉴의 빠른 색상
    // 프리셋 4개. icon+backgroundColor를 함께 세팅하므로 개별 색상 이름
    // (위 names)과 별도 라벨이 필요하다.
    calloutPresetsLabel: string;
    calloutPresets: {
      info: string;
      warning: string;
      error: string;
      success: string;
    };
  };
  // RD-002-DELTA-06 — `toolbar.kindNames`는 react `media-toolbar.tsx`/
  // `file-panel.tsx`가 지금 각자 복제해 갖고 있던 `kindLabel(kind)`(첫
  // 글자만 대문자화)를 대체하는 공유 조회 테이블이다. `nameInputAriaLabel`
  // 등 `{kind}` 토큰을 포함한 필드는 `placeholder.heading`의 `{level}`과
  // 동일한 문자열 치환 관용구를 쓴다(별도 함수 타입 없음). `toolbar.link`/
  // `toolbar.tableSelection`/`toolbar.blockSelection`/`toolbar.formatting`은
  // DELTA-07이 추가한다.
  toolbar: {
    // iframe(CUS-001~004)이 5번째 key다 — MediaBlockKind 확장과 짝을
    // 맞춘다(spec §5).
    kindNames: {
      file: string;
      image: string;
      video: string;
      audio: string;
      iframe: string;
    };
    media: {
      ariaLabel: string;
      // Issue #203 RD-004 DELTA-02 — view 모드의 개별 버튼(rename/caption/
      // preview/align/replace/download/delete)을 `⋯` more 트리거 하나로
      // 모으면서 추가한 트리거 aria-label. `toolbar.codeBlock.moreAriaLabel`
      // ("More code block options")과 같은 어투다.
      moreAriaLabel: string;
      replaceAriaLabel: string;
      replace: string;
      rename: string;
      editCaptionAriaLabel: string;
      caption: string;
      preview: string;
      alignLeft: string;
      alignCenter: string;
      alignRight: string;
      deleteAriaLabel: string;
      delete: string;
      download: string;
      // CUS-001~004(roadmap Issue #212 RD-004 DELTA-02) — iframe 대상은
      // 강제 다운로드 의미가 없어(embed URL이지 파일이 아니다) Download
      // 항목 대신 이 문구로 "새 창에서 열기"(target=_blank,
      // rel=noopener noreferrer, download 속성 없음)를 노출한다.
      openInNewTab: string;
      nameInputAriaLabel: string;
      captionInputAriaLabel: string;
      saveNameAriaLabel: string;
      saveCaptionAriaLabel: string;
      save: string;
      cancel: string;
      replaceFileInputAriaLabel: string;
      retry: string;
      // 2026-09-16 — 이미지/비디오/오디오/파일 블록 바로 아래(Notion 스타일
      // 클릭-즉시-편집) caption 오버레이(MediaCaptions) 전용. 캡션이 빈
      // 값일 때 hover로만 뜨는 추가 버튼의 aria-label과, 편집 textarea가
      // 빈 draft일 때 보이는 placeholder — 툴바 입력의 captionInputAriaLabel
      // (편집 aria-label 자신은 그대로 재사용, 별도 값 아님)과는 다른
      // 엘리먼트를 가리키는 별개 값이다 — codeBlock의 captionButtonAriaLabel/
      // captionPlaceholder와 같은 구도.
      addCaptionAriaLabel: string;
      captionOverlayPlaceholder: string;
    };
    filePanel: {
      ariaLabel: string;
      sourceAriaLabel: string;
      embedTab: string;
      uploadTab: string;
      urlInputAriaLabel: string;
      // Embed URL input의 placeholder — Issue 피드백(2026-09-11) "밑에
      // 입력하는게 무엇인지 모르겠다"를 반영해 무엇을 붙여넣어야 하는지
      // input 안에서 바로 보여준다. urlInputAriaLabel과 같은 {kind} 토큰
      // 치환 관용구를 쓴다.
      urlInputPlaceholder: string;
      saveUrl: string;
      // "{kind}" 토큰 치환(2026-09-12, Notion parity) — 기본값이
      // "Embed {kind}"로 바뀌었을 뿐 필드 자체는 그대로다. 토큰이 없는
      // override 문자열은 `.replace`가 no-op이라 기존 override(EXT-009)를
      // 깨지 않는다.
      save: string;
      namePrefix: string;
      fileInputAriaLabel: string;
      // Upload 탭의 네이티브 file input을 대신 트리거하는 전체폭 버튼
      // 라벨(2026-09-12, Notion parity) — input 자체는 시각적으로 숨긴다.
      uploadButton: string;
      // 링크(Embed) 탭 하단 안내문. "{kind}" 토큰 치환(2026-09-12, Notion
      // parity) — Notion 원문("웹에 있는 모든 이미지와 호환됨")은 image
      // 전용이라 이 컴포넌트가 다루는 4종 공통으로 일반화했다.
      embedCaption: string;
      cancel: string;
      retry: string;
      closeAriaLabel: string;
      close: string;
    };
    // RD-002-DELTA-07 — `tableSelection`의 "Cell formatting"은 별도 key를
    // 두지 않는다. `table-selection-toolbar.tsx`가 `Dictionary.menu.
    // cellFormattingAriaLabel`(DELTA-04)을 그대로 재사용한다 — 실측 결과
    // 완전히 같은 문구를 세 번째 파일이 독립적으로 하드코딩하고 있었다.
    link: {
      ariaLabel: string;
      addLink: string;
      openLink: string;
      editLink: string;
      removeLink: string;
      urlInputAriaLabel: string;
      saveLink: string;
      cancelAriaLabel: string;
      cancel: string;
    };
    tableSelection: {
      ariaLabel: string;
      mergeCells: string;
      splitCell: string;
    };
    blockSelection: {
      ariaLabel: string;
      moveUp: string;
      moveDown: string;
      delete: string;
      // G-UI-004(RD-002) — 위/아래 이동 버튼이 형제 목록 경계에서
      // aria-disabled일 때 title로 노출하는 비활성 사유.
      moveUpDisabledReason: string;
      moveDownDisabledReason: string;
    };
    formatting: {
      ariaLabel: string;
    };
    // Issue #184 RD-001-DELTA-02 — react `StaticToolbar`(선택 트리거 없이
    // 상시 렌더되는 옵트인 툴바)의 aria-label. `formatting`과 다른
    // 네임스페이스를 쓰는 이유: 두 컴포넌트를 같은 페이지에 동시에 마운트할
    // 수 있어(옵트인이라 배타적이지 않음) accessible name이 같으면
    // 스크린리더 사용자가 둘을 구분할 수 없다.
    static: {
      ariaLabel: string;
      // RD-003-DELTA-01(Issue #218) — 블록 타입 트리거 버튼과 listbox의
      // aria-label.
      blockTypeAriaLabel: string;
      // Issue #430 — 블록 타입 트리거 버튼의 aria-label 템플릿. `{type}`에
      // 트리거가 보이는 글자를 넣는다. 접근 가능한 이름이 보이는 글자를 담게
      // 한다(WCAG 2.5.3). listbox는 `blockTypeAriaLabel`을 그대로 쓴다.
      blockTypeTriggerAriaLabel: string;
      // 현재 블록 타입이 Text·Heading 밖(Quote 등)일 때 트리거가 보이는
      // 중립 라벨. 빈 값이나 "Text" 같은 잘못된 값을 보이지 않으려고 둔다.
      blockTypeNeutralLabel: string;
      // RD-003-DELTA-02(Issue #218) — 대상 블록이 없을 때 블록 컨트롤(트리거,
      // 아이콘 버튼, Indent/Outdent)의 비활성 사유 title. 미디어·표 셀·여러
      // 블록 선택을 가리지 않고 하나의 문구를 공유한다.
      blockControlsDisabledReason: string;
      // Issue #220 — mark·색상 버튼(7개)이 적용 불가한 선택(codeBlock·
      // 텍스트 없는 atom 블록·표 셀 범위)의 비활성 사유 title. 모든 경우가
      // 하나의 일반 문구를 공유한다. 선택 종류를 열거하지 않는다(Issue #242).
      markingDisabledReason: string;
      // Issue #220 — 현재 블록이 변환을 허용하지 않는 블록 타입 아이콘
      // 버튼(예: codeBlock 안의 목록 4종, 목록 안의 Code)의 비활성 사유
      // title. 소스 블록별로 문구를 나누지 않고 하나를 공유한다.
      blockTypeDisabledReason: string;
      // Issue #245 — 자식이 있는 블록의 Code 버튼 비활성 사유 title.
      blockTypeDisabledByChildrenReason: string;
      // Issue #245 — 탭 등 무효 문자가 든 codeBlock의 일반 블록 타입 버튼
      // 비활성 사유 title.
      blockTypeDisabledByInvalidTextReason: string;
    };
    // Issue #193 RD-001-DELTA-01 — code-block-language-combobox.tsx의
    // outer `role="toolbar"` 컨테이너(언어 trigger + 복사 + 더보기, DELTA-02가
    // 복사 버튼 라벨을 추가한다) aria-label과 더보기(⋯) 버튼 라벨. `media`와
    // 같은 이유로 별도 네임스페이스 — codeLanguage는 언어 선택 자체(트리거
    // 라벨·검색·suggestion)만 담당하고 이 toolbar의 컨테이너·더보기 라벨은
    // toolbar.media/blockSelection과 같은 결의 "toolbar 조작" 문구다. 삭제는
    // 더보기 메뉴 안 항목이라 전용 aria-label이 없다 — 메뉴 항목은 아이콘
    // 없는 텍스트 버튼이라 `menu.delete`(block-side-menu-menu.tsx,
    // table-handle-menu.tsx와 같은 공용 키)를 그대로 표시 문구로 쓴다.
    codeBlock: {
      ariaLabel: string;
      moreAriaLabel: string;
      // Issue #193 RD-001-DELTA-02 — 복사 버튼 aria-label(고정)과 복사
      // 성공 후 2초간 보이는 title(아이콘도 함께 전환). copiedTitle은
      // IconButton의 title override 전용이고 aria-label(copyAriaLabel)은
      // 성공 여부와 무관하게 항상 같다(G-UI-004 drift 차단 불변식).
      copyAriaLabel: string;
      copiedTitle: string;
      // Issue #194 RD-001 DELTA-02 — wrap on/off 토글 버튼 aria-label.
      // copyAriaLabel과 달리 상태별 title override가 없다 — 눌림 여부는
      // aria-pressed만으로 전달한다(media toolbar의 Preview 버튼과 동일
      // 관례, 별도 title 없음).
      wrapAriaLabel: string;
      // Issue #194 RD-002 DELTA-02 — always-visible caption 오버레이
      // (CodeBlockCaptions)의 빈 값 placeholder 문구와 편집 input의
      // aria-label. toolbar 버튼 계열이 아니라 오버레이 전용이지만 같은
      // codeBlock 네임스페이스에 둔다(신규 섹션을 만들 만큼 다른 개념이
      // 아니다).
      captionPlaceholder: string;
      captionAriaLabel: string;
      // Issue #196 — toolbar caption 아이콘 버튼(복사 버튼 옆)의 aria-label과
      // 더보기 메뉴 caption 항목의 표시 문구. `captionAriaLabel`(오버레이
      // 입력 자신의 aria-label, 위)과는 다른 엘리먼트를 가리키는 별개
      // 값이다 — media의 `editCaptionAriaLabel`/`caption` 쌍과 같은 구도.
      captionButtonAriaLabel: string;
      captionMenuLabel: string;
    };
  };
  // RD-002-DELTA-08 — `table-handle-constants.tsx`(표 행/열 드래그 핸들·
  // 추가·표 그립·Plus)와 `block-side-menu.tsx`(블록 드래그·추가)의 hover
  // 오버레이 아이콘 버튼 라벨. 둘 다 성격이 같아 하나의 네임스페이스로
  // 묶는다. 들여쓰기/내어쓰기는 Issue #174 RD-004부터 이 네임스페이스에
  // 없다 — 아이콘 버튼에서 TableGripMenu 항목(`menu.indent`/`menu.outdent`,
  // block-side-menu-menu.tsx와 같은 키)으로 옮겨갔다.
  handle: {
    dragRow: string;
    dragColumn: string;
    addRow: string;
    addColumn: string;
    // Issue #174 RD-002 — 표 코너의 "표 그립 버튼"(CONTEXT.md) 라벨. 클릭하면
    // selectBlockRange(tableId, tableId)를 커밋하고 TableGripMenu를 연다
    // (RD-003). Issue #149의 Select table 버튼을 대체한다 — 대체된 버튼의
    // selectTable 키는 제거했다.
    tableMenu: string;
    // Issue #174 RD-002 — 표 코너 Plus 버튼(자리만, 비활성) 라벨/title.
    // 클릭 핸들러가 없어 title이 곧 유일한 안내다. 실제 기능은 별도
    // Issue(#175)에서 연결한다.
    tableQuickInsertPlaceholder: string;
    dragBlock: string;
    addBlock: string;
    // CUS-001~004(RD-004 DELTA-03) — iframe 전용 그립·plus 옆 세 번째 버튼.
    // 클릭하면 `<iframe>`이 pointer-events:auto로 전환돼 내부 콘텐츠와
    // 직접 상호작용할 수 있다(모델/커맨드에 없는 순수 UI 상태, spec §5).
    interactWithIframe: string;
  };
  // G-UI-004(RD-003) — Indent/Outdent가 형제 목록 경계에서 aria-disabled일
  // 때 title로 노출하는 비활성 사유. table-handle-overlays.tsx,
  // formatting-toolbar.tsx, block-side-menu-menu.tsx 셋 다
  // editor.getBlockNestingActionState를 같은 의미로 써 하나의 사유를
  // 공유한다(RD-003·004·005) — 컨트롤마다 다른 라벨 네임스페이스(handle/
  // toolbar.formatting/menu)를 쓰므로 별도 최상위 네임스페이스로 둔다.
  nesting: {
    indentDisabledReason: string;
    outdentDisabledReason: string;
  };
  // RD-002-DELTA-09 — `code-block-language-combobox.tsx`의 번역 대상
  // 문구만 담는다. JavaScript/TypeScript/HTML/CSS/JSON/Bash/Python/Java/
  // Kotlin/SQL/Markdown 11개 언어 고유명사는 대부분 로케일에서 번역하지
  // 않는 관례로 판단해 하드코딩 유지한다(RD-002.md "결정").
  codeLanguage: {
    plainText: string;
    label: string;
    suggestionsAriaLabel: string;
    searchPlaceholder: string;
  };
  // RD-002-DELTA-10(RD-002 마지막) — 표 명령 실패 문구.
  // `table-command-error-messages.ts`의 `tableCommandErrorMessage`가 이
  // 네임스페이스를 조회한다. 그 함수는 컴포넌트가 아니라 순수 함수라
  // useDictionary()를 직접 부를 수 없다 — 호출부(이미 useDictionary()를
  // 가진 3개 소비처)가 dictionary를 인자로 넘긴다.
  error: {
    lastRow: string;
    lastColumn: string;
    cellNotFound: string;
    invalidColor: string;
    invalidAlign: string;
    notRectangular: string;
    actionFailed: string;
  };
  // RD-002-DELTA-10 — 업로드·URL 검증 상태 문구. "Uploading…"/"Upload
  // could not start."는 media-toolbar.tsx·file-panel.tsx 둘 다 하드코딩
  // 리터럴로 갖고 있던 것을 하나로 통합한다.
  status: {
    uploading: string;
    uploadCouldNotStart: string;
    unsupportedLinkUrl: string;
    unsupportedMediaUrl: string;
    // CUS-001~004(roadmap Issue #212 RD-004 DELTA-02) — model
    // resolveIframeEmbedDecision(iframe-embed-policy.ts)의 거절 사유 3종을
    // 그대로 옮긴다(errors.ts EditorError["IFRAME_URL_NOT_ALLOWED"]["reason"]과
    // 값으로 동일). media-toolbar.tsx가 setIframeSrc 실패 시 이 사유별
    // 문구로 unsupportedMediaUrl의 generic 문구를 대체한다.
    iframeUrlRejected: {
      protocolNotAllowed: string;
      privateNetworkBlocked: string;
      notWhitelisted: string;
    };
    // CUS-001~004(roadmap Issue #212 RD-004 DELTA-05) — iframe onLoad 미발생
    // 타임아웃 휴리스틱(react iframe-load-status.tsx)이 wrapper의
    // data-geul-iframe-load-status-label에 이 값을 그대로 세팅한다(CSS
    // `content: attr()`로 표시, data-geul-media-empty-label과 같은 기법).
    // 로드 실패와 삽입 차단(X-Frame-Options 등)을 구분할 방법이 없어(브라우저가
    // 둘 다 같은 방식으로 조용히 실패시킨다) 의도적으로 모호한 문구다(spec §5).
    iframeLoadTimeout: string;
  };
};

// CreateEditorOptions.dictionary가 없을 때 쓰는 기본값(en)이자, override
// 작성자가 스프레드해 필요한 key만 바꾸는 기준값이다(자동 딥 병합 없음,
// 소비자가 직접 병합 — spec §8.1, "단순함 우선").
export const DEFAULT_DICTIONARY: Dictionary = {
  placeholder: {
    paragraph: "Enter text or type '/' for commands",
    heading: "Heading {level}",
    quote: "Quote",
    callout: "Callout",
    codeBlock: "Code",
    listItem: "List item",
    media: "Add {kind}",
  },
  editor: {
    ariaLabel: "Editor",
  },
  blockType: {
    paragraph: { label: "Text", description: "Plain paragraph text" },
    "heading-1": { label: "Heading 1", description: "Large section heading" },
    "heading-2": {
      label: "Heading 2",
      description: "Medium section heading",
    },
    "heading-3": { label: "Heading 3", description: "Small section heading" },
    "heading-4": {
      label: "Heading 4",
      description: "Smaller section heading",
    },
    "heading-5": {
      label: "Heading 5",
      description: "Extra small section heading",
    },
    "heading-6": {
      label: "Heading 6",
      description: "Smallest section heading",
    },
    quote: { label: "Quote", description: "Capture a quote" },
    callout: {
      label: "Callout",
      description: "Highlight important information",
    },
    code: { label: "Code", description: "Write plain code" },
    "bullet-list": {
      label: "Bulleted List",
      description: "Create a bulleted list",
    },
    "numbered-list": {
      label: "Numbered List",
      description: "Create a numbered list",
    },
    "check-list": {
      label: "Check List",
      description: "Track tasks with a checklist",
    },
    "toggle-list": {
      label: "Toggle List",
      description: "Create a collapsible toggle list",
    },
  },
  slashMenu: {
    ariaLabel: "Slash menu",
    noMatches: "No matches",
    table: { label: "Table", description: "Insert a table" },
    divider: { label: "Divider", description: "Insert a horizontal divider" },
    file: { label: "File", description: "Insert a file" },
    image: { label: "Image", description: "Insert an image" },
    video: { label: "Video", description: "Insert a video" },
    audio: { label: "Audio", description: "Insert an audio file" },
    iframe: { label: "Iframe", description: "Embed an external page" },
  },
  menu: {
    blockMenuAriaLabel: "Block menu",
    turnInto: "Turn into",
    indent: "Indent",
    outdent: "Outdent",
    duplicate: "Duplicate",
    delete: "Delete",
    align: "Align",
    alignLeft: "Align left",
    alignCenter: "Align center",
    alignRight: "Align right",
    alignNone: "Align none",
    tableRowMenuAriaLabel: "Table row menu",
    tableColumnMenuAriaLabel: "Table column menu",
    insertRowAbove: "Insert row above",
    insertRowBelow: "Insert row below",
    insertColumnLeft: "Insert column left",
    insertColumnRight: "Insert column right",
    deleteRow: "Delete row",
    deleteColumn: "Delete column",
    headerRow: "Header row",
    headerColumn: "Header column",
    cellFormattingAriaLabel: "Cell formatting",
    tableGripMenuAriaLabel: "Table menu",
    fitTableWidth: "Fit to width",
  },
  color: {
    textLabel: "Text color",
    backgroundLabel: "Background color",
    none: "None",
    names: {
      gray: "Gray",
      red: "Red",
      orange: "Orange",
      yellow: "Yellow",
      green: "Green",
      blue: "Blue",
      purple: "Purple",
      pink: "Pink",
    },
    calloutPresetsLabel: "Callout style",
    calloutPresets: {
      info: "Info",
      warning: "Warning",
      error: "Error",
      success: "Success",
    },
  },
  toolbar: {
    kindNames: {
      file: "File",
      image: "Image",
      video: "Video",
      audio: "Audio",
      iframe: "Iframe",
    },
    media: {
      ariaLabel: "Media toolbar",
      moreAriaLabel: "More media options",
      replaceAriaLabel: "Replace file",
      replace: "Replace",
      rename: "Rename",
      editCaptionAriaLabel: "Edit caption",
      caption: "Caption",
      preview: "Preview",
      alignLeft: "Align left",
      alignCenter: "Align center",
      alignRight: "Align right",
      deleteAriaLabel: "Delete media block",
      delete: "Delete",
      download: "Download",
      openInNewTab: "Open in new tab",
      nameInputAriaLabel: "{kind} name",
      captionInputAriaLabel: "{kind} caption",
      saveNameAriaLabel: "Save name",
      saveCaptionAriaLabel: "Save caption",
      save: "Save",
      cancel: "Cancel",
      replaceFileInputAriaLabel: "{kind} file",
      retry: "Retry",
      addCaptionAriaLabel: "Add caption",
      captionOverlayPlaceholder: "Add a caption",
    },
    filePanel: {
      ariaLabel: "File panel",
      sourceAriaLabel: "Media source",
      embedTab: "Embed",
      uploadTab: "Upload",
      urlInputAriaLabel: "{kind} URL",
      urlInputPlaceholder: "Paste {kind} URL",
      saveUrl: "Save URL",
      save: "Embed {kind}",
      namePrefix: "Name: ",
      fileInputAriaLabel: "{kind} file",
      uploadButton: "Upload file",
      embedCaption: "Works with any {kind} link on the web",
      cancel: "Cancel",
      retry: "Retry",
      closeAriaLabel: "Close file panel",
      close: "Close",
    },
    link: {
      ariaLabel: "Link",
      addLink: "Add link",
      openLink: "Open link",
      editLink: "Edit link",
      removeLink: "Remove link",
      urlInputAriaLabel: "Link URL",
      saveLink: "Save link",
      cancelAriaLabel: "Cancel link edit",
      cancel: "Cancel",
    },
    tableSelection: {
      ariaLabel: "Table selection",
      mergeCells: "Merge cells",
      splitCell: "Split cell",
    },
    blockSelection: {
      ariaLabel: "Block selection",
      moveUp: "Move selection up",
      moveDown: "Move selection down",
      delete: "Delete selected blocks",
      moveUpDisabledReason: "Can't move up — already at the top",
      moveDownDisabledReason: "Can't move down — already at the bottom",
    },
    formatting: {
      ariaLabel: "Formatting",
    },
    static: {
      ariaLabel: "Toolbar",
      blockTypeAriaLabel: "Block type",
      blockTypeTriggerAriaLabel: "Block type: {type}",
      blockTypeNeutralLabel: "Other",
      blockControlsDisabledReason:
        "Available when the cursor is in a single block",
      markingDisabledReason: "Formatting isn't available for this selection",
      blockTypeDisabledReason: "Can't convert this block to that type",
      blockTypeDisabledByChildrenReason:
        "Can't convert a block with nested blocks to code",
      blockTypeDisabledByInvalidTextReason:
        "Can't convert this code block — it contains a tab or control character",
    },
    codeBlock: {
      ariaLabel: "Code block toolbar",
      moreAriaLabel: "More code block options",
      copyAriaLabel: "Copy code",
      copiedTitle: "Copied",
      wrapAriaLabel: "Toggle line wrap",
      captionPlaceholder: "caption",
      captionAriaLabel: "Code block caption",
      captionButtonAriaLabel: "Edit caption",
      captionMenuLabel: "Add caption",
    },
  },
  handle: {
    dragRow: "Drag to reorder row, click for options",
    dragColumn: "Drag to reorder column, click for options",
    addRow: "Add row",
    addColumn: "Add column",
    tableMenu: "Table menu",
    tableQuickInsertPlaceholder: "Quick insert (coming soon)",
    dragBlock: "Drag to reorder, click for options",
    addBlock: "Add block",
    interactWithIframe: "Interact with embedded content",
  },
  nesting: {
    indentDisabledReason: "Can't indent further",
    outdentDisabledReason: "Can't outdent further",
  },
  codeLanguage: {
    plainText: "Plain Text",
    label: "Code language",
    suggestionsAriaLabel: "Code language suggestions",
    searchPlaceholder: "Search for a language",
  },
  error: {
    lastRow: "Can't delete the last row",
    lastColumn: "Can't delete the last column",
    cellNotFound: "Cell no longer exists",
    invalidColor: "Unsupported color",
    invalidAlign: "Unsupported alignment",
    notRectangular: "Selection isn't rectangular",
    actionFailed: "Action failed",
  },
  status: {
    uploading: "Uploading…",
    uploadCouldNotStart: "Upload could not start.",
    unsupportedLinkUrl: "Unsupported link URL",
    unsupportedMediaUrl: "Unsupported media URL",
    iframeUrlRejected: {
      protocolNotAllowed: "This protocol isn't allowed",
      privateNetworkBlocked: "Private network addresses aren't allowed",
      notWhitelisted: "This URL isn't on the allowed list",
    },
    iframeLoadTimeout:
      "This may have failed to load, or the site may have blocked embedding.",
  },
};
