# Rush Hour (Traffic Jam)

빨간 차를 오른쪽 출구로 빼내는 슬라이딩 블록 퍼즐 게임입니다. ThinkFun의 보드게임 Rush Hour(1996)의 웹 버전으로, Palm OS 시절 클론들로 널리 사랑받던 게임입니다. [lightsout-web](https://github.com/wall72/lightsout-web), [samegame-web](https://github.com/wall72/samegame-web), [fruitsnine-web](https://github.com/wall72/fruitsnine-web), [summing-web](https://github.com/wall72/summing-web)과 같은 인프라 위에 만들었습니다. 설치나 빌드 없이 정적 HTML/CSS/바닐라 JS로 동작합니다.

**플레이:** https://wall72.github.io/rushhour-web/

## 게임 방법

- 6×6 보드에 차량(2칸)과 트럭(3칸)이 놓여 있고, 빨간 차는 3행에 있습니다. 각 차량은 자기 방향(가로/세로)으로만 움직입니다.
- 차량을 드래그하거나, 탭해서 선택한 뒤 목적지를 탭하면 미끄러집니다. 키보드 방향키로도 선택한 차량을 밀 수 있습니다.
- 목표는 **빨간 차를 오른쪽 출구로 빼내는 것**입니다. **1수 = 차량 한 대를 한 번 미는 것**이며, 미는 거리는 상관없습니다(원작 방식). 이동 횟수가 적을수록 좋고, 동률이면 시간이 짧은 쪽이 위입니다.
- 헤더에 현재 이동 횟수, par(최적해 수), 시간, 최고 기록이 표시됩니다. 타이머는 첫 수를 둘 때 시작해 탈출하면 멈춥니다.
- 탈출하면 결과 화면에서 이름을 입력해 기록을 저장합니다. "익명으로 저장"도 가능합니다.
- **모드:** 보통은 par 7~10수, 어려움은 par 14~20수 구간에서 출제됩니다. 헤더의 모드 버튼으로 바꾸며, 기록과 최고 기록은 모드별로 따로 저장됩니다. 진행 중에 모드를 바꾸면 현재 게임이 사라집니다(확인 대화상자).
- 되돌리기와 힌트는 각각 게임당 3회까지 쓸 수 있습니다. 힌트는 가장 짧은 해법의 다음 수(차량과 착지 위치)를 강조해 보여줍니다.

## 주요 기능

- 세로/가로 화면에 대응하는 반응형 레이아웃, 모바일 터치 드래그(축 방향 클램프+스냅)
- 오프라인에서 대량 생성해 BFS 솔버로 최적해를 검증한 퍼즐 뱅크(`puzzles.js`)에서 출제 — 보통/어려움 각 120개, 모든 퍼즐의 par가 구간 안에 있음을 단위 테스트가 전수 검증
- BFS 솔버 기반 힌트 (가장 짧은 해법의 다음 수)
- `localStorage`에 진행 중인 게임 자동 저장 및 복원 (새로고침해도 이어하기)
- 게임 종료 시 사용자명 입력 (최대 12자, 다음 게임에 기억)
- 모드별로 최대 20개까지 저장되는 리더보드: 기본은 기기별 로컬 저장, `config.js`에 Google Apps Script URL을 설정하면 서버(Google 스프레드시트) 공유 리더보드 (GitHub Pages/로컬/자체 서버 어디서나 동일, 서버 장애 시 로컬로 대체. 설정 방법: `server/apps-script/README.md`. GitHub Pages 배포 시에는 레포 변수 `LEADERBOARD_API_URL`로 주입되며, 실제 URL은 커밋하지 않습니다)
- 손상된 저장 데이터는 검증 후 폐기하고 새로 시작
- 키보드 조작과 스크린 리더 지원
- English/한국어 UI (기본 English, 헤더의 EN|KO 토글로 전환)와 How to Play 팝업
- PWA: 홈 화면에 설치하고 오프라인에서도 실행
- 단위 테스트 + Playwright E2E 테스트, GitHub Pages 자동 배포

## 로컬 실행

`index.html`을 브라우저에서 바로 열어도 되지만, 로컬 서버로 여는 것을 권장합니다.

```bash
python3 -m http.server 8000
# 또는
npx http-server -p 8000
```

브라우저에서 `http://localhost:8000`을 엽니다.

## 테스트

```bash
npm test                 # 단위 테스트 (Node 내장 러너, Node 18 이상)
npm ci                   # E2E 준비: 의존성 설치
npx playwright install chromium
npm run test:e2e         # Playwright E2E (모바일/데스크톱)
```

- 단위 테스트: 이동 규칙과 탈출 판정, BFS 솔버 정확성, 퍼즐 뱅크 240개 전수 재검증(합법 배치, 저장 par = BFS 최적해, 구간 내, 중복 없음), 저장 데이터 검증, 리더보드 정렬(이동 횟수·시간·최신 순)과 모드별 상위 20개 유지
- E2E 테스트(`e2e/game.spec.js`): 드래그 탈출, 탭 이동, 힌트·되돌리기 제한, 모드·언어 전환

## 퍼즐 뱅크 재생성

```bash
node tools/generate-puzzles.js
```

무작위 배치(출구 행 블로커 2대 강제)를 BFS로 풀어 최적해가 par 구간 안에 드는 보드만 골라 `puzzles.js`를 다시 만듭니다. par별 상한을 둬 쉬운 par로 쏠리지 않게 합니다.

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/pages.yml`이 단위·E2E 테스트를 실행하고, 모두 통과하면 GitHub Pages에 배포합니다. 처음 한 번은 레포 **Settings > Pages > Source를 GitHub Actions로** 설정해야 합니다.

## 제한 사항

- 되돌리기와 힌트는 웹 버전에서 추가한 기능입니다 (원작에는 없음). 두 기능 모두 게임당 3회로 제한됩니다. 효과음은 없습니다.
- 서버 리더보드는 선택 사항이며 URL을 설정해야 동작합니다. 기록은 서버에서 재현 검증하지 않습니다(모드와 이동 횟수·시간 범위만 검사).

## 크레딧과 라이선스

- 원작: Rush Hour (ThinkFun, 1996). Palm OS 클론들로 널리 퍼진 고전 퍼즐의 웹 포팅입니다.
- 차량은 이미지 없이 CSS로 그립니다.
- 코드: [MIT License](LICENSE)
