---
layout: post
title: "서버는 멀쩡한데 결제는 실패 중이라면? Actuator와 커스텀 메트릭으로 비즈니스 지표 세기"
date: 2026-12-22 12:40:00 +0900
categories: [Java]
tags: [Spring]
mermaid: true
---

## 들어가며 (Situation)

지난 수업까지 LMS의 결제 흐름을 이벤트, `@Async`, 캐시로 다듬었다. 12/22 수업의 질문은 그다음이다.

> 이 서버가 지금 잘 돌고 있는지 어떻게 아는가?

수업에서는 **정확한 지표가 있어야 판단의 근거를 도출할 수 있다**고 했다. 느낌으로 "요즘 느린 것 같다"고 말하는 대신 숫자를 보고 결정하자는 것이다. 이번 모듈의 목표도 한 줄이었다.

> 우리 서비스의 핵심 비즈니스 지표를 수집하라!

실습 프로젝트는 `16_Observability`의 `module01-actuator`와 `module02-metrics`다. 글에 나오는 숫자는 실습용 `.http` 파일에 적힌 **기대 결과**이고, 직접 측정한 성능 수치가 아니다.

## 문제 상황 (Task)

스프링 부트는 Actuator만 추가해도 메모리, CPU, 요청 수 같은 **시스템 지표**를 보여 준다. 하지만 그것만으로는 답할 수 없는 질문이 있다.

| 질문 | 기본 지표로 답할 수 있나? |
|------|---------------------------|
| 메모리를 얼마나 쓰고 있나? | O |
| `/courses` 요청이 몇 번 왔나? | O |
| **결제 도메인** API만 모아 보면 느린가? | X, 기본 지표에는 도메인 구분이 없다 |
| 외부 결제 시스템이 느려졌나? | X |
| **결제 성공률**은 얼마인가? | X, API는 202로 성공했는데 결제는 실패할 수 있다 |

그래서 풀어야 할 문제는 두 가지다.

1. 우리에게 필요한 지표를 **직접 만든다.**
2. 그 코드가 모든 API에 **반복되지 않게** 한다.

## 해결 과정 (Action)

### 1. Actuator: 서버 밖에서 서버 안을 보는 창

수업에서 정리한 Actuator의 주요 요소는 세 가지다.

| 요소 | 답하는 질문 |
|------|-------------|
| 지표 (Metric) | 얼마나 많이, 얼마나 오래 걸렸나? |
| 추적 (Trace) | 요청 하나가 어디를 거쳐 갔나? |
| 감사 (Auditing) | 누가 언제 무엇을 했나? |

이번 실습에서 다룬 것은 **지표**이고, 여기에 서버 상태(health)와 로그 레벨(loggers)을 함께 봤다.

#### 관리 포트를 따로 둔다

```yaml
management:
  server:
    port: 8081            # API는 8080, Actuator는 8081
  endpoints:
    web:
      exposure:
        include: health, metrics, loggers   # 보여 줄 것만 연다
  endpoint:
    health:
      show-details: always
```

Actuator에는 서버 내부 정보가 나온다. 그래서 사용자가 쓰는 API 포트와 분리해 외부에서 접근하지 못하게 한다. 이렇게 하면 `http://localhost:8080/actuator/health`는 404가 된다.

> 포트를 나누는 것만으로 차단되지는 않는다. 애플리케이션은 그대로 하나이고 **여는 포트만 둘**이다. 8081을 방화벽 등으로 사내망에만 열어야 비로소 외부에서 접근할 수 없다. `heapdump`, `shutdown`처럼 위험한 엔드포인트를 열지 않는 것도 같은 이유다.

#### health에 외부 시스템 상태 더하기

`/actuator/health`는 서버가 살아 있는지 알려 준다. 그런데 우리 서버는 살아 있어도 **외부 결제 시스템**이 다운되면 결제를 할 수 없다. 이 상태를 알리려고 `HealthIndicator`를 구현했다.

```java
@Component
@RequiredArgsConstructor
public class PaymentGatewayHealthIndicator implements HealthIndicator {

    private final PaymentGateway paymentGateway;

    @Override
    public Health health() {
        return paymentGateway.isFailMode()
                ? Health.down().withDetail("message", "외부 결제 시스템 거부").build()
                : Health.up().build();
    }
}
```

빈 이름 `paymentGatewayHealthIndicator`에서 `HealthIndicator`를 뗀 `paymentGateway`가 항목 이름이 된다. 항목이 **하나라도 DOWN이면 전체가 DOWN**이고 응답 코드는 503이다. 모니터링 도구는 이 503을 보고 알림을 보낼 수 있다.

