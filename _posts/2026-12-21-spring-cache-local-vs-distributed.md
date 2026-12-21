---
layout: post
title: "조회 1초를 1ms로: 캐시를 언제 쓰고, 언제 지울까 (Caffeine, 로컬 캐시 vs 분산 캐시)"
date: 2026-12-21 11:00:00 +0900
categories: [Java]
tags: [Spring]
mermaid: true
---

## 들어가며 (Situation)

12/21 수업의 첫 문장은 이것이었다.

> 프로덕트 개발 시 가장 큰 병목은 네트워크 요청이다.

서비스는 프론트 서버, 백엔드 서버, DB 서버로 나뉘어 있고, 요청 하나가 이 사이를 여러 번 오간다. 그래서 개선할 때는 **네트워크 왕복이 얼마나 일어나는가**에 우선순위를 두고 본다. 그중 DB와의 네트워크 요청을 줄이는 대표 솔루션이 **캐시**다.

실습은 `module03-cache` 프로젝트로, LMS의 강좌 조회에 캐시를 적용했다. 이벤트 스토밍 보드의 Read Model "수강 가능 강좌 목록"이 대상이다.

## 문제 상황 (Task)

수업에서 정리한 오늘의 과제는 네 가지였다.

1. 캐시를 **왜** 써야 하는가 (요구사항과 설계 관점)
2. 로컬 캐시와 분산 캐시는 **어떤 상황에서** 고르는가 (서버 관점)
3. 캐시 Hit / Miss, 갱신 / 파기, TTL은 **어떻게** 동작하는가
4. Redis 같은 분산 캐시 환경의 장단점은 무엇인가

그리고 질문 하나가 던져졌다.

> 캐시를 적용하는 건 굉장히 쉽다. 그러면 도대체 뭘 신경 써야 할까?

답은 두 가지였다.

- **적용 범위 설계**: 무엇을 캐시할 것인가
- **캐시 갱신 / 파기**: 언제 최신화할 것인가, 즉 DB와의 **데이터 정합성**

## 해결 과정 (Action)

### 1. 무엇을 캐시할까: 적용 범위 설계

캐시는 아무 데나 붙이는 게 아니라, 시스템 요구사항에 맞춰 후보를 고른다. 캐시에 맞는 데이터는 두 조건을 갖는다.

| 조건 | 이유 |
|------|------|
| 조회 빈도가 높다 | 캐시 한 번 채워 두면 여러 번 재사용된다 |
| 수정 주기가 길다 | 자주 바뀌면 캐시와 DB가 금방 달라진다 |

LMS에서 수강생은 신청할 강좌를 고르려고 강좌 목록을 자주 본다. 강좌 정보는 가끔 바뀐다. 그래서 "수강 가능 강좌 목록"과 "강좌 상세"를 골랐다.

#### 공간 지역성: 다음에 볼 것도 같이

상세 조회에도 캐시를 건 이유는 **공간 지역성**이다. 사용자의 요청 흐름을 예측하는 것이다. 예를 들어 인기 게시글 Top 10을 본 사용자는 곧 그 게시글의 상세를 본다. 그래서 목록만 캐시하지 않고 상세도 함께 캐시해 둔다.

### 2. 스프링 캐시 적용하기

캐시를 켜고, 저장소로 **Caffeine**을 쓴다. Caffeine은 서버 메모리 안에 값을 두는 **로컬 캐시** 라이브러리다. 클래스패스에 있으면 스프링 부트가 `CaffeineCacheManager`를 골라 준다.

```gradle
implementation 'org.springframework.boot:spring-boot-starter-cache'
implementation 'com.github.ben-manes.caffeine:caffeine'
```

