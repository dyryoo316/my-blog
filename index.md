---
layout: home
title: DYRYOO
list_title: 지금까지 쓴 글
---

<section class="landing" id="landing">
  <span class="landing-eyebrow"><i aria-hidden="true"></i>DEV LOG · <span id="landing-eyebrow-day">부트캠프</span></span>
  <h1>Learn, <span class="pill-word">Break</span>,<br><span class="hl">Fix</span> &amp; Write.</h1>
  <p class="landing-sub">Java · Spring · React를 배우며 부딪힌 문제와 해결 과정을 기록하는 <strong>다연</strong>의 기술 블로그</p>
  <form class="landing-search" action="{{ '/search/' | relative_url }}" role="search">
    <input type="search" name="q" placeholder="글 검색 (예: useEffect)" aria-label="글 검색">
    <button type="submit">검색</button>
  </form>
  {% assign landing_projects = site.categories["Project"] %}
  <div class="section-head">
    <h2>지금까지의 기록</h2>
    <a href="https://dyryoo316.github.io/portfolio/">포트폴리오 보기 →</a>
  </div>
  <div class="pcard-grid">
    <div class="pcard green">
      <span class="pcard-label">Bootcamp</span>
      <div class="pcard-title">부트캠프 진행</div>
      <p class="pcard-desc">2026.08.26 – 2027.02.16</p>
      <div class="pcard-foot"><div><span class="pcard-caption" id="landing-day">진행률</span><span class="pcard-num" id="landing-percent">–</span></div><a class="pcard-go" href="#posts" aria-label="글 목록으로 이동">→</a></div>
    </div>
    <div class="pcard black">
      <span class="pcard-label">Posts</span>
      <div class="pcard-title">학습 노트</div>
      <p class="pcard-desc">수업마다 정리한 개념과 문제 해결 기록</p>
      <div class="pcard-foot"><div><span class="pcard-caption">작성한 글</span><span class="pcard-num">{{ site.posts.size }}편</span></div><a class="pcard-go" href="#posts" aria-label="글 목록으로 이동">→</a></div>
    </div>
    <div class="pcard purple">
      <span class="pcard-label">Stack</span>
      <div class="pcard-title">기술 태그</div>
      <p class="pcard-desc">{% assign landing_tags = site.tags | sort %}{% for t in landing_tags limit:5 %}{{ t[0] }}{% unless forloop.last %} · {% endunless %}{% endfor %}{% if landing_tags.size > 5 %} 외{% endif %}</p>
      <div class="pcard-foot"><div><span class="pcard-caption">태그</span><span class="pcard-num">{{ site.tags.size }}개</span></div><a class="pcard-go" href="{{ '/tags/' | relative_url }}" aria-label="태그별 글 목록으로 이동">→</a></div>
    </div>
    <div class="pcard yellow">
      <span class="pcard-label">Portfolio</span>
      <div class="pcard-title">포트폴리오</div>
      <p class="pcard-desc">배운 기술과 프로젝트를 한 페이지에</p>
      <div class="pcard-foot"><div><span class="pcard-caption">프로젝트 회고</span><span class="pcard-num">{{ landing_projects.size | default: 0 }}개</span></div><a class="pcard-go" href="https://dyryoo316.github.io/portfolio/" aria-label="포트폴리오로 이동">→</a></div>
    </div>
  </div>
  <a class="landing-scroll" href="#posts">↓ 스크롤해서 글 보기</a>
</section>

<div id="posts"></div>


<div class="left-dock" id="left-dock">

  <div class="profile-box">
    <div class="profile-img-wrap" id="pet-img-wrap">
  <img src="{{ '/assets/img/profile.jpg' | relative_url }}" alt="프로필 사진" class="profile-img">
</div>
<button id="pet-btn" class="pet-btn" aria-label="쓰다듬기">🫳</button>
<div class="pet-count">쓰담 <span id="pet-count">0</span>회</div>
    <h3 class="profile-name">다연</h3>
    <p class="profile-bio"><span id="profile-bootcamp-day">계산 중...</span> </p>
    <div class="profile-links">
      <a href="https://github.com/dyryoo316" target="_blank">GitHub</a>
      <a href="mailto:dyryoo316@gmail.com">Email</a>
    </div>
  </div>

  <div class="calendar-box">
    <div class="calendar-header">
      <button id="cal-prev">‹</button>
      <span id="cal-title"></span>
      <button id="cal-next">›</button>
    </div>
    <div class="calendar-grid" id="cal-grid"></div>
  </div>