#### 재시작 없이 로그 레벨 바꾸기

`loggers` 엔드포인트에 `POST` 요청을 보내면 운영 중인 서버의 로그 레벨이 바뀐다.

```http
POST http://localhost:8081/actuator/loggers/com.wanted.lms.payment
Content-Type: application/json

{"configuredLevel": "DEBUG"}
```

원인을 찾은 뒤에는 `{"configuredLevel": null}`로 되돌린다. DEBUG 로그는 양이 많다.

### 2. 첫 시도: 컨트롤러 안에서 시간을 잰다면

지표를 직접 만들 때 쓰는 것이 `MeterRegistry`다. 수업에서는 **지표 저장소**라고 설명했다. 이번에 쓴 지표 종류는 두 가지다.

| 종류 | 남기는 것 | 쓰는 곳 |
|------|-----------|---------|
| `Timer` | 횟수, 걸린 시간의 합, 최댓값 | API 응답 시간, 외부 시스템 호출 시간 |
| `Counter` | 횟수 (늘어나기만 한다) | 오류 수, 결제 완료 / 실패 수 |

가장 먼저 떠오르는 방법은 컨트롤러 메서드 안에 넣는 것이다. 수업에서도 여기서 시작했다가 주석으로 막았다.

```java
@GetMapping("/courses")
public List<Course> courses() {
//  Timer.Sample timer = Timer.start(meterRegistry);
    return courseRepository.findAll();
}
```

API가 하나면 괜찮지만, 모든 API를 재려면 같은 코드를 모든 메서드에 붙여 넣어야 한다. 그래서 나온 질문과 답이 이날의 핵심이다.

> Q. 모든 API마다 시간 지표를 수집하고 싶으면 어떻게 하면 좋을까?
>
> A. **모든 API**에서 동작하는 로직은 인터셉터, **특정 대상**에서만 동작하는 로직은 AOP.

### 3. 어디에서 잴 것인가: 인터셉터와 AOP

```mermaid
flowchart LR
    V[View / Front] -->|"req /courses"| F
    subgraph B[Backend Server]
        subgraph SC[Servlet Container]
            F[Filter] --> D[DispatcherServlet]
        end
        subgraph IC[IoC Container]
            I["Interceptor (필수)"] --> C[Controller]
            C --> A["AOP (선택)"]
            A --> S[Service]
            S --> R[Repository]
        end
        D --> I
    end
```

수업 그림에는 인터셉터에 **필수**, AOP에 **선택**이라고 적혀 있었다. 등록한 경로의 요청은 인터셉터를 반드시 거치고, AOP는 내가 고른 메서드에만 붙는다는 뜻으로 이해했다. 응답은 같은 길을 거꾸로 돌아 나간다.

실습에서는 지표마다 재는 위치가 달랐다.

| 위치 | 메트릭 | 무엇을 |
|------|--------|--------|
| 인터셉터 | `lms.api{domain, api, status}` | 모든 API의 요청 수와 시간 |
| AOP (`*Service`) | `lms.command{domain, command, exception}` | 서비스 메서드의 시간 |
| AOP (`@ExternalSystem`) | `lms.external{system, exception}` | 외부 시스템 호출 시간 |
| `@RestControllerAdvice` | `lms.api.errors{domain, status, exception}` | 오류 수 |
| 도메인 코드 (`PaymentService`) | `lms.payment.results{result}` | 결제 완료 / 실패 수 |

중괄호 안은 **태그**다. 같은 지표를 도메인별, 상태 코드별로 나눠 볼 수 있게 해 준다.

#### 인터셉터: 모든 API의 시간

```java
@Override
public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
    request.setAttribute(SAMPLE, Timer.start(meterRegistry));   // 시작
    return true;
}

@Override
public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
    if (!(handler instanceof HandlerMethod method)) {
        return;
    }
    Timer timer = Timer.builder("lms.api")
            .tag("domain", StringUtils.unqualify(method.getBeanType().getPackageName()))
            .tag("api", request.getMethod() + " " + request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE))
            .tag("status", String.valueOf(response.getStatus()))
            .register(meterRegistry);
    ((Timer.Sample) request.getAttribute(SAMPLE)).stop(timer);   // 끝
}
```

눈여겨본 점은 세 가지다.

