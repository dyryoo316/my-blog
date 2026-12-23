---
layout: post
title: "대시보드는 초록불인데 요청의 75%가 실패했다: Prometheus, Grafana, k6로 근거 모으기"
date: 2026-12-23 11:50:00 +0900
categories: [Java]
tags: [Spring]
mermaid: true
---

## 들어가며 (Situation)

수업에서 이런 상황을 가정했다. 개인 발표에서 이렇게 말한다.

> "저는 메뉴 조회 시 Cache를 사용해서 성능을 개선했습니다!"

그러면 바로 질문이 들어온다.

- 캐시를 도대체 **왜** 썼어요?
- **이전 성능이 어땠길래** 캐시를 도입한 거예요?

"이 기술을 썼다"는 말만으로는 답이 되지 않는다. 쓰기 전과 후의 숫자, 즉 **근거**가 있어야 한다. 이번 수업은 그 근거를 모으는 도구를 다뤘다.

제품 개발 과정에서 보면 이 이야기는 마지막 두 단계에 걸쳐 있다.

| 단계 | 하는 일 |
|------|---------|
| 1. 기획 | 문제 정의, 요구사항 정의, PRD |
| 2. 설계 | DB 설계, 요구사항 명세, 이벤트 스토밍, API 명세 |
| 3. 구현 | API 명세서를 기반으로 프론트, 백엔드 구현 |
| 4. 검증 & QA | 구현 결과 검증, 테스트 코드, **부하 테스트** |
| 5. 운영 & 유지보수 | 실제 유저 활동 확인, 오류 파악, **관측** |

4단계까지 끝나면 사용자에게 공개할 수 있는 상태다. 그 뒤에 서버 안에서 무슨 일이 일어나는지 밖에서 알 수 있는 성질을 **Observability**(관측 가능성)라고 한다.

실습 프로젝트는 `16_Observability`의 `module03-prometheus-grafana`다.

## 문제 상황 (Task)

[지난 글]({{ site.baseurl }}{% post_url 2026-12-22-spring-actuator-custom-metrics %})에서 Actuator와 커스텀 메트릭으로 지표를 만들었다. 그런데 문제가 두 개 남았다.

| 문제 | 왜 문제인가 | 해결 |
|------|-------------|------|
| 지표를 `/actuator` 엔드포인트로 하나씩 확인한다 | 읽기 어렵고, 지금 값만 보여서 좋은지 나쁜지 판단하기 어렵다 | **Prometheus**에 쌓고 **Grafana**로 시각화 |
| 준비는 끝났는데 **실제 유저가 없다** | 그래프에 그릴 데이터가 없다 | 유저가 있다고 가정한 시나리오로 **k6** 부하 테스트 |

## 해결 과정 (Action)

### 1. Prometheus: 지표를 시간과 함께 쌓는다

**Prometheus**는 메트릭을 **시계열**로 저장한다. 값만 저장하지 않고 "언제의 값인지"를 함께 남긴다는 뜻이다. 그래서 "지금 몇이다"를 넘어 "언제부터 나빠졌다"를 볼 수 있다.

![Prometheus의 원리. 애플리케이션 안에서 CPU, JVM, 커넥션 풀, 커스텀 지표를 Micrometer 표준 방식으로 측정하고, JMX 구현체와 Prometheus 구현체가 각 도구의 형식으로 바꾼다. Prometheus는 /actuator/prometheus를 5초마다 요청해 가져가고 시각과 함께 저장한다]({{ site.baseurl }}/assets/images/2026-12-23-prometheus-principle.svg)

그림에서 눈여겨볼 점은 두 가지다.

- **측정과 전달이 나뉘어 있다.** 코드는 Micrometer라는 표준에만 의존하고, 도구에 맞는 형식으로 바꾸는 일은 구현체가 한다. JDBC 코드는 그대로 두고 드라이버만 바꾸는 것과 비슷하다. 그래서 지난 모듈의 측정 코드를 고칠 필요가 없었다.
- **앱이 보내는 것이 아니라 Prometheus가 가져간다(pull).** 앱은 `/actuator/prometheus`를 열어 두기만 한다.

설정은 세 곳만 바꾸면 된다.

```groovy
// build.gradle : ① Prometheus 구현체를 더한다
runtimeOnly 'io.micrometer:micrometer-registry-prometheus'
```

```yaml
# application.yaml : ② 엔드포인트를 연다
management:
  endpoints:
    web:
      exposure:
        include: health, metrics, loggers, prometheus
```

```yaml
# prometheus.yml : ③ 어디에서 가져갈지 알려 준다
global:
  scrape_interval: 5s        # 수업용. 기본값은 1분이다

scrape_configs:
  - job_name: lms
    metrics_path: /actuator/prometheus
    static_configs:
      - targets: ["localhost:8081"]   # API 포트 8080이 아니라 관리 포트
```

