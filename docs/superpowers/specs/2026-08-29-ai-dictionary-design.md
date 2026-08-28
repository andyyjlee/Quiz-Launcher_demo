# AI 사전으로 단어장 생성하기 — 설계 문서

작성일: 2026-08-29
상태: 검토 대기 (구현 전)

---

## 1. 목표 (Destination)

Quiz Launcher에 **단어 하나를 입력하면 AI가 뜻·품사·예문을 만들어 단어장에 저장**하는 기능을 붙인다.
이 문서는 "무엇을 어떤 순서로 만들지"와 "Gemini에 보낼 프롬프트"를 확정하는 것이 목표다.
이 문서가 승인되면 곧바로 구현 계획(작업 단위 쪼개기)으로 넘어갈 수 있는 상태가 된다.

---

## 2. 용어 (Glossary)

| 용어 | 뜻 |
|---|---|
| **단어장 (WordList)** | 기존 개념. `{ id, name, words: Word[], language, ... }`. localStorage에 저장 |
| **AI 사전 화면** | 이번에 새로 만드는 전용 화면. 단어 입력 → 조회 → 저장까지 담당 |
| **조회 (lookup)** | 사용자가 단어 1개를 입력하고 AI 결과를 받아오는 행위 |
| **중계 함수 (`/api/define`)** | Vercel에서 도는 아주 작은 서버 코드. 브라우저 대신 Gemini를 호출하고, API 키를 숨긴다 |
| **단어 언어 (word language)** | 조회하는 단어 자체의 언어 (예: 일본어 `犬`). 기존 `WordList.language`와 같은 개념 |
| **앱 언어 (UI language)** | 앱 설정의 `lang` (`ko` / `en`). 뜻·품사·예문 번역이 이 언어로 나온다 |
| **pos** | `Word`에 새로 추가하는 자유 텍스트 품사 칸 (예: `"명사"`, `"verb"`) |

---

## 3. 확정된 결정 (Q1~Q11)

| # | 질문 | 결정 | 왜 |
|---|---|---|---|
| Q1 | API 키를 어디에 두나 | **공용 키 + Vercel 중계 함수 `/api/define` 1개.** 키는 Vercel 환경변수 `GEMINI_API_KEY` | 공용 키를 안전하게 지키는 유일한 방법. "백엔드 최소화" 범위 안 (파일 1개) |
| Q2 | 생성 단어를 어디에 저장 | **저장할 때마다 대상 단어장을 선택** (새로 만들기 / 기존 내 단어장에 추가) | 여러 주제별 단어장에 유연하게 넣고 싶음 |
| Q3 | 어떤 언어를 다루나 | **"단어 언어" 선택칸**(기존 목록 재사용). **뜻·품사·예문 번역은 앱 언어(ko/en)** | 자동 감지는 짧은 단어에서 자주 틀림. 명시 선택이 안전 |
| Q4 | 앱 어디서 여나 | **홈 화면에 새 메뉴 버튼 + 전용 화면** (`Screen` 타입에 값 하나 추가) | 업로드 화면은 이미 복잡. 성격이 다른 기능은 분리 |
| Q5 | 품사를 어떻게 저장 | **`Word`에 자유 텍스트 `pos?` 칸 신설.** 예문은 기존 `ex?` | 기존 `cat`은 일본어 JLPT용 고정값이라 다른 언어에 안 맞음. 데이터 분리가 깔끔 |
| Q6 | 중복 단어 재조회 | **대상 단어장에 이미 있으면 알림 + "덮어쓰기 / 취소"** | 실수로 같은 단어를 두 번 넣는 것 방지 |
| Q7 | 실패·한도 초과 시 | **입력칸 아래 인라인 메시지 + "다시 시도" 버튼.** "요청이 많아 잠시 후"(한도)와 "결과를 이해 못 함"(형식 오류) 구분 | 서버 없는 앱에 맞는 최소 처리. 대기열·오프라인 저장은 범위 밖 |
| Q8 | 키 발급·등록 | **사용자(YJ)가 직접 수행.** 이 문서에 체크리스트 제공 (10절) | 카드 불필요, 버튼 몇 번. 구현 전 한 번만 |
| Q9 | 저장 대상 규칙 | **대상 = 내 단어장 + "새 단어장"만** (기본 제공 JLPT N4 제외). **AI 단어장은 1개부터 저장 가능** (min-4 예외) | 기본 목록은 코드로 고정돼 있어 추가 관리 부담. 사전은 하나씩 자라야 함 |
| Q10 | AI에게 받을 항목 | **뜻(앱 언어) / 품사(앱 언어) / 예문(단어 언어) / 예문 번역(앱 언어)**. 발음·읽기·추가 뜻은 **안 받음** | 딱 필요한 것만. 프롬프트·파싱 단순 유지 |
| Q11 | 공용 쿼터 보호 | **조회 중 버튼 비활성 + 연속 조회 2초 간격 + 기기당 하루 상한**(localStorage 카운터, 기본 50회 제안) | 공용 키라 한 명이 몰아 쓰면 전체가 막힘 |