</div>

<button id="mobile-dock-toggle" aria-label="프로필 열기">👤</button>

<style>
.profile-img-wrap {
  position: relative;
  display: inline-block;
}
.pet-btn {
  background: none;
  border: none;
  font-size: 1.4rem;
  cursor: pointer;
  display: block;
  margin: 8px auto;
}
.pet-btn:hover {
  transform: scale(1.1);
}
.pet-count {
  font-size: 0.75rem;
  color: #6b6b6b;
  margin-top: 2px;
}

.pet-emoji-anim {
  position: absolute;
  top: -6px;
  left: 50%;
  font-size: 1.6rem;
  pointer-events: none;
  animation: petStroke 1.4s ease-in-out forwards;
  z-index: 10;
}
@keyframes petStroke {
  0%   { opacity: 0; transform: translate(-90%, 0px) rotate(-10deg) scale(0.85); }
  8%   { opacity: 1; transform: translate(-90%, 2px) rotate(-10deg) scale(1); }
  25%  { transform: translate(90%, -6px) rotate(10deg) scale(1.05); }
  33%  { transform: translate(90%, -6px) rotate(10deg) scale(1.05); }
  50%  { transform: translate(-90%, 2px) rotate(-10deg) scale(1.05); }
  58%  { transform: translate(-90%, 2px) rotate(-10deg) scale(1.05); }
  75%  { transform: translate(90%, -6px) rotate(10deg) scale(1); }
  92%  { opacity: 1; transform: translate(90%, -6px) rotate(10deg) scale(1); }
  100% { opacity: 0; transform: translate(90%, -6px) rotate(8deg) scale(0.85); }
}

.profile-box {
  position: fixed;
  top: 100px;
  left: 20px;
  width: 180px;
  background: #ffffff;
  border: 1px solid #e4e4e0;
  border-radius: 20px;
  padding: 16px;
  text-align: center;
  box-shadow: none;
  z-index: 900;
}
.profile-img {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  object-fit: cover;
  margin-bottom: 10px;
}
.profile-name {
  margin: 0 0 4px;
  font-size: 1.1rem;
}
.profile-bio {
  font-size: 0.8rem;
  color: #6b6b6b;
  margin: 0 0 10px;
}
.profile-links {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 0.8rem;
}
.profile-links a {
  color: #111111;
  text-decoration: none;
  border: 1px solid #111111;
  border-radius: 999px;
  padding: 4px 0;
}
.profile-links a:hover {
  background: #111111;
  color: #ffffff;
}

.calendar-box {
  position: fixed;
  top: 420px;
  left: 20px;
  width: 180px;
  background: #ffffff;
  border: 1px solid #e4e4e0;
  border-radius: 20px;
  padding: 14px;
  box-shadow: none;
  z-index: 900;
  font-size: 0.75rem;
}
.calendar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-weight: bold;
}
.calendar-header button {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 1rem;
  padding: 0 6px;
}
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 3px;
  text-align: center;
  position: relative;
}
.cal-day-label {
  color: #8a8a8a;
  font-size: 0.7rem;
}
.cal-day {
  padding: 4px 0;
  border-radius: 4px;
  color: #c8c8c4;
}
.cal-day.has-post {
  background: #e4f6a0;
  color: #111111;
  cursor: pointer;
  font-weight: bold;
}
.cal-day.has-post:hover {
  background: #d4ef6a;
}
.cal-day.empty {
  visibility: hidden;
}
.cal-popup {
  position: absolute;
  background: #ffffff;
  border: 1px solid #e4e4e0;
  border-radius: 6px;
  padding: 8px;
  box-shadow: 0 2px 10px rgba(0,0,0,0.15);
  font-size: 0.75rem;
  z-index: 1000;
  min-width: 140px;
}
.cal-popup a {
  display: block;
  color: #111111;
  text-decoration: none;
  padding: 4px 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cal-popup a:hover {
  text-decoration: underline;
}

#mobile-dock-toggle {
  display: none;
}

