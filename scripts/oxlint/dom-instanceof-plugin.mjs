/**
 * oxlint JS 플러그인. 전역 DOM 생성자 `instanceof`를 금지한다(Issue #271·#272).
 *
 * iframe 문서의 노드와 이벤트는 다른 realm 인스턴스라 판정이 틀린다.
 * 판정은 각 패키지 `dom-node.ts`의 `nodeType` helper로 한다.
 * 이름만 본다. `@tiptap/core`의 `Node` 같은 같은 이름 클래스의 정당한
 * `instanceof`는 그 줄에 disable 주석과 이유를 단다.
 */

const selector =
  "BinaryExpression[operator='instanceof'][right.type='Identifier']" +
  "[right.name=/^(Node|Element|Text|CharacterData|Document|DocumentFragment|ShadowRoot|Window|(HTML|SVG|MathML)\\w*Element|\\w*Event)$/]";

export default {
  meta: { name: "geul" },
  rules: {
    "no-dom-instanceof": {
      /** @param {{ report(descriptor: { node: unknown, message: string }): void }} context */
      create: (context) => ({
        /** @param {unknown} node */
        [selector]: (node) => {
          context.report({
            node,
            message:
              "전역 DOM 생성자 instanceof는 iframe 문서 노드에서 틀린다. 각 패키지 dom-node.ts의 helper로 nodeType 판정을 한다.",
          });
        },
      }),
    },
  },
};
