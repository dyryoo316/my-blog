---
layout: post
title: "외부 결제 시스템이 느릴 때: @Async, 재시도, 스케줄러로 결제 흐름 지키기"
date: 2026-12-18 18:00:00 +0900
categories: [Java]
tags: [Spring]
mermaid: true
---

## 들어가며 (Situation)

12/18 수업은 **동기 방식의 한계**에서 출발했다. 동기 코드는 위에서 아래로 흘러간다. 앞줄이 끝나야 다음 줄이 실행된다.

수업 예시 요구사항은 이랬다.

> 상인회가 쿠폰을 발급하면 우리 서비스 모든 회원에게 쿠폰 발급 알림을 발송한다.

```java
public void 쿠폰발급() {
    쿠폰발급();   // 1줄
    알림발송();   // 2줄 -> 회원이 1억 명이라면?
}
```

회원이 1억 명이면 2줄이 끝날 때까지 쿠폰 발급 요청도 끝나지 않는다. 수업에서 제시한 해결책은 두 가지다.

1. **이벤트** 방식으로 알림과 쿠폰 도메인의 결합도를 낮춘다. (12/17에 다룬 내용)
2. 알림을 **별도의 스레드**에서 작업하게 분리한다. (오늘 다룬 내용)

실습은 `module02-async` 프로젝트로, LMS의 알림과 결제를 예로 들었다.

## 문제 상황 (Task)

이벤트 스토밍 보드에는 이런 Hot Spot(빨간 딱지)이 붙어 있었다.

> 결제 시스템 응답이 늦거나 실패하면 수강은 어떻게 되나요?

결제 시스템은 **외부 시스템**이다. 수업에서 정리한 고민거리는 세 가지다.

1. 외부 시스템은 우리가 컨트롤할 수 없다.
2. 외부 시스템이 다운되면?
3. 외부 시스템 요청이 몰려 응답이 지연되면?

비동기로 바꾸면 사용자를 기다리게 하지 않을 수 있다. 대신 새로운 문제가 생긴다. 수업 비유로는 이렇다.

> 일꾼들에게 작업을 나눠 주면 빠르다. 하지만 어떤 일꾼이 농땡이를 피우는지 감시할 수 없다.

동기 작업은 트랜잭션으로 묶으면 실패 시 함께 롤백된다. 비동기 작업은 **별도 스레드**에서 돌기 때문에 성공했는지 확실히 알기 어렵다. 그래서 비동기에서는 두 가지를 반드시 설계해야 한다.

1. **예외 처리**: 비동기 작업에서 예외가 나면 어떤 응답 구조를 가질지
2. **재시도 정책**: 실패하면 언제, 몇 번, 다시 할지

## 해결 과정 (Action)

### 1. @Async 기본: 알림을 다른 스레드로

`@EnableAsync`로 기능을 켜고, 메서드에 `@Async`를 붙인다. 알림 발송은 2초가 걸리게 만들어 두었다.

```java
@SpringBootApplication
@EnableAsync
public class Section01Application { ... }
```

```java
public void sendSync(String to) {
    sleep(2000);
    log.info("[알림] {} 에게 발송 완료", to);
}

@Async   // 프록시가 호출을 가로채 스레드 풀에 맡기고, 호출한 쪽은 바로 돌아간다.
public void sendAsync(String to) {
    sleep(2000);
    log.info("[알림] {} 에게 발송 완료", to);
}
```

| 요청 | 응답까지 | 알림을 보낸 스레드 |
|------|----------|-------------------|
| `POST /notifications/sync` | 약 2초 | 요청 스레드 `nio-8080-exec-N` |
| `POST /notifications/async` | 수 ms | `async-N` |

결과가 필요하면 `CompletableFuture`로 돌려받는다. 이메일과 문자를 동시에 보내고 `join()`으로 둘 다 기다리면 2초 + 2초가 아니라 **2초**에 끝난다.

```java
CompletableFuture<String> email = notificationService.send("이메일", to);
CompletableFuture<String> sms = notificationService.send("문자", to);
String result = email.join() + ", " + sms.join();   // join() : 결과가 나올 때까지 기다린다.
```

#### @Async에서 조심할 것 두 가지