@media (max-width: 768px) {
  .left-dock {
    position: fixed;
    bottom: 76px;
    left: 16px;
    right: 16px;
    max-height: 0;
    overflow: hidden;
    background: #ffffff;
    border-radius: 12px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.18);
    transition: max-height 0.3s ease, padding 0.3s ease;
    z-index: 950;
    padding: 0 16px;
  }
  .left-dock.open {
    max-height: 70vh;
    overflow-y: auto;
    padding: 16px;
  }
  .profile-box, .calendar-box {
    position: static;
    width: 100%;
    box-shadow: none;
    border: none;
    padding: 0;
    margin-bottom: 16px;
  }
  #mobile-dock-toggle {
    display: block;
    position: fixed;
    bottom: 16px;
    left: 16px;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: #111111;
    color: #fff;
    border: none;
    font-size: 1.3rem;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    z-index: 960;
    cursor: pointer;
  }
}
</style>

<script type="module">
  import { initializeApp } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";
  import {
    getFirestore,
    doc,
    getDoc,
    runTransaction
  } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

  const firebaseConfig = {
    apiKey: "AIzaSyC9S97RXpakLREpLueUzrnuH9RmecPSs7o",
    authDomain: "my-blog-pet.firebaseapp.com",
    projectId: "my-blog-pet",
    storageBucket: "my-blog-pet.firebasestorage.app",
    messagingSenderId: "561684241826",
    appId: "1:561684241826:web:940ec05fb86009cc28e6fb"
  };

  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const counterRef = doc(db, "counters", "petCount");

  var wrap = document.getElementById('pet-img-wrap');
  var btn = document.getElementById('pet-btn');
  var countEl = document.getElementById('pet-count');

  var queued = 0;
  var playing = false;

  // 처음 페이지 열릴 때 현재 총 누적 횟수 불러와서 표시
  getDoc(counterRef).then(function (snap) {
    if (snap.exists()) {
      countEl.textContent = snap.data().count;
    }
  }).catch(function (err) {
    console.error('쓰담 카운트 불러오기 실패:', err);
  });

  function playAnimation() {
    var emoji = document.createElement('span');
    emoji.className = 'pet-emoji-anim';
    emoji.textContent = '🫳';
    wrap.appendChild(emoji);

    emoji.addEventListener('animationend', function () {
      emoji.remove();
      playing = false;
      if (queued > 0) {
        queued--;
        playOne();
      }
    });
  }

  function playOne() {
    playing = true;
    playAnimation();

    // Firestore에 1 증가시켜 저장 (트랜잭션으로 안전하게 처리)
    runTransaction(db, function (transaction) {
      return transaction.get(counterRef).then(function (snap) {
        var current = snap.exists() ? snap.data().count : 0;
        var next = current + 1;
        transaction.update(counterRef, { count: next });
        return next;
      });
    }).then(function (newCount) {
      countEl.textContent = newCount;
    }).catch(function (err) {
      console.error('쓰담 카운트 업데이트 실패:', err);
    });
  }

  btn.addEventListener('click', function () {
    if (playing) {
      queued++;
    } else {
      playOne();
    }
  });
</script>

<script>
document.getElementById('mobile-dock-toggle').addEventListener('click', function () {
  document.getElementById('left-dock').classList.toggle('open');
});
</script>

<script>
var postDates = {};
{% for post in site.posts %}
  {% assign d = post.date | date: '%Y-%m-%d' %}
  if (!postDates["{{ d }}"]) postDates["{{ d }}"] = [];
  postDates["{{ d }}"].push({ title: {{ post.title | jsonify }}, url: "{{ post.url | relative_url }}" });
{% endfor %}

