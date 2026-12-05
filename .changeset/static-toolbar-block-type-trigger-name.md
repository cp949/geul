---
"@cp949/geul-core": patch
"@cp949/geul-react": patch
---

StaticToolbar 블록 타입 트리거의 접근 가능한 이름이 보이는 글자를 담도록 바꾼다. 새 사전 키 `toolbar.static.blockTypeTriggerAriaLabel`을 더했다. `Dictionary` 객체를 통째로 직접 만드는 소비자는 이 키를 채워야 타입 오류가 나지 않는다.