---

## 4. 시스템 구조 (조각들이 어떻게 맞물리나)

```
[AI 사전 화면 (React)]
  1. 사용자가 단어 입력 + 단어 언어 선택 + [조회]
  2. fetch POST /api/define  { word, wordLang, uiLang }
        |
        v
[/api/define  (Vercel 서버리스 함수)]
  3. 프롬프트 템플릿 조립 (7절)
  4. POST https://generativelanguage.googleapis.com/v1beta/models/<MODEL>:generateContent
       header: x-goog-api-key: GEMINI_API_KEY   <-- 키는 여기에만 있음
       body: systemInstruction + contents + generationConfig(responseSchema)
  5. Gemini 응답에서 JSON 문자열 꺼내 파싱 + 검증
  6. 정상 -> 200 { ok:true, meaning, pos, ex, exTrans }
     단어 아님 -> 422 { ok:false, reason:"not_a_word" }
     Gemini 429 -> 429 { reason:"quota" }
     파싱 실패 -> 502 { reason:"bad_response" }
        |
        v
[AI 사전 화면]
  7. 결과 카드 표시 (단어 / 뜻 / 품사 / 예문 / 예문 번역)
  8. 대상 단어장 선택 (새로 만들기 / 기존) -> [저장]
  9. storage 유틸로 해당 단어장에 Word 추가 (중복이면 덮어쓰기 확인)
```

**핵심 원리 하나만 기억하면 됨:** API 키는 브라우저에 절대 내려보내지 않는다. 브라우저는 우리 함수(`/api/define`)만 부르고, 그 함수만 Gemini를 부른다.

---

## 5. 데이터 모델 변경

### 5-1. `src/types/index.ts`

```ts
export interface Word {
  word: string
  reading?: string
  meaning: string
  meaningEn?: string
  cat?: Cat
  pos?: string        // ← 신설: 자유 텍스트 품사 (AI 사전이 채움)
  ex?: string
  exKo?: string        // ← 재사용: 예문 번역(앱 언어). 이름은 Ko지만 실제로는 "예문 번역"
}
```

- `pos?`는 **옵셔널**이라 기존 데이터·기존 화면에 영향 없음.
- 예문 번역은 새 칸을 또 만들지 않고 기존 `exKo`를 그대로 쓴다 (기본 JLPT 목록도 `exKo`에 한국어 번역을 넣어 쓰고 있음). 앱 언어가 영어일 때 영어 번역이 `exKo`에 들어가는 이름 불일치는 감수한다.

### 5-2. `src/utils/storage.ts` — 새 함수

