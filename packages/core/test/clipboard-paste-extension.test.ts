/**
 * ClipboardPasteExtension이 목록이 아닌 HTML(heading·quote·codeBlock·
 * paragraph·divider)과 Markdown 텍스트 감지 붙여넣기를 io.importHtml/
 * detectMarkdownPaste + modelToTiptap로 중첩·안정 id까지 보존해 반영하는지
 * 검증한다(Issue #38 슬라이스 10 RD-004). 표 셀 안 가드, 우선순위 경계
 * (HTML/Markdown/plain/무시), depth-clamp, 비표 블록 id 전역 재발급,
 * Google Docs류 클립보드 잡음 내성을 함께 다룬다.
 */
import { MAX_NESTING_DEPTH, type Block } from "@cp949/geul-model";
import { describe, expect, it } from "vitest";

import { createEditor } from "../src/index.js";
import { contentTextStart } from "./block-test-support.js";
import {
  nestedParagraphWrapperHtml,
  pasteData,
  pasteHtml,
  withUnhandledErrorTracking,
} from "./clipboard-test-support.js";
import {
  codeBlockBlock,
  documentOf,
  editorWithTable,
  maxBlockDepth,
  mountTiptapEditor,
  paragraphBlock,
  paragraphDocument,
  sequentialIds,
  tableBlockOf,
} from "./editor-controller-support.js";
import { placeCaretInCell } from "./table-test-support.js";

/** depth단짜리 paragraph 체인 model Block — chain-1이 top-level, chain-depth가
 * 가장 깊다(top-level=1 기준 절대 깊이 depth). */
const buildParagraphDepthChain = (depth: number): Block => {
  let innermost = paragraphBlock(`chain-${depth}`, "leaf");
  for (let level = depth - 1; level >= 1; level -= 1) {
    innermost = paragraphBlock(`chain-${level}`, "mid", [innermost]);
  }
  return innermost;
};

