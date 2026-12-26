/**
 * `CreateEditorOptions.syntaxHighlighter` 배선 계약(spec §3,
 * RD-001-DELTA-01/02/03). 동기 `SyntaxHighlighter`를 연결하면 코드 블록에
 * decoration이 그려지고, 연결하지 않으면 기존 동작(plain text)이 무회귀로
 * 유지됨을 고정한다(DELTA-01). 비동기 함수를 연결하면 resolve 후 반영되고,
 * 편집 중 오래된 Promise가 나중에 resolve해도 이미 바뀐 content를 덮지
 * 않는다(DELTA-02, spec §4 "비동기 최신 결과만 반영"). 범위 밖 token·
 * 거절된 Promise·겹치는 token·미지원 language(빈 배열) 4종 edge case는
 * DELTA-03이 다룬다(spec §4).
 */
import { describe, expect, it, vi } from "vitest";
import { createEditor } from "../src/index.js";
import {
  codeBlockBlock,
  documentOf,
  mountTiptapEditor,
} from "./editor-controller-support.js";

// Promise 처리가 끝나면 prosemirror-highlight가 다음 프레임에 다시 그린다.
const flushHighlightRefresh = async (): Promise<void> => {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
};

describe("syntaxHighlighter", () => {
  it("동기 함수를 연결하면 지정한 오프셋 범위에 강조 span이 렌더된다", () => {
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: () => [{ from: 0, to: 5, className: "tok-keyword" }],
    });
    const { editable } = mountTiptapEditor(editor);

    const span = editable.querySelector("code span.tok-keyword");
    expect(span?.textContent).toBe("const");
  });

  it("한 트랜잭션의 여러 단계로 코드가 바뀌면 최종 내용에 강조를 반영한다", () => {
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "t x = 1;", "typescript"),
      ),
      syntaxHighlighter: ({ source }) =>
        source.startsWith("let")
          ? [{ from: 0, to: 3, className: "tok-keyword" }]
          : [],
    });
    const { editable, tiptap } = mountTiptapEditor(editor);
    let codeStart = -1;
    tiptap.state.doc.descendants((node, pos) => {
      if (node.type.name === "codeBlock") codeStart = pos + 1;
    });
    expect(codeStart).toBeGreaterThan(0);

    tiptap.view.dispatch(
      tiptap.state.tr.insertText("l", codeStart).insertText("e", codeStart + 1),
    );

    expect(editable.querySelector("code")?.textContent).toBe("let x = 1;");
    expect(editable.querySelector("code .tok-keyword")?.textContent).toBe(
      "let",
    );
  });

  it("연결하지 않으면 강조 span 없이 plain text로 렌더된다", () => {
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
    });
    const { editable } = mountTiptapEditor(editor);

    expect(editable.querySelector("code span")).toBeNull();
    expect(editable.querySelector("code")?.textContent).toBe("const x = 1;");
  });

  it("비동기 함수를 연결하면 resolve 전에는 강조가 없고 resolve 후 강조 span이 렌더된다", async () => {
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: () =>
        Promise.resolve([{ from: 0, to: 5, className: "tok-keyword" }]),
    });
    const { editable } = mountTiptapEditor(editor);

    expect(editable.querySelector("code span.tok-keyword")).toBeNull();

    await flushHighlightRefresh();

    const span = editable.querySelector("code span.tok-keyword");
    expect(span?.textContent).toBe("const");
  });

  it("편집 중 오래된 Promise가 resolve해도 이미 바뀐 content의 강조를 덮지 않는다", async () => {
    let resolveStale: (
      tokens: readonly { from: number; to: number; className?: string }[],
    ) => void = () => {};
    const stalePromise = new Promise<
      readonly { from: number; to: number; className?: string }[]
    >((resolve) => {
      resolveStale = resolve;
    });

    // content로 분기한다(호출 횟수 카운터가 아니다) — Tiptap 마운트
    // 생명주기 동안 이 어댑터 파서가 여러 차례(예: 내부 dummy self-mount
    // 왕복) 다시 만들어질 수 있어, 몇 번째 호출인지가 아니라 "이 content를
    // 아직 못 풀었다"는 사실 자체로 판단해야 안정적이다. 원본 content
    // ("const x = 1;")를 요청하는 모든 호출이 동일한 stalePromise
    // 인스턴스를 공유해 받는다 — resolve 시점에 실제로 살아있는(현재
    // mount된) closure의 구독도 함께 풀린다.
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: ({ source }) =>
        source === "const x = 1;"
          ? stalePromise
          : [{ from: 0, to: source.length, className: "tok-fresh" }],
    });
    const { editable, tiptap } = mountTiptapEditor(editor);

    // 코드 블록 content를 동기적으로 바꿔 새 파서 호출을 트리거한다.
    // codeBlock은 leafBlockContent라 commands.setText는
    // isNestableBlockType 가드에 거절되므로 저수준 dispatch를 쓴다.
    const target = ((): { pos: number; size: number } | null => {
      let found: { pos: number; size: number } | null = null;
      tiptap.state.doc.descendants((node, pos) => {
        if (node.type.name === "codeBlock") {
          found = { pos, size: node.content.size };
          return false;
        }
        return true;
      });
      return found;
    })();
    if (target === null) throw new Error("codeBlock 노드를 찾지 못했다");
    const from = target.pos + 1;
    const to = from + target.size;
    tiptap.view.dispatch(
      tiptap.state.tr.replaceWith(from, to, tiptap.schema.text("let y = 2;")),
    );

    expect(editable.querySelector("code")?.textContent).toBe("let y = 2;");
    expect(editable.querySelector("code span.tok-fresh")?.textContent).toBe(
      "let y = 2;",
    );

    // 이제서야 오래된(첫 호출, "const x = 1;" 대상) Promise를 resolve한다.
    resolveStale([{ from: 0, to: 3, className: "tok-stale" }]);
    await flushHighlightRefresh();

    expect(editable.querySelector("code span.tok-stale")).toBeNull();
    expect(editable.querySelector("code")?.textContent).toBe("let y = 2;");
    expect(editable.querySelector("code span.tok-fresh")?.textContent).toBe(
      "let y = 2;",
    );
  });

  it("범위 밖 token은 clamp되고 console.warn을 낸다", () => {
    // 호출 횟수를 정확히 1회로 고정하지 않는다 — Tiptap이 마운트
    // 생명주기 동안(내부 dummy self-mount 왕복 포함) 이 어댑터 closure를
    // 여러 차례 다시 만들 수 있어(DELTA-02에서 실측) 같은 content에 대해
    // 2회 경고가 나는 것이 정상이다. "경고가 실제로 발생했는지"만
    // 검증한다.
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: () => [{ from: -3, to: 100, className: "tok-oob" }],
    });
    const { editable } = mountTiptapEditor(editor);

    const span = editable.querySelector("code span.tok-oob");
    expect(span?.textContent).toBe("const x = 1;");
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("from > to인 token은 clamp되어 렌더가 깨지지 않고 console.warn을 낸다", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: () => [{ from: 5, to: 2, className: "tok-reversed" }],
    });
    const { editable } = mountTiptapEditor(editor);

    expect(editable.querySelector("code")?.textContent).toBe("const x = 1;");
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("거절된 Promise는 catch되고 console.warn으로 원인을 알리며 plain text를 유지한다", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const cause = new Error("highlighter 로드 실패");
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: () => Promise.reject(cause),
    });
    const { editable } = mountTiptapEditor(editor);

    await flushHighlightRefresh();

    expect(editable.querySelector("code span")).toBeNull();
    expect(editable.querySelector("code")?.textContent).toBe("const x = 1;");
    expect(warnSpy).toHaveBeenCalledWith(expect.any(String), cause);
    warnSpy.mockRestore();
  });

  it("겹치는 token은 별도 병합·우선순위 로직 없이 PM이 그대로 렌더한다", () => {
    const editor = createEditor({
      initialDocument: documentOf(
        codeBlockBlock("cb-1", "const x = 1;", "typescript"),
      ),
      syntaxHighlighter: () => [
        { from: 0, to: 5, className: "tok-a" },
        { from: 2, to: 8, className: "tok-b" },
      ],
    });
    const { editable } = mountTiptapEditor(editor);

    const overlap = editable.querySelector("code span.tok-a.tok-b");
    expect(overlap).not.toBeNull();
  });

  it("빈 배열을 반환하면(language 미지정 포함) plain text로 남는다", () => {
    const editor = createEditor({
      initialDocument: documentOf(codeBlockBlock("cb-1", "const x = 1;")),
      syntaxHighlighter: ({ language }) => {
        expect(language).toBeUndefined();
        return [];
      },
    });
    const { editable } = mountTiptapEditor(editor);

    expect(editable.querySelector("code span")).toBeNull();
    expect(editable.querySelector("code")?.textContent).toBe("const x = 1;");
  });
});