```ts
// 특정 단어장에 단어 1개를 추가하거나(중복이면) 덮어쓴다.
// builtin 목록은 대상이 될 수 없다.
export function addWordToList(
  listId: string,
  word: Word,
  opts: { overwrite: boolean }
): { status: 'added' | 'overwritten' | 'duplicate' }

// AI 사전용 새 단어장 생성 (단어 1개부터 허용 — min-4 규칙 예외)
export function createListFromWord(name: string, language: string, first: Word): WordList
```

- 기존 `UploadScreen`의 `parsedWords.length < 4` 게이트는 **업로드 경로에만** 남기고, AI 사전 경로는 이 함수들로 우회한다.

---

## 6. 개발 로드맵

각 단계는 **무엇을 / 왜 필요한지 / 끝났다고 볼 기준**으로 적었다. 위에서 아래로 순서대로 진행한다.

### Phase 0 — 준비 (사용자 작업, 코딩 아님)

- **무엇**: Google AI Studio에서 무료 API 키 발급 → Vercel 프로젝트 환경변수에 `GEMINI_API_KEY`로 등록 (체크리스트는 10절).
- **왜**: 키가 없으면 중계 함수가 아예 동작하지 않는다. 제일 먼저 막힐 수 있는 지점이라 맨 앞에 둔다.
- **끝난 기준**: Vercel > Settings > Environment Variables에 `GEMINI_API_KEY`가 저장돼 있음.

### Phase 1 — 중계 함수 `/api/define`

- **무엇**: 프로젝트에 `api/define.ts` (Vercel 서버리스 함수) 1개 추가. 입력 `{ word, wordLang, uiLang }`을 받아 프롬프트를 조립하고 Gemini `generateContent`를 호출, 결과 JSON을 검증해 반환. 4절의 6번 분기(200/422/429/502)를 그대로 구현.
- **왜**: 화면보다 먼저 "데이터를 가져오는 통로"가 있어야 한다. 이게 되면 화면은 그냥 이 함수를 부르기만 하면 된다. 또 키 보안(Q1)의 핵심이 여기다.
- **끝난 기준**: 로컬 또는 배포 환경에서
  `curl -X POST .../api/define -d '{"word":"犬","wordLang":"ja","uiLang":"ko"}'`
  했을 때 `{ ok:true, meaning:"개", pos:"명사", ex:"...", exTrans:"..." }` 형태가 온다. 엉터리 입력(`"asdfgh"`)엔 422가 온다.

### Phase 2 — 데이터 모델 & 저장 유틸

- **무엇**: `Word`에 `pos?` 추가. `storage.ts`에 `addWordToList`, `createListFromWord` 추가. 기존 `fileParser`/`shuffle` 테스트 옆에 이 두 함수의 vitest 테스트 작성 (중복 처리, min-4 예외, builtin 거부).
- **왜**: 화면을 만들기 전에 "저장이 정확히 어떻게 되는가"가 확정돼야 화면 코드가 단순해진다. 저장 로직에 버그가 있으면 화면에서 찾기 어렵다.
- **끝난 기준**: `npm test` 통과. 새 함수 테스트가 중복 저장·덮어쓰기·새 리스트 생성 3가지를 커버.

### Phase 3 — AI 사전 화면 (UI)

- **무엇**:
  - `src/types/index.ts`의 `Screen`에 `'aidict'` 추가, `App.tsx`에 라우팅 한 줄, `LandingScreen`에 버튼 하나.
  - `src/components/screens/AiDictScreen.tsx` 신규:
    - 단어 입력칸 + 단어 언어 `<select>` (기존 `WORD_LANGUAGES` 재사용) + [조회] 버튼
    - 상태: `idle | loading | result | error`
    - 결과 카드: 단어 / 뜻 / 품사 / 예문 / 예문 번역
    - 대상 단어장: `<select>` (내 단어장 목록) + "새 단어장 만들기"(이름 입력 노출) + [저장]
    - 중복 시 확인 UI (Q6), 저장 성공 토스트
  - i18n 키 ko/en 양쪽 추가 (`src/i18n/index.ts`)
