---
layout: post
title: "결제가 수강과 알림을 몰라도 되게: 스프링 이벤트 발행과 구독"
date: 2026-12-17 18:00:00 +0900
categories: [Java]
tags: [Spring]
mermaid: true
---

## 들어가며 (Situation)

12/17 수업은 LMS(학습 관리 시스템) 도메인으로 **스프링 이벤트**를 실습했다. 시스템 요구사항은 한 줄이다.

> 강의를 수강할 때 결제가 완료되면 수강 신청이 된다.

전날 이벤트 스토밍 보드에 이 흐름을 이렇게 붙였다.

```mermaid
flowchart LR
    A[결제하기] --> B[결제 완료됨]
    B --> C[수강 승인하기]
    C --> D[수강 승인됨]
    B --> E[알림 보내기]
```

결제, 수강, 알림은 서로 다른 **바운디드 컨텍스트**다. 보드의 컨텍스트 맵에서 결제와 수강 관리 사이는 "Event"로 연결하기로 했다. 실습 프로젝트(`module01-spring-event`)는 이걸 세 단계로 나눠서 보여 준다.

| 섹션 | 방식 | 확인할 것 |
|------|------|-----------|
| section01 | 결제가 수강, 알림을 직접 호출 | 무엇이 문제인가 |
| section02 | `@EventListener`로 발행·구독 | 결합은 끊겼는데 트랜잭션은? |
| section03 | `@TransactionalEventListener` | 커밋 뒤에 실행하기 |

## 문제 상황 (Task)

수업에서 강조한 SW 개발 원칙은 **낮은 결합도, 높은 응집도**였다.

- 결합도: 한 모듈이 다른 모듈을 얼마나 알고 있는가. 낮을수록 한쪽을 고쳐도 다른 쪽이 덜 깨진다.
- 응집도: 한 모듈 안의 코드가 하나의 목적에 얼마나 모여 있는가. 높을수록 좋다.

결제 서비스가 "결제"만 하지 않고 수강 승인, 알림 발송까지 직접 부르면 둘 다 깨진다. 이 문제를 코드로 확인하고, 이벤트로 푸는 것이 이번 과제다.

## 해결 과정 (Action)

### 1. section01: 이벤트 없이 직접 호출하면

```java
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRepository paymentRepository;
    // 다른 컨텍스트에 대한 의존성
    private final EnrollmentService enrollmentService;
    private final NotificationSender notificationSender;

    @Transactional
    public Payment pay(Long enrollmentId, int amount) {
        Payment payment = paymentRepository.save(new Payment(enrollmentId, amount));
        enrollmentService.approve(enrollmentId);                     // 수강 컨텍스트 직접 호출
        notificationSender.send(amount + "원 결제가 완료되었습니다.");   // 알림 컨텍스트 직접 호출
        return payment;
    }
}
```

문제는 두 가지다.

1. **결합도**: 결제가 수강, 알림을 필드로 들고 있다. 결제 뒤에 할 일(포인트 적립, 강사 알림 ...)이 늘 때마다 결제 코드를 고쳐야 한다.
2. **하나의 트랜잭션**: 알림이 실패하면 결제와 수강 승인까지 롤백된다.

2번은 `.http` 파일로 직접 확인했다. 알림 시스템을 장애 모드로 바꾸고 결제하면 500이 나고, 결제 테이블에도 남지 않는다.

```http
### 알림 시스템 장애 모드 켜기
PUT http://localhost:8080/notification/fail-mode?enabled=true

### 결제하기 -> 500 : 알림 실패 때문에 결제까지 실패한다.
POST http://localhost:8080/payments?enrollmentId=2&amount=100000
```

알림 하나 못 보냈다고 결제가 취소되는 건 요구사항과 맞지 않는다.

### 2. section02: 이벤트를 발행하고 구독한다

결제는 자기 일(결제 저장)만 하고, "결제가 완료되었다"는 사실만 **발행**한다. 누가 받는지는 모른다.

```java
// 받는 쪽에 필요한 값만 담는다. 엔티티를 그대로 넘기면 다른 컨텍스트가 결제 내부 구조에 묶인다.
public record PaymentCompletedEvent(Long paymentId, Long enrollmentId, int amount) {
}
```

```java
private final ApplicationEventPublisher eventPublisher;   // 수강·알림 의존 대신 발행기만 의존

@Transactional
public Payment pay(Long enrollmentId, int amount) {
    Payment payment = paymentRepository.save(new Payment(enrollmentId, amount));
    eventPublisher.publishEvent(
            new PaymentCompletedEvent(payment.getPaymentId(), enrollmentId, amount)
    );
    return payment;
}
```