describe("ClipboardPasteExtension", () => {
  it("표 셀 안에서는 붙여넣기를 가로채지 않는다", () => {
    const { editor, cellIds } = editorWithTable();
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    const cellId = cellIds[0];
    if (cellId === undefined) throw new Error("셀 fixture 준비 실패");
    placeCaretInCell(tiptap, cellId);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(editable, "<blockquote>q</blockquote>");

      const blocks = editor.getDocument().blocks;
      expect(blocks.filter((block) => block.type === "table")).toHaveLength(1);
      expect(blocks.some((block) => block.type === "quote")).toBe(false);
      expect(errors).toEqual([]);
    });
  });

  it.each([
    ["heading", "<h4>t</h4>", { type: "heading", level: 4 }],
    ["quote", "<blockquote>q</blockquote>", { type: "quote" }],
    ["paragraph", "<p>p</p><p>q</p>", { type: "paragraph" }],
  ])(
    "%s HTML 붙여넣기가 해당 블록 타입으로 정확히 반영된다",
    (_label, html, expected) => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, html);

        const inserted = editor.getDocument().blocks[1];
        expect(inserted).toMatchObject(expected);
        expect(errors).toEqual([]);
      });
    },
  );

  it("codeBlock HTML 붙여넣기가 codeBlock으로 정확히 반영된다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(editable, "<pre><code>c</code></pre>");

      const inserted = editor.getDocument().blocks[1];
      expect(inserted).toMatchObject({
        type: "codeBlock",
        content: [{ text: "c" }],
      });
      expect(errors).toEqual([]);
    });
  });

  // Issue #198 재현 — 코드블록 내부에서 텍스트를 선택해 복사한 뒤 같은(또는
  // 다른) 코드블록 안에 붙여넣으면 클립보드의 text/html이 codeBlock 렌더
  // 구조(code-block-extension.ts:49~55 `<pre data-geul-code-block=""><code>`)
  // 그대로라 importHtml이 이를 새 codeBlock으로 해석해 insertContent가
  // 기존 codeBlock 한복판에 구조적으로 삽입한다 — 코드블록이 2개로 늘어난다.
  // PM은 caret 부모가 code:true(codeBlock)면 parseFromClipboard가 애초에
  // text/html을 무시하고 text/plain만으로 순수 텍스트 slice를 만드므로,
  // handlePaste가 그 앞을 가로채지만 않으면 이 기본 처리가 그대로 적용된다.
  it("코드블록 내부에 캐럿을 두고 코드블록 HTML을 붙여넣어도 새 codeBlock이 생기지 않는다(Issue #198)", () => {
    const editor = createEditor({
      initialDocument: documentOf(
        paragraphBlock("head", "head"),
        codeBlockBlock("code-1", "existing"),
        paragraphBlock("tail", "tail"),
      ),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(contentTextStart(tiptap, "code-1") + 1);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(
        editable,
        '<pre data-geul-code-block=""><code>pasted</code></pre>',
      );

      const blocks = editor.getDocument().blocks;
      expect(blocks.filter((block) => block.type === "codeBlock")).toHaveLength(
        1,
      );
      expect(errors).toEqual([]);
    });
  });

  // 외부 <hr> 단독 붙여넣기가 divider로 반영된다(BLK-006 해소) — 이
  // 확장이 표 아닌 HTML 전부를 처리한다(RD-005).
  it("외부 <hr> 붙여넣기가 divider 블록으로 반영된다(BLK-006)", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(editable, "<hr>");

      const inserted = editor.getDocument().blocks[1];
      expect(inserted).toMatchObject({ type: "divider" });
      expect(errors).toEqual([]);
    });
  });

  // readiness probe 스파이크(회귀 편입) — Google Docs류 클립보드 잡음이
  // 섞여도 io.importHtml의 기존 sanitizer가 이미 제거해 별도 정규화 없이
  // 의도한 블록만 반영된다.
  it("Google Docs류 클립보드 잡음이 섞여도 의도한 블록만 반영된다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(
        editable,
        '<meta charset="utf-8"><style>p { margin: 0; }</style>' +
          "<!--StartFragment--><p>text</p><!--EndFragment-->",
      );

      expect(editor.getDocument().blocks).toHaveLength(1);
      const inserted = editor.getDocument().blocks[0];
      expect(inserted).toMatchObject({
        type: "paragraph",
        content: [{ text: "seedtext" }],
      });
      expect(errors).toEqual([]);
    });
  });

  it("text/html이 없고 Markdown이 감지되면 그 구조로 반영된다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteData(editable, { "text/plain": "# 제목\n\n- 항목" });

      const blocks = editor.getDocument().blocks;
      expect(blocks[1]).toMatchObject({
        type: "heading",
        level: 1,
        content: [{ text: "제목" }],
      });
      expect(blocks[2]).toMatchObject({
        type: "bulletListItem",
        content: [{ text: "항목" }],
      });
      expect(errors).toEqual([]);
    });
  });

  it("단일 plain 문단은 감지되지 않아 이벤트를 소비하지 않고 PM 기본 처리에 위임한다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteData(editable, { "text/plain": "world" });

      const blocks = editor.getDocument().blocks;
      // 새 블록이 생기지 않고 캐럿이 있던 문단에 텍스트가 그대로
      // 이어붙는다 — PM 기본 plain text 붙여넣기 위임 계약.
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({ content: [{ text: "seedworld" }] });
      expect(errors).toEqual([]);
    });
  });

  it("plain 텍스트에 C0 제어문자가 섞여 있으면 제거한 뒤 삽입하고 크래시하지 않는다", () => {
    // QA-078 회귀 테스트 — 감지되지 않는 단순 plain paste는 PM 네이티브
    // 처리에 그대로 위임됐는데(위 테스트), 네이티브 경로는 model이 금지하는
    // C0 제어문자(LF 제외)를 검증 없이 문서에 그대로 넣었다. 다음
    // 트랜잭션에서 model 검증(document-structure-validation.ts)이 뒤늦게
    // 거부하며 던진 TypeError가 어디서도 잡히지 않아(readEditorDocument →
    // onTiptapUpdate) uncaught exception으로 새 나갔다(실브라우저 실측:
    // "Inline text must use LF line breaks and contain no other C0
    // controls..." — production-editor-session.js:readEditorDocument).
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteData(editable, { "text/plain": "a\x00b\x07c" });

      const blocks = editor.getDocument().blocks;
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({ content: [{ text: "seedabc" }] });
      expect(errors).toEqual([]);
    });
  });

  it("plain 텍스트가 전부 C0 제어문자뿐이면 아무것도 삽입하지 않고 크래시하지 않는다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteData(editable, { "text/plain": "\x00\x07\x1f" });

      const blocks = editor.getDocument().blocks;
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).toMatchObject({ content: [{ text: "seed" }] });
      expect(errors).toEqual([]);
    });
  });

  it("text/html과 text/plain이 모두 없으면 문서를 바꾸지 않는다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable } = mountTiptapEditor(editor);
    editable.focus();
    const before = editor.getDocument();

    withUnhandledErrorTracking((errors) => {
      pasteData(editable, {});

      expect(editor.getDocument()).toEqual(before);
      expect(errors).toEqual([]);
    });
  });

  // AGENTS.md 안정 id 불변식 — own HTML이 대상 문서와 같은
  // data-geul-block-id를 담고 있어도 삽입 하위 트리 id는 전부 새로 발급된다.
  // 충돌하는 id("block-1")로만 검증하면 BlockIdExtension의 사후 중복
  // 보정(appendTransaction, block-id-extension.ts)이 이 확장의 재발급
  // 없이도 우연히 같은 결과를 낸다 — 이 확장 자신의 재발급을 직접
  // 검증하려면 대상 문서와 충돌하지 않는 리터럴 id를 써서, 보정이 아니라
  // 재발급 자체가 값을 바꿨는지 확인해야 한다.
  it("own HTML의 원본 data-geul-block-id는 대상 문서와 충돌하지 않아도 재발급된다", () => {
    const editor = createEditor({
      initialDocument: paragraphDocument("seed"),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(
        editable,
        '<h2 data-geul-block-id="literal-custom-id">dup</h2>',
      );

      const blocks = editor.getDocument().blocks;
      expect(blocks[1]?.id).not.toBe("literal-custom-id");
      expect(blocks[1]?.id).toBe("id-1");
      expect(errors).toEqual([]);
    });
  });

  // Issue #143 N1과 동일 재현 조건 — 삽입 대상 위치가 이미 깊으면 slice
  // 자신의 내부 높이만으로는 못 잡는 합산 초과를 depth-clamp가 잡는다.
  it("삽입 위치 depth와 콘텐츠 높이의 합이 상한을 넘으면 throw 없이 평탄화한다", () => {
    const deepChainDepth = 62;
    const editor = createEditor({
      initialDocument: documentOf(buildParagraphDepthChain(deepChainDepth)),
      createId: sequentialIds("id"),
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    editable.focus();
    // 가장 깊은 문단("leaf") 콘텐츠 시작 지점에 캐럿을 둔다 —
    // block-test-support.ts의 contentTextStart와 같은 목적이지만 이
    // 파일은 그 helper가 전제하는 chain-N 텍스트 규칙을 쓰지 않아 직접
    // 계산한다.
    let target = -1;
    tiptap.state.doc.descendants((node, pos) => {
      if (target !== -1) return false;
      if (node.isText && node.text === "leaf") target = pos;
      return true;
    });
    expect(target).toBeGreaterThanOrEqual(0);
    tiptap.commands.setTextSelection(target + 1);

    withUnhandledErrorTracking((errors) => {
      pasteHtml(editable, nestedParagraphWrapperHtml(5));

      expect(errors).toEqual([]);
      const document = editor.getDocument();
      expect(maxBlockDepth(document.blocks)).toBeLessThanOrEqual(
        MAX_NESTING_DEPTH,
      );
    });
  });

  // IO-008(RD-001-DELTA-01) — 등록된 pasteHandler가 기본 동작을
  // 대체(true)·취소(false)·위임(undefined)할 수 있는지 검증한다.
  describe("pasteHandler(IO-008)", () => {
    it("true를 반환하면 기본 처리를 대체해 문서를 바꾸지 않는다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        pasteHandler: () => true,
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, "<h4>t</h4>");

        expect(editor.getDocument().blocks).toHaveLength(1);
        expect(errors).toEqual([]);
      });
    });

    it("false를 반환하면 취소되어 PM 기본 plain-text 붙여넣기도 일어나지 않는다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        pasteHandler: () => false,
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        // pasteHandler 없이 이 입력을 붙여넣으면 PM 기본 처리가
        // "seedworld"로 이어붙인다(위 "단일 plain 문단" 테스트 참고) —
        // false는 그 기본 처리까지 억제해 아무 것도 삽입하지 않는다.
        pasteData(editable, { "text/plain": "world" });

        const blocks = editor.getDocument().blocks;
        expect(blocks).toHaveLength(1);
        expect(blocks[0]).toMatchObject({ content: [{ text: "seed" }] });
        expect(errors).toEqual([]);
      });
    });

    it("undefined를 반환하면 기존 붙여넣기 동작이 그대로 발생한다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        pasteHandler: () => undefined,
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, "<h4>t</h4>");

        const inserted = editor.getDocument().blocks[1];
        expect(inserted).toMatchObject({ type: "heading", level: 4 });
        expect(errors).toEqual([]);
      });
    });

    it("defaultPasteHandler()를 호출해 위임하면 기존 동작과 동일한 결과를 낸다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        pasteHandler: (context) => context.defaultPasteHandler(),
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, "<h4>t</h4>");

        const inserted = editor.getDocument().blocks[1];
        expect(inserted).toMatchObject({ type: "heading", level: 4 });
        expect(errors).toEqual([]);
      });
    });

    // Issue #306(#305 흡수). defaultPasteHandler()의 반환값을 그대로 돌려줘도
    // 기본 처리 결과가 남는다. 한 줄 유효 평문은 PM 기본 삽입이라 예전에는
    // false("위임")를 돌려줘 pasteHandler의 false("취소")로 읽혔다.
    it("defaultPasteHandler()의 반환값을 그대로 돌려줘도 한 줄 평문이 들어간다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        pasteHandler: ({ defaultPasteHandler }) => defaultPasteHandler(),
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteData(editable, { "text/plain": "X" });

        const blocks = editor.getDocument().blocks;
        expect(blocks).toHaveLength(1);
        expect(blocks[0]).toMatchObject({ content: [{ text: "seedX" }] });
        expect(errors).toEqual([]);
      });
    });

    it("기본 처리 삽입 transaction은 paste·uiEvent meta를 단다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);
      const metas: unknown[][] = [];
      tiptap.on("transaction", ({ transaction }) => {
        if (transaction.docChanged) {
          metas.push([
            transaction.getMeta("paste"),
            transaction.getMeta("uiEvent"),
          ]);
        }
      });

      pasteData(editable, { "text/plain": "X" });

      expect(metas).toEqual([[true, "paste"]]);
    });

    it("context.editor가 EditorController facade로 동작해 호출 시점 문서를 조회할 수 있다", () => {
      const seenBlockCounts: number[] = [];
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        pasteHandler: (context) => {
          seenBlockCounts.push(context.editor.getDocument().blocks.length);
          return undefined;
        },
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, "<h4>t</h4>");

        // 삽입 전(캐럿이 있던 문단 하나뿐인) 시점의 문서를 봤어야 한다 —
        // context.editor가 세션 완성 전 지연 바인딩 Proxy가 아니라 실제
        // 호출 시점 EditorController를 가리킨다는 증거다.
        expect(seenBlockCounts).toEqual([1]);
        expect(errors).toEqual([]);
      });
    });

    it("표 셀 안에서는 pasteHandler가 호출되지 않는다(기존 표 가드 유지)", () => {
      let called = false;
      const editor = createEditor({
        initialDocument: paragraphDocument("content"),
        createId: sequentialIds("id"),
        pasteHandler: () => {
          called = true;
          return true;
        },
      });
      const inserted = editor.commands.insertTable("block-1", {
        rows: 2,
        columns: 2,
      });
      if (!inserted.ok) throw new Error("표 삽입 fixture 준비 실패");
      const table = tableBlockOf(editor);
      const cellIds = table.rows.flatMap((row) => row.cells.map((c) => c.id));
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      const cellId = cellIds[0];
      if (cellId === undefined) throw new Error("셀 fixture 준비 실패");
      placeCaretInCell(tiptap, cellId);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, "<blockquote>q</blockquote>");

        expect(called).toBe(false);
        expect(errors).toEqual([]);
      });
    });

    // 표·미디어만 pasteHandler 범위 밖이다(roadmap.md "제외 범위",
    // _works/_completed/20260907-06-roadmap-issue156-slice7-custom-paste-handler
    // — "ClipboardPasteExtension이 처리하는 비표·비미디어 콘텐츠(own HTML/
    // Markdown/plain text)만 감싼다"). codeBlock은 own HTML 범주라
    // pasteHandler 대상에서 빠지면 안 된다 — Issue #198 게이트가 isInTable과
    // 똑같이 pasteHandler 호출 앞에서 조기 반환하면 이 계약이 조용히
    // 깨진다.
    it("코드블록 내부에서도 pasteHandler가 호출된다(IO-008, 표·미디어만 범위 밖)", () => {
      let called = false;
      const editor = createEditor({
        initialDocument: documentOf(
          paragraphBlock("head", "head"),
          codeBlockBlock("code-1", "existing"),
          paragraphBlock("tail", "tail"),
        ),
        createId: sequentialIds("id"),
        pasteHandler: () => {
          called = true;
          return true;
        },
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(contentTextStart(tiptap, "code-1") + 1);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(
          editable,
          '<pre data-geul-code-block=""><code>pasted</code></pre>',
        );

        expect(called).toBe(true);
        expect(errors).toEqual([]);
      });
    });

    it("pasteHandler 미등록 시 기존 동작을 그대로 유지한다(하위호환)", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, "<h4>t</h4>");

        const inserted = editor.getDocument().blocks[1];
        expect(inserted).toMatchObject({ type: "heading", level: 4 });
        expect(errors).toEqual([]);
      });
    });
  });

  describe("iframe HTML 붙여넣기가 host의 iframeEmbed 정책을 재검증한다(Issue #215 RD-002)", () => {
    const ifr = (src: string): string =>
      `<div data-geul-block-id="ifr-1" data-geul-media-type="iframe" data-geul-src="${src}"></div>`;

    it("iframeEmbed 미설정 — private-network src를 붙여넣으면 url 없이 삽입된다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, ifr("https://169.254.169.254/latest/meta-data"));

        const inserted = editor.getDocument().blocks[1];
        expect(inserted).toMatchObject({ type: "iframe" });
        expect(inserted).not.toHaveProperty("url");
        expect(errors).toEqual([]);
      });
    });

    it("iframeEmbed의 whitelist에 있는 src는 붙여넣기에서도 보존된다", () => {
      const editor = createEditor({
        initialDocument: paragraphDocument("seed"),
        createId: sequentialIds("id"),
        iframeEmbed: {
          providers: [
            {
              name: "youtube",
              match: { type: "wildcard", pattern: "*.youtube.com" },
            },
          ],
        },
      });
      const { editable, tiptap } = mountTiptapEditor(editor);
      editable.focus();
      tiptap.commands.setTextSelection(tiptap.state.doc.content.size - 2);

      withUnhandledErrorTracking((errors) => {
        pasteHtml(editable, ifr("https://www.youtube.com/embed/xyz"));

        const inserted = editor.getDocument().blocks[1];
        expect(inserted).toMatchObject({
          type: "iframe",
          url: "https://www.youtube.com/embed/xyz",
        });
        expect(errors).toEqual([]);
      });
    });
  });
});
