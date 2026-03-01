const App = {
  currentView: "home",
  questions: [],
  currentIndex: 0,
  score: 0,
  answered: false,
  domainName: "",
  stats: null,

  init() {
    this.bindNav();
    this.showView("home");
  },

  bindNav() {
    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const view = tab.dataset.view;
        this.showView(view);
      });
    });
  },

  showView(view) {
    this.currentView = view;
    document.querySelectorAll(".nav-tab").forEach((t) => t.classList.remove("active"));
    document.querySelector(`.nav-tab[data-view="${view}"]`)?.classList.add("active");

    document.getElementById("home-view").style.display = view === "home" ? "block" : "none";
    document.getElementById("quiz-view").style.display = view === "quiz" ? "block" : "none";
    document.getElementById("stats-view").style.display = view === "stats" ? "block" : "none";

    if (view === "stats") this.loadStats();
    if (view === "home") this.refreshHome();
  },

  async refreshHome() {
    const res = await fetch("/api/stats");
    const data = await res.json();
    const badge = document.getElementById("review-badge");
    if (data.incorrect_count > 0) {
      badge.textContent = data.incorrect_count;
      badge.style.display = "inline-block";
    } else {
      badge.style.display = "none";
    }

    // Update domain cards with per-domain stats
    document.querySelectorAll(".domain-card").forEach((card) => {
      const domainName = card.dataset.domainName;
      const statsEl = card.querySelector(".domain-stats");
      if (data.stats[domainName]) {
        const s = data.stats[domainName];
        const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
        statsEl.innerHTML = `
          <span class="stat correct">${s.correct} correct</span>
          <span class="stat incorrect">${s.incorrect} wrong</span>
          <span class="stat">${pct}%</span>
        `;
      } else {
        statsEl.innerHTML = `<span class="stat">Not attempted</span>`;
      }
    });
  },

  async startQuiz(domainId, mode = "domain") {
    let url = `/api/questions?mode=${mode}`;
    if (mode === "domain") url += `&domain_id=${domainId}`;

    const res = await fetch(url);
    const data = await res.json();

    if (data.questions.length === 0) {
      if (mode === "review") {
        alert("No incorrect questions to review. Great job!");
      }
      return;
    }

    this.questions = data.questions;
    this.domainName = data.domain_name;
    this.currentIndex = 0;
    this.score = 0;
    this.answered = false;

    this.showView("quiz");
    this.renderQuestion();
  },

  renderQuestion() {
    const view = document.getElementById("quiz-view");
    const q = this.questions[this.currentIndex];
    const total = this.questions.length;
    const progress = ((this.currentIndex) / total) * 100;
    const letters = ["A", "B", "C", "D"];

    view.innerHTML = `
      <div class="quiz-header">
        <span class="quiz-title">${this.domainName}</span>
        <span class="quiz-progress">${this.currentIndex + 1} / ${total}</span>
      </div>
      <div class="progress-bar-container">
        <div class="progress-bar" style="width: ${progress}%"></div>
      </div>
      ${q.domain_name ? `<span class="question-domain-tag">${q.domain_name}</span>` : ""}
      <div class="question-text">${q.question}</div>
      <div class="result-banner" id="result-banner"></div>
      <div class="options-list" id="options-list">
        ${q.options
          .map(
            (opt, i) => `
          <button class="option-btn" data-index="${i}" onclick="App.selectOption(${i})">
            <span class="option-letter">${letters[i]}</span>
            <span>${opt}</span>
          </button>
        `
          )
          .join("")}
      </div>
      <div class="explanation" id="explanation"></div>
      <div class="quiz-actions">
        <button class="btn btn-secondary" onclick="App.showView('home')">Exit Quiz</button>
        <button class="btn btn-primary" id="next-btn" style="display:none" onclick="App.nextQuestion()">
          ${this.currentIndex < total - 1 ? "Next Question" : "See Results"}
        </button>
      </div>
    `;
  },

  async selectOption(index) {
    if (this.answered) return;
    this.answered = true;

    const q = this.questions[this.currentIndex];
    const buttons = document.querySelectorAll(".option-btn");

    // Submit answer
    const res = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question_id: q.id,
        selected: index,
        domain_name: q.domain_name || this.domainName,
      }),
    });
    const result = await res.json();

    // Show result banner
    const banner = document.getElementById("result-banner");
    if (result.correct) {
      this.score++;
      banner.className = "result-banner show correct";
      banner.textContent = "Correct!";
    } else {
      banner.className = "result-banner show incorrect";
      banner.textContent = "Incorrect";
    }

    // Highlight options
    buttons.forEach((btn, i) => {
      btn.classList.add("disabled");
      if (i === result.correct_answer) {
        btn.classList.add("correct");
      }
      if (i === index && !result.correct) {
        btn.classList.add("wrong");
      }
    });

    // Show explanation
    const expEl = document.getElementById("explanation");
    expEl.className = "explanation show";
    expEl.innerHTML = `
      <div class="explanation-label">Explanation</div>
      <p>${result.explanation}</p>
    `;

    document.getElementById("next-btn").style.display = "inline-block";
  },

  nextQuestion() {
    this.currentIndex++;
    this.answered = false;

    if (this.currentIndex >= this.questions.length) {
      this.showResults();
      return;
    }

    this.renderQuestion();
  },

  showResults() {
    const view = document.getElementById("quiz-view");
    const total = this.questions.length;
    const pct = Math.round((this.score / total) * 100);

    view.innerHTML = `
      <div class="quiz-complete">
        <h2>Quiz Complete!</h2>
        <p class="score-label">${this.domainName}</p>
        <div class="score">${pct}%</div>
        <p class="score-label">${this.score} out of ${total} correct</p>
        <div class="actions">
          <button class="btn btn-secondary" onclick="App.showView('home')">Back to Domains</button>
          <button class="btn btn-primary" onclick="App.startQuiz(null, 'review')">Review Incorrect</button>
        </div>
      </div>
    `;
  },

  async loadStats() {
    const res = await fetch("/api/stats");
    const data = await res.json();
    const view = document.getElementById("stats-view");

    let totalCorrect = 0;
    let totalIncorrect = 0;
    Object.values(data.stats).forEach((s) => {
      totalCorrect += s.correct;
      totalIncorrect += s.incorrect;
    });
    const totalAnswered = totalCorrect + totalIncorrect;

    const domainRows = Object.entries(data.stats)
      .map(([name, s]) => {
        const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
        return `
        <div class="domain-stat-row">
          <span class="domain-stat-name">${name}</span>
          <div class="domain-stat-numbers">
            <span class="correct-num">${s.correct} correct</span>
            <span class="incorrect-num">${s.incorrect} wrong</span>
            <span>${pct}%</span>
            <div class="score-bar-bg">
              <div class="score-bar" style="width: ${pct}%"></div>
            </div>
          </div>
        </div>
      `;
      })
      .join("");

    view.innerHTML = `
      <h2 style="margin-bottom:20px;">Performance Statistics</h2>
      <div class="stats-grid">
        <div class="stat-card total-card">
          <div class="stat-value">${totalAnswered}</div>
          <div class="stat-label">Total Answered</div>
        </div>
        <div class="stat-card correct-card">
          <div class="stat-value">${totalCorrect}</div>
          <div class="stat-label">Correct</div>
        </div>
        <div class="stat-card incorrect-card">
          <div class="stat-value">${totalIncorrect}</div>
          <div class="stat-label">Incorrect</div>
        </div>
      </div>
      ${
        domainRows
          ? `<h3 style="margin-bottom:14px;">By Domain</h3><div class="domain-stats-list">${domainRows}</div>`
          : '<div class="empty-state"><h3>No Stats Yet</h3><p>Complete a quiz to see your performance breakdown.</p></div>'
      }
      <div style="margin-top:24px; text-align:right;">
        <button class="btn btn-danger" onclick="App.resetStats()">Reset All Progress</button>
      </div>
    `;
  },

  async resetStats() {
    if (!confirm("Are you sure you want to reset all progress? This cannot be undone.")) return;
    await fetch("/api/reset", { method: "POST" });
    this.loadStats();
    // Update badge
    const badge = document.getElementById("review-badge");
    badge.style.display = "none";
  },
};

document.addEventListener("DOMContentLoaded", () => App.init());
