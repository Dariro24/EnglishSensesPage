type ChallengeOption = { id: string; label: string };
type ChallengeQuestion = {
  id: string;
  type: "image" | "audio";
  prompt: string;
  image?: { src: string | null; alt: string; width: number; height: number };
  audio?: { src: string | null; mimeType: string };
  options: ChallengeOption[];
  correctOptionId: string;
  explanation: string;
};
type ChallengeConfig = {
  title: string;
  labels: Record<string, string>;
  questions: ChallengeQuestion[];
  completion: {
    performanceLevels: {
      id: string;
      minimumPercent: number;
      theme: string;
      title: string;
      subtitle: string;
    }[];
  };
};
type CelebrationParticle = {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  gravity: number;
  rotation: number;
  spin: number;
  width: number;
  height: number;
  color: string;
  shape: "circle" | "rect" | "triangle";
  lifetime: number;
};

document.querySelectorAll<HTMLElement>("[data-english-challenge]").forEach((root) => {
  const rawConfig = root.dataset.config;
  if (!rawConfig) return;

  const config = JSON.parse(rawConfig) as ChallengeConfig;
  const screens = [...root.querySelectorAll<HTMLElement>("[data-screen]")];
  const counter = root.querySelector<HTMLElement>("[data-counter]");
  const progress = root.querySelector<HTMLElement>("[data-progress]");
  const media = root.querySelector<HTMLElement>("[data-media]");
  const selectInstruction = root.querySelector<HTMLElement>("[data-select-instruction]");
  const prompt = root.querySelector<HTMLElement>("[data-prompt]");
  const options = root.querySelector<HTMLElement>("[data-options]");
  const feedback = root.querySelector<HTMLElement>("[data-feedback]");
  const next = root.querySelector<HTMLButtonElement>("[data-next]");
  const audioContainer = root.querySelector<HTMLElement>("[data-audio-container]");
  const audioPlayer = root.querySelector<HTMLElement>("[data-audio-player]");
  const audioUnavailable = root.querySelector<HTMLElement>("[data-audio-unavailable]");
  const audioStatus = root.querySelector<HTMLElement>("[data-audio-status]");
  const completion = root.querySelector<HTMLElement>('[data-screen="completion"]');
  const celebrationCanvas = root.querySelector<HTMLCanvasElement>("[data-celebration-canvas]");
  const completionTitle = root.querySelector<HTMLElement>("[data-completion-title]");
  const completionSubtitle = root.querySelector<HTMLElement>("[data-completion-subtitle]");
  const answers = new Map<string, boolean>();
  let current = 0;
  let answered = false;
  let advancing = false;
  let activeAudio: HTMLAudioElement | null = null;
  let celebrationHasRun = false;
  let celebrationRunning = false;
  let celebrationFrame = 0;
  let celebrationElapsed = 0;
  let lastCelebrationFrame = 0;
  let celebrationParticles: CelebrationParticle[] = [];
  let stopCelebration = () => {};

  const showScreen = (name: string) => {
    if (name !== "completion") stopCelebration();
    screens.forEach((screen) => { screen.hidden = screen.dataset.screen !== name; });
  };

  const stopAudio = () => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
      activeAudio = null;
    }
    if (audioPlayer) audioPlayer.replaceChildren();
  };

  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  let celebrationContext: CanvasRenderingContext2D | null = null;
  let celebrationWidth = 0;
  let celebrationHeight = 0;

  const drawCelebrationFrame = (timestamp: number) => {
    if (!celebrationRunning || !celebrationContext || !celebrationCanvas || document.hidden) {
      celebrationFrame = 0;
      return;
    }

    if (lastCelebrationFrame) celebrationElapsed += Math.min(timestamp - lastCelebrationFrame, 48);
    lastCelebrationFrame = timestamp;
    celebrationContext.clearRect(0, 0, celebrationWidth, celebrationHeight);
    const elapsedSeconds = celebrationElapsed / 1000;

    celebrationParticles.forEach((particle) => {
      const age = elapsedSeconds;
      if (age >= particle.lifetime) return;
      const x = particle.x + particle.velocityX * age;
      const y = particle.y + particle.velocityY * age + 0.5 * particle.gravity * age * age;
      const fadeIn = Math.min(1, age / 0.14);
      const fadeOut = Math.min(1, (particle.lifetime - age) / 0.65);
      celebrationContext!.save();
      celebrationContext!.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut));
      celebrationContext!.translate(x, y);
      celebrationContext!.rotate(particle.rotation + particle.spin * age);
      celebrationContext!.fillStyle = particle.color;
      if (particle.shape === "circle") {
        celebrationContext!.beginPath();
        celebrationContext!.arc(0, 0, particle.width / 2, 0, Math.PI * 2);
        celebrationContext!.fill();
      } else if (particle.shape === "triangle") {
        celebrationContext!.beginPath();
        celebrationContext!.moveTo(0, -particle.height / 2);
        celebrationContext!.lineTo(particle.width / 2, particle.height / 2);
        celebrationContext!.lineTo(-particle.width / 2, particle.height / 2);
        celebrationContext!.closePath();
        celebrationContext!.fill();
      } else {
        celebrationContext!.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height);
      }
      celebrationContext!.restore();
    });

    if (celebrationElapsed < 3100) {
      celebrationFrame = requestAnimationFrame(drawCelebrationFrame);
    } else {
      celebrationContext.clearRect(0, 0, celebrationWidth, celebrationHeight);
      celebrationRunning = false;
      celebrationFrame = 0;
      celebrationParticles = [];
    }
  };

  const handleCelebrationVisibility = () => {
    completion?.classList.toggle("is-ambient-paused", document.hidden);
    if (document.hidden) {
      if (celebrationFrame) cancelAnimationFrame(celebrationFrame);
      celebrationFrame = 0;
    } else if (celebrationRunning && !celebrationFrame) {
      lastCelebrationFrame = 0;
      celebrationFrame = requestAnimationFrame(drawCelebrationFrame);
    }
  };

  const handleMotionPreference = () => {
    if (!motionPreference.matches) return;
    celebrationRunning = false;
    if (celebrationFrame) cancelAnimationFrame(celebrationFrame);
    celebrationFrame = 0;
    celebrationParticles = [];
    celebrationContext?.clearRect(0, 0, celebrationWidth, celebrationHeight);
    completion?.classList.remove("is-celebrating");
  };

  const startCelebration = () => {
    if (celebrationHasRun || !completion || !celebrationCanvas || motionPreference.matches) return;
    const bounds = completion.getBoundingClientRect();
    const context = celebrationCanvas.getContext("2d");
    if (!context || bounds.width <= 0 || bounds.height <= 0) return;

    celebrationHasRun = true;
    celebrationRunning = true;
    celebrationElapsed = 0;
    lastCelebrationFrame = 0;
    celebrationWidth = bounds.width;
    celebrationHeight = bounds.height;
    const particleScale = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.25 : 1.5);
    celebrationCanvas.width = Math.round(celebrationWidth * particleScale);
    celebrationCanvas.height = Math.round(celebrationHeight * particleScale);
    context.setTransform(particleScale, 0, 0, particleScale, 0, 0);
    celebrationContext = context;

    const theme = getComputedStyle(completion);
    const colors = [
      theme.getPropertyValue("--confetti-a").trim(),
      theme.getPropertyValue("--confetti-b").trim(),
      theme.getPropertyValue("--confetti-c").trim() || "#fff",
    ].filter(Boolean);
    const particleCount = window.innerWidth < 768 ? 38 : 76;
    celebrationParticles = Array.from({ length: particleCount }, (_, index) => {
      const fromLeft = index < particleCount / 2;
      const direction = fromLeft ? 1 : -1;
      return {
        x: fromLeft ? Math.random() * celebrationWidth * 0.08 : celebrationWidth * (0.92 + Math.random() * 0.08),
        y: celebrationHeight * (0.78 + Math.random() * 0.2),
        velocityX: direction * (90 + Math.random() * 330),
        velocityY: -(340 + Math.random() * 390),
        gravity: 240 + Math.random() * 220,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 9,
        width: 5 + Math.random() * 8,
        height: 7 + Math.random() * 11,
        color: colors[Math.floor(Math.random() * colors.length)],
        shape: (["rect", "circle", "triangle"] as const)[Math.floor(Math.random() * 3)]!,
        lifetime: 2.55 + Math.random() * 0.55,
      };
    });

    completion.classList.add("is-celebrating");
    completion.classList.toggle("is-ambient-paused", document.hidden);
    document.addEventListener("visibilitychange", handleCelebrationVisibility);
    motionPreference.addEventListener("change", handleMotionPreference);
    if (!document.hidden) celebrationFrame = requestAnimationFrame(drawCelebrationFrame);
  };

  stopCelebration = () => {
    celebrationRunning = false;
    if (celebrationFrame) cancelAnimationFrame(celebrationFrame);
    celebrationFrame = 0;
    document.removeEventListener("visibilitychange", handleCelebrationVisibility);
    motionPreference.removeEventListener("change", handleMotionPreference);
    completion?.classList.remove("is-celebrating", "is-ambient-paused");
    celebrationContext?.clearRect(0, 0, celebrationWidth, celebrationHeight);
    celebrationParticles = [];
  };

  const renderMedia = (question: ChallengeQuestion) => {
    if (!media || !audioContainer || !audioUnavailable || !audioPlayer) return;
    media.replaceChildren();
    audioContainer.hidden = question.type !== "audio";
    audioUnavailable.hidden = Boolean(question.audio?.src);
    if (question.type === "audio") {
      media.className = "challenge-question__media challenge-question__media--image challenge-question__media--audio";
      const audioCard = document.createElement("button");
      audioCard.type = "button";
      audioCard.className = "challenge-audio-card";
      audioCard.setAttribute("aria-label", config.labels.audioPrompt);
      audioCard.setAttribute("aria-describedby", "challenge-audio-status");
      audioCard.setAttribute("aria-pressed", "false");
      if (question.image?.src) {
        const image = document.createElement("img");
        image.src = question.image.src;
        image.alt = "";
        image.width = question.image.width;
        image.height = question.image.height;
        image.loading = "lazy";
        image.decoding = "async";
        audioCard.append(image);
      } else {
        const fallback = document.createElement("span");
        fallback.className = "challenge-audio-card__fallback";
        fallback.textContent = config.labels.audioPrompt;
        audioCard.append(fallback);
      }
      const playbackIndicator = document.createElement("span");
      playbackIndicator.className = "challenge-audio-card__indicator";
      playbackIndicator.setAttribute("aria-hidden", "true");
      playbackIndicator.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
      audioCard.append(playbackIndicator);
      media.append(audioCard);

      if (question.audio?.src) {
        const audio = document.createElement("audio");
        audio.preload = "none";
        audio.setAttribute("aria-hidden", "true");
        audio.tabIndex = -1;
        const source = document.createElement("source");
        source.src = question.audio.src;
        source.type = question.audio.mimeType;
        audio.append(source);
        audioPlayer.append(audio);
        activeAudio = audio;
        audioUnavailable.hidden = true;
        if (audioStatus) audioStatus.textContent = "";

        const setPlaybackError = () => {
          audioCard.disabled = true;
          audioCard.classList.remove("is-playing");
          audioCard.classList.add("has-error");
          audioCard.setAttribute("aria-pressed", "false");
          audioCard.setAttribute("aria-label", config.labels.audioError);
          if (audioStatus) audioStatus.textContent = config.labels.audioError;
        };

        audioCard.addEventListener("click", () => {
          if (audio.paused) {
            if (audio.ended) audio.currentTime = 0;
            audio.play().catch(setPlaybackError);
          } else {
            audio.pause();
          }
        });
        audio.addEventListener("play", () => {
          audioCard.classList.add("is-playing");
          audioCard.setAttribute("aria-pressed", "true");
          audioCard.setAttribute("aria-label", config.labels.audioPause);
          if (audioStatus) audioStatus.textContent = config.labels.audioPlaying;
        });
        audio.addEventListener("pause", () => {
          audioCard.classList.remove("is-playing");
          audioCard.setAttribute("aria-pressed", "false");
          if (!audioCard.disabled) {
            audioCard.setAttribute("aria-label", config.labels.audioPrompt);
            if (audioStatus) audioStatus.textContent = "";
          }
        });
        audio.addEventListener("ended", () => {
          audio.currentTime = 0;
          audioCard.classList.remove("is-playing");
          audioCard.setAttribute("aria-pressed", "false");
          audioCard.setAttribute("aria-label", config.labels.audioPrompt);
          if (audioStatus) audioStatus.textContent = "";
        });
        audio.addEventListener("error", setPlaybackError);
      } else {
        audioCard.disabled = true;
      }
    } else {
      media.className = "challenge-question__media";
      if (question.image?.src) {
        media.classList.add("challenge-question__media--image");
        const image = document.createElement("img");
        image.src = question.image.src;
        image.alt = question.image.alt;
        image.width = question.image.width;
        image.height = question.image.height;
        image.loading = "lazy";
        image.decoding = "async";
        media.append(image);
      } else {
        const placeholder = document.createElement("div");
        placeholder.className = "challenge-media-placeholder";
        placeholder.setAttribute("role", "img");
        placeholder.setAttribute("aria-label", question.image?.alt || "Imagen del reto pendiente");
        placeholder.innerHTML = '<span>NAIL<br />DETAIL</span><i></i><i></i><i></i>';
        media.append(placeholder);
      }
    }
  };

  const renderQuestion = () => {
    const question = config.questions[current];
    answered = false;
    advancing = false;
    if (!question) return;
    stopAudio();
    showScreen("question");
    if (counter) counter.textContent = `${String(current + 1).padStart(2, "0")}/${String(config.questions.length).padStart(2, "0")}`;
    if (progress) {
      progress.setAttribute("aria-valuenow", String(current + 1));
      progress.querySelectorAll<HTMLElement>("[data-progress-segment]").forEach((segment, index) => {
        segment.classList.toggle("is-complete", index < current);
        segment.classList.toggle("is-current", index === current);
      });
    }
    if (prompt) prompt.textContent = question.prompt;
    renderMedia(question);
    if (selectInstruction) selectInstruction.hidden = false;
    if (feedback) { feedback.hidden = true; feedback.replaceChildren(); }
    if (next) next.hidden = true;
    if (!options) return;
    options.replaceChildren();
    question.options.forEach((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "challenge-option";
      button.dataset.optionId = option.id;
      button.setAttribute("aria-pressed", "false");
      const marker = document.createElement("span");
      marker.className = "challenge-option__marker";
      marker.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.className = "challenge-option__label";
      label.textContent = option.label;
      button.append(label, marker);
      button.addEventListener("click", () => chooseAnswer(option.id));
      options.append(button);
    });
    prompt?.focus({ preventScroll: true });
  };

  const chooseAnswer = (optionId: string) => {
    if (answered) return;
    const question = config.questions[current];
    if (!question || answers.has(question.id)) return;
    answered = true;
    const correct = optionId === question.correctOptionId;
    answers.set(question.id, correct);
    options?.querySelectorAll<HTMLButtonElement>(".challenge-option").forEach((button) => {
      const isSelected = button.dataset.optionId === optionId;
      button.disabled = true;
      button.setAttribute("aria-pressed", String(isSelected));
      const optionLabel = question.options.find((option) => option.id === button.dataset.optionId)?.label || "";
      const isCorrectOption = button.dataset.optionId === question.correctOptionId;
      const spokenStatus = isCorrectOption
        ? config.labels.correctAnswer
        : isSelected
          ? config.labels.incorrect
          : "";
      button.setAttribute("aria-label", [optionLabel, spokenStatus].filter(Boolean).join(", "));
      if (isCorrectOption || isSelected) {
        button.classList.add(isCorrectOption ? "is-correct" : "is-incorrect");
        const marker = button.querySelector<HTMLElement>(".challenge-option__marker");
        if (marker) marker.textContent = isCorrectOption ? "✓" : "×";
      }
    });
    if (feedback) {
      const title = document.createElement("strong");
      title.className = correct ? "challenge-feedback__title is-correct" : "challenge-feedback__title is-incorrect";
      title.textContent = correct ? config.labels.correct : config.labels.incorrect;
      const explanation = document.createElement("span");
      explanation.className = "challenge-feedback__explanation";
      explanation.textContent = question.explanation;
      feedback.replaceChildren(title, explanation);
      feedback.hidden = false;
    }
    if (selectInstruction) selectInstruction.hidden = true;
    if (next) next.hidden = false;
  };

  const finishChallenge = () => {
    const totalQuestions = config.questions.length;
    const correctAnswers = [...answers.values()].filter(Boolean).length;
    const percentage = totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;
    const level = [...config.completion.performanceLevels]
      .sort((first, second) => second.minimumPercent - first.minimumPercent)
      .find((candidate) => percentage >= candidate.minimumPercent);

    if (completion && level) completion.dataset.theme = level.theme;
    if (completionTitle && level) completionTitle.textContent = level.title;
    if (completionSubtitle && level) completionSubtitle.textContent = level.subtitle;
    showScreen("completion");
    completion?.scrollIntoView({ block: "start", behavior: "instant" });
    startCelebration();
    root.querySelector<HTMLElement>("[data-coupon-link]")?.focus({ preventScroll: true });
  };

  root.querySelector<HTMLButtonElement>("[data-start]")?.addEventListener("click", renderQuestion);
  next?.addEventListener("click", () => {
    if (!answered || advancing) return;
    advancing = true;
    stopAudio();
    if (current === config.questions.length - 1) {
      finishChallenge();
      return;
    }
    current += 1;
    renderQuestion();
  });
});