(function () {
  var current = new Date();
  current.setDate(1);

  var titleEl = document.getElementById('cal-title');
  var gridEl = document.getElementById('cal-grid');
  var activePopup = null;

  function closePopup() {
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
  }

  function showPopup(cell, posts) {
    closePopup();
    var popup = document.createElement('div');
    popup.className = 'cal-popup';

    posts.forEach(function (post) {
      var a = document.createElement('a');
      a.href = post.url;
      a.textContent = post.title;
      popup.appendChild(a);
    });

    gridEl.appendChild(popup);

    var cellRect = cell.getBoundingClientRect();
    var gridRect = gridEl.getBoundingClientRect();
    popup.style.left = (cellRect.left - gridRect.left) + 'px';
    popup.style.top = (cellRect.bottom - gridRect.top + 4) + 'px';

    activePopup = popup;
  }

  function render() {
    closePopup();
    gridEl.innerHTML = '';
    var year = current.getFullYear();
    var month = current.getMonth();

    titleEl.textContent = year + '년 ' + (month + 1) + '월';

    ['일','월','화','수','목','금','토'].forEach(function (d) {
      var label = document.createElement('div');
      label.className = 'cal-day-label';
      label.textContent = d;
      gridEl.appendChild(label);
    });

    var firstDay = new Date(year, month, 1).getDay();
    var daysInMonth = new Date(year, month + 1, 0).getDate();

    for (var i = 0; i < firstDay; i++) {
      var empty = document.createElement('div');
      empty.className = 'cal-day empty';
      gridEl.appendChild(empty);
    }

    for (var d = 1; d <= daysInMonth; d++) {
      var cell = document.createElement('div');
      cell.className = 'cal-day';
      cell.textContent = d;

      var key = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      var posts = postDates[key];

      if (posts && posts.length > 0) {
        cell.classList.add('has-post');

        if (posts.length > 1) {
          cell.textContent = d + ' •';
        }

        cell.addEventListener('click', function (posts) {
          return function (e) {
            e.stopPropagation();
            if (posts.length === 1) {
              window.location.href = posts[0].url;
            } else {
              showPopup(this, posts);
            }
          };
        }(posts));
      }

      gridEl.appendChild(cell);
    }
  }

  document.addEventListener('click', closePopup);

  document.getElementById('cal-prev').addEventListener('click', function (e) {
    e.stopPropagation();
    current.setMonth(current.getMonth() - 1);
    render();
  });
  document.getElementById('cal-next').addEventListener('click', function (e) {
    e.stopPropagation();
    current.setMonth(current.getMonth() + 1);
    render();
  });

  render();
})();
</script>

<div class="corner-post-list">
  <strong>태그별 글 목록</strong>
  <ul class="corner-tag-list">
    {% assign tags = site.tags | sort %}
    {% for tag in tags %}
      <li>
        <details>
          <summary>{{ tag[0] }} <span class="corner-tag-count">({{ tag[1].size }})</span></summary>
          <ul class="corner-tag-posts">
            {% for post in tag[1] %}
              <li><a href="{{ post.url | relative_url }}">{{ post.title }}</a></li>
            {% endfor %}
          </ul>
        </details>
      </li>
    {% endfor %}
  </ul>
</div>

<style>
.corner-post-list {
  position: fixed;
  top: 100px;
  right: 20px;
  width: 200px;
  max-height: 320px;
  overflow-y: auto;
  background: #ffffff;
  border: 1px solid #e4e4e0;
  border-radius: 20px;
  padding: 12px 16px;
  box-shadow: none;
  font-size: 0.85rem;
  z-index: 900;
}
.corner-tag-list {
  list-style: none;
  padding-left: 0;
  margin: 8px 0 0;
}
.corner-tag-list > li {
  margin-bottom: 8px;
}
.corner-tag-list summary {
  cursor: pointer;
  font-weight: bold;
  outline: none;
}
.corner-tag-count {
  color: #8a8a8a;
  font-weight: normal;
  font-size: 0.8rem;
}
.corner-tag-posts {
  list-style: none;
  padding-left: 8px;
  margin: 6px 0 0;
}
.corner-tag-posts li {
  margin-bottom: 4px;
  line-height: 1.3;
}
.corner-tag-posts a {
  color: #111111;
  text-decoration: none;
}
.corner-tag-posts a:hover {
  text-decoration: underline;
}
@media (max-width: 768px) {
  .corner-post-list {
    display: none;
  }
}
</style>