수강과 알림은 이 이벤트를 **구독**한다. 메서드 파라미터 타입이 곧 받을 이벤트다.

```java
@EventListener
@Order(1)   // 숫자가 작을수록 먼저 실행
public void approve(PaymentCompletedEvent event) {
    enrollmentService.approve(event.enrollmentId());
}
```

```java
@EventListener
@Order(2)
public void notifyStudent(PaymentCompletedEvent event) {
    notificationSender.send(event.amount() + "원 결제가 완료되었습니다.");
}

// SpEL 조건이 참일 때만 실행 : 15만원 이상이면 관리자에게도 알린다.
@EventListener(condition = "#event.amount >= 150000")
@Order(3)
public void notifyAdmin(PaymentCompletedEvent event) {
    notificationSender.send("[관리자] 고액 결제 - 결제 ID : " + event.paymentId() + " 특별 관리");
}
```

이제 관리자 알림을 추가해도 **결제 코드는 한 줄도 바뀌지 않았다.** 구독자를 하나 더 만들었을 뿐이다.

```mermaid
sequenceDiagram
    participant P as 결제 PaymentService
    participant C as 스프링 컨테이너
    participant E as 수강 리스너
    participant N as 알림 리스너
    P->>C: publishEvent(PaymentCompletedEvent)
    C->>E: approve() @Order(1)
    C->>N: notifyStudent() @Order(2)
    C->>N: notifyAdmin() @Order(3), 15만원 이상일 때만
```

#### 그런데 장애 모드로 다시 해 보면

같은 실험을 하면 **여전히 결제까지 롤백된다.** 콘솔 로그를 보면 이유가 나온다. `@EventListener`는 발행한 쪽과 **같은 스레드, 같은 트랜잭션**에서 동기로 실행된다. 코드의 결합은 끊었지만 트랜잭션은 아직 하나로 묶여 있다.

### 3. section03: 결제가 커밋된 뒤에 실행한다

`@TransactionalEventListener`는 발행한 트랜잭션의 **결과**에 맞춰 리스너를 실행한다. 결제 서비스 코드는 section02와 같고, 리스너만 바뀐다.

| phase | 실행 시점 |
|-------|-----------|
| `AFTER_COMMIT` (기본값) | 커밋에 성공한 뒤 |
| `AFTER_ROLLBACK` | 롤백된 뒤 |
| `AFTER_COMPLETION` | 커밋이든 롤백이든 끝난 뒤 |
| `BEFORE_COMMIT` | 커밋 직전, 같은 트랜잭션 안에서 |

```java
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
@Transactional(propagation = Propagation.REQUIRES_NEW)   // 새 트랜잭션에서 수강 승인
public void approve(PaymentCompletedEvent event) {
    enrollmentService.approve(event.enrollmentId());
}
```

#### 실습: `REQUIRES_NEW`를 빼면 조용히 사라진다

`@Transactional(REQUIRES_NEW)`를 주석 처리하고 다시 결제해 보는 실습이 있었다. "수강 승인됨" 로그는 찍히는데, `GET /enrollments`로 보면 수강 상태가 `APPLIED` 그대로다. 예외도 없다.

이유는 커밋 직후 시점에 있다. 커밋은 끝났지만 원래 트랜잭션의 자원(커넥션, 영속성 컨텍스트)은 아직 정리되지 않았다. 이때 `REQUIRED` 트랜잭션 메서드를 부르면 그 자원을 이어서 쓰게 되고, 변경이 DB에 반영되지 않는다. 그래서 리스너에 `REQUIRES_NEW`를 붙여 완전히 새 트랜잭션에서 승인한다.

> 수업 코드 주석에 따르면 스프링 6.1부터는 `@TransactionalEventListener`에 `@Transactional`을 붙일 때 `REQUIRES_NEW` 또는 `NOT_SUPPORTED`만 허용한다.

이제 장애 모드에서 결제하면 **200**이 오고, 결제와 수강 승인 모두 남는다. 알림 실패는 호출한 쪽에 전달되지 않고 로그로만 남는다.

### 4. API를 테스트하는 세 가지 방법

이번 실습은 `.http` 파일로 요청을 보냈다. 수업에서 정리한 방법은 세 가지다.