`application.yaml`은 우리 앱의 환경을, `prometheus.yml`은 Prometheus의 환경을 구성한다. 앱과 Prometheus는 **서로 다른 서버**라서 설정 파일도 따로다.

#### 같은 지표인데 이름이 다르다

Prometheus에서 `lms.api`를 검색하면 나오지 않는다. 형식이 바뀌면서 이름도 바뀌기 때문이다.

| 코드 (Micrometer) | Prometheus | 규칙 |
|-------------------|------------|------|
| `lms.api` (Timer) | `lms_api_seconds_count`, `_sum`, `_max`, `_bucket` | `.`이 `_`로 바뀌고 단위가 붙는다 |
| `lms.payment.results` (Counter) | `lms_payment_results_total` | Counter는 `_total`이 붙는다 |

### 2. Grafana: 숫자를 판단할 수 있는 화면으로

Grafana는 데이터를 저장하지 않는다. Prometheus에 물어보고 그 답을 그린다. 처음에는 `process_cpu_usage` 지표를 골라 패널을 하나 직접 만들어 봤다.

![Grafana 패널 편집 화면. 데이터 소스로 prometheus를, 메트릭으로 process_cpu_usage를 골라 히스토그램을 그렸다]({{ site.baseurl }}/assets/images/2026-12-23-grafana-first-panel.webp)

그다음 수업에서 받은 `lms-dashboard.json`을 Import해 LMS 운영 대시보드를 띄웠다. 대시보드는 위에서 아래로 갈수록 자세해진다.

| 줄 | 답하는 질문 |
|----|-------------|
| 1. 한눈에 보기 | 지금 괜찮은가? |
| 2. API | 수강생이 느끼는 요청, 오류, 응답 시간은 어떤가? |
| 3. 결제 | 비즈니스는 잘 되고 있는가? |
| 4. 시간 | 우리 코드, 외부 시스템, DB 중 어디서 시간을 쓰나? |
| 5. 자원 | 스레드, 메모리, CPU 중 무엇이 먼저 차나? |

아래는 부하를 주기 전의 5번 줄이다. 결제가 없으니 스레드와 큐는 0이고, 힙 메모리만 조금씩 쌓인다.

![부하를 주기 전 자원 패널. @Async 스레드와 큐는 0, 힙 메모리는 약 38MiB에서 94MiB로 계단처럼 증가, 서버 CPU 사용률은 0%에 가깝고 경고와 오류 로그는 없다]({{ site.baseurl }}/assets/images/2026-12-23-grafana-resource-panels.webp)

패널은 **PromQL**이라는 질의문으로 값을 가져온다. 예를 들어 결제 성공률은 이렇게 구한다.

```promql
sum(rate(lms_payment_results_total{result="completed"}[5m]))
  / sum(rate(lms_payment_results_total[5m]))
```

Counter는 계속 늘어나기만 하는 값이다. 그래서 그대로 그리지 않고 `rate()`로 **초당 얼마나 늘었는지**를 본다.

### 3. 여러 서버는 어떻게 소통하나

수업에서 강조한 것은 문법 암기보다 **서버들이 유기적으로 어떻게 소통하는지** 이해하는 것이었다. 프로젝트에 넣으면 전체 구조는 이렇다.

![수업에서 그린 프로젝트 구조. Front Server(Next 3000, React 5173), Back Server(Spring 8080), DB Server(MySQL 3306)가 요청과 응답을 주고받고, Back Server에서 FastAPI와 Prometheus Server(9090)로, Prometheus에서 Grafana Server(3000)로 화살표가 이어진다. Next와 Grafana의 3000에 빨간 표시와 함께 Next 서버 포트 변경 해야됨이라고 적혀 있다]({{ site.baseurl }}/assets/images/2026-12-23-project-server-structure.webp)

파란 화살표는 **지표가 흘러가는 방향**이다. 요청은 반대로 Prometheus가 앱에, Grafana가 Prometheus에 보낸다.

여기서 문제가 하나 보인다. **Next와 Grafana의 기본 포트가 둘 다 3000이다.** 같은 주소의 같은 포트는 한 프로세스만 쓸 수 있어서 둘을 함께 띄울 수 없다. 수업에서는 Next의 포트를 바꾸기로 했다.

```bash
next dev -p 3001
```

포트를 바꾸면 백엔드 CORS 설정에 적어 둔 프론트 주소도 함께 바꿔야 한다.

### 4. 유저가 없으면 만든다: k6와 SLO

부하 테스트 도구로는 JMeter(Java), k6(JavaScript), Locust(Python)를 소개받았다. 수업에서는 가장 많이 쓰인다고 한 **k6**를 사용했다. 스크립트를 JavaScript로 쓰기 때문에 프론트엔드를 배운 상태에서 읽기도 쉬웠다.

