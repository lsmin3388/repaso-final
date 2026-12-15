# Repaso 기말 — 스페인어 기말고사 문제 앱 (AI 작업 가이드)

중간고사 앱(Repaso, `../../중간고사/study-tools`)과 같은 디자인·엔진을 쓰되, **교재 연습문제와 에타 족보 문제를 원문 그대로(변형 없이) 푸는** 앱.
빌드 도구 없는 정적 웹앱. GitHub Pages(`lsmin3388/repaso-final`)로 배포. 콘텐츠는 AI가 `data/sets/*.json`을 직접 고친다.

## 파일 구조
```
index.html              껍데기
assets/app.css          디자인 (중간고사 앱 CSS + 맨 아래 "기말" 블록)
assets/app.js           앱 로직 (vanilla JS)
data/sets/<id>.json     문제 세트 원본 ← 콘텐츠는 여기만. 스키마는 SCHEMA.md
data/bundle.js          자동 생성. 직접 고치지 말 것
scripts/build.js        세트 검사 + bundle.js 생성
.github/workflows/pages.yml  main 푸시 → 검사 → Pages 배포
```

## 세트
| id | 내용 | 출처 |
|---|---|---|
| jokbo | 족보정리 파일의 순서(J-2 → J-8) 그대로. ⭐ = 실제 기출, `src` = 파일의 예상 문제·교재 문항. 파일 안에서 겹치는 문제는 처음 나온 곳에만 | `../에브리타임_족보.txt`, `../정리자료/02_족보정리.html` |
| l5~l8 | 교재 연습문제 전 문항 그대로 | `../captured_book/*.jpg` (연습문제 쪽 + 부록 정답 p.297~302 = 파일 144~149) |

사진 파일 번호 ≠ 쪽 번호 (일부 쪽이 빠져 있음). 쪽 번호는 사진에 인쇄된 숫자로 확인할 것. L5 p.89~92 = 파일 105~108, L6 p.103~106 = 117~120, L7 p.116~118 = 127~129, L8 p.131~133 = 140~142.

## 수정 절차
1. `data/sets/<id>.json` 수정 (SCHEMA.md). 문제 문장은 원문 그대로, 정답은 교재 부록 정답을 첫 번째로
2. `node scripts/build.js` → 오류(✖) 0개
3. 커밋 후 `git push` → Actions가 검사·배포 (1~2분)

## 규칙
- item `id`는 바꾸거나 재사용하지 않는다 (학습 기록 키 `P.items[set][id]`)
- 문제를 지어내지 않는다. 책·족보·족보정리 파일에 없는 문제는 넣지 않는다
- 후기에 문장이 다 적혀 있지 않아 족보정리 파일로 채운 문항은 `note`에 밝힌다
- 채점: 대소문자·문장부호·악센트 무시 (악센트가 빠지면 정답 처리 + 안내, 설정에서 엄격하게 가능). 다른 정답은 대안 배열로. 놓친 정답은 사용자가 "내 답도 맞아요"로 처리 가능

## 앱 동작 요약
- `#/` 코스 → `#/s/<set>` 경로(group마다 노드 + ⭐ 족보 적중 / 전체 섞어 / 틀린 문제) → `#/s/<set>/<node>` 레슨
- group 노드: 그 문제의 소문항 전부를 책 순서로(설정에서 섞기 가능). 복습 노드: 약한 문제 위주 N개
- 틀린 문제는 레슨 끝에 한 번 더. 2연속 정답 = 익힘 (힌트로 맞힌 건 1회까지만 인정)
- 힌트: 세트에 `hints: true`가 있을 때만. 단어 타일을 눌러 문장을 만들거나 빈칸을 채운다
- 기록: localStorage `repaso-final.v1.progress`, `repaso-final.v1.opts`

## 로컬 확인
`python3 -m http.server -d . 8766` 후 http://localhost:8766 (또는 index.html 더블클릭)
