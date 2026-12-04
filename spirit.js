/* 票根 V16.25 · 小票灵的性格层
   做三件事，不改业务：
   1) 助手页：小票灵会先开口，主动说的话来自真实状态（到期、券、资金时限）
   2) 说得出来才动：换话时张嘴 + 气泡轻弹；点它会挥手
   3) 说话有节制：同一条不连说两遍，打字时不打扰，reduced-motion 下只换文字
*/
(function () {
  if (window.PGSpirit) return;
  const $ = (s) => document.querySelector(s);
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 兜底台词：没有业务数据时也不冷场
  const SMALL_TALK = [
    "我在。拍一张票、贴一段账单，或者直接说一句话都行。",
    "办不完的事，我帮你记住时间；记不住的日子，我不瞎倒计时。",
    "金额我不会替你编。查不到就说查不到。",
    "先问我也行：今天先办哪一件，我按到期日排给你。",
    "我不催你，但我会提醒你。"
  ];

  let idx = 0;
  let lastText = "";
  let timer = null;
  let typedAt = 0;
  let typing = null;

  // 逐字浮现：像人打字，不瞬间换句。总时长封顶 480ms。
  function typeOut(el, text) {
    clearTimeout(typing);
    if (reduce()) { el.textContent = text; return; }
    const step = Math.max(8, Math.min(18, 480 / Math.max(1, text.length)));
    let i = 0;
    el.textContent = "";
    (function tick() {
      i += 1;
      el.textContent = text.slice(0, i);
      if (i < text.length) typing = setTimeout(tick, step);
    })();
  }

  function say(text, prompt, opts) {
    const bubble = $("#spiritBubble");
    const el = $("#spiritText");
    const go = $("#spiritGo");
    const mascot = $("#spiritMascot");
    const dot = $("#spiritDot");
    if (!el) return;
    if (!text || text === lastText) return;
    lastText = text;
    typeOut(el, text);
    if (go) {
      go.hidden = !prompt;
      go.dataset.prompt = prompt || "";
    }
    if (!reduce()) {
      bubble && bubble.classList.remove("bump");
      void bubble && bubble.offsetWidth;
      bubble && bubble.classList.add("bump");
      if (mascot) {
        mascot.classList.remove("talking");
        void mascot.offsetWidth;
        mascot.classList.add("talking");
        setTimeout(() => mascot.classList.remove("talking"), 1000);
      }
    }
    if (dot && opts && opts.dot) {
      dot.classList.add("on");
      setTimeout(() => dot.classList.remove("on"), 2600);
    }
  }

  // 优先说“真事”，没有真事说性格话
  function nextLine() {
    let msg = null;
    try {
      if (window.PGApp && typeof window.PGApp.buddyNudgeMessage === "function") {
        msg = window.PGApp.buddyNudgeMessage();
      }
    } catch (e) {
      msg = null;
    }
    if (msg && msg.text && msg.text !== lastText && idx % 3 === 0) {
      return { text: msg.text, prompt: msg.prompt };
    }
    const t = SMALL_TALK[idx % SMALL_TALK.length];
    idx += 1;
    return { text: t, prompt: "今天先办哪一件？" };
  }

  function rotate(force) {
    if (!force && Date.now() - typedAt < 12000) return;
    const m = $("#spiritMascot");
    if (m && m.classList.contains("thinking")) return;
    const stage = $("#spiritStage");
    if (!stage || !stage.offsetParent) return;
    const l = nextLine();
    say(l.text, l.prompt, { dot: true });
  }

  function startTimer() {
    clearInterval(timer);
    timer = setInterval(() => rotate(false), 9000);
  }

  let greetedAt = 0;
  function greetOnce() {
    const m = $("#spiritMascot");
    if (!m || reduce()) return;
    if (Date.now() - greetedAt < 3000) return;   // 3 秒内不重复弹
    greetedAt = Date.now();
    m.classList.remove("greet");
    void m.offsetWidth;
    m.classList.add("greet");
    setTimeout(() => m.classList.remove("greet"), 820);
  }

  function onShow() {
    const stage = $("#spiritStage");
    if (!stage || !stage.offsetParent) return;
    if (!lastText) { greetOnce(); rotate(true); }
    startTimer();
  }

  function wire() {
    const stage = $("#spiritStage");
    if (!stage) return;

    // 屏幕切换：显示助手页时开口
    const ai = document.querySelector('[data-screen="ai"]');
    if (ai && "MutationObserver" in window) {
      new MutationObserver(() => {
        if (ai.classList.contains("on")) setTimeout(() => { greetOnce(); rotate(true); }, 260);
      }).observe(ai, { attributes: true, attributeFilter: ["class"] });
    }

    // 点吉祥物：挥手 + 下一句
    const mascot = $("#spiritMascot");
    if (mascot) {
      mascot.addEventListener("click", () => {
        if (!reduce()) {
          mascot.classList.add("wave");
          mascot.classList.add("happy");
          setTimeout(() => { mascot.classList.remove("wave"); mascot.classList.remove("happy"); }, 1300);
        }
        rotate(true);
      });
    }

    // 气泡里的「带我去」：直接替用户发出去
    const go = $("#spiritGo");
    if (go) {
      go.addEventListener("click", () => {
        const p = go.dataset.prompt || "";
        const input = $("#aiInput");
        const form = $("#aiForm");
        if (!p || !input || !form) return;
        input.value = p;
        form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      });
    }

    // 发出消息 → 进入思考态；助手回话后退出
    const form = $("#aiForm");
    const mascotEl = $("#spiritMascot");
    if (form && mascotEl) {
      form.addEventListener("submit", () => {
        mascotEl.classList.add("thinking");
        say("我想想，别急。", "", {});
        setTimeout(() => mascotEl.classList.remove("thinking"), 14000);
      });
    }

    // 用户开始打字就别插话
    const input = $("#aiInput");
    if (input) {
      input.addEventListener("input", () => { typedAt = Date.now(); });
      input.addEventListener("focus", () => { typedAt = Date.now(); });
    }

    // 空对话时不显示欢迎 chip（小票灵的气泡已承担开场，避免两排胶囊重复）
    const log = $("#aiLog");
    const chips = $("#aiChips");
    const aiScreen = document.querySelector('[data-screen="ai"]');
    const syncChips = () => {
      if (!log || !chips) return;
      const has = !!log.innerText.trim();
      chips.hidden = !has;
      if (aiScreen) aiScreen.classList.toggle("has-log", has);
    };
    if (log) {
      syncChips();
      new MutationObserver(syncChips).observe(log, { childList: true, subtree: true, characterData: true });
      new MutationObserver(() => {
        const m = $("#spiritMascot");
        if (m && m.classList.contains("thinking")) {
          m.classList.remove("thinking");
          say("办好了，你看这句。", "", {});
        }
      }).observe(log, { childList: true });
    }

    // 用户按了常用问题，气泡换成对应的话
    document.querySelectorAll("[data-agent-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        typedAt = Date.now();
        say("好，我来查：" + btn.textContent.trim(), "", {});
      });
    });
  }

  function init() {
    wire();
    // 首屏直接显示助手页时也开口
    const ai = document.querySelector('[data-screen="ai"]');
    if (ai && ai.classList.contains("on")) setTimeout(() => { greetOnce(); rotate(true); }, 400);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.PGSpirit = { say, rotate, get lastText() { return lastText; } };
})();