- **시작 시간은 요청에 보관한다.** 인터셉터 빈은 하나를 모든 요청이 함께 쓴다. 필드에 두면 동시에 들어온 요청끼리 값이 섞인다.
- **`afterCompletion`에서 끝낸다.** 예외 처리까지 끝난 뒤라서 `@RestControllerAdvice`가 정한 409, 500 같은 상태 코드를 볼 수 있다.
- **태그에는 실제 주소가 아니라 경로 패턴을 넣는다.** `/payments/1`, `/payments/2`를 그대로 넣으면 결제가 생길 때마다 지표도 늘어난다. `/payments/{paymentId}`면 하나로 모인다.

#### AOP: 서비스 메서드와 외부 시스템

```java
@Around("within(com.wanted.lms..*Service)")   // Service로 끝나는 클래스의 모든 메서드
public Object command(ProceedingJoinPoint joinPoint) throws Throwable { ... }

@Around("@annotation(externalSystem)")        // @ExternalSystem을 붙인 메서드
public Object external(ProceedingJoinPoint joinPoint, ExternalSystem externalSystem) throws Throwable { ... }
```

두 메서드는 시간을 재는 공통 메서드 `record()`를 함께 쓴다.

```java
Timer.Sample sample = Timer.start(meterRegistry);
String exception = "none";
try {
    return joinPoint.proceed();   // 원래 메서드 실행
} catch (Throwable e) {
    exception = e.getClass().getSimpleName();
    throw e;                      // 기록만 하고 예외는 다시 던진다
} finally {
    sample.stop(Timer.builder(name).tags(tags).tags("exception", exception).register(meterRegistry));
}
```

`@ExternalSystem`은 직접 만든 어노테이션이다. 외부 시스템을 부르는 메서드에 붙이기만 하면 시간이 측정된다.

```java
@Async
@ExternalSystem("payment-gateway")
public CompletableFuture<Boolean> approve(Long paymentId, int amount) { ... }
```

AOP가 꼭 필요한 이유도 결제에서 드러난다. 결제를 마무리하는 `finish()`는 웹 요청이 아니라 **`@Async` 스레드**에서 실행된다. 인터셉터는 웹 요청만 보므로 이 메서드를 재지 못하지만, AOP는 잴 수 있다.

### 4. 오류를 제대로 세기: 500과 409는 다르다

정원이 가득 찬 강좌를 신청하면 module01에서는 500이 나왔다. 그런데 정원 초과는 서버 고장이 아니라 **정상적인 거절**이다. 이것까지 500으로 세면 진짜 장애가 묻힌다.

module02에서는 전역 예외 처리에서 상태 코드를 나누고, 같은 곳에서 오류 수를 센다.

```java
HttpStatus status = switch (e) {
    case IllegalStateException rejected -> HttpStatus.CONFLICT;     // 409 : 정책이 막았다
    case NoSuchElementException notFound -> HttpStatus.NOT_FOUND;   // 404 : 없는 강좌, 수강, 결제
    default -> HttpStatus.INTERNAL_SERVER_ERROR;                    // 500 : 진짜 서버 오류
};
meterRegistry.counter("lms.api.errors",
        "domain", domain, "status", String.valueOf(status.value()), "exception", e.getClass().getSimpleName()).increment();
```

이제 서버 오류율을 `5xx 오류 수 ÷ 전체 요청 수`로 계산할 수 있다.

### 5. 결제 실패는 도메인만 안다

결제 시스템이 결제를 거절하는 상황을 따라가 보면 이렇다.

```mermaid
sequenceDiagram
    participant U as 수강생
    participant C as PaymentController
    participant G as 결제 시스템 (@Async)
    participant S as PaymentService
    U->>C: POST /payments
    C->>S: start()
    C->>G: approve()
    C-->>U: 202 Accepted (API는 성공)
    G-->>S: 3초 뒤 거절 → finish(approved = false)
    S->>S: lms.payment.results{result=failed} +1
```

API는 202로 성공했고 예외도 없었다. 인터셉터도, 전역 예외 처리도 실패를 모른다. AOP도 메서드가 정상적으로 끝난 것만 본다. **"실패"의 뜻은 도메인만 안다.** 그래서 이 지표만은 서비스 코드에서 직접 센다.

```java
meterRegistry.counter("lms.payment.results", "result", approved ? "completed" : "failed")
        .increment();
```

이제 `completed ÷ (completed + failed)`로 **결제 성공률**을 구할 수 있다. 제목의 "서버는 멀쩡한데 결제는 실패 중"인 상황을 잡아내는 지표다.