- **왜**: 사용자가 실제로 만지는 부분. 앞 단계들이 다 준비돼 있어야 이 화면이 "부르고 → 보여주고 → 저장" 3동작으로 끝난다.
- **끝난 기준**: 브라우저에서 단어 입력 → 조회 → 새 단어장으로 저장 → "단어장 선택" 화면에 그 단어장이 보이고 게임에 쓸 수 있다(4개 이상 모으면).

### Phase 4 — 쿼터 보호 & 마감

- **무엇**:
  - 조회 중 버튼 `disabled`, 마지막 조회로부터 2초 이내 재조회 차단.
  - `localStorage`에 `aidict_daily_v1 = { date, count }`. `count >= 50`이면 "오늘은 여기까지" 메시지 (숫자는 상수 하나로 빼서 나중에 조정).
  - 에러 문구 최종 카피 ko/en 확정.
- **왜**: 공용 키(Q1) + 무료 티어(분당·일일 한도)라, 보호 장치가 없으면 한 사람의 연타로 그날 전체가 막힌다.
- **끝난 기준**: 빠르게 여러 번 눌러도 2초에 1회로 제한되고, 카운터가 상한에 닿으면 조회가 막힌다.

### Phase 5 — 배포 & 문서

- **무엇**: Vercel 배포. 실제 무료 티어에서 분당/일일 한도 실측해 Phase 4 상수 조정. `PRODUCT.md` 원칙 3에 각주 추가: *"단어 정의 생성용 서버리스 함수 1개(`/api/define`)는 예외로 허용 — 계정·DB·동기화는 여전히 없음."* README에 `GEMINI_API_KEY` 필요함을 명시.
- **왜**: 문서(PRODUCT.md)와 실제 코드가 어긋나면 나중에 "서버 없다며?" 하고 헷갈린다. 제품 원칙을 의식적으로 갱신하는 단계.
- **끝난 기준**: 배포 URL에서 기능 동작 확인. PRODUCT.md·README 갱신 커밋.

### 의존 관계 (무엇이 무엇을 막나)

```
Phase 0 ──▶ Phase 1 ──▶ Phase 3 ──▶ Phase 4 ──▶ Phase 5
                        ▲
Phase 2 ────────────────┘
```

Phase 1과 Phase 2는 서로 독립이라 순서를 바꾸거나 병행해도 된다. Phase 3은 둘 다 끝나야 시작.

---

## 7. Gemini 프롬프트 템플릿 초안

`/api/define` 함수가 **자동으로 조립**한다. 사용자는 단어만 입력한다.
`{WORD_LANGUAGE}` = 단어 언어 이름(예: "Japanese"), `{UI_LANGUAGE}` = 앱 언어 이름(예: "Korean"), `{WORD}` = 사용자 입력.

### 7-1. System instruction (지시문)

```
You are a precise bilingual dictionary. You are given exactly ONE word or short
phrase in {WORD_LANGUAGE}. Produce a concise dictionary entry.

Rules:
- "meaning": the core meaning written in {UI_LANGUAGE}. One short line. If the word
  has a few common senses, join up to 3 of them with "; ".
- "partOfSpeech": the part of speech, written in {UI_LANGUAGE}
  (for example: 명사 / 동사 / 형용사 when {UI_LANGUAGE} is Korean).
- "example": ONE natural, everyday sentence in {WORD_LANGUAGE} that actually uses
  the given word. Keep it short (<= 15 words).
- "exampleTranslation": a faithful translation of "example" into {UI_LANGUAGE}.
- If the input is not a real word/phrase in {WORD_LANGUAGE}, or is gibberish,
  set "ok" to false and set every other field to an empty string "".
- Reply with ONLY the JSON object defined by the schema. No markdown, no comments.
```

### 7-2. User content