부트캠프에서 배운 내용을 매일 정리하는 개발 학습 블로그입니다 ✍️<br>
배운 개념, 헷갈렸던 부분, 직접 겪은 에러 해결 과정을 정리해서 올립니다.

- 배운 것: Git, GitHub, Markdown
- 지금 하는 것:🏕️<span id="bootcamp-day">계산 중...</span>

<div class="progress-wrap">
  <div class="progress-bar" id="bootcamp-progress-bar"></div>
</div>
<div class="progress-label" id="bootcamp-progress-label"></div>

<style>
.progress-wrap {
  width: 100%;
  max-width: 400px;
  height: 14px;
  background: #e4e4e0;
  border-radius: 7px;
  overflow: hidden;
  margin: 10px 0 4px;
}
.progress-bar {
  height: 100%;
  width: 0%;
  background: #d4ef6a;
  transition: width 0.6s ease;
}
.progress-label {
  font-size: 0.85rem;
  color: #333333;
}
</style>

<script>
(function () {
  // ── 부트캠프 시작일 / 종료일 ──
  var startDate = new Date(2026, 7, 26);  // 2026-08-26
  var endDate   = new Date(2027, 1, 16);  // 2027-02-16

  // ── 공휴일 목록 (근무일 계산용, 확인 후 필요시 수정) ──
  var holidays = [
    "2026-09-24", "2026-09-25", "2026-09-26", // 추석 연휴
    "2026-10-03", // 개천절
    "2026-10-09", // 한글날
    "2026-12-25", // 성탄절
    "2027-01-01", // 신정
    "2027-02-05", "2027-02-06", "2027-02-07" // 설 연휴
  ];

  function toKey(d) {
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  function isWorkday(d) {
    var day = d.getDay(); // 0=일, 6=토
    if (day === 0 || day === 6) return false;
    if (holidays.indexOf(toKey(d)) !== -1) return false;
    return true;
  }

  // from ~ to(포함하지 않음) 사이 근무일 수 세기
  function countWorkdays(from, to) {
    var count = 0;
    var cur = new Date(from);
    while (cur < to) {
      if (isWorkday(cur)) count++;
      cur.setDate(cur.getDate() + 1);
    }
    return count;
  }

  startDate.setHours(0, 0, 0, 0);
  endDate.setHours(0, 0, 0, 0);
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  var oneDay = 1000 * 60 * 60 * 24;

  // ── 1. "N일차" 표시용: 근무일(평일) 수 ──
  var todayForCount = new Date(today);
  todayForCount.setDate(todayForCount.getDate() + 1); // to는 미포함이라 +1
  var workdaysDone = countWorkdays(startDate, todayForCount);
  if (workdaysDone < 1) workdaysDone = 1;

  document.getElementById('bootcamp-day').textContent = '부트캠프 ' + workdaysDone + '일차';
  document.getElementById('profile-bootcamp-day').textContent = '부트캠프 ' + workdaysDone + '일차';

  // ── 2. 퍼센트 바용: 그냥 통째로 센 달력 일수 ──
  var totalDays = Math.round((endDate - startDate) / oneDay) + 1; // 174
  var dayCount = Math.round((today - startDate) / oneDay) + 1;
  if (dayCount < 1) dayCount = 1;
  if (dayCount > totalDays) dayCount = totalDays;

  var percent = Math.round((dayCount / totalDays) * 100);
  document.getElementById('bootcamp-progress-bar').style.width = percent + '%';
  document.getElementById('bootcamp-progress-label').textContent =
    dayCount + ' / ' + totalDays + '일 (' + percent + '%)';
})();
</script>

<script>
(function () {
  var day = document.getElementById('bootcamp-day').textContent;
  var label = document.getElementById('bootcamp-progress-label').textContent;
  var m = label.match(/\((\d+)%\)/);
  document.getElementById('landing-day').textContent = day;
  document.getElementById('landing-eyebrow-day').textContent = day;
  if (m) document.getElementById('landing-percent').textContent = m[1] + '%';

  var landing = document.getElementById('landing');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      document.body.classList.toggle('on-landing', entries[0].intersectionRatio > 0.4);
    }, { threshold: [0, 0.4, 1] }).observe(landing);
  }
})();
</script>
