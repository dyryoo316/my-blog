// 스크롤해서 화면에 들어온 블록을 아래에서 떠오르게 보여준다 (ridicorp.com의 AOS fade-up 느낌).
(function () {
  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var els = document.querySelectorAll(
    ".landing > *, .section-head, .pcard, .post-preview, .series-card, .pf > section, .pf-slides, .blog-post > *"
  );
  if (els.length === 0) return;

  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        el.classList.add("is-visible");
        io.unobserve(el); // 한 번 나타나면 끝
        // 다 떠오른 뒤 클래스를 지워 카드 hover 같은 원래 transition을 돌려준다
        el.addEventListener("transitionend", function done(ev) {
          if (ev.target !== el) return; // 안쪽 요소에서 올라온 이벤트 무시
          el.removeEventListener("transitionend", done);
          el.classList.remove("reveal", "is-visible");
          el.style.removeProperty("--reveal-delay");
        });
      });
    },
    { rootMargin: "0px 0px -10% 0px" }
  );

  els.forEach(function (el) {
    // 카드 그리드는 왼쪽부터 차례로 떠오르게
    var i = Array.prototype.indexOf.call(el.parentNode.children, el);
    if (el.classList.contains("pcard")) el.style.setProperty("--reveal-delay", i * 0.12 + "s");
    el.classList.add("reveal");
    io.observe(el);
  });
})();