| 방법 | 특징 |
|------|------|
| Swagger | 코드에서 명세서를 만들고 화면에서 바로 호출 |
| Postman | 별도 앱, 팀원과 컬렉션을 공유해 공동 작업 |
| `.http` 파일 | IntelliJ에서 실행, 요청을 코드와 함께 Git으로 관리 |

`.http` 파일은 실습 순서(결제 → 장애 모드 → 결제 → 조회)를 파일 하나에 적어 두고 위에서부터 눌러 보면 돼서 편했다.

### 5. 바운디드 컨텍스트와 MSA

수업에서는 카카오톡 채팅을 예로 바운디드 컨텍스트 경계가 왜 중요한지 이야기했다. 경계를 나눠 두면 한 영역의 오류가 다른 영역으로 번지지 않게 설계할 수 있다.

이 생각을 서버 단위까지 밀고 간 것이 **MSA(Microservices Architecture)**다. 애플리케이션을 도메인 단위로 끊어서, 한 도메인의 오류가 다른 도메인으로 전파되는 것을 막는다.

| 구분 | 애플리케이션 하나 (모놀리식) | 애플리케이션 여러 개 (MSA) |
|------|---------------------------|---------------------------|
| 정보 교환 | 한 프로젝트라 도메인 간 교환이 원활 | 프로젝트가 나뉘어 직접 교환 불가 |
| 연결 방식 | 스프링 이벤트(이번 실습) | 이벤트 서버, 메시지 큐 |
| 난이도 | 낮음 | 높음, 구현 속도 느림, 비용 큼 |

MSA에서는 각 애플리케이션이 **이벤트 서버**를 통해 소통한다.

```mermaid
flowchart LR
    A[결제 서버] -- 결제 완료됨 발행 --> Q[(이벤트 서버 / 메시지 큐)]
    Q -- 구독 --> B[수강 서버]
    Q -- 구독 --> C[알림 서버]
```

1. 각 서버는 자기 일에 대한 정보를 이벤트 서버에 **발행**한다.
2. 이벤트 서버는 발행된 이벤트를 **저장**한다.
3. 그 이벤트를 **구독**하는 다른 서버들이 이 정보를 알게 된다.

이번 실습의 `publishEvent`와 `@EventListener`는 이 구조를 한 애플리케이션 안에서 작게 해 본 것이다. 우리가 지금 MSA를 구현하지는 않지만, 구조를 알고 있으면 도메인 경계를 나눌 때 도움이 된다.

## 결과 (Result)

| 섹션 | 결제 코드가 아는 컨텍스트 | 알림 장애 시 결제 |
|------|--------------------------|-------------------|
| section01 직접 호출 | 수강, 알림 | 롤백 (500) |
| section02 `@EventListener` | 없음 | 롤백 (500) |
| section03 `@TransactionalEventListener` | 없음 | 유지 (200) |

- 이벤트로 바꾸자 결제 서비스의 다른 컨텍스트 의존성이 **2개에서 0개**가 됐다. 관리자 알림을 추가할 때 결제 코드는 바뀌지 않았다.
- 결합을 끊는 것(section02)과 트랜잭션을 나누는 것(section03)은 **별개의 문제**였다.
- `AFTER_COMMIT` 리스너에서 DB를 바꾸려면 `REQUIRES_NEW`가 필요하다. 없으면 에러 없이 반영이 안 된다.

## 더 학습하면 좋은 개념

- **트랜잭션 전파(Propagation)** — `REQUIRED`와 `REQUIRES_NEW`의 차이를 알아야 `AFTER_COMMIT` 리스너에서 반영이 사라진 이유를 설명할 수 있다.
- **트랜잭셔널 아웃박스 패턴** — 커밋 뒤 이벤트 처리 중 서버가 꺼지면 이벤트가 사라진다. 이벤트를 DB에 같이 저장해 두는 방식이 다음 단계다.
- **메시지 브로커 (Kafka, RabbitMQ)** — MSA에서 "이벤트 서버" 자리에 들어가는 실제 도구다.
- **컨텍스트 맵** — 바운디드 컨텍스트끼리 어떤 관계(이벤트, 직접 호출 등)로 연결할지 정하는 DDD 도구다.

## 참고 자료

- [Spring Framework 문서 - Standard and Custom Events](https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html#context-functionality-events)
- [Spring Framework 문서 - Transaction-bound Events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html)
- [IntelliJ IDEA 문서 - HTTP Client](https://www.jetbrains.com/help/idea/http-client-in-product-code-editor.html)
