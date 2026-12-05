// @vitest-environment jsdom

/**
 * StaticToolbar 블록 타입 트리거의 accessible name이 보이는 글자를 담는
 * 계약을 확인한다(Issue #430, WCAG 2.5.3 Label in Name).
 * - 이름은 "<blockTypeAriaLabel>: <보이는 글자>"다. 보이는 글자는 트리거 textContent다.
 * - 본문·제목 1–3은 블록 타입 라벨, 그 밖(인용구)과 대상 없음은 중립 라벨이다.
 * - listbox의 이름은 `blockTypeAriaLabel` 그대로다.
 * en·ko 사전 모두 확인한다.
 */
import type { BlockTypeDescriptor, Dictionary } from "@cp949/geul-core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StaticToolbar } from "../src/index.js";
import { withProvider } from "./fake-editor-provider.js";
import {
  DICTIONARIES,
  blockTypeTrigger,
  fakeStaticToolbarController,
} from "./static-toolbar-test-support.js";

afterEach(cleanup);

type Case = {
  name: string;
  blockType: BlockTypeDescriptor | null;
  visible: (dictionary: Dictionary) => string;
};

const CASES: readonly Case[] = [
  {
    name: "본문",
    blockType: { type: "paragraph" },
    visible: (d) => d.blockType.paragraph.label,
  },
  {
    name: "제목 1",
    blockType: { type: "heading", level: 1 },
    visible: (d) => d.blockType["heading-1"].label,
  },
  {
    name: "제목 2",
    blockType: { type: "heading", level: 2 },
    visible: (d) => d.blockType["heading-2"].label,
  },
  {
    name: "제목 3",
    blockType: { type: "heading", level: 3 },
    visible: (d) => d.blockType["heading-3"].label,
  },
  {
    name: "중립(인용구)",
    blockType: { type: "quote" },
    visible: (d) => d.toolbar.static.blockTypeNeutralLabel,
  },
  {
    name: "중립(대상 없음)",
    blockType: null,
    visible: (d) => d.toolbar.static.blockTypeNeutralLabel,
  },
];

const mountToolbar = (dictionary: Dictionary, blockType: Case["blockType"]) => {
  const controller = fakeStaticToolbarController(
    undefined,
    vi.fn(() =>
      blockType === null ? null : { blockId: "block-1", blockType },
    ),
  );
  controller.getDictionary.mockReturnValue(dictionary);
  render(withProvider(controller, <StaticToolbar />));
};

describe.each(DICTIONARIES)(
  "StaticToolbar 블록 타입 트리거 이름 (%s)",
  (_name, dictionary) => {
    it.each(CASES)(
      "$name: 이름이 보이는 글자를 담는다",
      ({ blockType, visible }) => {
        mountToolbar(dictionary, blockType);

        // 이름이 틀려도 트리거를 찾도록 속성으로 먼저 잡는다.
        const trigger = document.querySelector<HTMLElement>(
          "[data-geul-block-type-trigger]",
        );
        const text = trigger?.textContent ?? "";
        expect(text).toBe(visible(dictionary));
        expect(text).not.toBe("");
        expect(trigger?.getAttribute("aria-label")).toBe(
          `${dictionary.toolbar.static.blockTypeAriaLabel}: ${text}`,
        );
        expect(blockTypeTrigger(dictionary)).toBe(trigger);
        expect(
          screen.getByRole("button", {
            name: `${dictionary.toolbar.static.blockTypeAriaLabel}: ${text}`,
          }),
        ).toBe(trigger);
      },
    );

    it("listbox 이름은 blockTypeAriaLabel 그대로다", () => {
      mountToolbar(dictionary, { type: "heading", level: 2 });

      fireEvent.click(blockTypeTrigger(dictionary), { detail: 1 });

      expect(
        screen.getByRole("listbox", {
          name: dictionary.toolbar.static.blockTypeAriaLabel,
        }),
      ).toBeTruthy();
    });
  },
);