```java
@Configuration
@EnableCaching   // @Cacheable, @CachePut, @CacheEvict 를 동작하게 한다.
public class CacheConfig {

    @Bean
    public Caffeine<Object, Object> caffeine() {
        return Caffeine.newBuilder()
                .maximumSize(100)                           // 넘으면 오래 안 쓴 것부터 지운다 (SIZE)
                .expireAfterWrite(Duration.ofSeconds(30))   // TTL : 저장 후 30초면 만료 (EXPIRED)
                .scheduler(Scheduler.systemScheduler())     // 만료 시각이 되면 바로 지운다
                .removalListener((key, value, cause) ->
                        log.info("[캐시 삭제] key={}, cause={}", key, cause));
    }
}
```

조회 메서드에 `@Cacheable`을 붙인다. 캐시에 값이 있으면 메서드를 실행하지 않고 캐시 값을 돌려주고, 없으면 실행한 뒤 결과를 저장한다.

```java
@Transactional(readOnly = true)
@Cacheable("availableCourses")
public List<CourseDTO> findAvailableCourses() {
    log.info("[DB 조회] 수강 가능 강좌 목록");
    slowQuery();   // 무거운 쿼리를 흉내 내려고 1초 기다린다.
    return courseRepository.findAvailableCourses().stream().map(CourseDTO::from).toList();
}

@Transactional(readOnly = true)
@Cacheable(value = "course", key = "#courseId")   // 강좌마다 따로 저장
public CourseDTO findCourse(Long courseId) { ... }
```

캐시에는 엔티티가 아니라 **DTO(record)**를 저장한다. 엔티티는 바뀔 수 있는 객체라, 누가 캐시에서 꺼낸 엔티티를 수정하면 캐시 안의 값까지 바뀐다. record는 불변이라 여러 요청이 함께 꺼내 써도 안전하다.

### 3. 캐시 Hit / Miss

```mermaid
flowchart LR
    A[조회 요청] --> B{캐시에 있나?}
    B -->|Hit| C[캐시 값 반환]
    B -->|Miss| D[DB 조회]
    D --> E[캐시에 저장]
    E --> C
```

- **최초 요청은 무조건 Miss**다. 캐시가 비어 있기 때문이다.
- 그 뒤로는 만료되지 않는 한 **Hit**다.
- 실무에서는 전체 요청 중 Hit 비율(**hit ratio**)을 중요하게 본다. Hit 비율이 낮으면 캐시가 메모리만 쓰고 효과가 없다.

`.http`로 확인하는 방법은 단순하다. 콘솔에 `[DB 조회]` 로그와 SQL이 찍히면 Miss, 안 찍히면 Hit다. 응답 시간은 컨트롤러에서 잰다. Hit일 때는 프록시가 서비스 메서드를 아예 실행하지 않아서, 서비스 안에서 재면 아무것도 안 찍히기 때문이다.

| 요청 | 결과 |
|------|------|
| `GET /courses` 1회차 | `[DB 조회]`, 약 1000 ms (Miss) |
| `GET /courses` 2회차 | 로그 없음, 1 ms 미만 (Hit) |

수업에서 말한 "3초 걸리던 게 0.n초 단위로 바뀐다"를 직접 확인했다.

### 4. TTL과 캐시 만료

캐시는 **만료가 중요**하다. TTL(Time To Live)은 캐시 값이 얼마나 살아 있을지를 정한다.

| 방식 | 만료 기준 | 특징 |
|------|-----------|------|
| `expireAfterWrite` | 저장한 뒤 정한 시간 | 아무리 많이 읽어도 시간이 지나면 DB를 다시 본다 |
| `expireAfterAccess` | 마지막으로 읽은 뒤 정한 시간 | 계속 읽히는 값은 만료되지 않아 옛날 값이 오래 남을 수 있다 |

TTL이 짧으면 DB 조회가 늘고, 길면 DB와 다른 옛날 값이 오래 보인다. 그래서 **TTL은 요구사항에 따라 달라진다.** 데이터가 얼마나 자주 바뀌는지를 보고 정한다.

`removalListener` 로그로 캐시가 지워지는 이유도 볼 수 있었다.

