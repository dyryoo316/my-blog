---
layout: post
title: "API는 계약서다: GET·POST 요청 방식과 Swagger vs Postman"
date: 2026-12-15 11:00:00 +0900
categories: [Java]
tags: [API]
---

## 들어가며 (Situation)

12/15 수업은 API를 설계하고 문서로 공유하는 방법을 다뤘다. 필기의 첫 줄은 이것이었다.

> API란 **계약서**

프론트엔드와 백엔드가 "이 주소로, 이 방식으로 보내면, 이렇게 돌려준다"를 미리 약속해 두는 것이 API다. 약속이 정해져 있으면 양쪽이 서로를 기다리지 않고 각자 개발할 수 있다.

수업에서 예로 든 주소는 예매(reservation) 자원이었다.

```
/entity/reservations
```

수업에서 본 Swagger 명세서 화면이다. 설명에 "기획자, QA, 프론트, 백엔드 개발자들이 확인하는 명세서"라고 적혀 있다. 개발자끼리만 보는 문서가 아니라, 같은 기능을 다루는 모든 사람이 함께 보는 계약서라는 뜻이다.

![예매 API 명세서 Swagger 화면. response-controller 아래에 GET, PUT, DELETE /entity/reservations/{reservationNo} 와 GET, POST /entity/reservations 다섯 개의 엔드포인트가 있다]({{ site.baseurl }}/assets/images/2026-12-15-swagger-reservation-api.webp)

| 메서드 | 주소 | 의미 |
|--------|------|------|
| GET | `/entity/reservations` | 예매 목록 조회 |
| POST | `/entity/reservations` | 예매 생성 |
| GET | `/entity/reservations/{reservationNo}` | 예매 한 건 조회 |
| PUT | `/entity/reservations/{reservationNo}` | 예매 수정 |
| DELETE | `/entity/reservations/{reservationNo}` | 예매 삭제 |

이 글에서는 오전에 다룬 GET과 POST를 정리한다.

## 문제 상황 (Task)

- 같은 `/entity/reservations` 주소인데, **조회**와 **생성**은 어떻게 구분하는가?
- GET 요청에서 프론트는 조회 조건을 **어디에** 담아 보내는가?
- API 문서는 Swagger와 Postman 중 무엇으로 공유해야 하는가?

## 해결 과정 (Action)

### 1. GET: 조회 조건은 URL에 담는다

필기:

> GET의 경우 프론트에서는 **PK / QueryString Parameter**를 url에 포함시켜 요청하는 것이 대부분이다.

GET은 데이터를 **가져오는** 요청이라, 무엇을 가져올지를 URL로 알려 준다. 방법은 두 가지다.

| 방법 | 언제 | 예시 코드 |
|------|------|-----------|
| PK를 경로에 | 하나를 콕 집어 조회 | `GET /entity/reservations/1` |
| QueryString | 조건으로 걸러 목록 조회 | `GET /entity/reservations?date=2026-12-15` |

(표의 예시 주소는 이해를 돕기 위해 내가 만든 것이다.)

### 2. POST: 생성(create)

필기:

> POST는 create (생성 관련 method). 예매를 생성한다.

같은 `/entity/reservations`라도 POST로 보내면 **새 예매를 만든다**는 뜻이 된다. 주소는 자원(예매)을 가리키고, 무엇을 할지는 HTTP 메서드가 정한다.

| 메서드 | 주소 | 의미 |
|--------|------|------|
| GET | `/entity/reservations` | 예매 조회 |
| POST | `/entity/reservations` | 예매 생성 |

### 3. API 문서: Swagger vs Postman

필기:

> - swagger는 배포하지 않으면 로컬만 가능 : 우리 프로젝트 동기화는 가능
> - 포스트맨은 공동 작업 가능

| 도구 | 장점 | 한계 |
|------|------|------|
| Swagger | 우리 프로젝트 코드와 동기화된다 | 배포하지 않으면 로컬에서만 볼 수 있다 |
| Postman | 팀원과 공동 작업이 가능하다 | (수업에서 다루지 않음) |

## 결과 (Result)

- API는 프론트와 백엔드 사이의 **계약서**다.
- GET은 PK나 QueryString을 **URL에** 담아 조회하고, POST는 자원을 **생성**한다.
- 같은 주소라도 메서드에 따라 의미가 달라진다.
- 문서 도구는 상황에 따라 고른다. 코드와 맞춰 두려면 Swagger, 배포 전에 팀이 함께 쓰려면 Postman.

## 더 학습하면 좋은 개념

- **REST** — 주소는 자원을, 메서드는 행동을 나타내는 설계 방식이다. 같은 `/entity/reservations`가 메서드에 따라 의미가 바뀌는 이유가 여기서 나온다.
- **PathVariable vs RequestParam** — Spring에서 PK 경로 값과 QueryString 값을 받는 방법이다. 프론트가 URL에 담은 값을 백엔드가 어떻게 꺼내는지 연결해서 볼 수 있다.
- **멱등성(Idempotency)** — 같은 요청을 여러 번 보내도 결과가 같은지에 대한 개념이다. GET은 멱등이고 POST는 아니라서, POST를 두 번 보내면 예매가 두 건 생길 수 있다.
- **HTTP 상태 코드** — 조회 성공(200), 생성 성공(201), 없음(404)처럼 응답 결과를 약속하는 방법이다. 계약서에는 요청뿐 아니라 응답도 들어간다.

## 참고 자료

- [MDN - HTTP 요청 메서드](https://developer.mozilla.org/ko/docs/Web/HTTP/Methods)
- [MDN - 멱등성](https://developer.mozilla.org/ko/docs/Glossary/Idempotent)
- [springdoc-openapi 공식 문서](https://springdoc.org/)
