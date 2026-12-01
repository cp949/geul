// @vitest-environment jsdom
/**
 * 서식 있는 붙여넣기가 빈 줄을 남기거나 현재 줄을 쪼개지 않는지 검증한다.
 * - 빈 paragraph(또는 내용 전체를 선택한 paragraph)에 블록을 붙이면 그
 *   paragraph가 붙여넣은 블록으로 바뀐다.
 * - 글이 있는 줄의 맨 앞에 블록을 붙이면 그 줄 바로 위에 빈 줄 없이 들어간다.
 * - html이 속성 없는 paragraph 하나면 서식을 유지한 채 현재 줄에 합친다.
 */
import type { Block } from "@cp949/geul-model";
import { describe, expect, it } from "vitest";

import { createEditor } from "../src/index.js";
import { contentTextStart } from "./block-test-support.js";
import { pasteData, pasteHtml } from "./clipboard-test-support.js";
import {
  documentOf,
  headingBlock,
  mountTiptapEditor,
  paragraphBlock,
  sequentialIds,
} from "./editor-controller-support.js";

/** blockId의 [from, to) 글자 구간을 선택한 편집기를 만든다. */
const editorSelecting = (
  blocks: Block[],
  blockId: string,
  from: number,
  to: number = from,
) => {
  const editor = createEditor({
    initialDocument: documentOf(...blocks),
    createId: sequentialIds("id"),
  });
  const { editable, tiptap } = mountTiptapEditor(editor);
  editable.focus();
  const start = contentTextStart(tiptap, blockId);
  tiptap.commands.setTextSelection({ from: start + from, to: start + to });
  return { editor, editable, tiptap };
};

/** 최상위 블록을 `타입:글자` 목록으로 줄인다. */
const outline = (blocks: readonly unknown[]): string[] =>
  (blocks as { type: string; content?: { text?: string }[] }[]).map(
    (block) =>
      `${block.type}:${(block.content ?? []).map((run) => run.text).join("")}`,
  );

describe("빈 줄 붙여넣기", () => {
  it.each<[string, Record<string, string>, string[]]>([
    [
      "paragraph 두 개 HTML",
      { "text/html": "<p>A</p><p>B</p>" },
      ["paragraph:A", "paragraph:B"],
    ],
    ["heading HTML", { "text/html": "<h2>T</h2>" }, ["heading:T"]],
    [
      "Markdown",
      { "text/plain": "# H\n\nbody" },
      ["heading:H", "paragraph:body"],
    ],
  ])(
    "%s을(를) 빈 줄에 붙이면 빈 줄이 남지 않는다",
    (_label, data, expected) => {
      const { editor, editable } = editorSelecting(
        [
          paragraphBlock("before", "x"),
          paragraphBlock("empty", ""),
          // 마지막 블록이 heading이면 trailing block이 빈 문단을 더한다.
          paragraphBlock("after", "y"),
        ],
        "empty",
        0,
      );

      pasteData(editable, data);

      expect(outline(editor.getDocument().blocks)).toEqual([
        "paragraph:x",
        ...expected,
        "paragraph:y",
      ]);
    },
  );

  it("줄 내용 전체를 선택하고 여러 블록을 붙이면 빈 줄이 남지 않는다", () => {
    const { editor, editable } = editorSelecting(
      [paragraphBlock("p1", "seed")],
      "p1",
      0,
      4,
    );

    pasteHtml(editable, "<p>A</p><p>B</p>");

    expect(outline(editor.getDocument().blocks)).toEqual([
      "paragraph:A",
      "paragraph:B",
    ]);
  });

  it("빈 줄을 바꾼 뒤 캐럿은 붙여넣은 내용 끝에 있고 undo 한 번에 되돌아간다", () => {
    const { editor, editable, tiptap } = editorSelecting(
      [paragraphBlock("empty", "")],
      "empty",
      0,
    );

    pasteHtml(editable, "<p>A</p><p>B</p>");
    tiptap.commands.insertContent("!");
    expect(outline(editor.getDocument().blocks)).toEqual([
      "paragraph:A",
      "paragraph:B!",
    ]);

    tiptap.commands.undo();
    tiptap.commands.undo();
    expect(outline(editor.getDocument().blocks)).toEqual(["paragraph:"]);
  });

  it("자식 있는 빈 줄은 지우지 않는다", () => {
    const { editor, editable } = editorSelecting(
      [paragraphBlock("parent", "", [paragraphBlock("child", "c")])],
      "parent",
      0,
    );

    pasteHtml(editable, "<h2>T</h2>");

    expect(editor.getDocument().blocks[0]).toMatchObject({
      id: "parent",
      children: [{ type: "heading" }, { id: "child" }],
    });
  });
});