| cause | 언제 |
|-------|------|
| `EXPIRED` | TTL 만료 |
| `EXPLICIT` | `@CacheEvict`로 지움 |
| `REPLACED` | `@CachePut`으로 덮어씀 |
| `SIZE` | 최대 개수를 넘어 밀려남 |

수업에서 언급한 **캐시 폭발**도 TTL과 관련이 있다. 많은 캐시가 같은 시각에 만료되면 그 순간 요청이 한꺼번에 DB로 몰린다.

### 5. 캐시 갱신 / 파기: 데이터 정합성

수업 질문:

> 캐싱된 인기 게시글을 작성자가 수정한다면?

캐시는 그 사실을 모른다. TTL이 끝날 때까지 옛날 내용이 보인다. 그래서 **데이터를 수정하는 시점에 캐시를 갱신하거나 파기**한다. 실습에서는 강좌 가격을 바꿀 때 처리했다.

```java
@Transactional
@Caching(
        put = @CachePut(value = "course", key = "#courseId"),             // 이 강좌 상세는 새 값으로 덮기
        evict = @CacheEvict(value = "availableCourses", allEntries = true) // 목록은 통째로 지우기
)
public CourseDTO changePrice(Long courseId, int price) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.changePrice(price);
    return CourseDTO.from(course);
}
```

| 어노테이션 | 동작 | 여기서 쓴 곳 |
|------------|------|--------------|
| `@CachePut` | 메서드를 항상 실행하고 결과로 캐시를 덮어쓴다 | 상세: 키 하나만 정확히 바꾸면 된다 |
| `@CacheEvict` | 캐시를 지운다 | 목록: 어느 항목이 바뀌었는지 따지지 않고 비운 뒤 다음 조회 때 다시 채운다 |

#### 캐시를 거치지 않은 변경은 못 따라간다

MySQL에서 직접 `UPDATE tbl_course SET price = 99000 WHERE course_id = 2;`를 실행하고 목록을 조회하면 **옛날 가격**이 나온다. 캐시는 스프링 메서드를 통한 변경만 알 수 있다. TTL이 지나 `EXPIRED`가 찍힌 뒤에야 새 가격이 보인다. 결국 TTL은 정합성이 어긋날 수 있는 **최대 시간**이기도 하다.

#### 실습 코드에서 발견한 점: 캐시 이름은 문자열이다

실습 코드를 다시 보다가, `@Cacheable`과 `@CacheEvict`에는 `"availableCoures"`(오타)가, 비교용 `clearAvailableCourses()`의 `@CacheEvict`에는 `"availableCourses"`가 적혀 있는 걸 발견했다. 캐시 이름은 문자열이라 오타가 나도 컴파일 에러가 나지 않는다. 이름이 다르면 **서로 다른 캐시**라서, 지운다고 생각한 캐시가 그대로 남는다. 캐시 이름은 상수로 한 곳에 모아 두는 편이 안전하다.

### 6. 로컬 캐시 vs 분산 캐시

코드를 최대한 개선해도 사용자가 계속 늘면 서버를 늘린다. 똑같은 서버를 여러 대 두는 **수평적 확장**이고, 실무에서는 앞에 **로드밸런서**를 둔다. 이때 캐시를 어디에 두느냐가 문제가 된다.

```mermaid
flowchart TB
    subgraph 로컬 캐시
        LB1[로드밸런서] --> S1[서버 1<br/>캐시 저장소 1]
        LB1 --> S2[서버 2<br/>캐시 저장소 2]
    end
    subgraph 분산 캐시
        LB2[로드밸런서] --> S3[서버 1]
        LB2 --> S4[서버 2]
        S3 --> R[(Redis)]
        S4 --> R
    end
```

**로컬 캐시**는 백엔드 서버 **내부**에 캐시 저장소가 있다. 서버가 한 대일 때는 문제가 없다. 그런데 서버를 늘리면 캐시 저장소 1과 2는 서로를 모른다. 처음에는 같아도, 서버 1에서 가격을 수정해 캐시 1만 갱신되는 순간 서버 2의 캐시 2와 싱크가 어긋난다. 같은 강좌를 조회해도 어느 서버로 가느냐에 따라 가격이 다르게 보인다.