| 상황 | 결과 | 이유 |
|------|------|------|
| `void` 메서드에서 예외 | 요청은 성공, 예외는 콘솔 로그에만 | 호출한 쪽은 이미 돌아갔다 |
| 같은 클래스 안에서 `sendAsync()` 호출 (self-invocation) | 2초씩 두 번, 4초 | 프록시를 거치지 않아 `@Async`가 동작하지 않는다 (`@Transactional`과 같은 이유) |

첫 번째가 앞에서 말한 "농땡이를 감시할 수 없다"의 실제 모습이다. 사용자는 성공 응답을 받았는데 알림은 실패했다.

#### 스레드 풀 설정

`@Async`는 스프링 부트가 만든 `ThreadPoolTaskExecutor`를 쓴다. 실습에서는 일부러 작게 잡았다.

```yaml
spring:
  task:
    execution:
      thread-name-prefix: async-
      pool:
        core-size: 2
        queue-capacity: 10
        max-size: 4
```

```mermaid
flowchart LR
    A[작업 도착] --> B{core 2개 여유?}
    B -->|Yes| C[바로 실행]
    B -->|No| D{큐 10칸 여유?}
    D -->|Yes| E[큐에서 대기]
    D -->|No| F{max 4개까지 여유?}
    F -->|Yes| G[스레드 추가해 실행]
    F -->|No| H[거절 TaskRejectedException]
```

| 요청 | 결과 |
|------|------|
| `/notifications/bulk?count=10` | 스레드 2개가 처리, 8건은 큐에서 대기 |
| `/notifications/bulk?count=20` | 큐가 차서 스레드 4개까지 늘고, 넘친 6건은 거절 |

설정하지 않으면 core 8개, 큐 무제한이다. 스레드는 늘지 않고 큐에 끝없이 쌓인다.

### 2. 결제 시스템을 비동기로 호출하기

결제 시스템(가짜)은 응답에 3초가 걸린다. 수강생을 3초 동안 기다리게 하지 않으려고 흐름을 나눴다.

```java
@PostMapping
@ResponseStatus(HttpStatus.ACCEPTED)   // 202 : 접수했고, 처리는 아직
public Payment pay(@RequestParam Long enrollmentId, @RequestParam int amount) {
    Payment payment = paymentService.start(enrollmentId, amount);   // 결제 시작됨 (REQUESTED, 커밋까지 끝)

    paymentGateway.approve(payment.getPaymentId(), payment.getAmount())   // @Async, 3초
            .thenAccept(approved -> paymentService.finish(payment.getPaymentId(), approved));

    return payment;   // 기다리지 않고 바로 응답
}
```

```mermaid
sequenceDiagram
    participant U as 수강생
    participant S as 우리 서버
    participant G as 결제 시스템 (외부)
    U->>S: POST /payments
    S->>S: 결제 시작됨 저장 (REQUESTED)
    S-->>U: 202 Accepted
    S->>G: approve() (async 스레드)
    G-->>S: 3초 뒤 승인 / 거절
    S->>S: 결제 완료됨 / 결제 실패됨 (COMPLETED / FAILED)
    U->>S: GET /payments/{id} (polling)
    S-->>U: 현재 상태
```

설계에서 눈여겨본 점:

- `start()`의 트랜잭션이 **커밋된 뒤에** 결제 시스템을 호출한다. 커밋 전에 다른 스레드가 조회하면 아직 저장되지 않은 결제라 찾을 수 없다.
- 결과는 `GET /payments/{paymentId}`로 다시 물어본다(polling).
- 결제 시작 → 결제 시스템 호출은 결제 컨텍스트 **안의** 일이라 이벤트를 쓰지 않았다.

수업에서는 다른 방식으로 **SSE(Server-Sent Events)**도 소개했다. 생성형 AI가 답을 한 글자씩 보여 주듯, 서버가 결과를 클라이언트에 밀어 주는 방식이다.

### 3. 재시도: 다시 해도 되는 실패만

결제 시스템 응답이 시간 초과되면 다시 시도한다. 스프링 7의 `@Retryable`을 썼다.

```java
@SpringBootApplication
@EnableAsync
@EnableScheduling        // @Scheduled
@EnableResilientMethods  // @Retryable
public class Section03Application { ... }
```