```
Word: {WORD}
```

### 7-3. `generationConfig.responseSchema` (JSON 강제)

```json
{
  "type": "object",
  "properties": {
    "ok":                 { "type": "boolean" },
    "meaning":            { "type": "string" },
    "partOfSpeech":      { "type": "string" },
    "example":            { "type": "string" },
    "exampleTranslation": { "type": "string" }
  },
  "required": ["ok", "meaning", "partOfSpeech", "example", "exampleTranslation"],
  "propertyOrdering": ["ok", "meaning", "partOfSpeech", "example", "exampleTranslation"]
}
```

### 7-4. Gemini로 보내는 실제 요청 본문 (예: 犬 / 일본어 / 한국어)

```
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent
Headers:
  x-goog-api-key: $GEMINI_API_KEY
  Content-Type: application/json
Body:
{
  "systemInstruction": { "parts": [{ "text": "<7-1 지시문, 언어 채워 넣은 것>" }] },
  "contents": [{ "role": "user", "parts": [{ "text": "Word: 犬" }] }],
  "generationConfig": {
    "responseMimeType": "application/json",
    "responseSchema": { /* 7-3 */ },
    "temperature": 0.2,
    "maxOutputTokens": 400
  }
}
```

- `temperature: 0.2` — 사전이므로 창의성보다 일관성.
- 응답 JSON 문자열은 `response.candidates[0].content.parts[0].text` 안에 들어온다. 함수가 이걸 `JSON.parse` 한다.

### 7-5. 결과 → `Word` 매핑

| Gemini 필드 | 저장 위치 (`Word`) |
|---|---|
| (입력) `{WORD}` | `word` (앞뒤 공백 제거) |
| `meaning` | `meaning` |
| `partOfSpeech` | `pos` |
| `example` | `ex` |
| `exampleTranslation` | `exKo` |
| `ok === false` | 저장 안 함. 화면에 "사전에서 찾을 수 없는 단어예요" |

### 7-6. 함수의 검증 규칙

1. Gemini HTTP 429/503 → 클라이언트에 **429 `quota`**.
2. `JSON.parse` 실패 또는 필수 필드 누락/타입 불일치 → **502 `bad_response`**.
3. `ok === false` → **422 `not_a_word`**.
4. 그 외 정상 → **200** + 매핑된 값.

---

## 8. Gemini API 연동 메모 (2026-08 조사)