**분산 캐시**는 캐시를 백엔드가 아닌 **별도 서버**로 빼 둔다. 모든 서버가 같은 캐시를 보니 언제든 값을 공유할 수 있다. 여러 사람이 같은 GitHub 저장소를 보는 것과 비슷하다. 대표적인 것이 **Redis**다.

| 항목 | 로컬 캐시 (Caffeine) | 분산 캐시 (Redis) |
|------|---------------------|-------------------|
| 위치 | 백엔드 서버 내부 | 별도 서버 |
| 속도 | 같은 메모리라 네트워크 요청 없음 | 캐시 서버 접근에 네트워크 요청 발생 |
| 수평 확장 시 | 서버마다 캐시가 달라 싱크를 맞추는 추가 작업 필요 | 공유를 위한 추가 작업 불필요 |
| 서버가 꺼지면 | 캐시도 같이 날아간다 | 캐시 서버가 살아 있으면 유지 |
| 관리 / 비용 | 별도 서버 없음, 유지보수 쉬움, 추가 비용 X | 서버를 두 대 이상 관리, 유지 비용 증가 |

수업에서 가장 강조한 건 이 부분이었다.

> 단순히 Redis를 쓰는 게 아니라, 우리 서버가 단일 서버인지 분산 서버인지부터 인지하고, 왜 썼는지 알고 있을 것.

서버가 한 대라면 Caffeine으로 충분하다. 수평 확장을 하게 되면 그때 분산 캐시를 고민한다.

## 결과 (Result)

| 측정 | 캐시 전 (Miss) | 캐시 후 (Hit) |
|------|---------------|---------------|
| 수강 가능 강좌 목록 응답 | 약 1000 ms | 1 ms 미만 |
| DB 쿼리 | 매 요청마다 | TTL 동안 0회 |

- 캐시는 **적용보다 갱신 / 파기 설계가 어렵다.** 수정 API에서 `@CachePut`과 `@CacheEvict`로 정합성을 맞췄다.
- TTL은 정답이 없다. 데이터가 바뀌는 주기와 옛날 값을 얼마나 허용할지에 따라 정한다.
- 로컬 캐시와 분산 캐시는 성능보다 **서버 구성**으로 고른다. 단일 서버면 로컬, 수평 확장이면 분산.

## 더 학습하면 좋은 개념

- **캐시 전략 (Cache-Aside, Write-Through, Write-Back)** — 이번 실습의 `@Cacheable`은 Cache-Aside 방식이다. 쓰기 시점에 캐시를 어떻게 다룰지에 따라 정합성과 성능이 달라진다.
- **Cache Stampede와 TTL Jitter** — 수업에서 말한 캐시 폭발을 막는 방법이다. 만료 시각을 조금씩 흩뜨리거나, 한 요청만 DB를 다시 읽게 한다.
- **Redis 자료구조와 eviction 정책** — 분산 캐시를 실제로 고를 때 메모리가 찼을 때 무엇부터 지우는지 알아야 한다.
- **2단계 캐시 (로컬 + 분산)** — Caffeine을 앞에, Redis를 뒤에 두어 네트워크 요청과 정합성 사이에서 균형을 잡는 구성이다.
- **Caffeine 통계 (recordStats)** — hit ratio를 실제로 측정하는 방법이다.

## 참고 자료

- [Spring Framework 문서 - Cache Abstraction](https://docs.spring.io/spring-framework/reference/integration/cache.html)
- [Spring Boot 문서 - Caching](https://docs.spring.io/spring-boot/reference/io/caching.html)
- [Caffeine GitHub Wiki - Eviction](https://github.com/ben-manes/caffeine/wiki/Eviction)
- [Redis 공식 문서](https://redis.io/docs/latest/)