```java
@Async
@Retryable(includes = GatewayTimeoutException.class, maxRetries = 3, delay = 500, multiplier = 2)
public CompletableFuture<Boolean> approve(Long paymentId, int amount) { ... }
```

| 속성 | 의미 |
|------|------|
| `includes` | 이 예외일 때만 재시도. 다른 예외는 바로 실패 |
| `maxRetries = 3` | 첫 호출 제외 최대 3번, 총 4번 호출 |
| `delay = 500, multiplier = 2` | 0.5초 → 1초 → 2초로 간격을 늘린다 (지수 백오프) |

간격을 늘리는 이유는 이미 힘든 외부 시스템에 요청을 쏟아붓지 않기 위해서다.

#### 재시도할 실패 vs 재시도하지 않을 실패

| 실패 종류 | 예 | 재시도 |
|-----------|----|--------|
| 일시적 장애 | 응답 시간 초과, 연결 끊김 | O, 잠시 뒤 성공할 수 있다 |
| 업무상 거절 | 카드 한도 초과 | X, 몇 번 해도 결과가 같다 |

#### 멱등성: 두 번 결제되면 안 된다

응답 시간 초과는 "실패"가 아니라 "**결과를 모름**"이다. 결제 시스템은 이미 승인했을 수도 있다. 그대로 재시도하면 두 번 결제될 수 있다.

그래서 `paymentId`를 멱등 키로 보내고, 결제 시스템은 이미 처리한 `paymentId`면 처음 결과를 그대로 돌려준다.

```java
// 같은 paymentId 는 한 번만 처리한다.
boolean approved = results.computeIfAbsent(paymentId, id -> !rejectMode);
```

우리 쪽 `Payment`도 같은 원칙을 지킨다. 재시도와 스케줄러가 같은 결제를 두 번 반영해도 결과가 바뀌지 않도록 `REQUESTED`일 때만 상태를 바꾼다.

```java
public void finish(boolean approved) {
    if (status != Status.REQUESTED) {
        return;
    }
    this.status = approved ? Status.COMPLETED : Status.FAILED;
}
```

재시도를 다 써도 응답이 없으면 실패로 단정하지 않고 `REQUESTED`로 남겨 둔다.

```java
.exceptionally(e -> {
    log.warn("[결제] 재시도 모두 실패 -> REQUESTED 로 두고 스케줄러가 다시 확인한다.");
    return null;
});
```

### 4. 스케줄러: 나중에 다시 확인하기

`@Retryable`은 "지금" 몇 초 안에 다시 해 보는 것이다. 그래도 안 되거나 서버가 꺼지면 결제는 `REQUESTED`로 남는다. 이런 결제를 주기적으로 찾아서 결제 시스템에 결과를 **조회**해 마무리한다.

```java
@Scheduled(fixedDelay = 5000)   // 이전 실행이 끝나고 5초 뒤
@Transactional
public void recheckRequestedPayments() {
    // 15초 = 재시도에 걸리는 최대 시간보다 넉넉하게. 재시도 중인 결제를 건드리지 않기 위해서다.
    List<Payment> payments = paymentRepository.findByStatusAndRequestedAtBefore(
            Payment.Status.REQUESTED, LocalDateTime.now().minusSeconds(15));

    for (Payment payment : payments) {
        Boolean approved = paymentGateway.findResult(payment.getPaymentId());
        // 결제 시스템에 기록이 없다 = 요청이 도착하지 않았다 = 돈이 빠져나가지 않았다 -> 실패
        payment.finish(Boolean.TRUE.equals(approved));
    }
}
```

> `findResult()`는 기록이 없으면 `null`을 돌려준다. `finish(boolean)`에 `null`을 그대로 넘기면 언박싱하다가 `NullPointerException`이 난다. 그래서 `Boolean.TRUE.equals(approved)`로 `null`을 실패로 바꿔서 넘겼다.

| 실행 주기 | 의미 |
|-----------|------|
| `fixedDelay = 5000` | 이전 실행이 **끝나고** 5초 뒤. 작업이 길어져도 겹치지 않는다 |
| `fixedRate = 5000` | 이전 실행이 **시작하고** 5초마다 |
| `cron = "0 0 3 * * *"` | 매일 새벽 3시처럼 정해진 시각 (초 분 시 일 월 요일) |