describe("줄 맨 앞 블록 붙여넣기", () => {
  it.each<[string, Block, string]>([
    ["paragraph", paragraphBlock("p1", "abcd"), "paragraph:abcd"],
    ["heading", headingBlock("p1", 2, "abcd"), "heading:abcd"],
    [
      "자식 있는 paragraph",
      paragraphBlock("p1", "abcd", [paragraphBlock("child", "c")]),
      "paragraph:abcd",
    ],
  ])(
    "%s 맨 앞에 붙이면 그 블록 위에 빈 줄 없이 들어간다",
    (_label, block, kept) => {
      const { editor, editable } = editorSelecting(
        [block, paragraphBlock("tail", "tail")],
        "p1",
        0,
      );

      pasteHtml(editable, "<p>A</p><p>B</p>");

      const blocks = editor.getDocument().blocks;
      expect(outline(blocks)).toEqual([
        "paragraph:A",
        "paragraph:B",
        kept,
        "paragraph:tail",
      ]);
      // 원래 블록은 id와 자식을 그대로 가진다.
      expect(blocks[2]).toEqual(block);
    },
  );

  it("맨 앞에서 시작하는 범위는 지우고 남은 글 위에 넣는다", () => {
    const { editor, editable, tiptap } = editorSelecting(
      [paragraphBlock("p1", "abcd")],
      "p1",
      0,
      2,
    );

    pasteHtml(editable, "<p>A</p><p>B</p>");
    expect(outline(editor.getDocument().blocks)).toEqual([
      "paragraph:A",
      "paragraph:B",
      "paragraph:cd",
    ]);

    tiptap.commands.undo();
    expect(outline(editor.getDocument().blocks)).toEqual(["paragraph:abcd"]);
  });

  it("캐럿은 붙여넣은 내용 끝에 있다", () => {
    const { editor, editable, tiptap } = editorSelecting(
      [paragraphBlock("p1", "abcd")],
      "p1",
      0,
    );

    pasteHtml(editable, "<p>A</p><p>B</p>");
    tiptap.commands.insertContent("!");

    expect(outline(editor.getDocument().blocks)).toEqual([
      "paragraph:A",
      "paragraph:B!",
      "paragraph:abcd",
    ]);
  });
});

describe("paragraph 하나 HTML 붙여넣기", () => {
  it.each<[string, number, string]>([
    ["줄 중간", 2, "seAed"],
    ["줄 끝", 4, "seedA"],
    ["줄 처음", 0, "Aseed"],
  ])("%s에 붙이면 현재 줄에 합친다", (_label, offset, expected) => {
    const { editor, editable } = editorSelecting(
      [paragraphBlock("p1", "seed")],
      "p1",
      offset,
    );

    pasteHtml(editable, "<span>A</span>");

    expect(outline(editor.getDocument().blocks)).toEqual([
      `paragraph:${expected}`,
    ]);
    expect(editor.getDocument().blocks[0]?.id).toBe("p1");
  });

  it("서식을 유지하고 캐럿은 붙여넣은 글자 뒤에 있다", () => {
    const { editor, editable, tiptap } = editorSelecting(
      [paragraphBlock("p1", "seed")],
      "p1",
      2,
    );

    pasteHtml(editable, "<p><strong>A</strong></p>");

    expect(editor.getDocument().blocks[0]).toMatchObject({
      content: [
        { text: "se" },
        { text: "A", marks: [{ type: "bold" }] },
        { text: "ed" },
      ],
    });
    expect(tiptap.state.selection.empty).toBe(true);
    expect(tiptap.state.selection.$from.parentOffset).toBe(3);
  });

  it("범위를 선택하고 붙이면 범위를 바꾸고 undo 한 번에 되돌아간다", () => {
    const { editor, editable, tiptap } = editorSelecting(
      [paragraphBlock("p1", "seed"), paragraphBlock("p2", "tail")],
      "p1",
      2,
    );
    tiptap.commands.setTextSelection({
      from: contentTextStart(tiptap, "p1") + 2,
      to: contentTextStart(tiptap, "p2") + 2,
    });

    pasteHtml(editable, "<span>A</span>");
    expect(outline(editor.getDocument().blocks)).toEqual(["paragraph:seAil"]);

    tiptap.commands.undo();
    expect(outline(editor.getDocument().blocks)).toEqual([
      "paragraph:seed",
      "paragraph:tail",
    ]);
  });

  it("빈 줄에 붙이면 그 줄에 글자가 들어간다", () => {
    const { editor, editable } = editorSelecting(
      [paragraphBlock("empty", "")],
      "empty",
      0,
    );

    pasteHtml(editable, "<p>A</p>");

    expect(outline(editor.getDocument().blocks)).toEqual(["paragraph:A"]);
    expect(editor.getDocument().blocks[0]?.id).toBe("empty");
  });
});
