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