- **엔드포인트**: `POST https://generativelanguage.googleapis.com/v1beta/models/<MODEL>:generateContent`, 인증은 헤더 `x-goog-api-key`.
- **구조화 출력**: `generationConfig.responseMimeType = "application/json"` + `generationConfig.responseSchema`(OpenAPI 스키마의 부분집합). `propertyOrdering`로 필드 순서를 고정하면 결과가 더 안정적.
- **모델 후보**: `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite` (가장 빠르고 저렴, 사전 조회에 충분). 정확한 최신 ID와 무료 티어 포함 여부는 구현 시 [AI Studio](https://aistudio.google.com/apikey)에서 확정.
- **무료 티어**: 카드/결제 계정 등록 없이 발급 가능. 정확한 분당(RPM)·일일(RPD) 한도는 모델·시점에 따라 바뀌므로 [AI Studio 대시보드](https://aistudio.google.com/rate-limit)에서 확인 (flash-lite 기준 대략 분당 10~15회, 일일 수백~1,500회 수준으로 보고됨).
- 무료 티어는 입력이 모델 학습에 쓰일 수 있음 → 사전 단어만 보내므로 민감정보 없음. 문제 없음.

---

## 9. 남은 결정 / 범위

### 확정됨 (구현 완료)

- **Gemini 모델 ID**: `gemini-2.5-flash-lite` (무료 티어 유효 확인: 15 RPM / 250k TPM / 1,000 RPD). `GEMINI_MODEL` 환경변수로 교체 가능.
- **하루 상한**: 기기당 50회 (`DAILY_LOOKUP_CAP`). 공유 키 1,000 RPD 대비 소규모 대상이라 여유. 연타 간격 4초(`MIN_GAP_MS`, ~15 RPM 대응).
- **에러 문구**: `src/i18n/index.ts`의 `aidict_err_*` / `aidict_quota_*` (ko/en) 확정.
- **"덮어쓰기"**: 기존 항목을 새 결과로 **전부 교체** (`addWordToList(..., { overwrite: true })`).

### 아직 확정 안 함 (지금 막지 않음)

- 결과 카드에서 저장 전 사용자가 뜻·예문을 손으로 고칠 수 있게 할지 (현재: 편집 없음, 덮어쓰기로 재생성).

### 범위 밖 (이번엔 안 함)

- 오프라인 저장 / 실패 요청 대기열.
- 기본 제공 JLPT N4 등 코드 고정 목록에 단어 추가.
- 발음·읽기(`reading`) / 추가 뜻 다수 / 유의어 / 반의어 필드.
- 단어 언어 자동 감지.
- 여러 단어 일괄 조회(붙여넣기 → 여러 개).
- 사용자별 개인 API 키 입력 (Q1에서 "공용 키 + 중계 함수"를 택하며 제외).
- 계정 / 서버 DB / 기기 간 동기화 (제품 원칙 3 유지).

---

## 10. 사용자(YJ)가 직접 할 일 — API 키 체크리스트

1. https://aistudio.google.com/apikey 접속, 구글 계정 로그인.
2. **"Create API key"** 클릭 → 생성된 키 문자열 복사 (한 번만 보여주므로 안전한 곳에 임시 저장).
3. Vercel 대시보드 → 이 프로젝트 → **Settings → Environment Variables**.
4. Name = `GEMINI_API_KEY`, Value = 복사한 키. Environments는 Production/Preview/Development 모두 체크 → **Save**.
5. (구현 후) 재배포되면 `/api/define`가 이 키를 읽어 동작.

> 이 키는 절대 프론트엔드 코드나 깃 저장소에 넣지 않는다. Vercel 환경변수에만 존재한다.

---

## 진행 현황 (2026-08-29)

- **Phase 1** (중계 함수) — 완료. `api/define.ts` + `src/lib/aiDictionary.ts` (+ 22 테스트).
- **Phase 2** (데이터·저장) — 완료. `Word.pos`, `createAiWordList`, `addWordToList` (+ 8 테스트).
- **Phase 3** (화면) — 완료. `AiDictScreen`, 홈 버튼, 라우팅, i18n, `src/lib/defineClient.ts` (+ 7 테스트).
- **Phase 4** (쿼터 보호) — 완료. `src/lib/aidictLimits.ts` (+ 8 테스트). 하루 50회 / 4초 간격.
- **Phase 5** (배포) — 진행 중. 모델 ID·상한 확정, `PRODUCT.md` 원칙 3 각주 추가 완료. Vercel 배포 후 실사용 확인 남음.

전체 96 테스트 통과, `tsc --noEmit` 통과, `npm run build` 통과.

### 코드 리뷰 반영 (2026-08-29)

- Gemini `503`(모델 과부하)도 `429`와 동일하게 `quota`로 매핑 (`interpretGeminiResult`).
- 연속 조회 4초 간격을 `localStorage`(`vocabgame_aidict_last_v1`)에 저장 → 화면을 나갔다 와도 유지 (`markLookup` / `lastLookupAt`, `AiDictScreen`이 사용).
- 단어 4개 미만 단어장은 `ListScreen`에서 플레이 버튼 대신 "N개 더 필요" 안내 (`list_too_few`).
- Gemini 호출(15s)·`/api/define` 호출(20s)에 `AbortController` 타임아웃 추가. 클라이언트 타임아웃은 별도 문구(`aidict_err_timeout`).