### 6. 우리 프로젝트에 가져갈 것

수업에서는 `metrics` 폴더에 공통 코드를 모아 두었다.

| 파일 | 역할 |
|------|------|
| `ApiExceptionHandler` | 전역 예외 처리 |
| `ApiMetricsInterceptor` | 인터셉터 |
| `ExternalSystem` | 커스텀 어노테이션 |
| `MetricsAspect` | AOP |

팀 프로젝트에서도 전역 예외 처리나 공통 응답 형식처럼 **모두가 같이 쓰는 것부터 먼저 만들어야** 한다. 나중에 만들면 각자 만든 코드를 전부 고쳐야 한다. 반복되는 코드는 인터셉터나 AOP로 옮긴다.

## 결과 (Result)

| 상황 | 기본 Actuator | 커스텀 메트릭 적용 후 |
|------|---------------|------------------------|
| 도메인별 API 시간 | 도메인 태그 없음 | `lms.api`의 `domain` 태그 |
| 외부 결제 시스템 호출 시간 | 볼 수 없음 | `lms.external` (실습에서는 약 3초) |
| 정원 초과 | 500, 서버 오류로 집계 | 409, 서버 오류와 구분 |
| 결제 성공률 | 볼 수 없음 | `lms.payment.results`로 계산 |

- 시스템 지표는 Actuator가 주지만, **비즈니스 지표는 우리가 설계해야 한다.**
- 모든 API는 인터셉터, 고른 메서드는 AOP, 의미를 도메인만 아는 것은 도메인 코드에서 센다.
- 이날 수업의 핵심 키워드는 "구현 위주의 개발자가 아닌 **운영 위주의 개발자**가 되어야 한다"였다. 기능을 만든 뒤 잘 돌고 있는지 숫자로 확인하는 것까지가 개발이다.

지금은 `/actuator/metrics`를 직접 호출해야 숫자가 보인다. 다음에는 프로메테우스가 이 지표를 모으고, 그라파나가 화면으로 보여 준다.

```mermaid
flowchart LR
    A["App<br/>Actuator + 커스텀 지표"] -->|지표| P["프로메테우스 서버<br/>수집, 저장"]
    P -->|조회 결과| G["그라파나 서버<br/>대시보드"]
```

## 덧붙임: 스케일 업과 스케일 아웃

인프라를 다루는 **DevOps** 이야기가 나왔다. 서버가 버티지 못할 때 늘리는 방법은 두 가지다. **스케일 업**은 서버 한 대의 사양을 높이고, **스케일 아웃**은 서버 대수를 늘린다. 어느 쪽이 필요한지 판단하는 근거도 결국 지표다.

## 더 학습하면 좋은 개념

- **Prometheus와 PromQL** — 지표를 시간 순서로 저장하고 조회한다. "최근 5분 오류율"처럼 추세를 보려면 필요하다.
- **백분위 (p95, p99)** — 평균은 느린 소수의 요청을 가린다. 실습 설정의 `percentiles-histogram`이 이 계산을 위한 준비다.
- **태그 카디널리티** — 태그 값의 종류가 많아지면 지표 저장소가 감당하지 못한다. 경로 패턴을 넣은 이유를 더 깊이 이해할 수 있다.
- **분산 추적 (Micrometer Tracing)** — 이번에 다루지 않은 Trace다. 요청 하나가 여러 서버를 거칠 때 어디가 느린지 찾는다.
- **SLI / SLO** — 어떤 지표가 얼마 이상이어야 정상인지 정하는 방법이다. 결제 성공률 같은 지표를 알림 기준으로 바꿀 때 쓴다.

## 참고 자료

- [Spring Boot 문서 - Actuator Endpoints](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
- [Spring Boot 문서 - Monitoring and Management Over HTTP](https://docs.spring.io/spring-boot/reference/actuator/monitoring.html)
- [Spring Boot 문서 - Metrics](https://docs.spring.io/spring-boot/reference/actuator/metrics.html)
- [Spring Boot 문서 - Auditing](https://docs.spring.io/spring-boot/reference/actuator/auditing.html)
- [Micrometer 문서 - Timers](https://docs.micrometer.io/micrometer/reference/concepts/timers.html)
- [Spring Framework 문서 - Interception](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html)
- [Spring Framework 문서 - Aspect Oriented Programming](https://docs.spring.io/spring-framework/reference/core/aop.html)
- [Prometheus 문서 - Overview](https://prometheus.io/docs/introduction/overview/)