#### 목표부터 정한다

부하를 주기 전에 "얼마면 괜찮은지"를 정해야 결과를 판정할 수 있다. 이 목표가 **SLO**(Service Level Objective)다. 실습 스크립트의 SLO는 세 가지다.

```js
const STEPS = [5, 10, 20, 40];   // 동시 사용자를 점진적으로 늘린다

const SLO = {
  payment: 5000,   // 결제하기 → 결과 확인 p95 5초
  failed: 0.01,    // 실패한 요청 1% 미만
  list: 300,       // 강좌 목록 p95 0.3초
};
```

가상 유저 한 명은 실제 수강생처럼 움직인다.

```mermaid
flowchart LR
    A[강좌 목록] --> B[강좌 상세 2번] --> C[수강 신청] --> D["결제하기 (202)"] --> E[1초마다 결과 조회]
    C -.->|201이 아니면| A
```

#### 왜 평균이 아니라 p95인가

p95는 요청 100개를 빠른 순서로 세웠을 때 95번째의 시간이다. 바꿔 말하면 **가장 느린 5%가 시작되는 지점**이다. 예를 들어 100명 중 95명은 0.1초, 5명은 10초를 기다렸다고 하자.

| 지표 | 값 | 알 수 있는 것 |
|------|-----|---------------|
| 평균 | 약 0.6초 | 실제로 0.6초를 겪은 사람은 아무도 없다 |
| 중앙값(p50) | 0.1초 | 보통 유저의 경험 |
| p99 | 10초 | 느린 유저의 경험 |

평균은 일부 큰 값에 끌려가고, 정작 느린 유저가 있다는 사실은 가린다. 그래서 **고점을 높이기보다 저점을 끌어올리는 것**, 즉 p95와 p99를 줄이는 것이 중요하다고 배웠다.

### 5. 돌려 봤더니: 초록불인데 결제가 없다

`k6 run k6\lms.js`로 8분 31초 동안 부하를 줬다. 시작하고 몇 분 뒤의 대시보드다.

![부하 테스트 중인 LMS 운영 대시보드. 서버 UP, 초당 요청 10.0, 5xx 오류율 0.0%, API p95 4.24ms는 정상 색이지만 결제 성공률 칸은 빨간색으로 결제 없음이다. 분당 오류 그래프에는 404 NoSuchElementException이 400건 넘게 쌓였다]({{ site.baseurl }}/assets/images/2026-12-23-grafana-lms-dashboard.webp)

서버는 `UP`, 5xx 오류율은 0.0%, p95는 4.24ms다. 여기까지만 보면 아주 빠르고 건강한 서버다. 그런데 결제 성공률 칸만 빨간색으로 "**결제 없음**"이라고 말한다. k6의 결과는 더 분명했다.

| 항목 | 결과 |
|------|------|
| 보낸 요청 | 17,852건 (초당 평균 34.9건) |
| 강좌 목록 p95 | 6~7ms (SLO 300ms 지킴) |
| 실패한 요청 | **75.0%** (SLO 1% 어김) |
| 결과를 확인한 결제 | **0건** |

#### 대시보드로 원인 좁히기

1. **분당 오류** 패널에 `404 course`, `404 enrollment`의 `NoSuchElementException`만 있다. 없는 강좌를 찾고 있다는 뜻이다.
2. **API별 요약** 표에서 `GET /courses/{courseId}`의 오류 비율이 100%다. 가끔 실패하는 것이 아니라 **전부** 실패한다. 부하와는 상관없다.
3. k6 스크립트는 `COURSE_IDS = [6, 7, 8, 9, 10]`으로 요청한다. 이 강좌들은 `sql/lms-observability-script.sql`을 실행해야 생긴다.

실패율이 하필 75.0%인 이유도 설명된다. 가상 유저는 한 바퀴에 목록 1번, 상세 2번, 신청 1번을 요청한다. 목록만 성공하고 신청에서 멈추니 **4건 중 3건 실패**다. 동시 사용자가 5명이든 40명이든 똑같이 75.0%였다.

즉 이 결과는 서버의 한계가 아니라 **테스트 데이터가 준비되지 않은 것**이다. 보고서에는 "5명부터 SLO를 어겼다"고 나오지만, "우리 서버는 5명도 못 버틴다"고 읽으면 틀린다.

#### 왜 초록불이었나

- 5xx 오류율은 서버 오류만 센다. 404는 여기에 들어가지 않는다.
- p95는 응답이 성공인지 묻지 않는다. **빠르게 실패해도 빠른 응답**이다.
- 결제 성공률은 도메인 코드에서 직접 센 지표라서 "결제가 한 건도 없다"는 사실을 드러냈다.

지난 글에서 비즈니스 지표를 따로 만든 이유를 이번에 직접 확인한 셈이다.