수업에서는 스케줄러를 "정산처럼 **해야 하는 일**을 알아서 실행하는 것"으로 설명했다. 예를 들어 CRM에서 매월 실적을 보고 싶다면, 버튼을 누르지 않아도 정해진 날에 집계가 돌게 만들 수 있다.

주의할 점도 있다.

- 스케줄러 스레드는 기본 1개(`scheduling-1`)다. 작업 하나가 오래 걸리면 다른 `@Scheduled` 작업도 밀린다. `spring.task.scheduling.pool.size`로 늘릴 수 있다.
- 서버를 여러 대 띄우면 모든 서버에서 동시에 실행된다. 실무에서는 ShedLock 같은 도구로 한 서버만 실행하게 한다.

```mermaid
flowchart TD
    A[결제 시작됨 REQUESTED] --> B[결제 시스템 호출 @Async]
    B -->|승인| C[COMPLETED]
    B -->|거절| D[FAILED]
    B -->|시간 초과| E[@Retryable 0.5s, 1s, 2s]
    E -->|성공| C
    E -->|4번 모두 실패| F[REQUESTED로 남김]
    F --> G[@Scheduled 5초마다 15초 넘은 결제 조회]
    G -->|기록 true| C
    G -->|기록 false 또는 없음| D
```

### 5. 우리 모듈에 반영해 볼 점

수업 마지막에 프로젝트에 적용해 볼 것으로 두 가지가 나왔다.

- **활성화된 프로파일**: 프로파일은 설정 파일을 뜻한다. 개발, 운영, 테스트 환경의 설정을 분리해 두면 실행할 때마다 다른 환경을 적용할 수 있다.
- **부하 테스트**: 배포 후 AWS에서 부하 테스트를 할 때도 운영용 yaml을 따로 둔다. 운영 서버는 사용자가 쓰는 곳이라 개발자가 실험하면 안 된다.

## 결과 (Result)

| 상황 | 동기 | 비동기 적용 후 |
|------|------|----------------|
| 알림 1건 발송 응답 | 약 2초 | 수 ms |
| 이메일 + 문자 발송 | 약 4초 | 약 2초 (`CompletableFuture`) |
| 결제 요청 응답 | 결제 시스템 3초 대기 | 즉시 202 |
| 결제 시스템 일시 장애 | 실패 | 재시도로 `COMPLETED` |
| 재시도로도 안 될 때 | 실패 | 스케줄러가 기록을 조회해 정리 |

- 비동기는 빠르지만 **성공 여부를 확실히 알 수 없다.** 예외 처리와 재시도 정책을 같이 설계해야 한다.
- 시간 초과는 실패가 아니라 "모름"이다. 그래서 **멱등성** 없이 재시도하면 위험하다.
- 바로 재시도(`@Retryable`)와 나중에 재시도(`@Scheduled`)는 역할이 다르다.

## 더 학습하면 좋은 개념

- **서킷 브레이커** — 외부 시스템이 계속 실패하면 아예 호출을 잠시 끊는 패턴이다. 재시도만으로는 장애 난 시스템에 부담을 계속 준다.
- **메시지 큐 기반 비동기 처리** — `@Async`는 메모리에서 기다리므로 서버가 꺼지면 작업이 사라진다. 큐에 넣으면 재시작 뒤에도 이어서 처리할 수 있다.
- **SSE와 WebSocket** — polling 대신 서버가 결과를 밀어 주는 방법이다. 결제 결과를 즉시 화면에 보여 줄 때 쓸 수 있다.
- **분산 락 (ShedLock)** — 서버를 여러 대 띄웠을 때 스케줄러가 한 곳에서만 돌게 하는 방법이다.
- **Spring Profile** — `application-dev.yaml`, `application-prod.yaml`처럼 환경별 설정을 나누는 공식 방법이다.

## 참고 자료

- [Spring Framework 문서 - Task Execution and Scheduling](https://docs.spring.io/spring-framework/reference/integration/scheduling.html)
- [Spring Framework 문서 - Resilience Features (@Retryable)](https://docs.spring.io/spring-framework/reference/core/resilience.html)
- [Spring Boot 문서 - Task Execution and Scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
- [Spring Boot 문서 - Profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html)
- [MDN - Server-sent events](https://developer.mozilla.org/ko/docs/Web/API/Server-sent_events)