## 결과 (Result)

| 항목 | 엔드포인트로 볼 때 | Prometheus + Grafana |
|------|--------------------|----------------------|
| 보는 방법 | 지표마다 주소를 호출 | 한 화면 |
| 시간 | 지금 값만 | 5초 간격으로 쌓인 추이 |
| 판단 | 숫자만 있다 | 기준에 따라 색이 바뀐다 |

아직 **이 서버가 몇 명까지 버티는지는 답하지 못했다.** 결제가 0건이라 가장 느릴 것으로 예상한 구간을 재지 못했기 때문이다. DB를 초기화하고 다시 재야 한다. 예상 병목은 결제를 처리하는 `@Async` 스레드 풀이다. 스레드는 최대 8개, 큐는 20개인데 결제 한 건에 3초가 걸린다.

배운 점은 이렇다.

- **지표 하나만 보고 판단하지 않는다.** 응답 시간, 오류, 비즈니스 지표를 함께 봐야 한다.
- **부하 테스트도 검증이 필요하다.** 숫자를 읽기 전에 시나리오가 끝까지 돌았는지부터 확인한다.
- **로컬 결과를 그대로 믿지 않는다.** 이번에는 앱, DB, Prometheus, Grafana, k6가 모두 내 PC에서 돌았다. 하드웨어와 배포 환경이 다르면 결과도 달라진다. 절대적인 수치보다 같은 환경에서의 **전후 비교**에 쓰는 것이 맞다.
- **근거의 흐름을 정리한다.** 처음의 캐시 질문에도 "도입 전 p95는 얼마였고, 목표는 얼마였고, 도입 후 얼마가 됐다"로 답할 수 있어야 한다. 포트폴리오와 발표에 그대로 쓸 수 있다.

다음 할 일은 우리 팀의 **VoC 대시보드에 무엇을 보여 줄지** 정하는 것이다. 차트 종류보다 "이 화면을 보고 어떤 결정을 할 것인가"를 먼저 정하려고 한다. 이렇게 쌓은 데이터는 나중에 AI 학습에도 쓰일 수 있어서, 어떤 데이터를 어떤 형태로 남길지 설계하는 일도 중요하다.

## 더 학습하면 좋은 개념

- **PromQL (`rate`, `histogram_quantile`)** — 대시보드의 모든 숫자는 PromQL의 결과다. 직접 쓸 수 있어야 우리 서비스에 맞는 패널을 만든다.
- **RED와 USE** — 요청(Rate, Errors, Duration)과 자원(Utilization, Saturation, Errors)을 보는 틀이다. 대시보드에 무엇을 넣을지 고를 때 기준이 된다.
- **스레드 풀과 큐** — 기본 스레드가 다 차면 큐에 쌓이고, 큐가 차야 스레드가 더 늘어난다. 이 순서를 알아야 결제가 언제 거절되는지 예측할 수 있다.
- **부하 테스트의 종류 (smoke, load, stress, spike)** — 적은 인원으로 먼저 확인하는 smoke 테스트를 했다면 이번 데이터 문제를 8분이 아니라 몇 초 만에 찾았을 것이다.
- **알림 (Grafana Alerting)** — 대시보드는 사람이 봐야 의미가 있다. 기준을 넘으면 먼저 알려 주게 하는 다음 단계다.

## 참고 자료

- [Prometheus 문서 - Overview](https://prometheus.io/docs/introduction/overview/)
- [Prometheus 문서 - Configuration](https://prometheus.io/docs/prometheus/latest/configuration/configuration/)
- [Prometheus 문서 - Query functions](https://prometheus.io/docs/prometheus/latest/querying/functions/)
- [Prometheus 문서 - Histograms and summaries](https://prometheus.io/docs/practices/histograms/)
- [Micrometer 문서 - Micrometer Prometheus](https://docs.micrometer.io/micrometer/reference/implementations/prometheus.html)
- [Micrometer 문서 - Naming Meters](https://docs.micrometer.io/micrometer/reference/concepts/naming.html)
- [Spring Boot 문서 - Metrics](https://docs.spring.io/spring-boot/reference/actuator/metrics.html)
- [Grafana 문서 - Import dashboards](https://grafana.com/docs/grafana/latest/dashboards/build-dashboards/import-dashboards/)
- [Grafana 문서 - Configure Grafana](https://grafana.com/docs/grafana/latest/setup-grafana/configure-grafana/)
- [k6 문서 - Thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/)
- [k6 문서 - Load test types](https://grafana.com/docs/k6/latest/testing-guides/test-types/)
- [Next.js 문서 - next CLI](https://nextjs.org/docs/app/api-reference/cli/next)
- [Google SRE Book - Service Level Objectives](https://sre.google/sre-book/service-level-objectives/)
- [Java 21 API - ThreadPoolExecutor](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html)
