const $ = (selector) => document.querySelector(selector);

// ── Typewriter state ──
let typewriterTimer = null;
let typewriterFullText = "";
let typewriterIndex = 0;
let isTypewriting = false;

// ── Attachments state ──
let attachmentsList = [];

const providerPresets = {
  openai: {
    label: "OpenAI",
    apiType: "openai",
    model: "",
    baseUrl: "https://api.openai.com/v1"
  },
  anthropic: {
    label: "Anthropic",
    apiType: "anthropic",
    model: "",
    baseUrl: "https://api.anthropic.com/v1"
  },
  gemini: {
    label: "Google Gemini",
    apiType: "gemini",
    model: "gemini-3-flash-preview",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta"
  },
  deepseek: {
    label: "DeepSeek",
    apiType: "openai",
    model: "deepseek-v4-flash",
    baseUrl: "https://api.deepseek.com"
  },
  moonshot: {
    label: "Moonshot / Kimi",
    apiType: "openai",
    model: "",
    baseUrl: "https://api.moonshot.cn/v1"
  },
  dashscope: {
    label: "Alibaba DashScope / Qwen",
    apiType: "openai",
    model: "",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1"
  },
  zhipu: {
    label: "Zhipu GLM",
    apiType: "openai",
    model: "",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4"
  },
  xai: {
    label: "xAI",
    apiType: "openai",
    model: "",
    baseUrl: "https://api.x.ai/v1"
  },
  openrouter: {
    label: "OpenRouter",
    apiType: "openai",
    model: "",
    baseUrl: "https://openrouter.ai/api/v1"
  },
  mistral: {
    label: "Mistral AI",
    apiType: "openai",
    model: "",
    baseUrl: "https://api.mistral.ai/v1"
  },
  groq: {
    label: "Groq",
    apiType: "openai",
    model: "",
    baseUrl: "https://api.groq.com/openai/v1"
  },
  siliconflow: {
    label: "SiliconFlow",
    apiType: "openai",
    model: "",
    baseUrl: "https://api.siliconflow.cn/v1"
  }
};

const defaultProxyUrl = "";
const configStorageKey = "socrates-config-v2";
const legacyConfigStorageKey = "socrates-config";
const themeStorageKey = "socrates-theme";
const themeClassNames = ["theme-purple", "theme-cyber", "theme-light"];
const themeValues = ["default", "purple", "cyber", "light"];

const modelCatalog = [
  { type: "section", label: "默认模型" },
  {
    key: "auto",
    name: "DeepSeek",
    tier: "Default",
    providerKey: "deepseek",
    model: "deepseek-v4-flash"
  },
  { type: "section", label: "自定义" },
  {
    key: "custom",
    name: "自定义模型",
    tier: "Manual",
    providerKey: "openai",
    model: "",
    baseUrl: "",
    custom: true
  }
];

const sampleCode = `prices = [16, 24, 38, 41]
discount = 0.8

total = 0
for i in range(1, len(prices)):
    total += prices[i] * discount

print("折后总价：", round(totla, 2))`;

const sampleError = `NameError: name 'totla' is not defined
另外，输出的总价似乎没有把第一个商品算进去。`;

const modeCopy = {
  debug: {
    codePaneTitle: "学生代码",
    codeLabel: "代码片段",
    codePlaceholder: "粘贴你的代码到这里…",
    errorLabel: "报错信息 / 异常现象",
    errorPlaceholder: "把终端里的报错、错误输出或你观察到的现象贴在这里。",
    noteLabel: "",
    notePlaceholder: "先写清楚目标和现象：我希望程序……但现在看到……",
    mentorTitle: "你好，同学！我会追问，不会代写",
    mentorText: "如果你想直接要答案，我会先帮你回到证据、变量、分支和输出。",
    thinking: "我正在检查代码和你的记录，稍等一下。",
    empty: "先粘贴一段需要排错的代码，我才能开始提问。",
    sampleLoaded: "示例已载入。请先读代码，写下当前阶段记录，再点击“开始引导”。",
    responsePlaceholder: "粘贴代码、报错和当前阶段记录后，点击“开始引导”。我会帮你把证据、判断和最小验证连起来。"
  }
};

const debugPhaseInputGuidance = {
  observation: "先写清楚目标和现象：我希望程序……但现在看到……",
  hypothesis: "写一句自己的判断：我怀疑问题在……因为我观察到……",
  verification: "写下要验证的判断和最小测试：如果我的猜想对，运行后应该看到……",
  modification: "写下最小修改和复测点：我只改……然后用……确认。"
};

function getVerificationTransitionText() {
  return "你的猜想已经可以拿去检验了。\n\n接下来先不继续解释答案，我们把它放进一个临时代码副本里做最小验证：只改验证代码、运行测试、看输出是否支持你的判断。";
}

const state = {
  turns: [],
  chats: [],
  activeChatId: "",
  activeChatTitle: "",
  activeRecordName: "",
  activeFileCategory: "profile",
  folders: {},
  activeMode: "debug",
  currentDebugPhase: "observation",
  currentFilePath: "",
  fileStates: {},
  isRunning: false,
  mainRunState: "idle",
  mainExitCode: null,
  mainRunToken: "",
  lastTerminalLength: 0,
  sandboxActive: false,
  isSandboxRunning: false,
  sandboxRunState: "idle",
  sandboxExitCode: null,
  sandboxLastOutput: "",
  sandboxRunToken: "",
  sandboxTerminalPromptIndex: 0,
  verificationAttempts: [],
  codeAnnotationsEnabled: localStorage.getItem("socrates-code-annotations") !== "false",
  connectionStatus: "unconfigured",
  latestObservationTurn: null,
  activeHypothesisTarget: null,
  challengeState: null,
  challengeConversations: {},
  selectedChallengeId: "",
  tutorialIndex: null,
  learningState: null,
  globalMemory: null,
  observationFloatExpanded: false,
  observationMapExpanded: false,
  inputDockCollapsed: false,
  homeShowAllChats: false,
  diagnoseRunToken: "",
  stageActionToken: "",
  
  // Mindmap Zoom/Pan and interactive state
  mindmapZoom: 1,
  mindmapPanX: 50,
  mindmapPanY: 150,
  mindmapCollapsed: new Set(),
  highlightedCodeLines: []
};

const pipelineSteps = [
  { phase: "observation", id: "step-observe" },
  { phase: "hypothesis", id: "step-guess" },
  { phase: "verification", id: "step-verify" },
  { phase: "modification", id: "step-fix" }
];
let selectedModelKey = "auto";
let activeAdvancedModelKey = "auto";
let savedModelSettings = {};
let homeSearchTimer = null;
let _homeBgAnimFrame = null;
let pendingOpenFileOptions = {};

init();

async function init() {
  initTheme();
  initSplashScreen();
  loadSavedConfig();
  loadTutorialIndex();
  showHomeScreen();

  $("#homeOpenFileBtn")?.addEventListener("click", () => handleOpenFile({ createChat: true, isAnalysisMode: false }));
  $("#homeThemeToggleBtn")?.addEventListener("click", toggleHomeTheme);
  $("#homeOpenDrawerBtn")?.addEventListener("click", toggleDrawer);
  $("#homeSearchInput")?.addEventListener("input", debounceHomeSearch);
  $("#homeSearchSubmitBtn")?.addEventListener("click", () => {
    state.homeShowAllChats = true;
    loadChats($("#homeSearchInput")?.value || "");
  });
  $("#homeViewAllLink")?.addEventListener("click", (e) => {
    e.preventDefault();
    toggleHomeChatScope();
  });
  $("#homeChatList")?.addEventListener("click", handleHomeChatClick);
  $("#homeChatList")?.addEventListener("keydown", handleHomeChatKeydown);
  $("#backHomeBtn")?.addEventListener("click", async () => {
    await persistCurrentChatUiState();
    await resetChatRuntimeState({ stopProcesses: true, clearTerminal: false });
    showHomeScreen();
  });
  $("#modelSelectButton").addEventListener("click", toggleModelMenu);
  $("#modelMenuPanel").addEventListener("click", handleModelMenuClick);
  $("#openModelSettings").addEventListener("click", () => openAdvancedSettings(selectedModelKey));
  $("#modelSettingsBackdrop").addEventListener("click", closeAdvancedSettings);
  $("#closeAdvanced").addEventListener("click", closeAdvancedSettings);
  $("#openDrawer").addEventListener("click", toggleDrawer);
  $("#closeDrawer").addEventListener("click", closeDrawer);
  $("#drawerBackdrop").addEventListener("click", closeDrawer);
  document.addEventListener("click", handleDocumentClick);
  document.addEventListener("keydown", handleDocumentKeydown);
  $("#provider").addEventListener("change", handleProviderChange);
  $("#apiKey").addEventListener("input", markModelSettingsDirty);
  $("#model").addEventListener("input", markModelSettingsDirty);
  $("#baseUrl").addEventListener("input", markModelSettingsDirty);
  $("#proxyUrl").addEventListener("input", markModelSettingsDirty);
  $("#themeSelect")?.addEventListener("change", handleThemeChange);
  $("#saveConfig").addEventListener("click", saveConfig);
  $("#toggleSecret").addEventListener("click", toggleSecret);
  $("#diagnose").addEventListener("click", runDiagnoseWorkflow);
  $("#passChallengeBtn")?.addEventListener("click", handleStageActionButton);
  $("#toggleInputDockBtn")?.addEventListener("click", toggleInputDock);
  $("#copyResponse").addEventListener("click", copyResponse);
  $("#responseOutput")?.addEventListener("click", handleObservationMindmapAction);
  $("#turnHistory")?.addEventListener("click", handleObservationMindmapAction);
  $("#challengeTabs")?.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-challenge-tab]");
    if (tab) selectChallengeTab(tab.dataset.challengeTab);
  });
  $("#closeObservationMapBtn")?.addEventListener("click", closeObservationMapFromFloat);
  window.addEventListener("resize", () => renderObservationMiniMap());
  $("#loadSample")?.addEventListener("click", () => { loadSample(); showToast("示例已载入", "info"); });
  $("#welcomeOpenFile")?.addEventListener("click", () => handleOpenFile({ createChat: true }));
  $("#learnerNote").addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); runDiagnoseWorkflow(); }
  });
  $("#codeInput").addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); runDiagnoseWorkflow(); }
  });
  $("#codeInput").addEventListener("input", renderCodeEditorAnnotations);
  $("#codeInput").addEventListener("scroll", syncCodeEditorScroll);
  $("#errorInput").addEventListener("input", renderCodeEditorAnnotations);
  $("#language").addEventListener("change", renderCodeEditorAnnotations);
  $("#toggleCodeAnnotations").addEventListener("click", toggleCodeAnnotations);
  $("#refreshRecords").addEventListener("click", loadRecordList);
  $("#recordCategoryTabs")?.addEventListener("click", handleRecordCategoryClick);
  $("#recordList").addEventListener("click", handleRecordListClick);
  $("#saveRecord").addEventListener("click", saveActiveRecord);
  $("#deleteRecord").addEventListener("click", deleteActiveRecord);
  $("#saveNameSettingBtn")?.addEventListener("click", handleSaveNameSetting);

  // New student files & terminal runner bindings
  $("#openFileBtn").addEventListener("click", () => handleOpenFile({ createChat: true }));
  $("#newFileBtn").addEventListener("click", handleNewFile);
  $("#saveFileBtn").addEventListener("click", handleSaveFile);
  $("#runCodeBtn").addEventListener("click", handleRunCode);
  $("#webFilePicker").addEventListener("change", handleWebFilePicker);

  // Sandbox Verification bindings
  $("#runSandboxCodeBtn").addEventListener("click", handleRunSandboxCode);
  $("#verificationPromptConfirmBtn").addEventListener("click", handleVerificationPromptConfirm);
  $("#verificationPromptBackBtn").addEventListener("click", handleVerificationPromptBack);
  $("#verificationSuccessBtn").addEventListener("click", handleVerificationSuccess);
  $("#verificationFailedBtn").addEventListener("click", handleVerificationFailed);
  $("#sandboxCodeInput").addEventListener("input", handleSandboxCodeEdited);
  $("#sandboxCodeInput").addEventListener("input", renderSandboxHighlight);
  $("#sandboxCodeInput").addEventListener("scroll", syncSandboxHighlightScroll);
  $("#chooseNewVersionBtn")?.addEventListener("click", handleChooseNewVersion);
  $("#chooseOldVersionBtn")?.addEventListener("click", handleChooseOldVersion);
  $("#overwriteConfirmBtn")?.addEventListener("click", handleOverwriteConfirm);
  $("#overwriteSkipBtn")?.addEventListener("click", handleOverwriteSkip);
  $("#sandboxTerminalOutput").addEventListener("keydown", handleSandboxTerminalKeydown);

  if (window.socratesAPI?.onTerminalOutput) {
    window.socratesAPI.onTerminalOutput((event) => {
      const { text } = normalizeRuntimeEvent(event);
      if (!isCurrentMainRuntimeEvent(event)) return;
      $("#errorInput").value += text;
      state.lastTerminalLength = $("#errorInput").value.length;
      $("#errorInput").scrollTop = $("#errorInput").scrollHeight;
      renderCodeEditorAnnotations();
    });
  }

  if (window.socratesAPI?.onTerminalExit) {
    window.socratesAPI.onTerminalExit((event) => {
      if (!isCurrentMainRuntimeEvent(event)) return;
      const { code } = normalizeRuntimeEvent(event);
      state.isRunning = false;
      state.mainRunState = "stopped";
      state.mainExitCode = null;
      state.mainRunState = "exited";
      state.mainExitCode = Number(code);
      state.mainRunToken = "";
      $("#errorInput").value += `\n[程序运行结束，退出代码: ${code}]\n`;
      state.lastTerminalLength = $("#errorInput").value.length;
      $("#errorInput").scrollTop = $("#errorInput").scrollHeight;
      renderCodeEditorAnnotations();
      
      const runBtn = $("#runCodeBtn");
      runBtn.disabled = false;
      runBtn.classList.remove("loading");
      runBtn.innerHTML = `
        <svg viewBox="0 0 24 24" class="btn-run-icon" aria-hidden="true">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
        <span>运行程序</span>
      `;
      maybeResetPhaseAfterMainRun();
    });
  }

  if (window.socratesAPI?.onSandboxOutput) {
    window.socratesAPI.onSandboxOutput((event) => {
      const { text } = normalizeRuntimeEvent(event);
      if (!isCurrentSandboxRuntimeEvent(event)) return;
      state.sandboxLastOutput += text;
      appendSandboxTerminal(text);
    });
  }

  if (window.socratesAPI?.onSandboxExit) {
    window.socratesAPI.onSandboxExit((event) => {
      if (!isCurrentSandboxRuntimeEvent(event)) return;
      const { code } = normalizeRuntimeEvent(event);
      state.isSandboxRunning = false;
      state.sandboxRunState = "exited";
      state.sandboxExitCode = Number(code);
      state.sandboxRunToken = "";
      appendSandboxTerminal(`\n[验证运行结束，退出代码: ${code}]\n`);
      $("#sandboxTerminalOutput").readOnly = true;
      const runBtn = $("#runSandboxCodeBtn");
      $("#sandboxCodeInput").readOnly = false;
      runBtn.disabled = false;
      runBtn.innerHTML = `
        <svg viewBox="0 0 24 24" class="btn-run-icon" aria-hidden="true">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
        <span>重新运行</span>
      `;
      updateSandboxActionState();
    });
  }

  // Handle interactive keyboard stdin input from terminal textarea
  $("#errorInput").addEventListener("keydown", async (event) => {
    if (!state.isRunning) return;
    
    // Prevent backspacing into program outputs
    if (event.key === "Backspace") {
      if ($("#errorInput").selectionStart <= state.lastTerminalLength) {
        event.preventDefault();
        return;
      }
    }
    
    // Auto-focus to the end of input if cursor is positioned in output zone
    if (event.key !== "Control" && event.key !== "c" && event.key !== "a") {
      if ($("#errorInput").selectionStart < state.lastTerminalLength) {
        $("#errorInput").selectionStart = $("#errorInput").value.length;
        $("#errorInput").selectionEnd = $("#errorInput").value.length;
      }
    }
    
    if (event.key === "Enter") {
      event.preventDefault();
      const fullText = $("#errorInput").value;
      const userTyped = fullText.slice(state.lastTerminalLength);
      
      $("#errorInput").value += "\n";
      state.lastTerminalLength = $("#errorInput").value.length;
      $("#errorInput").scrollTop = $("#errorInput").scrollHeight;
      
      if (window.socratesAPI?.writeToStdin) {
        await window.socratesAPI.writeToStdin(userTyped + "\n");
      }
    }
  });

  renderModelMenu();
  fillAdvancedForm(activeAdvancedModelKey);
  updateModelSummary();
  updateConnection();
  applyCodeAnnotationToggle();
  renderCodeEditorAnnotations();
  
  await initFileStates();
  setActiveMode("debug", { loadSample: false });
  initRecords();
  loadChats();

  const savedName = localStorage.getItem("socrates-student-name");
  if (savedName) {
    updateWelcomeText(savedName);
  }
  const nameSettingInput = $("#studentNameSettingInput");
  if (nameSettingInput) {
    nameSettingInput.value = savedName || "";
  }

  // Bind attachment selection and drag & drop events
  const uploadBtn = $("#uploadAttachmentBtn");
  const filePicker = $("#attachmentFilePicker");
  if (uploadBtn && filePicker) {
    uploadBtn.addEventListener("click", () => filePicker.click());
    filePicker.addEventListener("change", async (e) => {
      const files = Array.from(e.target.files);
      for (const file of files) {
        try {
          const attachment = await readAttachmentFile(file);
          attachmentsList.push(attachment);
        } catch (err) {
          showToast("读取文件失败: " + err.message, "error");
        }
      }
      renderAttachmentsPreview();
      e.target.value = "";
    });
  }

  const convArea = $("#conversationArea");
  if (convArea) {
    convArea.addEventListener("dragenter", (e) => {
      e.preventDefault();
      e.stopPropagation();
      convArea.classList.add("drag-over");
    });
    convArea.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.stopPropagation();
      convArea.classList.add("drag-over");
    });
    convArea.addEventListener("dragleave", (e) => {
      e.preventDefault();
      e.stopPropagation();
      convArea.classList.remove("drag-over");
    });
    convArea.addEventListener("drop", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      convArea.classList.remove("drag-over");
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) {
        for (const file of files) {
          try {
            const attachment = await readAttachmentFile(file);
            attachmentsList.push(attachment);
          } catch (err) {
            showToast("读取文件失败: " + err.message, "error");
          }
        }
        renderAttachmentsPreview();
      }
    });
  }

  // Dynamic resizing: click error area to expand it, click code area to restore
  const editorWrap = document.querySelector(".code-editor-wrap");
  const terminalSection = document.querySelector(".terminal-section");
  const codeInput = document.getElementById("codeInput");
  const errorInput = document.getElementById("errorInput");

  if (editorWrap && terminalSection && codeInput && errorInput) {
    const expandTerminal = () => {
      editorWrap.classList.add("pane-shrunk");
      terminalSection.classList.add("pane-expanded");
    };

    const shrinkTerminal = () => {
      editorWrap.classList.remove("pane-shrunk");
      terminalSection.classList.remove("pane-expanded");
    };

    terminalSection.addEventListener("mousedown", (e) => {
      // Don't trigger if they are dragging the native resize handle of the textarea
      if (e.target === errorInput && (e.offsetX > errorInput.clientWidth || e.offsetY > errorInput.clientHeight)) {
        return;
      }
      expandTerminal();
    });

    editorWrap.addEventListener("mousedown", (e) => {
      // Don't trigger if they are dragging the native resize handle of the textarea
      if (e.target === codeInput && (e.offsetX > codeInput.clientWidth || e.offsetY > codeInput.clientHeight)) {
        return;
      }
      shrinkTerminal();
    });

    codeInput.addEventListener("focus", shrinkTerminal);
    errorInput.addEventListener("focus", expandTerminal);
  }
}

function updatePipelinePhase(phase = state.currentDebugPhase, mode = state.activeMode) {
  const pipeline = document.querySelector(".pipeline");
  pipeline?.classList.remove("disabled");

  const normalizedPhase = normalizeDebugPhase(phase);
  const activeIndex = pipelineSteps.findIndex((step) => step.phase === normalizedPhase);
  pipelineSteps.forEach((step, index) => {
    const el = document.getElementById(step.id);
    if (!el) return;
    el.classList.toggle("active", index <= activeIndex);
    el.classList.toggle("current", index === activeIndex);
  });
  document.querySelectorAll(".pipe-connector").forEach((connector, index) => {
    connector.classList.toggle("active", index < activeIndex);
  });
  updateNoteGuidance(normalizedPhase, mode);
  renderHypothesisTargetBanner();
  updateChallengeControls();
}

function normalizeDebugPhase(phase) {
  const value = String(phase || "").toLowerCase();
  return pipelineSteps.some((step) => step.phase === value) ? value : "observation";
}

function updateNoteGuidance(phase = state.currentDebugPhase, mode = state.activeMode) {
  const label = $("#noteFieldLabel");
  if (label) {
    label.textContent = "";
    label.hidden = true;
  }

  const note = $("#learnerNote");
  if (!note) return;
  const normalizedPhase = normalizeDebugPhase(phase);
  if (normalizedPhase === "hypothesis" && state.activeHypothesisTarget) {
    note.placeholder = `针对「${state.activeHypothesisTarget.title}」写一句可验证的猜想：我怀疑……因为我观察到……`;
  } else {
    note.placeholder = debugPhaseInputGuidance[normalizedPhase] || debugPhaseInputGuidance.observation;
  }
  note.setAttribute("aria-label", "当前阶段记录");
}

function transitionDebugPhase({ currentPhase, suggestedPhase, hasClearGoal, learnerNote = "", errorText = "", event = "diagnose" } = {}) {
  const current = normalizeDebugPhase(currentPhase);
  const note = String(learnerNote || "");

  if (event === "verificationSuccess") return "modification";
  if (event === "verificationFailed") return "hypothesis";
  if (event === "mainRunExited") {
    if (current === "modification" && Number(state.mainExitCode) !== 0) return "observation";
    return current;
  }

  if (hasClearGoal === false) return "observation";

  if (current === "observation") return hasClearGoal ? "hypothesis" : "observation";
  if (current === "hypothesis") {
    if (hasVerificationFailureSignal(note)) return "hypothesis";
    if (hasHypothesisSignal(note)) return "verification";
    return "hypothesis";
  }
  if (current === "verification") {
    if (hasVerificationFailureSignal(note)) return "hypothesis";
    if (hasModificationSignal(note)) return "modification";
    return "verification";
  }
  if (current === "modification" && errorText.trim()) return "observation";

  return current;
}

function hasHypothesisSignal(value) {
  return /(我怀疑|我猜|猜想|是不是|是否|可能|大概|会不会|应该是|我觉得.*原因|原因.*可能|符号.*问题|变量.*问题|条件.*问题|分支.*问题|循环.*问题|索引.*问题|赋值.*问题|比较.*问题|等号.*问题)/.test(String(value || ""));
}

function hasVerificationFailureSignal(value) {
  return /(验证.*(失败|不符合|没有支持|没支持|不支持|不对|不一致|有问题)|运行了验证代码.*(但|但是)|不符合预期)/.test(String(value || ""));
}

function hasModificationSignal(value) {
  return /(改好了|修改后|已经修改|现在能跑|跑通了|修好了|已修复)/.test(String(value || ""));
}

function getInitialDebugPhaseForLoadedFile() {
  return "observation";
}

function setResponseBadge(label) {
  const el = $("#responseBadge");
  let variant = "waiting";
  if (/失败/.test(label)) variant = "error";
  else if (label === "思考中" || label === "需要补充" || label === "示例" || label === "分析中") variant = "thinking";
  else if (
    label === "引导中" ||
    label === "观察脑图" ||
    label === "进入修正" ||
    label === "教学完成" ||
    label === "已更新" ||
    label === "分析完毕" ||
    /^第 \d+ 轮$/.test(label) ||
    label === "已修好" ||
    label === "已导出" ||
    label === "已保存" ||
    label === "已复制"
  )
    variant = "done";
  el.textContent = label;
  el.className = "badge " + variant;
}

function setActiveMode(mode, options = {}) {
  const nextMode = "debug";
  state.activeMode = nextMode;

  const copy = modeCopy[nextMode];
  $("#primaryPaneTitleText").textContent = copy.codePaneTitle;
  $("#codeFieldLabel").textContent = copy.codeLabel;
  $("#codeInput").placeholder = copy.codePlaceholder;
  $("#errorFieldLabel").textContent = copy.errorLabel;
  $("#errorInput").placeholder = copy.errorPlaceholder;
  updateNoteGuidance(state.currentDebugPhase, nextMode);
  $("#mentorModeTitle").textContent = copy.mentorTitle;
  $("#mentorModeText").textContent = copy.mentorText;
  updatePipelinePhase(state.currentDebugPhase, nextMode);

  setResponse(copy.responsePlaceholder, "等待输入");
}

function loadModeSample(mode = state.activeMode) {
  $("#codeInput").value = sampleCode;
  $("#errorInput").value = sampleError;
  $("#learnerNote").value = "";
  renderCodeEditorAnnotations();
}

function toggleCodeAnnotations() {
  state.codeAnnotationsEnabled = !state.codeAnnotationsEnabled;
  localStorage.setItem("socrates-code-annotations", String(state.codeAnnotationsEnabled));
  applyCodeAnnotationToggle();
  renderCodeEditorAnnotations();
}

function applyCodeAnnotationToggle() {
  const shell = $("#codeEditorShell");
  const toggle = $("#toggleCodeAnnotations");
  if (!shell || !toggle) return;
  shell.classList.toggle("annotations-on", state.codeAnnotationsEnabled);
  shell.classList.toggle("annotations-off", !state.codeAnnotationsEnabled);
  toggle.classList.toggle("active", state.codeAnnotationsEnabled);
  toggle.textContent = state.codeAnnotationsEnabled ? "高亮 开" : "高亮 关";
  toggle.setAttribute("aria-pressed", String(state.codeAnnotationsEnabled));
}

function renderCodeEditorAnnotations() {
  const codeInput = $("#codeInput");
  const gutter = $("#codeLineGutter");
  const highlightLayer = $("#codeHighlightLayer");
  if (!codeInput || !gutter || !highlightLayer) return;

  const lines = codeInput.value.split("\n");
  const lineCount = Math.max(1, lines.length);
  
  const gutterHtml = Array.from({ length: lineCount }, (_, index) => {
    const lineNo = index + 1;
    const isHighlighted = state.highlightedCodeLines && state.highlightedCodeLines.includes(lineNo);
    if (isHighlighted) {
      return `<span class="gutter-line-highlight">${lineNo}</span>`;
    }
    return lineNo;
  }).join("\n");
  gutter.innerHTML = `<div class="code-line-gutter-content">${gutterHtml}</div>`;

  renderCodeEditorDecorations();

  if (!state.codeAnnotationsEnabled) {
    highlightLayer.innerHTML = "";
    syncCodeEditorScroll();
    return;
  }

  highlightLayer.innerHTML = highlightSyntaxCode(codeInput.value, $("#language")?.value || "python");
  syncCodeEditorScroll();
}

function syncCodeEditorScroll() {
  const codeInput = $("#codeInput");
  const gutterContent = document.querySelector(".code-line-gutter-content");
  const highlightLayer = $("#codeHighlightLayer");
  const decorationLayer = $("#codeDecorationLayer");
  if (!codeInput) return;
  if (gutterContent) gutterContent.style.transform = `translateY(${-codeInput.scrollTop}px)`;
  if (highlightLayer) {
    highlightLayer.style.transform = `translate(${-codeInput.scrollLeft}px, ${-codeInput.scrollTop}px)`;
    highlightLayer.style.minWidth = `${Math.max(codeInput.clientWidth, codeInput.scrollWidth)}px`;
  }
  if (decorationLayer) {
    decorationLayer.style.transform = `translate(${-codeInput.scrollLeft}px, ${-codeInput.scrollTop}px)`;
    decorationLayer.style.minWidth = `${Math.max(codeInput.clientWidth, codeInput.scrollWidth)}px`;
  }
}

function renderCodeEditorDecorations() {
  const decorationLayer = $("#codeDecorationLayer");
  if (!decorationLayer) return;

  if (!state.highlightedCodeLines || state.highlightedCodeLines.length === 0) {
    decorationLayer.innerHTML = "";
    return;
  }

  const lineHeight = 20.4;
  const padding = 12; // top padding
  const html = state.highlightedCodeLines.map(lineNo => {
    const top = (lineNo - 1) * lineHeight + padding;
    return `<div class="editor-line-decoration" style="top: ${top}px; height: ${lineHeight}px;"></div>`;
  }).join("");

  decorationLayer.innerHTML = html;
}

function highlightSyntaxCode(code, language) {
  return String(code || "")
    .split("\n")
    .map((line) => highlightSyntaxLine(line, language))
    .join("\n");
}

function highlightSyntaxLine(line, language) {
  const commentStart = findCommentStart(line, language);
  const codePart = commentStart >= 0 ? line.slice(0, commentStart) : line;
  const commentPart = commentStart >= 0 ? line.slice(commentStart) : "";
  return highlightCodePart(codePart, language) + (commentPart ? `<span class="syntax-comment">${escapeHtml(commentPart)}</span>` : "");
}

function findCommentStart(line, language) {
  const marker = language === "python" ? "#" : "//";
  let quote = "";
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    const prev = line[index - 1];
    if (quote) {
      if (char === quote && prev !== "\\") quote = "";
      continue;
    }
    if (char === "\"" || char === "'") {
      quote = char;
      continue;
    }
    if (line.startsWith(marker, index)) return index;
  }
  return -1;
}

function highlightCodePart(value, language) {
  const tokenPattern = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[+\-*/%=<>!&|^~:]+)/g;
  let output = "";
  let cursor = 0;
  for (const match of value.matchAll(tokenPattern)) {
    output += escapeHtml(value.slice(cursor, match.index));
    output += colorizeToken(match[0], value, match.index, language);
    cursor = match.index + match[0].length;
  }
  output += escapeHtml(value.slice(cursor));
  return output;
}

function colorizeToken(token, source, index, language) {
  if (/^["']/.test(token)) return `<span class="syntax-string">${escapeHtml(token)}</span>`;
  if (/^\d/.test(token)) return `<span class="syntax-number">${escapeHtml(token)}</span>`;
  if (/^[+\-*/%=<>!&|^~:]+$/.test(token)) return `<span class="syntax-operator">${escapeHtml(token)}</span>`;
  if (isKeywordToken(token, language)) return `<span class="syntax-keyword">${escapeHtml(token)}</span>`;
  if (isBuiltinToken(token, language)) return `<span class="syntax-builtin">${escapeHtml(token)}</span>`;
  if (isFunctionCallToken(source, index, token)) return `<span class="syntax-function">${escapeHtml(token)}</span>`;
  return escapeHtml(token);
}

function isKeywordToken(token, language) {
  const common = ["if", "else", "for", "while", "return", "break", "continue", "class", "try", "catch", "finally", "throw", "new", "switch", "case", "default", "import", "from", "as"];
  const python = ["def", "elif", "in", "and", "or", "not", "is", "None", "True", "False", "with", "lambda", "pass", "global", "nonlocal", "yield", "async", "await"];
  const js = ["function", "const", "let", "var", "true", "false", "null", "undefined", "this", "typeof", "instanceof", "export", "extends", "super"];
  const javaCpp = ["public", "private", "protected", "static", "void", "int", "float", "double", "char", "boolean", "bool", "string", "String", "long", "short", "unsigned", "signed", "include", "using", "namespace", "std"];
  const list = language === "python" ? [...common, ...python] : language === "javascript" ? [...common, ...js] : [...common, ...javaCpp];
  return list.includes(token);
}

function isBuiltinToken(token, language) {
  const python = ["print", "input", "int", "float", "str", "len", "range", "round", "list", "dict", "set", "sum", "min", "max", "abs", "open"];
  const js = ["console", "log", "Number", "String", "Boolean", "Array", "Object", "Math", "parseInt", "parseFloat"];
  const javaCpp = ["cout", "cin", "printf", "scanf", "System", "out", "println", "main"];
  const list = language === "python" ? python : language === "javascript" ? js : javaCpp;
  return list.includes(token);
}

function isFunctionCallToken(source, index, token) {
  const after = source.slice(index + token.length);
  return /^\s*\(/.test(after);
}

function toggleModelMenu(event) {
  event.stopPropagation();
  const panel = $("#modelMenuPanel");
  const combobox = $("#modelCombobox");
  const willOpen = panel.hidden;
  panel.hidden = !willOpen;
  combobox.classList.toggle("open", willOpen);
  $("#modelSelectButton").setAttribute("aria-expanded", String(willOpen));
}

function closeModelMenu() {
  $("#modelMenuPanel").hidden = true;
  $("#modelCombobox").classList.remove("open");
  $("#modelSelectButton").setAttribute("aria-expanded", "false");
}

function handleModelMenuClick(event) {
  event.stopPropagation();
  const option = event.target.closest("[data-model-option]");
  if (!option) return;
  selectModel(option.dataset.modelOption);
  closeModelMenu();
}

function handleDocumentClick(event) {
  const tutorialBtn = event.target.closest?.("[data-tutorial-ref]");
  if (tutorialBtn) {
    const raw = tutorialBtn.dataset.tutorialRef || "";
    try {
      openTutorialRef(JSON.parse(decodeURIComponent(raw)));
    } catch {
      showToast("教程章节信息读取失败。", "error");
    }
    return;
  }
  if (event.target.closest?.("[data-hypothesis-target-action='clear']")) {
    showToast("当前定位点由学习步骤锁定，不能手动清除。", "info");
    return;
  }
  if (!event.target.closest?.(".model-menu-card") && !event.target.closest?.("#modelCombobox")) closeModelMenu();
}

function handleDocumentKeydown(event) {
  if (event.key === "Escape") {
    closeModelMenu();
    closeAdvancedSettings();
    closeDrawer();
  }
}

// ── Toast Notifications ──
let softNoticeTimer = null;

function showToast(message, type = "info", duration = 2500) {
  if (type !== "error") {
    showSoftNotice(message, type, duration);
    return;
  }
  const container = $("#toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => { toast.classList.add("exiting"); setTimeout(() => toast.remove(), 300); }, duration);
}

function showSoftNotice(message, type = "info", duration = 1800) {
  const topBarRight = document.querySelector(".top-bar-right");
  if (!topBarRight) return;
  let notice = $("#softNotice");
  if (!notice) {
    notice = document.createElement("span");
    notice.id = "softNotice";
    topBarRight.prepend(notice);
  }
  notice.className = `soft-notice ${type}`;
  notice.textContent = message;
  notice.hidden = false;
  window.clearTimeout(softNoticeTimer);
  softNoticeTimer = window.setTimeout(() => {
    notice.classList.add("fading");
    window.setTimeout(() => {
      notice.hidden = true;
      notice.classList.remove("fading");
    }, 220);
  }, duration);
}

function toggleHomeTheme() {
  const currentTheme = localStorage.getItem("socrates-theme") || "light";
  let nextTheme = "light";
  if (currentTheme === "light") nextTheme = "default";
  else if (currentTheme === "default") nextTheme = "purple";
  else if (currentTheme === "purple") nextTheme = "cyber";
  else if (currentTheme === "cyber") nextTheme = "light";
  applyTheme(nextTheme);
}

function createScopedToken(scope) {
  return `${state.activeChatId || "no-chat"}:${scope}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeRuntimeEvent(event) {
  if (event && typeof event === "object") {
    return {
      text: String(event.text ?? event.data ?? ""),
      code: event.code,
      chatId: String(event.chatId || ""),
      runId: String(event.runId || "")
    };
  }
  return {
    text: String(event ?? ""),
    code: event,
    chatId: "",
    runId: ""
  };
}

function isCurrentMainRuntimeEvent(event) {
  const normalized = normalizeRuntimeEvent(event);
  if (normalized.runId && normalized.runId !== state.mainRunToken) return false;
  if (normalized.chatId && normalized.chatId !== state.activeChatId) return false;
  return true;
}

function isCurrentSandboxRuntimeEvent(event) {
  const normalized = normalizeRuntimeEvent(event);
  if (normalized.runId && normalized.runId !== state.sandboxRunToken) return false;
  if (normalized.chatId && normalized.chatId !== state.activeChatId) return false;
  return true;
}

function collectChatUiState() {
  return {
    codeText: $("#codeInput")?.value || "",
    terminalText: $("#errorInput")?.value || "",
    learnerNoteDraft: $("#learnerNote")?.value || "",
    inputDockCollapsed: Boolean(state.inputDockCollapsed),
    verificationAttempts: Array.isArray(state.verificationAttempts) ? state.verificationAttempts : []
  };
}

function getFallbackTerminalTextFromChat(chat = {}) {
  const messages = Array.isArray(chat.messages) ? chat.messages : [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const text = String(messages[i]?.errorText || "").trim();
    if (text) return text;
  }
  return "";
}

function applyChatUiState(chat = {}) {
  const ui = chat.uiState && typeof chat.uiState === "object" ? chat.uiState : {};
  const code = $("#codeInput");
  if (code && Object.prototype.hasOwnProperty.call(ui, "codeText")) {
    code.value = String(ui.codeText || "");
  }
  const terminal = $("#errorInput");
  if (terminal) {
    terminal.value = String(ui.terminalText ?? getFallbackTerminalTextFromChat(chat) ?? "");
    state.lastTerminalLength = terminal.value.length;
    terminal.scrollTop = terminal.scrollHeight;
  }
  const note = $("#learnerNote");
  if (note) note.value = String(ui.learnerNoteDraft || "");
  state.verificationAttempts = Array.isArray(ui.verificationAttempts) ? ui.verificationAttempts : [];
  state.inputDockCollapsed = Boolean(ui.inputDockCollapsed);
  syncInputDockCollapsedState();
  renderCodeEditorAnnotations();
}

function resetMainRuntimeState({ clearTerminal = false } = {}) {
  state.isRunning = false;
  state.mainRunState = "idle";
  state.mainExitCode = null;
  state.mainRunToken = "";
  const terminal = $("#errorInput");
  if (terminal && clearTerminal) terminal.value = "";
  state.lastTerminalLength = terminal?.value.length || 0;
  const runBtn = $("#runCodeBtn");
  if (runBtn) {
    runBtn.disabled = false;
    runBtn.classList.remove("loading");
    runBtn.innerHTML = `
      <svg viewBox="0 0 24 24" class="btn-run-icon" aria-hidden="true">
        <polygon points="5 3 19 12 5 21 5 3" />
      </svg>
      <span>运行程序</span>
    `;
  }
}

function resetAsyncActionState() {
  cancelTypewriter();
  state.diagnoseRunToken = "";
  state.stageActionToken = "";
  const diagnoseBtn = $("#diagnose");
  if (diagnoseBtn) {
    diagnoseBtn.disabled = false;
    diagnoseBtn.classList.remove("loading");
  }
  $("#responseCard")?.classList.remove("thinking");
  $("#responseOutput")?.classList.remove("thinking");
  updateChallengeControls();
}

async function resetChatRuntimeState({ stopProcesses = false, clearTerminal = false } = {}) {
  if (stopProcesses) {
    if ((state.isRunning || state.mainRunToken) && window.socratesAPI?.stopCode) {
      try { await window.socratesAPI.stopCode(); } catch {}
    }
    if ((state.isSandboxRunning || state.sandboxRunToken) && window.socratesAPI?.stopSandboxCode) {
      try { await window.socratesAPI.stopSandboxCode(); } catch {}
    }
  }
  resetMainRuntimeState({ clearTerminal });
  state.sandboxRunToken = "";
  resetAsyncActionState();
  closeVerificationModal();
  resetSandboxState({ clearTerminal });
}

async function persistCurrentChatUiState() {
  if (!state.activeChatId || !window.socratesAPI?.updateChatPhase) return;
  try {
    await window.socratesAPI.updateChatPhase({
      chatId: state.activeChatId,
      debugPhase: normalizeDebugPhase(state.currentDebugPhase),
      challengeState: state.challengeState,
      challengeConversations: state.challengeConversations,
      learningState: state.learningState,
      uiState: collectChatUiState()
    });
  } catch (error) {
    console.error("Failed to save chat UI state", error);
  }
}

// Chat home
function showHomeScreen() {
  state.activeChatId = "";
  state.activeChatTitle = "";
  state.learningState = null;
  state.challengeState = null;
  state.currentDebugPhase = "observation";
  attachmentsList = [];
  updateFileSwitchLockState();

  $("#chatHome")?.classList.remove("view-hidden");
  $("#appShell")?.classList.add("view-hidden");
  closeDrawer();
  // Update greeting with stored name
  const storedName = localStorage.getItem("socrates-student-name");
  const greetLabel = $("#homeGreetingLabel");
  if (greetLabel) {
    const hour = new Date().getHours();
    const timeGreet = hour < 12 ? "早上好" : hour < 18 ? "下午好" : "晚上好";
    greetLabel.innerHTML = storedName 
      ? `${timeGreet}，<span class="student-name-highlight">${escapeHtml(storedName)}</span>` 
      : timeGreet;
  }
  initHomeBgCanvas();
  updateHomeChatHeader();
  loadChats();
}

function showWorkspace() {
  $("#chatHome")?.classList.add("view-hidden");
  $("#appShell")?.classList.remove("view-hidden");
  updateFileSwitchLockState();
  updateBackHomeButtonState();
  // Pause background animation to save resources
  if (_homeBgAnimFrame) { cancelAnimationFrame(_homeBgAnimFrame); _homeBgAnimFrame = null; }
}


/* showWorkspace is above */

function initHomeBgCanvas() {
  const canvas = document.getElementById("homeBgCanvas");
  if (!canvas) return;
  // Cancel any previous animation loop
  if (_homeBgAnimFrame) { cancelAnimationFrame(_homeBgAnimFrame); _homeBgAnimFrame = null; }

  const ctx = canvas.getContext("2d");

  function resize() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
  }
  resize();
  const resizeObs = new ResizeObserver(resize);
  resizeObs.observe(canvas.parentElement);

  // Tiny star particles
  class Star {
    constructor() { this.reset(true); }
    reset(init = false) {
      this.x = Math.random() * canvas.width;
      this.y = init ? Math.random() * canvas.height : Math.random() * canvas.height;
      this.size = Math.random() * 1.5 + 0.3;
      this.opacity = Math.random() * 0.45 + 0.05;
      this.speed = Math.random() * 0.003 + 0.001;
      this.phase = Math.random() * Math.PI * 2;
    }
    draw(t) {
      const o = this.opacity * (0.5 + 0.5 * Math.sin(this.phase + t * this.speed * 80));
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      // Theme aware star coloring
      const isLight = document.body.classList.contains("theme-light");
      ctx.fillStyle = isLight ? `rgba(15, 23, 42, ${o * 0.35})` : `rgba(255, 255, 255, ${o})`;
      ctx.fill();
    }
  }

  const stars = Array.from({ length: 80 }, () => new Star());
  let t = 0;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    stars.forEach(s => s.draw(t));
    t++;
    _homeBgAnimFrame = requestAnimationFrame(draw);
  }
  draw();
}

function debounceHomeSearch() {

  clearTimeout(homeSearchTimer);
  const query = $("#homeSearchInput")?.value || "";
  state.homeShowAllChats = Boolean(query.trim());
  updateHomeChatHeader();
  homeSearchTimer = setTimeout(() => loadChats(query), 180);
}

async function loadChats(query = $("#homeSearchInput")?.value || "") {
  const list = $("#homeChatList");
  if (!list || !window.socratesAPI?.listChats) return;
  list.innerHTML = `<div class="home-empty">正在读取对话…</div>`;
  try {
    const result = await window.socratesAPI.listChats({ query });
    if (!result?.ok) throw new Error(result?.error || "无法读取聊天");
    state.chats = result.chats || [];
    renderHomeChats(state.chats);
    updateHomeChatHeader();
  } catch (error) {
    list.innerHTML = `<div class="home-empty">读取失败：${escapeHtml(error.message)}</div>`;
  }
}

function getHomeLangIcon(ext) {
  const extLower = ext.toLowerCase();
  let bg = "rgba(129, 140, 248, 0.1)";
  let color = "var(--accent-bright)";
  let svg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></svg>`; // </> code icon
  
  if (extLower === "py") {
    bg = "rgba(99, 102, 241, 0.12)";
    color = "#818cf8";
  } else if (extLower === "js" || extLower === "ts") {
    bg = "rgba(245, 158, 11, 0.12)";
    color = "#f59e0b";
  } else if (extLower === "cpp" || extLower === "c" || extLower === "h") {
    bg = "rgba(6, 182, 212, 0.12)";
    color = "#06b6d4";
  } else if (extLower === "java" || extLower === "cs") {
    bg = "rgba(239, 68, 68, 0.12)";
    color = "#ef4444";
  } else if (extLower === "go" || extLower === "rs") {
    bg = "rgba(16, 185, 129, 0.12)";
    color = "#10b981";
    svg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polygon points="12 2 2 22 22 22"/></svg>`; // delta triangle
  } else {
    bg = "rgba(100, 116, 139, 0.12)";
    color = "#64748b";
    svg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`; // document icon
  }
  
  return `<span class="home-chat-icon-wrap" style="background: ${bg}; color: ${color};">${svg}</span>`;
}

function getVisibleHomeChats(chats = []) {
  const query = ($("#homeSearchInput")?.value || "").trim();
  if (state.homeShowAllChats || query) return chats;
  return chats.slice(0, 8);
}

function updateHomeChatHeader() {
  const title = document.querySelector(".home-section-title");
  const link = $("#homeViewAllLink");
  const total = state.chats.length;
  const query = ($("#homeSearchInput")?.value || "").trim();
  if (title) {
    title.textContent = query ? `搜索结果（${total}）` : (state.homeShowAllChats ? `全部对话（${total}）` : "近期对话");
  }
  if (link) {
    const canCollapse = state.homeShowAllChats || query;
    link.textContent = canCollapse ? "收起" : `查看全部${total > 8 ? `（${total}）` : ""} →`;
    link.hidden = total <= 8 && !canCollapse;
  }
  $("#homeChatList")?.classList.toggle("show-all", Boolean(state.homeShowAllChats || query));
}

function toggleHomeChatScope() {
  const search = $("#homeSearchInput");
  const query = search?.value?.trim() || "";
  if (state.homeShowAllChats || query) {
    state.homeShowAllChats = false;
    if (search) search.value = "";
    loadChats("");
    return;
  }
  state.homeShowAllChats = true;
  loadChats("");
}

function renderHomeChats(chats) {
  const list = $("#homeChatList");
  if (!list) return;
  if (!chats.length) {
    list.innerHTML = `
      <div class="home-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span>还没有聊天记录</span>
        <span class="home-empty-sub">打开一个代码文件开始吧</span>
      </div>`;
    return;
  }
  const visibleChats = getVisibleHomeChats(chats);
  list.innerHTML = visibleChats
    .map((chat) => {
      const turns = Number(chat.turnCount || 0);
      const turnsLabel = turns === 0 ? "新建" : `${turns} 条记录`;
      const fileName = chat.boundFileName || "";
      const ext = fileName.split(".").pop()?.toLowerCase() || "";
      const langMap = { py: "Python", js: "JavaScript", ts: "TypeScript", cpp: "C++", c: "C", java: "Java", cs: "C#", go: "Go", rs: "Rust" };
      const lang = langMap[ext] || ext.toUpperCase() || "文件";
      const iconHtml = getHomeLangIcon(ext);
      
      return `
      <div class="home-chat-item" role="button" tabindex="0" data-chat-id="${escapeHtml(chat.id)}">
        ${iconHtml}
        <span class="home-chat-body">
          <span class="home-chat-title">${escapeHtml(chat.title || fileName || "未命名聊天")}</span>
          <span class="home-chat-meta">
            ${fileName ? `<span class="home-chat-lang badge-lang-${ext}">${escapeHtml(lang)}</span><span class="home-chat-file-name">${escapeHtml(fileName)}</span>` : `<span class="home-chat-lang">AI</span>未绑定文件`}
            <span class="home-chat-meta-sep">&middot;</span>
            <span class="home-chat-turns">${turnsLabel}</span>
          </span>
        </span>
        <span class="home-chat-date">${formatHomeChatDate(chat.updatedAt)}</span>
        <button class="home-chat-del" type="button" title="删除此聊天" aria-label="删除此聊天" tabindex="-1">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/></svg>
        </button>
      </div>`;
    })
    .join("");
}

function handleHomeChatClick(event) {
  // Delete button takes priority
  const delBtn = event.target.closest(".home-chat-del");
  if (delBtn) {
    event.stopPropagation();
    const item = delBtn.closest("[data-chat-id]");
    if (item) confirmDeleteChat(item.dataset.chatId, item);
    return;
  }
  const item = event.target.closest("[data-chat-id]");
  if (!item) return;
  openChat(item.dataset.chatId);
}

function handleHomeChatKeydown(event) {
  if (event.key === "Enter" || event.key === " ") {
    const item = event.target.closest(".home-chat-item");
    if (item && event.target.closest(".home-chat-del") === null) {
      event.preventDefault();
      openChat(item.dataset.chatId);
    }
  }
}

async function confirmDeleteChat(chatId, itemEl) {
  if (!window.socratesAPI?.deleteChat) return;
  // Animate out then delete
  itemEl.style.transition = "opacity 0.2s ease, transform 0.2s ease";
  itemEl.style.opacity = "0";
  itemEl.style.transform = "translateX(12px)";
  setTimeout(async () => {
    try {
      await window.socratesAPI.deleteChat(chatId);
      state.chats = state.chats.filter(c => c.id !== chatId);
      renderHomeChats(state.chats);
      updateHomeChatHeader();
    } catch (err) {
      itemEl.style.opacity = "1";
      itemEl.style.transform = "";
      showToast("删除失败：" + err.message, "error");
    }
  }, 200);
}

async function openChat(chatId) {
  if (isFileSwitchLocked()) {
    explainFileSwitchLock();
    return;
  }
  if (!window.socratesAPI?.readChat) return;
  try {
    await persistCurrentChatUiState();
    const result = await window.socratesAPI.readChat(chatId);
    if (!result?.ok) throw new Error(result?.error || "无法打开聊天");
    const chat = result.chat;
    await resetChatRuntimeState({ stopProcesses: true, clearTerminal: true });
    state.activeChatId = chat.id;
    state.activeChatTitle = chat.title;
    state.isAnalysisMode = false;
    onFileLoaded(chat.boundFilePath, chat.codeSnapshot || "", { resetChat: false, silent: true, chat });
    restoreChatMessages(chat);
    showWorkspace();
  } catch (error) {
    showToast("打开聊天失败：" + error.message, "error");
  }
}

async function createChatForCurrentFile(options = {}) {
  if (isFileSwitchLocked()) {
    explainFileSwitchLock();
    return false;
  }
  if (!state.currentFilePath || !window.socratesAPI?.createChat) return false;
  const result = await window.socratesAPI.createChat({
    filePath: state.currentFilePath,
    code: $("#codeInput").value,
    isAnalysisMode: false
  });
  if (!result?.ok) {
    showToast(result?.error || "创建聊天失败", "error");
    return false;
  }
  const chat = result.chat;
  state.activeChatId = chat.id;
  state.activeChatTitle = chat.title;
  state.isAnalysisMode = false;
  updateActiveChatHeader(chat);
  restoreChatMessages(chat);
  await loadChats();
  return true;
}

function restoreChatMessages(chat) {
  const restoredTurns = (chat.messages || []).map((message, index) => ({
    at: message.at,
    turnNumber: message.turnNumber || index + 1,
    provider: message.provider,
    model: message.model,
    language: message.language || "python",
    code: message.code || "",
    codeLength: (message.code || "").length,
    errorText: message.errorText || "",
    learnerNote: message.learnerNote || "",
    hypothesisTarget: message.hypothesisTarget || null,
    challengeId: message.challengeId || message.hypothesisTarget?.challengeId || "",
    attachments: message.attachments || [],
    response: message.failure ? `调用失败：${message.failure}` : (message.response || ""),
    responseKind: message.responseKind || "mentor_reply",
    latencyMs: message.latencyMs || 0,
    inspectResult: message.inspectResult
  }));
  state.latestObservationTurn = chat.observationMindmap ? {
    inspectResult: {
      observationMindmap: chat.observationMindmap
    }
  } : findLatestObservationTurn(restoredTurns);
  state.challengeState = chat.challengeState || null;
  if (state.latestObservationTurn?.inspectResult?.observationMindmap) {
    ensureChallengeStateFromMindmap(state.latestObservationTurn.inspectResult.observationMindmap);
  }
  state.learningState = deriveLearningStateFromChat({ ...chat, challengeState: state.challengeState });
  state.turns = restoredTurns;
  state.challengeConversations = normalizeChallengeConversations(chat.challengeConversations, restoredTurns);
  state.selectedChallengeId = state.learningState?.currentChallengeId || state.challengeState?.activeChallengeId || "";
  ensureChallengeConversationBuckets();

  let phase = state.learningState ? debugPhaseFromLearningStatus(state.learningState.status) : chat.debugPhase;
  if (!state.learningState && phase === "observation" && chat.messages && chat.messages.length > 0) {
    phase = "hypothesis";
  }
  state.currentDebugPhase = normalizeDebugPhase(phase || "observation");
  if (state.learningState?.status === "challenge_active") {
    activateChallenge(state.learningState.currentChallengeId || state.challengeState?.activeChallengeId);
  }

  updateLayoutMode();

  if (isObservationBoardMode()) {
    updateMasterMindmap();
  } else {
    renderConversationForSelectedChallenge();

    const title = $("#mentorModeTitle");
    const text = $("#mentorModeText");
    const studentName = localStorage.getItem("socrates-student-name") || "同学";
    if (title) title.textContent = `你好，${studentName}！我会追问，不会代写`;
    if (text) text.textContent = "粘贴你的代码和报错，写下当前阶段记录，我会用提问帮你连接证据、判断和验证。";
  }

  $("#responseCard").style.display = "none";
  $("#currentStudentMsg").style.display = "none";
  updatePipelinePhase(state.currentDebugPhase, state.activeMode);
  updateSessionBadge();
  renderChallengeTabs();
  updateChallengeControls();
  updateFileSwitchLockState();
  syncWelcomeState();
  syncInputDockCollapsedState();
  applyArchiveReadOnly();
}

function findLatestObservationTurn(turns = state.turns) {
  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    if (turn?.responseKind === "observation_mindmap") return turn;
  }
  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    if (turn?.inspectResult?.observationMindmap) return turn;
  }
  return null;
}

function getVisibleConversationTurns() {
  const selectedId = getSelectedChallengeId();
  if (selectedId && state.challengeConversations?.[selectedId]) {
    return state.challengeConversations[selectedId].filter((turn) => turn.responseKind !== "observation_mindmap");
  }
  return state.turns.filter((turn) => turn.responseKind !== "observation_mindmap");
}

function getSelectedChallengeId() {
  return state.selectedChallengeId || state.learningState?.currentChallengeId || state.challengeState?.activeChallengeId || "";
}

function normalizeChallengeConversations(value = null, fallbackTurns = []) {
  const result = {};
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([challengeId, turns]) => {
      const id = String(challengeId || "").trim();
      if (!id) return;
      result[id] = Array.isArray(turns) ? turns.filter(Boolean) : [];
    });
  }
  if (!Object.keys(result).length && Array.isArray(fallbackTurns)) {
    fallbackTurns
      .filter((turn) => turn?.responseKind !== "observation_mindmap")
      .forEach((turn) => {
        const id = turn.challengeId || turn.hypothesisTarget?.challengeId || state.challengeState?.activeChallengeId || "";
        if (!id) return;
        if (!result[id]) result[id] = [];
        result[id].push(turn);
      });
  }
  return result;
}

function ensureChallengeConversationBuckets() {
  if (!state.challengeConversations || typeof state.challengeConversations !== "object") {
    state.challengeConversations = {};
  }
  const challenges = Array.isArray(state.challengeState?.challenges) ? state.challengeState.challenges : [];
  challenges.forEach((challenge) => {
    if (challenge.id && !state.challengeConversations[challenge.id]) {
      state.challengeConversations[challenge.id] = [];
    }
  });
  if (!state.selectedChallengeId || !challenges.some((item) => item.id === state.selectedChallengeId)) {
    state.selectedChallengeId = state.learningState?.currentChallengeId || state.challengeState?.activeChallengeId || challenges[0]?.id || "";
  }
}

function appendTurnToChallengeConversation(turn) {
  if (!turn || turn.responseKind === "observation_mindmap") return;
  const challengeId = turn.challengeId || turn.hypothesisTarget?.challengeId || getSelectedChallengeId();
  if (!challengeId) return;
  ensureChallengeConversationBuckets();
  if (!state.challengeConversations[challengeId]) state.challengeConversations[challengeId] = [];
  if (!state.challengeConversations[challengeId].some((item) => item.turnNumber === turn.turnNumber)) {
    state.challengeConversations[challengeId].push({ ...turn, challengeId });
  }
}

function renderConversationForSelectedChallenge() {
  const turnHistory = $("#turnHistory");
  if (!turnHistory) return;
  turnHistory.innerHTML = "";
  getVisibleConversationTurns().forEach((turn) => turnHistory.appendChild(renderTurnCard(turn)));
  $("#responseCard").style.display = "none";
  $("#currentStudentMsg").style.display = "none";
  syncWelcomeState();
  updateSessionBadge();
}

function isInlineMessageVisible(selector) {
  const el = $(selector);
  return Boolean(el && !el.hidden && el.style.display !== "none");
}

function hasConversationState() {
  const status = normalizeLearningStatus(state.learningState?.status);
  const hasChallenges = Array.isArray(state.challengeState?.challenges) && state.challengeState.challenges.length > 0;
  return Boolean(
    state.turns.length ||
    state.latestObservationTurn ||
    state.activeHypothesisTarget ||
    hasChallenges ||
    status ||
    state.observationMapExpanded
  );
}

function syncWelcomeState() {
  const welcome = $("#welcomeCard");
  if (!welcome) return;
  const hasTransientMessage = isInlineMessageVisible("#responseCard") || isInlineMessageVisible("#currentStudentMsg");
  welcome.style.display = !hasConversationState() && !hasTransientMessage ? "block" : "none";
}

async function loadTutorialIndex() {
  try {
    if (window.socratesAPI?.getTutorialIndex) {
      const result = await window.socratesAPI.getTutorialIndex();
      if (result?.ok) state.tutorialIndex = result.index;
      renderHypothesisTargetBanner();
      return;
    }
    const response = await fetch("docs/python_tutorial_chapters.json");
    if (response.ok) state.tutorialIndex = await response.json();
    renderHypothesisTargetBanner();
  } catch (error) {
    console.warn("Failed to load tutorial index", error);
  }
}

function normalizeTutorialRef(ref = null) {
  if (!ref || typeof ref !== "object") return null;
  const chapters = Array.isArray(state.tutorialIndex?.chapters) ? state.tutorialIndex.chapters : [];
  const found = chapters.find((chapter) => (
    (ref.id && chapter.id === ref.id) ||
    (ref.number && chapter.number === ref.number) ||
    (ref.title && chapter.title === ref.title)
  ));
  const source = found || ref;
  if (!source.title && !source.number) return null;
  return {
    id: source.id || ref.id || "",
    number: source.number || ref.number || "",
    title: source.title || ref.title || "相关章节",
    pageStart: Number(source.pageStart || ref.pageStart) || 1,
    pageEnd: Number(source.pageEnd || ref.pageEnd || source.pageStart || ref.pageStart) || 1,
    reason: ref.reason || source.reason || ""
  };
}

function inferTutorialRefFromText(...parts) {
  const text = parts.filter(Boolean).join(" ").toLowerCase();
  const pick = (number, reason) => {
    const chapter = state.tutorialIndex?.chapters?.find((item) => item.number === number);
    return chapter ? normalizeTutorialRef({ ...chapter, reason }) : null;
  };
  if (/while|for|循环|迭代|iteration|loop/.test(text)) return pick("4.5", "这个定位点涉及循环结构或循环条件。");
  if (/if|else|elif|条件|判断|比较|==|>=|<=|>|</.test(text)) return pick("4.4", "这个定位点涉及条件判断或比较表达式。");
  if (/input|print|输入|输出/.test(text)) return pick("3.3", "这个定位点涉及输入和输出。");
  if (/list|tuple|列表|元组/.test(text)) return pick("4.3", "这个定位点涉及列表或元组。");
  if (/dict|set|字典|集合/.test(text)) return pick("4.6", "这个定位点涉及 dict 或 set。");
  if (/function|def|函数|参数/.test(text)) return pick("5.2", "这个定位点涉及函数定义或调用。");
  if (/error|exception|traceback|错误|异常|调试/.test(text)) return pick("11.1", "这个定位点涉及错误处理和调试。");
  return null;
}

function getTutorialRefForTarget(target = state.activeHypothesisTarget) {
  const challenge = state.challengeState?.challenges?.find((item) => item.id === target?.challengeId);
  return normalizeTutorialRef(target?.tutorialRef || challenge?.tutorialRef)
    || inferTutorialRefFromText(target?.title, target?.summary, challenge?.title, challenge?.summary, target?.canonicalKey);
}

async function openTutorialRef(ref) {
  const tutorialRef = normalizeTutorialRef(ref);
  if (!tutorialRef) {
    showToast("暂时没有匹配到教程章节。", "info");
    return;
  }
  if (window.socratesAPI?.openTutorialPdf) {
    const result = await window.socratesAPI.openTutorialPdf({ page: tutorialRef.pageStart });
    if (!result?.ok) showToast(result?.error || "打开教程失败", "error");
    return;
  }
  showToast(`请打开教程 PDF 第 ${tutorialRef.pageStart} 页查看。`, "info");
}

function updateActiveChatHeader(chat = {}) {
  $("#activeChatTitle").textContent = chat.title || state.activeChatTitle || "未选择聊天";
  $("#activeChatFile").textContent = chat.boundFileName || (state.currentFilePath ? state.currentFilePath.split(/[\/\\]/).pop() : "请选择一个 Python 文件");

}

function updateLayoutMode() {
  const isObservationBoard = isObservationBoardMode();
  const showDashboard = isObservationBoard || state.observationMapExpanded;
  const convArea = $("#conversationArea");
  const dashboard = $("#analysisDashboard");
  
  if (convArea && dashboard) {
    if (showDashboard) {
      convArea.style.display = "none";
      dashboard.style.display = "flex";
      dashboard.style.flexDirection = "column";
      dashboard.style.gap = "18px";
      dashboard.style.padding = "20px";
      dashboard.style.height = "100%";
      dashboard.style.overflowY = "auto";
    } else {
      convArea.style.display = "flex";
      dashboard.style.display = "none";
    }
  }

  // Update top pipeline navigation bar visibility
  const pipeline = document.querySelector(".top-bar-center");
  if (pipeline) {
    pipeline.style.display = "";
  }

  // Update right pane header title
  const paneTitle = document.querySelector(".pane-mentor .pane-header .pane-title");
  if (paneTitle) {
    if (isObservationBoard || state.observationMapExpanded) {
      paneTitle.innerHTML = `
        <svg viewBox="0 0 24 24" class="pane-icon" style="stroke: currentColor; fill: none; stroke-width: 2.2; width: 16px; height: 16px; margin-right: 8px;"><polygon points="12 2 2 22 22 22"/></svg>
        问题定位脑图
      `;
    } else {
      paneTitle.innerHTML = `
        <svg viewBox="0 0 24 24" class="pane-icon"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z" /></svg>
        苏格拉底导师
      `;
    }
  }

  // Update diagnose button text
  const diagnoseBtnSpan = document.querySelector("#diagnose span");
  if (diagnoseBtnSpan) {
    diagnoseBtnSpan.textContent = isObservationBoard ? "生成观察脑图" : "开始引导";
  }

  // Update input text area placeholder
  updateNoteGuidance();
  renderHypothesisTargetBanner();
  updateMindmapModeControls();
  renderChallengeTabs();
  updateFileSwitchLockState();
  syncWelcomeState();
  syncInputDockCollapsedState();
  renderObservationMiniMap();
}

function syncInputDockCollapsedState() {
  const dock = $("#inputDock") || document.querySelector(".input-dock");
  if (!dock) return;
  const collapsed = Boolean(state.inputDockCollapsed);
  dock.classList.toggle("collapsed", collapsed);
  const toggleBtn = $("#toggleInputDockBtn");
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-expanded", String(!collapsed));
    toggleBtn.setAttribute("aria-label", collapsed ? "展开输入区" : "收起输入区");
    toggleBtn.title = collapsed ? "展开输入区" : "收起输入区";
    const label = toggleBtn.querySelector("span");
    if (label) label.textContent = collapsed ? "展开" : "收起";
  }
}

function toggleInputDock() {
  state.inputDockCollapsed = !state.inputDockCollapsed;
  syncInputDockCollapsedState();
  renderObservationMiniMap();
  if (!state.inputDockCollapsed) {
    setTimeout(() => $("#learnerNote")?.focus(), 0);
  }
}

function renderHypothesisTargetBanner() {
  const dock = document.querySelector(".input-dock");
  const field = document.querySelector(".input-dock-field");
  if (!dock || !field) return;

  let banner = document.getElementById("hypothesisTargetBanner");
  const shouldShow = normalizeDebugPhase(state.currentDebugPhase) === "hypothesis"
    && Boolean(state.activeHypothesisTarget)
    && (!state.selectedChallengeId || state.selectedChallengeId === state.activeHypothesisTarget.challengeId);
  if (!shouldShow) {
    banner?.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement("div");
    banner.id = "hypothesisTargetBanner";
    banner.className = "hypothesis-target-banner";
    dock.insertBefore(banner, field);
  }

  const target = state.activeHypothesisTarget;
  const tutorialRef = getTutorialRefForTarget(target);
  const tutorialHtml = tutorialRef ? `
    <button
      class="tutorial-ref-chip"
      type="button"
      data-tutorial-ref="${escapeHtml(encodeURIComponent(JSON.stringify(tutorialRef)))}"
      title="${escapeHtml(`${tutorialRef.reason || "打开相关教程章节"} 第 ${tutorialRef.pageStart} 页`)}"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z" /></svg>
      <span>查看教材</span>
    </button>
  ` : "";
  banner.innerHTML = `
    <div class="hypothesis-target-kicker">当前定位点</div>
    <strong class="hypothesis-target-title">${escapeHtml(target.title || "选中的错误点")}</strong>
    ${tutorialHtml}
  `;
}

function setActiveHypothesisTarget(target) {
  state.activeHypothesisTarget = target || null;
  updateNoteGuidance();
  renderHypothesisTargetBanner();
  updateMindmapModeControls();
  updateChallengeControls();
  syncWelcomeState();
}

function normalizeLearningStatus(status) {
  // 历史遗留的 ended_failed 已改为验证失败后回到观察期重启循环，统一归一化，避免旧聊天被卡死。
  if (status === "ended_failed") return "observation_review";
  return ["observation_review", "challenge_active", "verification_active", "modification_active", "completed", "ended_restarted"].includes(status)
    ? status
    : "";
}

function debugPhaseFromLearningStatus(status) {
  const normalized = normalizeLearningStatus(status);
  if (normalized === "challenge_active") return "hypothesis";
  if (normalized === "verification_active" || normalized === "ended_failed") return "verification";
  if (normalized === "modification_active" || normalized === "completed") return "modification";
  return "observation";
}

function setLearningState(status, updates = {}) {
  const normalized = normalizeLearningStatus(status) || "observation_review";
  state.learningState = {
    status: normalized,
    currentChallengeId: updates.currentChallengeId ?? state.learningState?.currentChallengeId ?? state.challengeState?.activeChallengeId ?? "",
    endedReason: updates.endedReason ?? (normalized.startsWith("ended_") ? state.learningState?.endedReason || "" : ""),
    updatedAt: new Date().toISOString()
  };
  state.currentDebugPhase = debugPhaseFromLearningStatus(normalized);
  if (state.learningState.currentChallengeId) state.selectedChallengeId = state.learningState.currentChallengeId;
  renderChallengeTabs();
  updateChallengeControls();
  updateFileSwitchLockState();
  syncWelcomeState();
  applyArchiveReadOnly();
  return state.learningState;
}

// completed / ended_restarted 的聊天已封存：编辑与操作控件全部只读，仅供回看
function applyArchiveReadOnly() {
  const archived = ["completed", "ended_restarted"].includes(normalizeLearningStatus(state.learningState?.status));
  $("#appShell")?.classList.toggle("archived-readonly", archived);
  const codeInput = $("#codeInput");
  if (codeInput) codeInput.readOnly = archived;
  const note = $("#learnerNote");
  if (note) note.readOnly = archived;
  ["diagnose", "runCodeBtn"].forEach((id) => {
    const btn = $(`#${id}`);
    if (btn) btn.disabled = archived;
  });
  const stageBtn = $("#passChallengeBtn");
  if (stageBtn) {
    if (archived) {
      stageBtn.disabled = true;
      stageBtn.hidden = true;
    } else {
      stageBtn.hidden = false;
      stageBtn.disabled = false;
    }
  }
  if (archived) setResponseBadge("已封存");
}

function deriveLearningStateFromChat(chat = {}) {
  if (chat.learningState?.status) return normalizeLearningState(chat.learningState, chat.challengeState);
  const challengeState = chat.challengeState || null;
  const challenges = Array.isArray(challengeState?.challenges) ? challengeState.challenges : [];
  if (challenges.length) {
    const hasOpen = challenges.some((item) => item.status !== "passed");
    return {
      status: hasOpen ? "challenge_active" : "verification_active",
      currentChallengeId: challengeState.activeChallengeId || challenges.find((item) => item.status !== "passed")?.id || "",
      endedReason: "",
      updatedAt: new Date().toISOString()
    };
  }
  if (chat.observationMindmap) {
    return { status: "observation_review", currentChallengeId: "", endedReason: "", updatedAt: new Date().toISOString() };
  }
  return null;
}

function normalizeLearningState(value = null, challengeState = state.challengeState) {
  if (!value || typeof value !== "object") return null;
  const status = normalizeLearningStatus(value.status);
  if (!status) return null;
  const currentChallengeId = String(value.currentChallengeId || challengeState?.activeChallengeId || "");
  return {
    status,
    currentChallengeId,
    endedReason: String(value.endedReason || ""),
    updatedAt: value.updatedAt || new Date().toISOString()
  };
}

function isLearningEnded() {
  return normalizeLearningStatus(state.learningState?.status) === "ended_failed";
}

function isFileSwitchLocked() {
  return ["challenge_active", "modification_active"].includes(normalizeLearningStatus(state.learningState?.status));
}

function explainFileSwitchLock() {
  showToast("定位练习进行中，请先完成当前文件的定位点。", "info");
}

function updateFileSwitchLockState() {
  const locked = isFileSwitchLocked();
  const ids = ["openFileBtn", "newFileBtn", "welcomeOpenFile", "homeOpenFileBtn"];
  ids.forEach((id) => {
    const btn = $(`#${id}`);
    if (!btn) return;
    if (!btn.dataset.defaultTitle) btn.dataset.defaultTitle = btn.title || "";
    btn.disabled = false;
    btn.setAttribute("aria-disabled", String(locked));
    btn.classList.toggle("disabled", locked);
    btn.title = locked ? "定位练习进行中，请先完成当前文件的定位点。" : (btn.dataset.defaultTitle || btn.title || "");
  });
  updateBackHomeButtonState();
}

function updateBackHomeButtonState() {
  const btn = $("#backHomeBtn");
  if (!btn) return;
  if (!btn.dataset.defaultTitle) btn.dataset.defaultTitle = btn.title || "返回聊天首页";
  btn.disabled = false;
  btn.removeAttribute("aria-disabled");
  btn.classList.remove("disabled");
  btn.title = btn.dataset.defaultTitle || "返回聊天首页";
}

function canEnterVerification() {
  const challengeState = ensureChallengeStateFromMindmap();
  const hasOpenChallenges = challengeState?.challenges?.some((item) => item.status !== "passed");
  return normalizeLearningStatus(state.learningState?.status) === "verification_active" && !hasOpenChallenges;
}

function ensureChallengeStateFromMindmap(tree = null) {
  const sourceTree = tree || state.latestObservationTurn?.inspectResult?.observationMindmap;
  if (!sourceTree) return state.challengeState;
  const normalizedTree = normalizeStudentMindmap(JSON.parse(JSON.stringify(sourceTree)));
  const challenges = collectMindmapChallenges(normalizedTree);
  if (!challenges.length) {
    state.challengeState = { challenges: [], activeChallengeId: "", updatedAt: new Date().toISOString() };
    return state.challengeState;
  }

  const previous = Array.isArray(state.challengeState?.challenges) ? state.challengeState.challenges : [];
  const previousByKey = new Map(previous.map((item) => [item.mergeKey || item.id, item]));
  const nextChallenges = challenges.map((challenge) => {
    const old = previousByKey.get(challenge.mergeKey) || previousByKey.get(challenge.id);
    return {
      ...challenge,
      status: old?.status === "passed" ? "passed" : "locked"
    };
  });
  let activeChallengeId = state.challengeState?.activeChallengeId || "";
  if (!nextChallenges.some((item) => item.id === activeChallengeId && item.status !== "passed")) {
    activeChallengeId = nextChallenges.find((item) => item.status !== "passed")?.id || "";
  }
  nextChallenges.forEach((item) => {
    if (item.status !== "passed") item.status = item.id === activeChallengeId ? "active" : "locked";
  });
  state.challengeState = { challenges: nextChallenges, activeChallengeId, updatedAt: new Date().toISOString() };
  ensureChallengeConversationBuckets();
  renderChallengeTabs();
  return state.challengeState;
}

function collectMindmapChallenges(tree) {
  const raw = [];
  walkTree(tree, (node, parent) => {
    if (node?.type !== "fix_hint") return;
    const target = createHypothesisTargetFromFixHint(node, parent);
    const mergeKey = challengeMergeKey(node, parent, target);
    raw.push({
      id: mergeKey || node.id || `challenge_${raw.length + 1}`,
      fixHintId: node.id || "",
      parentId: parent?.id || "",
      title: target.title,
      summary: target.summary,
      evidence: target.evidence || [],
      tutorialRef: normalizeTutorialRef(target.tutorialRef),
      canonicalKey: target.canonicalKey || "",
      mergeKey: mergeKey || node.id || "",
      status: "locked"
    });
  });
  const seen = new Map();
  for (const item of raw) {
    const key = item.mergeKey || item.id;
    if (!key) continue;
    if (seen.has(key)) {
      const target = seen.get(key);
      target.summary = combineMindmapText(target.summary, item.summary);
      target.evidence = dedupeMindmapEvidence([...(target.evidence || []), ...(item.evidence || [])]);
      if (!target.tutorialRef && item.tutorialRef) target.tutorialRef = item.tutorialRef;
      continue;
    }
    seen.set(key, item);
  }
  return [...seen.values()].map((item, index) => ({
    ...item,
    id: item.id || `challenge_${index + 1}`
  }));
}

function challengeMergeKey(fixHint, parent, target = null) {
  const evidence = normalizeMindmapMergeText([
    mindmapEvidenceText(fixHint),
    mindmapEvidenceText(parent),
    childMindmapEvidenceText(parent)
  ].filter(Boolean).join("|"));
  const text = normalizeMindmapMergeText([
    parent?.title,
    parent?.summary,
    fixHint?.canonicalKey,
    fixHint?.lockedTitle,
    fixHint?.lockedSummary,
    target?.title,
    target?.summary,
    evidence
  ].filter(Boolean).join(" "));
  if (/while.*i.*n/.test(text) || /whilei[=<]+n/.test(text) || /i=n/.test(text)) {
    return "challenge:while_i_n_condition";
  }
  if (evidence) return `challenge:evidence:${evidence}`;
  if (target?.canonicalKey) return `challenge:${normalizeMindmapMergeText(target.canonicalKey)}`;
  return `challenge:${normalizeMindmapMergeText(`${parent?.id || ""}:${fixHint?.id || ""}:${target?.title || ""}`)}`;
}

function getActiveChallenge() {
  const challengeState = ensureChallengeStateFromMindmap();
  return challengeState?.challenges?.find((item) => item.id === challengeState.activeChallengeId) || null;
}

function getChallengeByFixHint(node, parent = null) {
  const target = createHypothesisTargetFromFixHint(node, parent);
  const key = challengeMergeKey(node, parent, target);
  return ensureChallengeStateFromMindmap()?.challenges?.find((item) => item.mergeKey === key || item.fixHintId === node?.id) || null;
}

function createHypothesisTargetFromChallenge(challenge) {
  if (!challenge) return null;
  return {
    id: challenge.fixHintId || challenge.id,
    challengeId: challenge.id,
    parentId: challenge.parentId || "",
    title: challenge.title || "选中的错误点",
    summary: challenge.summary || "请围绕这个定位点写出原因猜想。",
    evidence: challenge.evidence || [],
    tutorialRef: normalizeTutorialRef(challenge.tutorialRef),
    canonicalKey: challenge.canonicalKey || challenge.mergeKey || ""
  };
}

function activateChallenge(challengeId) {
  const challengeState = ensureChallengeStateFromMindmap();
  if (!challengeState?.challenges?.length) return null;
  let active = challengeState.challenges.find((item) => item.id === challengeId && item.status !== "passed");
  if (!active) active = challengeState.challenges.find((item) => item.status === "active" || item.status === "locked");
  if (!active) return null;
  challengeState.activeChallengeId = active.id;
  challengeState.challenges = challengeState.challenges.map((item) => ({
    ...item,
    status: item.status === "passed" ? "passed" : item.id === active.id ? "active" : "locked"
  }));
  state.selectedChallengeId = active.id;
  if (state.learningState?.status === "challenge_active") {
    state.learningState.currentChallengeId = active.id;
  }
  setActiveHypothesisTarget(createHypothesisTargetFromChallenge(active));
  ensureChallengeConversationBuckets();
  renderChallengeTabs();
  return active;
}

function renderChallengeTabs() {
  const tabs = $("#challengeTabs");
  if (!tabs) return;
  const challenges = Array.isArray(state.challengeState?.challenges) ? state.challengeState.challenges : [];
  if (!challenges.length) {
    tabs.hidden = true;
    tabs.innerHTML = "";
    return;
  }
  ensureChallengeConversationBuckets();
  const selectedId = getSelectedChallengeId();
  tabs.hidden = false;
  tabs.innerHTML = challenges.map((challenge, index) => {
    const status = challenge.status === "passed" ? "passed" : challenge.id === state.challengeState?.activeChallengeId ? "active" : "locked";
    const selected = challenge.id === selectedId;
    const statusText = status === "passed" ? "已完成" : status === "active" ? "当前" : "待完成";
    return `
      <button
        class="challenge-tab ${status}${selected ? " active" : ""}"
        type="button"
        data-challenge-tab="${escapeHtml(challenge.id)}"
        title="${escapeHtml(challenge.title || `定位点 ${index + 1}`)}"
      >
        <span class="challenge-tab-title">${escapeHtml(challenge.title || `定位点 ${index + 1}`)}</span>
        <span class="challenge-tab-status">${statusText}</span>
      </button>
    `;
  }).join("");
}

async function selectChallengeTab(challengeId) {
  const challenge = state.challengeState?.challenges?.find((item) => item.id === challengeId);
  if (!challenge) return;
  state.selectedChallengeId = challenge.id;
  if (challenge.status === "active" || challenge.status === "locked") {
    activateChallenge(challenge.id);
    highlightEvidenceForChallenge(challenge);
  } else {
    highlightEvidenceForChallenge(challenge);
  }
  renderChallengeTabs();
  renderConversationForSelectedChallenge();
  updateNoteGuidance();
  updateChallengeControls();
  await persistCurrentDebugPhase();
}

function highlightEvidenceForChallenge(challenge) {
  highlightEvidenceForMindmapNode({
    type: "fix_hint",
    evidence: Array.isArray(challenge?.evidence) ? challenge.evidence : []
  });
}

function applyChallengeStatusesToMindmap(tree) {
  const challengeState = ensureChallengeStateFromMindmap(tree);
  if (!tree || !challengeState?.challenges?.length) return tree;
  walkTree(tree, (node, parent) => {
    if (node?.type !== "fix_hint") return;
    const challenge = getChallengeByFixHint(node, parent);
    node.challengeId = challenge?.id || "";
    node.challengeStatus = challenge?.status || "locked";
  });
  return tree;
}

async function passActiveChallenge() {
  const challengeState = ensureChallengeStateFromMindmap();
  const active = getActiveChallenge();
  if (!active) {
    showToast("暂无需要完成的定位点。", "info");
    return;
  }
  challengeState.challenges = challengeState.challenges.map((item) => (
    item.id === active.id ? { ...item, status: "passed" } : item
  ));
  const next = challengeState.challenges.find((item) => item.status !== "passed");
  challengeState.activeChallengeId = next?.id || "";
  challengeState.challenges = challengeState.challenges.map((item) => ({
    ...item,
    status: item.status === "passed" ? "passed" : item.id === challengeState.activeChallengeId ? "active" : "locked"
  }));
  state.challengeState = { ...challengeState, updatedAt: new Date().toISOString() };
  if (next) {
    setLearningState("challenge_active", { currentChallengeId: next.id });
    setActiveHypothesisTarget(createHypothesisTargetFromChallenge(next));
    state.selectedChallengeId = next.id;
    renderConversationForSelectedChallenge();
    showToast("已记录完成，进入下一个定位点。", "success");
  } else {
    setActiveHypothesisTarget(null);
    state.selectedChallengeId = "";
    setLearningState("verification_active", { currentChallengeId: "" });
    updatePipelinePhase(state.currentDebugPhase, state.activeMode);
    showToast("所有定位点已完成，请进入验证。", "success");
    openVerificationModal();
  }
  $("#learnerNote").value = "";
  attachmentsList = [];
  renderAttachmentsPreview();
  updateMasterMindmap();
  renderChallengeTabs();
  updateChallengeControls();
  syncWelcomeState();
  await persistCurrentDebugPhase();
}

function updateChallengeControls() {
  const passBtn = $("#passChallengeBtn");
  if (!passBtn) return;
  const actionState = getStageActionState();
  passBtn.hidden = !actionState.visible;
  passBtn.disabled = actionState.disabled;
  passBtn.dataset.stageAction = actionState.action;
  if (actionState.text) passBtn.textContent = actionState.text;
}

function getStageActionState() {
  const status = normalizeLearningStatus(state.learningState?.status);
  const hasObservationMindmap = Boolean(state.latestObservationTurn?.inspectResult?.observationMindmap);
  if (status === "observation_review" && hasObservationMindmap) {
    return {
      visible: true,
      disabled: false,
      action: "confirmMindmap",
      text: "确认脑图，开始定位练习"
    };
  }
  if (status === "challenge_active") {
    const active = getActiveChallenge();
    const isViewingActive = Boolean(active && (!state.selectedChallengeId || state.selectedChallengeId === active.id));
    return {
      visible: isViewingActive,
      disabled: !isViewingActive,
      action: "passChallenge",
      text: "我已完成这个定位点"
    };
  }
  if (status === "modification_active") {
    return {
      visible: true,
      disabled: false,
      action: "completeSession",
      text: "我已完成修正"
    };
  }
  return {
    visible: false,
    disabled: true,
    action: "",
    text: ""
  };
}

async function handleStageActionButton() {
  const action = $("#passChallengeBtn")?.dataset.stageAction;
  if (action === "confirmMindmap") {
    await enterHypothesisFromObservationMap();
    return;
  }
  if (action === "passChallenge") {
    await passActiveChallenge();
    return;
  }
  if (action === "completeSession") {
    await completeLearningSession();
  }
}

function collectCompletionPayload() {
  const payload = collectPayload();
  return {
    ...payload,
    code: $("#codeInput").value.trim(),
    errorText: $("#errorInput").value.trim(),
    learnerNote: $("#learnerNote").value.trim() || "我已经完成修正并复测。",
    currentDebugPhase: "modification",
    learningState: state.learningState
  };
}

async function completeLearningSession() {
  if (normalizeLearningStatus(state.learningState?.status) !== "modification_active") {
    showToast("当前还没有进入修正完成确认阶段。", "info");
    return;
  }
  const confirmed = window.confirm("确认你已经回到原代码完成最小修正，并运行主程序复测了吗？确认后会更新全局学生画像和知识点摘要。");
  if (!confirmed) return;
  const payload = collectCompletionPayload();
  const validation = validateCompletionPayload(payload);
  if (validation) {
    showToast(validation, "info", 3600);
    return;
  }
  const button = $("#passChallengeBtn");
  const previousText = button?.textContent || "";
  const actionChatId = state.activeChatId;
  const actionToken = createScopedToken("complete-session");
  state.stageActionToken = actionToken;
  if (button) {
    button.disabled = true;
    button.textContent = "正在更新画像…";
  }
  try {
    if (!window.socratesAPI?.completeLearningSession) throw new Error("桌面端接口不可用");
    const result = await window.socratesAPI.completeLearningSession(payload);
    if (state.stageActionToken !== actionToken || state.activeChatId !== actionChatId) {
      if (result?.ok) loadChats();
      return;
    }
    if (!result?.ok) throw new Error(result?.error || "全局画像更新失败");
    state.globalMemory = result.memory || state.globalMemory;
    if (result.chat) {
      state.learningState = normalizeLearningState(result.chat.learningState, result.chat.challengeState) || {
        status: "completed",
        currentChallengeId: "",
        endedReason: "learning_session_completed",
        updatedAt: new Date().toISOString()
      };
      state.currentDebugPhase = debugPhaseFromLearningStatus(state.learningState.status);
      updateActiveChatHeader(result.chat);
    } else {
      setLearningState("completed", { currentChallengeId: "", endedReason: "learning_session_completed" });
    }
    await persistCurrentDebugPhase();
    updatePipelinePhase(state.currentDebugPhase, state.activeMode);
    updateChallengeControls();
    await loadRecordList();
    showResponseCard();
    setResponse("本次教学已完成。全局学生画像和知识点摘要已经根据这次聊天更新，后续引导会继续参考它们。", "教学完成");
    showToast("画像和知识点摘要已更新。", "success");
    applyArchiveReadOnly();
  } catch (error) {
    if (state.stageActionToken !== actionToken || state.activeChatId !== actionChatId) return;
    showToast("更新画像失败：" + error.message, "error", 5000);
    if (button) {
      button.disabled = false;
      button.textContent = previousText || "我已完成修正";
    }
  } finally {
    if (state.stageActionToken === actionToken) {
      state.stageActionToken = "";
      updateChallengeControls();
    }
  }
}

function validateCompletionPayload(payload) {
  if (!payload.chatId) return "请先打开一个聊天。";
  if (!payload.apiKey) return "还缺 API Key。请打开所选模型的 Advanced settings 填写并保存。";
  if (!payload.model) return "还缺 Model ID。请在所选模型的 Advanced settings 里填写实际模型名。";
  if (!payload.baseUrl) return "还缺 Base URL。请在 Advanced settings 里填写接口地址。";
  if (!payload.code) return "请先保留修正后的原代码，再确认完成。";
  return "";
}

function isObservationBoardMode() {
  return normalizeDebugPhase(state.currentDebugPhase) === "observation";
}

function shouldShowObservationFloat() {
  return !isObservationBoardMode() && !state.observationMapExpanded && Boolean(state.latestObservationTurn?.inspectResult?.observationMindmap);
}

function updateMindmapModeControls() {
  const closeBtn = $("#closeObservationMapBtn");
  if (closeBtn) {
    closeBtn.hidden = !state.observationMapExpanded;
  }
  updateChallengeControls();
}

async function enterHypothesisFromObservationMap() {
  const challengeState = ensureChallengeStateFromMindmap();
  const activeChallenge = getActiveChallenge();
  if (challengeState?.challenges?.length && !activeChallenge) {
    showToast("定位点已全部完成，请进入验证。", "success");
    return;
  }
  if (activeChallenge) {
    setLearningState("challenge_active", { currentChallengeId: activeChallenge.id });
    activateChallenge(activeChallenge.id);
  } else if (!state.activeHypothesisTarget) {
    const tree = state.latestObservationTurn?.inspectResult?.observationMindmap;
    const firstFix = findFirstFixHintNode(tree);
    if (firstFix?.node) setActiveHypothesisTarget(createHypothesisTargetFromFixHint(firstFix.node, firstFix.parent));
    setLearningState("challenge_active", { currentChallengeId: state.challengeState?.activeChallengeId || "" });
  }
  state.observationMapExpanded = false;
  updatePipelinePhase(state.currentDebugPhase, state.activeMode);
  await persistCurrentDebugPhase();
  $("#learnerNote").value = "";
  attachmentsList = [];
  renderAttachmentsPreview();
  updateLayoutMode();
  renderObservationMiniMap();
  syncWelcomeState();
  showToast(state.activeHypothesisTarget ? "已开始定位练习，请围绕当前定位点写出自己的判断。" : "已开始定位练习，请写下你怀疑的原因。", "info");
}

function openObservationMapFromFloat() {
  if (!state.latestObservationTurn) return;
  state.observationMapExpanded = true;
  state.observationFloatExpanded = false;
  updateLayoutMode();
  updateMasterMindmap();
}

function closeObservationMapFromFloat() {
  state.observationMapExpanded = false;
  updateLayoutMode();
}

function toggleObservationFloat() {
  state.observationFloatExpanded = !state.observationFloatExpanded;
  renderObservationMiniMap();
}

function renderObservationMiniMap() {
  let float = document.getElementById("observationMiniMap");
  if (!shouldShowObservationFloat()) {
    float?.remove();
    return;
  }
  if (!float) {
    float = document.createElement("div");
    float.id = "observationMiniMap";
    document.body.appendChild(float);
  }
  float.style.setProperty("--observation-float-bottom", `${getObservationFloatBottom()}px`);
  const turn = state.latestObservationTurn;
  const nodeCount = countMindmapNodes(turn?.inspectResult?.observationMindmap);
  const timeText = turn?.at ? new Date(turn.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const expanded = state.observationFloatExpanded;
  float.className = `observation-mini-map${expanded ? " expanded" : ""}`;
  float.innerHTML = `
    <button class="observation-mini-head" type="button" data-mini-action="toggle">
      <span>观察脑图</span>
      <small>${nodeCount} 节点 ${timeText}</small>
    </button>
    ${expanded ? `
      <div class="observation-mini-body">
        <div class="observation-mini-preview">${renderObservationMiniTree(turn?.inspectResult?.observationMindmap)}</div>
        <div class="observation-mini-actions">
          <button type="button" data-mini-action="open">打开大图</button>
          <button type="button" data-mini-action="toggle">收起</button>
        </div>
      </div>
    ` : ""}
  `;
  float.onclick = (event) => {
    const action = event.target.closest("[data-mini-action]")?.dataset.miniAction;
    if (action === "toggle") toggleObservationFloat();
    if (action === "open") openObservationMapFromFloat();
  };
}

function getObservationFloatBottom() {
  const dock = document.querySelector(".pane-mentor .input-dock");
  if (!dock || getComputedStyle(dock).display === "none") return 24;
  const rect = dock.getBoundingClientRect();
  return Math.max(24, Math.round(window.innerHeight - rect.top + 18));
}

function countMindmapNodes(node) {
  if (!node) return 0;
  return 1 + (Array.isArray(node.children) ? node.children.reduce((sum, child) => sum + countMindmapNodes(child), 0) : 0);
}

function renderObservationMiniTree(root) {
  if (!root) return `<div class="observation-mini-empty">暂无脑图</div>`;
  const children = (Array.isArray(root.children) ? root.children : []).slice(0, 2);
  return `
    <strong>${escapeHtml(root.title || "当前观察")}</strong>
    ${children.map((child) => `
      <div class="observation-mini-branch">
        <span>${escapeHtml(child.title || "节点")}</span>
        <small>${(child.children || []).length} 项</small>
      </div>
    `).join("")}
  `;
}

let activeMindmapNodes = [];

function estimateNodeWidth(title, type) {
  if (type === "fix_hint") return 104;
  const min = 92;
  const max = 220;
  const charWidth = type === "root" ? 14 : 12;
  return Math.min(max, Math.max(min, String(title || "").length * charWidth + 36));
}

function layoutTree(root, options = {}) {
  const levelGap = options.levelGap || 240;
  const nodeGap = options.nodeGap || 30;
  const baseNodeHeight = options.baseNodeHeight || 42;
  let currentY = 0;
  
  function measure(node) {
    node.width = estimateNodeWidth(node.title, node.type);
    node.height = baseNodeHeight;
    node.collapsed = state.mindmapCollapsed.has(node.id);
    
    if (!node.children || node.children.length === 0 || node.collapsed) {
      node.subtreeHeight = node.height;
      return node.subtreeHeight;
    }
    let total = 0;
    for (const child of node.children) {
      total += measure(child);
    }
    total += nodeGap * (node.children.length - 1);
    node.subtreeHeight = Math.max(node.height, total);
    return node.subtreeHeight;
  }
  
  function assign(node, depth) {
    node.x = depth * levelGap;
    if (!node.children || node.children.length === 0 || node.collapsed) {
      node.y = currentY + node.height / 2;
      currentY += node.height + nodeGap;
      return;
    }
    for (const child of node.children) {
      assign(child, depth + 1);
    }
    const first = node.children[0];
    const last = node.children[node.children.length - 1];
    node.y = (first.y + last.y) / 2;
  }
  
  measure(root);
  assign(root, 0);
  return root;
}

function walkTree(node, callback, parent = null) {
  callback(node, parent);
  if (node.children && !node.collapsed) {
    node.children.forEach(child => walkTree(child, callback, node));
  }
}

function drawLink(parent, child) {
  const startX = parent.x + parent.width + 7;
  const startY = parent.y;
  const endX = child.x;
  const endY = child.y;
  const midX = (startX + endX) / 2;
  return `
    <path
      class="mindmap-svg-link"
      d="M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}"
      fill="none"
      stroke="var(--mindmap-line, #bfdbfe)"
      stroke-width="1.2"
    />
  `;
}

function drawNode(node) {
  const isRoot = node.type === "root";
  const isCategory = node.type === "category";
  const isLockedHint = node.type === "fix_hint";
  const hasChildren = node.children && node.children.length > 0;
  const isCollapsed = node.collapsed;
  
  let nodeClass = "mindmap-svg-node";
  if (isRoot) nodeClass += " node-root";
  else if (isCategory) {
    if (node.id === "cat_requirements") nodeClass += " category-goal";
    else nodeClass += " category-problem";
  } else {
    nodeClass += ` node-${node.type}`;
  }
  if (isLockedHint) nodeClass += ` challenge-${node.challengeStatus || "locked"}`;
  
  let toggleHtml = "";
  if (hasChildren) {
    const btnSymbol = isCollapsed ? "+" : "−";
    const toggleX = node.width;
    toggleHtml = `
      <g class="node-toggle" data-node-id="${node.id}" style="cursor: pointer;">
        <circle cx="${toggleX}" cy="0" r="7" fill="var(--mindmap-toggle-bg, #ffffff)" stroke="var(--mindmap-toggle-border, #bfdbfe)" stroke-width="1.2" />
        <text x="${toggleX}" y="1" font-size="9" font-weight="bold" fill="var(--mindmap-toggle-color, #1e3a8a)" text-anchor="middle" dominant-baseline="middle">${btnSymbol}</text>
      </g>
    `;
  }
  
  const capsuleHeight = isRoot ? 32 : (isCategory ? 28 : 24);
  const offsetY = -capsuleHeight / 2;
  
  let displayText = isLockedHint
    ? (node.challengeStatus === "passed" ? "已完成" : node.challengeStatus === "active" ? "当前定位点" : "暂未开放")
    : escapeHtml(node.title);
  if (displayText.length > 40) {
    displayText = displayText.substring(0, 38) + "...";
  }
  
  const rx = isRoot ? 12 : 6;
  
  return `
    <g class="${nodeClass}" transform="translate(${node.x}, ${node.y})" data-node-id="${node.id}">
      <rect x="0" y="${offsetY}" width="${node.width}" height="${capsuleHeight}" rx="${rx}" />
      ${isLockedHint ? `<text x="12" y="1" font-size="12" dominant-baseline="middle">🔒</text>` : ""}
      <text x="${isLockedHint ? 34 : 12}" y="1" font-size="${isRoot ? 12.5 : 12}" dominant-baseline="middle">${displayText}</text>
      ${toggleHtml}
    </g>
  `;
}

function openNodeDetails(node) {
  if (node?.type === "fix_hint") {
    showToast("修复提示暂未开放，请先完成观察、猜想和验证。", "info");
    return;
  }
  const panel = $("#mindmapDetailPanel");
  if (!panel) return;
  
  $("#detailTitle").textContent = node.title || "节点详情";
  
  const typeMap = {
    root: "项目根目录",
    category: "主干类别",
    module: "功能模块",
    task: "具体需求",
    rule: "细则规范",
    problem: "运行异常",
    cause: "可能原因",
    fix_hint: "修复方向",
    empty: "暂无数据"
  };
  $("#detailType").textContent = typeMap[node.type] || node.type || "未知";
  $("#detailSummary").textContent = node.summary || "暂无详细描述。";
  
  const statusMap = {
    active: "🔴 激活 (待解决)",
    resolved: "🟢 已解决",
    uncertain: "🟡 待确认"
  };
  $("#detailStatus").textContent = statusMap[node.status] || node.status || "无";
  
  const aliasesSec = $("#detailAliasesSec");
  if (aliasesSec) {
    if (node.aliases && node.aliases.length > 0) {
      aliasesSec.style.display = "block";
      $("#detailAliases").innerHTML = node.aliases.map(a => `<span class="detail-alias-tag">${escapeHtml(a)}</span>`).join(" ");
    } else {
      aliasesSec.style.display = "none";
    }
  }
  
  const evidenceSec = $("#detailEvidenceSec");
  if (evidenceSec) {
    if (node.evidence && node.evidence.length > 0) {
      evidenceSec.style.display = "block";
      const sourceMap = { student_code: "代码", student_note: "笔记", student_error: "报错" };
      $("#detailEvidence").innerHTML = node.evidence.map(ev => {
        const src = sourceMap[ev.source] || ev.source || "来源";
        return `<div class="detail-evidence-item"><span class="evidence-source-tag">${escapeHtml(src)}</span> <span class="evidence-text">${escapeHtml(ev.text)}</span></div>`;
      }).join("");
    } else {
      evidenceSec.style.display = "none";
    }
  }
  
  panel.style.display = "block";
}

function closeNodeDetails() {
  const panel = $("#mindmapDetailPanel");
  if (panel) panel.style.display = "none";
}

function scrollToCodeLine(lineNo) {
  const codeInput = $("#codeInput");
  if (!codeInput) return;
  const lineHeight = 20.4;
  const padding = 12;
  const offset = 60;
  const scrollTopTarget = Math.max(0, (lineNo - 1) * lineHeight + padding - offset);
  codeInput.scrollTop = scrollTopTarget;
  syncCodeEditorScroll();
}

function getEvidenceSnippets(node) {
  if (node.evidence && node.evidence.length > 0) {
    return node.evidence;
  }
  const parent = activeMindmapNodes.find(p => p.children && p.children.some(c => c.id === node.id));
  if (parent) {
    return getEvidenceSnippets(parent);
  }
  return [];
}

function getMindmapParentNode(nodeId, nodes = activeMindmapNodes) {
  return (nodes || []).find((node) => Array.isArray(node.children) && node.children.some((child) => child.id === nodeId)) || null;
}

function findMindmapParentById(root, nodeId, parent = null) {
  if (!root || !nodeId) return null;
  if (root.id === nodeId) return parent;
  for (const child of Array.isArray(root.children) ? root.children : []) {
    const found = findMindmapParentById(child, nodeId, root);
    if (found) return found;
  }
  return null;
}

function createHypothesisTargetFromFixHint(fixHint, parent = null) {
  const evidence = Array.isArray(fixHint?.evidence) && fixHint.evidence.length
    ? fixHint.evidence
    : Array.isArray(parent?.evidence)
      ? parent.evidence
      : [];
  return {
    id: fixHint?.id || "",
    parentId: parent?.id || "",
    title: parent?.title || fixHint?.lockedTitle || "选中的错误点",
    summary: parent?.summary || "请围绕这个定位点写出原因猜想。",
    evidence,
    tutorialRef: normalizeTutorialRef(fixHint?.tutorialRef || parent?.tutorialRef),
    canonicalKey: fixHint?.canonicalKey || parent?.canonicalKey || ""
  };
}

function findFirstFixHintNode(root) {
  if (!root) return null;
  if (root.type === "fix_hint") return { node: root, parent: null };
  for (const child of Array.isArray(root.children) ? root.children : []) {
    if (child.type === "fix_hint") return { node: child, parent: root };
    const found = findFirstFixHintNode(child);
    if (found) return found.parent ? found : { node: found.node, parent: root };
  }
  return null;
}

function highlightEvidenceForMindmapNode(node) {
  const snippets = getEvidenceSnippets(node);
  let firstLineNo = -1;
  const codeInput = $("#codeInput");
  if (!codeInput || snippets.length === 0) {
    renderCodeEditorAnnotations();
    return;
  }

  const code = codeInput.value;
  const lines = code.split("\n");

  snippets.forEach(ev => {
    if (ev.source !== "student_code" || !ev.text) return;
    const rawLines = ev.text.split(/\r?\n/).map(l => l.trim());

    rawLines.forEach(l => {
      if (!l) return;

      let cleanedLine = l;
      const commentIdx = l.search(/#|\/\/|--/);
      if (commentIdx !== -1) {
        cleanedLine = l.slice(0, commentIdx).trim();
      }

      if (!cleanedLine || cleanedLine === "...") return;

      const subSegments = cleanedLine.split(/;|:|\.\.\./)
        .map(seg => seg.trim())
        .filter(seg => seg.length > 2 && seg !== "...");

      subSegments.forEach(seg => {
        const cleaned = cleanQueryLine(seg);
        if (!cleaned) return;
        if (commonKeywords.includes(cleaned.toLowerCase())) return;

        const normQuery = normalizeStr(cleaned);
        if (!normQuery) return;

        const segmentMatches = [];

        for (let idx = 0; idx < lines.length; idx++) {
          const cLine = lines[idx];
          if (cLine.includes(cleaned)) {
            segmentMatches.push(idx + 1);
            continue;
          }

          const normCode = normalizeStr(cLine);
          if (normQuery.length > 3 && normCode.includes(normQuery)) {
            segmentMatches.push(idx + 1);
          }
        }

        if (segmentMatches.length === 0 && cleaned.length > 8) {
          const queryTokens = cleaned.match(/[a-zA-Z0-9_]{3,}/g);
          if (queryTokens && queryTokens.length >= 2) {
            let bestIdx = -1;
            let maxMatches = 0;

            for (let idx = 0; idx < lines.length; idx++) {
              const cLine = lines[idx];
              const codeTokens = cLine.match(/[a-zA-Z0-9_]{3,}/g) || [];
              let matches = 0;
              queryTokens.forEach(tok => {
                if (codeTokens.includes(tok)) matches++;
              });

              if (matches > maxMatches) {
                maxMatches = matches;
                bestIdx = idx;
              }
            }

            if (bestIdx !== -1 && (maxMatches / queryTokens.length) >= 0.6 && maxMatches >= 2) {
              segmentMatches.push(bestIdx + 1);
            }
          }
        }

        if (segmentMatches.length > 0 && segmentMatches.length <= 3) {
          segmentMatches.forEach(lineNo => {
            state.highlightedCodeLines.push(lineNo);
            if (firstLineNo === -1) firstLineNo = lineNo;
          });
        }
      });
    });
  });

  if (state.highlightedCodeLines.length === 0) {
    snippets.forEach(ev => {
      if (!ev.text) return;
      const match = ev.text.match(/\bline\s+(\d+)\b/i);
      if (match) {
        const lineNo = parseInt(match[1], 10);
        if (lineNo > 0 && lineNo <= lines.length) {
          state.highlightedCodeLines.push(lineNo);
          if (firstLineNo === -1) firstLineNo = lineNo;
        }
      }
    });
  }

  state.highlightedCodeLines = [...new Set(state.highlightedCodeLines)];
  renderCodeEditorAnnotations();
  if (firstLineNo !== -1) {
    scrollToCodeLine(firstLineNo);
  }
}

function cleanQueryLine(line) {
  return line
    .replace(/\.\.\./g, "")      // remove ellipses
    .replace(/,\s*\)/g, ")")     // convert ", )" to ")"
    .replace(/,\s*$/g, "")       // remove trailing commas
    .trim();
}

function normalizeStr(str) {
  return str.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, "").toLowerCase();
}

const commonKeywords = ["return", "pass", "break", "continue", "else:", "try:", "return;"];

let isMindmapEventsBound = false;
function bindMindmapEvents() {
  if (isMindmapEventsBound) return;
  isMindmapEventsBound = true;
  
  const svg = $("#mindmapSvg");
  if (!svg) return;

  let isDragging = false;
  let startMouseX = 0;
  let startMouseY = 0;

  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const zoomFactor = 0.08;
    if (e.deltaY < 0) {
      state.mindmapZoom = Math.min(2.5, state.mindmapZoom + zoomFactor);
    } else {
      state.mindmapZoom = Math.max(0.4, state.mindmapZoom - zoomFactor);
    }
    updateViewportTransform();
  }, { passive: false });

  svg.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    
    const toggle = e.target.closest(".node-toggle");
    if (toggle) {
      e.stopPropagation();
      const nodeId = toggle.dataset.nodeId;
      if (state.mindmapCollapsed.has(nodeId)) {
        state.mindmapCollapsed.delete(nodeId);
      } else {
        state.mindmapCollapsed.add(nodeId);
      }
      updateMasterMindmap();
      return;
    }

    const nodeG = e.target.closest(".mindmap-svg-node");
    if (nodeG) {
      e.stopPropagation();
      const nodeId = nodeG.dataset.nodeId;
      const nodeObj = activeMindmapNodes.find(n => n.id === nodeId);

      document.querySelectorAll(".mindmap-svg-node").forEach(n => n.classList.remove("selected"));
      state.highlightedCodeLines = [];
      renderCodeEditorAnnotations();

      if (nodeObj && nodeObj.type === "fix_hint") {
        nodeG.classList.add("selected");
        const parent = getMindmapParentNode(nodeObj.id);
        const challenge = getChallengeByFixHint(nodeObj, parent);
        if (challenge?.status === "active" || challenge?.status === "locked") {
          selectChallengeTab(challenge.id);
        } else if (challenge?.status === "passed") {
          state.selectedChallengeId = challenge.id;
          renderChallengeTabs();
          renderConversationForSelectedChallenge();
          showToast("这个定位点已完成，可继续查看证据。", "success");
        } else if (challenge) {
          showToast("请先完成当前定位点；这里暂时只能定位代码证据。", "info");
        } else {
          showToast("修复提示暂未开放。", "info");
        }
        highlightEvidenceForMindmapNode(nodeObj);
        if (challenge?.status === "passed") return;
        if (!challenge) return;
        showToast("已选中这个错误点，请针对它写猜想。", "info");
        return;
      } else if (nodeObj && nodeObj.type !== "empty") {
        nodeG.classList.add("selected");
        openNodeDetails(nodeObj);
        highlightEvidenceForMindmapNode(nodeObj);
      }
      return;
    }

    isDragging = true;
    svg.style.cursor = "grabbing";
    startMouseX = e.clientX - state.mindmapPanX;
    startMouseY = e.clientY - state.mindmapPanY;
    
    // Clear selection when clicking canvas background
    document.querySelectorAll(".mindmap-svg-node").forEach(n => n.classList.remove("selected"));
    state.highlightedCodeLines = [];
    renderCodeEditorAnnotations();
    closeNodeDetails();
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    state.mindmapPanX = e.clientX - startMouseX;
    state.mindmapPanY = e.clientY - startMouseY;
    updateViewportTransform();
  });

  window.addEventListener("mouseup", () => {
    if (isDragging) {
      isDragging = false;
      svg.style.cursor = "grab";
    }
  });

  const zoomIn = $("#zoomInBtn");
  const zoomOut = $("#zoomOutBtn");
  const zoomReset = $("#zoomResetBtn");
  const fullscreenBtn = $("#mindmapFullscreenBtn");
  const detailClose = $("#detailCloseBtn");

  if (zoomIn) {
    zoomIn.onclick = () => {
      state.mindmapZoom = Math.min(2.5, state.mindmapZoom + 0.15);
      updateViewportTransform();
    };
  }
  if (zoomOut) {
    zoomOut.onclick = () => {
      state.mindmapZoom = Math.max(0.4, state.mindmapZoom - 0.15);
      updateViewportTransform();
    };
  }
  if (zoomReset) {
    zoomReset.onclick = () => {
      state.mindmapZoom = 1.0;
      state.mindmapPanX = 50;
      state.mindmapPanY = 150;
      updateViewportTransform();
    };
  }
  if (fullscreenBtn) {
    fullscreenBtn.onclick = toggleMindmapFullscreen;
    document.addEventListener("fullscreenchange", updateMindmapFullscreenButton);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isMindmapAppFullscreen()) {
        exitMindmapAppFullscreen();
      }
    });
    updateMindmapFullscreenButton();
  }
  if (detailClose) {
    detailClose.onclick = () => {
      closeNodeDetails();
    };
  }
}

async function toggleMindmapFullscreen() {
  const container = $("#masterMindmapContainer");
  if (!container) return;
  if (document.fullscreenElement === container || isMindmapAppFullscreen()) {
    await exitMindmapFullscreen();
    return;
  }
  try {
    if (container.requestFullscreen) {
      await container.requestFullscreen();
    } else {
      enterMindmapAppFullscreen();
    }
  } catch {
    enterMindmapAppFullscreen();
  }
  updateMindmapFullscreenButton();
  requestAnimationFrame(updateViewportTransform);
}

async function exitMindmapFullscreen() {
  if (document.fullscreenElement && document.exitFullscreen) {
    try {
      await document.exitFullscreen();
    } catch {
      // Fall back to app-level cleanup below.
    }
  }
  exitMindmapAppFullscreen();
  updateMindmapFullscreenButton();
  requestAnimationFrame(updateViewportTransform);
}

function enterMindmapAppFullscreen() {
  const container = $("#masterMindmapContainer");
  if (container) container.classList.add("mindmap-app-fullscreen");
  document.body.classList.add("mindmap-fullscreen-active");
}

function exitMindmapAppFullscreen() {
  $("#masterMindmapContainer")?.classList.remove("mindmap-app-fullscreen");
  document.body.classList.remove("mindmap-fullscreen-active");
}

function isMindmapAppFullscreen() {
  return Boolean($("#masterMindmapContainer")?.classList.contains("mindmap-app-fullscreen"));
}

function updateMindmapFullscreenButton() {
  const btn = $("#mindmapFullscreenBtn");
  const container = $("#masterMindmapContainer");
  if (!btn || !container) return;
  const active = document.fullscreenElement === container || isMindmapAppFullscreen();
  btn.classList.toggle("active", active);
  btn.title = active ? "退出全屏" : "全屏查看";
  btn.setAttribute("aria-label", btn.title);
}

function updateViewportTransform() {
  const group = $("#mindmapViewportGroup");
  if (group) {
    group.setAttribute("transform", `translate(${state.mindmapPanX}, ${state.mindmapPanY}) scale(${state.mindmapZoom})`);
  }
}

function buildLocalMindmapFromTurn(turn, fileName) {
  const code = String(turn?.code || "");
  const errorText = String(turn?.errorText || "");
  
  const isShoppingCart = /购物|商品|折扣|满减|优惠|price|cart|discount|total_price|total_amount/i.test(code) || 
                         /购物|商品|折扣|满减|优惠|price|cart|discount/i.test(fileName);

  const requirementChildren = [];
  if (isShoppingCart) {
    if (/input\s*\(/.test(code)) {
      requirementChildren.push({
        id: "local_req_input",
        type: "module",
        title: "数据输入",
        summary: "程序读取商品种类数和每件商品金额。",
        children: [
          { id: "local_req_count", type: "task", title: "输入数量", summary: "读取要购买的物品种类数。", children: [] },
          { id: "local_req_price", type: "task", title: "输入金额", summary: "循环读取每件商品金额。", children: [] }
        ]
      });
    }
    if (/\bwhile\b|\bfor\b/.test(code)) {
      requirementChildren.push({ id: "local_req_loop", type: "task", title: "遍历商品", summary: "按商品数量循环处理金额。", children: [] });
    }
    if (/[<>]=?\s*200|300\s*[<>]=?|0\.9|-\s*10/.test(code)) {
      requirementChildren.push({
        id: "local_req_discount",
        type: "module",
        title: "折扣计算",
        summary: "根据金额区间应用满减或折扣。",
        children: [
          { id: "local_req_minus", type: "rule", title: "满减规则", summary: "200 到 300 区间减 10。", children: [] },
          { id: "local_req_percent", type: "rule", title: "九折规则", summary: "300 及以上按 9 折。", children: [] }
        ]
      });
    }
    if (/print\s*\(/.test(code)) {
      requirementChildren.push({ id: "local_req_output", type: "task", title: "输出总额", summary: "累加并输出购物总金额。", children: [] });
    }
  } else {
    if (/input\s*\(|prompt\b/i.test(code)) {
      requirementChildren.push({
        id: "local_req_input_generic",
        type: "module",
        title: "数据输入",
        summary: "程序接收外部数据或用户交互输入。",
        children: []
      });
    }
    if (/\bwhile\b|\bfor\b/.test(code)) {
      requirementChildren.push({
        id: "local_req_loop_generic",
        type: "task",
        title: "逻辑循环",
        summary: "程序使用循环结构重复或遍历执行特定代码逻辑。",
        children: []
      });
    }
    if (/\bif\b|\belse\b/i.test(code)) {
      requirementChildren.push({
        id: "local_req_conditional_generic",
        type: "module",
        title: "分支判断",
        summary: "程序根据不同的条件选择性地执行对应代码逻辑。",
        children: []
      });
    }
    if (/print\s*\(|console\.log/i.test(code)) {
      requirementChildren.push({
        id: "local_req_output_generic",
        type: "task",
        title: "结果输出",
        summary: "计算或处理完成后输出相关结果或呈现界面。",
        children: []
      });
    }
  }

  const problemChildren = [];
  const whileAssignment = findCodeLine(code, /\bwhile\s+[^:\n]*=[^=][^:\n]*:/);
  if (whileAssignment) {
    problemChildren.push({
      id: "local_prob_while_assignment",
      type: "problem",
      title: "循环条件错误",
      summary: "while 条件中使用单个 =，Python 条件表达式中不能这样赋值。",
      evidence: [{ source: "student_code", text: whileAssignment }],
      children: [
        {
          id: "local_cause_assignment",
          type: "cause",
          title: "误用等号",
          summary: "while 后的条件位置出现赋值式写法，和需要判断真假的语境不一致。",
          children: [
            { id: "local_fix_condition", type: "fix_hint", title: "检查条件", summary: "修复提示暂未开放，请先完成观察、猜想和验证。", children: [] }
          ]
        }
      ]
    });
  }
  if (errorText) {
    problemChildren.push({
      id: "local_prob_error_text",
      type: "problem",
      title: "运行现象",
      summary: errorText.slice(0, 160),
      evidence: [{ source: "student_error", text: errorText.slice(0, 160) }],
      children: []
    });
  }

  return {
    id: "root",
    type: "root",
    title: fileName || "未命名项目",
    summary: "模型未返回有效脑图时，由前端根据当前代码生成的兜底脑图。",
    children: [
      {
        id: "cat_requirements",
        type: "category",
        title: "项目需求",
        children: requirementChildren.length ? requirementChildren : [{ id: "local_req_empty", type: "empty", title: "等待对齐项目目标...", children: [] }]
      },
      {
        id: "cat_problems",
        type: "category",
        title: "当前问题",
        children: problemChildren.length ? problemChildren : [{ id: "local_prob_empty", type: "empty", title: "未发现运行异常...", children: [] }]
      }
    ]
  };
}

function findCodeLine(code, pattern) {
  return String(code || "").split(/\r?\n/).find((line) => pattern.test(line.trim()))?.trim() || "";
}

function normalizeStudentMindmap(root) {
  if (!root || typeof root !== "object") return root;
  const cloned = cloneStudentMindmapNode(root);
  cloned.children = (cloned.children || []).map((child) => {
    if (child.id !== "cat_problems") return child;
    return { ...child, children: mergeStudentProblemNodes(child.children || []).map(normalizeStudentProblemCauseFixHints) };
  });
  return cloned;
}

function cloneStudentMindmapNode(node) {
  const next = {
    ...node,
    title: maskStudentVisibleMindmapText(node.title, node.type, "title"),
    summary: maskStudentVisibleMindmapText(node.summary, node.type, "summary"),
    children: Array.isArray(node.children) ? node.children.map(cloneStudentMindmapNode) : []
  };
  if (next.type === "fix_hint") {
    next.lockedTitle = String(node.lockedTitle || node.title || "");
    next.lockedSummary = String(node.lockedSummary || node.summary || "");
    next.title = "暂未开放";
    next.summary = "修复提示暂未开放，请先完成观察、猜想和验证。";
    next.children = [];
    next.locked = true;
  }
  next.children = dedupeStudentSiblingNodes(next.children);
  return next;
}

function maskStudentVisibleMindmapText(value, nodeType = "", field = "") {
  const source = String(value || "");
  const leaksRepair = hasVisibleMindmapRepairLeak(source);
  let text = source
    .replace(/(?:改用|替换为|应改为|应该改为|直接改成|改成|换成|写成)\s*while\s+i\s*<\s*n/gi, "重新检查循环条件")
    .replace(/while\s+i\s*<\s*n/gi, "一个待验证的循环条件")
    .replace(/(?:改用|替换为|应改为|应该改为|直接改成|改成|换成|写成)\s*([A-Za-z_][A-Za-z0-9_]*\s*[<>=!]=?\s*[A-Za-z_][A-Za-z0-9_]*)/gi, "重新检查对应关系")
    .replace(/(?:应|应该|需要|需|要|必须)\s*(?:使用|改用|换成|写成)?\s*(?:==|!=|<=|>=|<|>|===|!==)\s*(?:比较符|比较运算符|关系运算符|运算符|符号|条件)?/gi, "需要先判断这里表达的是哪类关系")
    .replace(/(?:应|应该|需要|需|要|必须).{0,10}(?:小于|大于|等于|不等于|小于等于|大于等于).{0,10}(?:比较|条件|符号|关系|运算符)?/g, "需要先判断这里表达的是哪类关系")
    .replace(/(?:应|应该|需要|需|要|必须).{0,8}(?:比较符|比较运算符|关系运算符)/g, "需要先判断这里表达的是哪类关系")
    .trim();

  if (nodeType === "cause" && field === "summary" && leaksRepair) {
    text = "这条可能原因只定位到当前证据里的概念冲突，具体修法先保持锁定，需要通过猜想和验证再打开。";
  } else if (nodeType === "cause" && field === "title" && leaksRepair) {
    text = "条件关系异常";
  }
  return text;
}

function hasVisibleMindmapRepairLeak(value) {
  const text = String(value || "");
  return /(?:改用|替换为|应改为|应该改为|直接改成|改成|换成|写成)\s*(?:while\s+i\s*<\s*n|[A-Za-z_][A-Za-z0-9_]*\s*[<>=!]=?\s*[A-Za-z_][A-Za-z0-9_]*)/i.test(text)
    || /(?:应|应该|需要|需|要|必须)\s*(?:使用|改用|换成|写成)?\s*(?:==|!=|<=|>=|<|>|===|!==)\s*(?:比较符|比较运算符|关系运算符|运算符|符号|条件)?/i.test(text)
    || /(?:应|应该|需要|需|要|必须).{0,10}(?:小于|大于|等于|不等于|小于等于|大于等于).{0,10}(?:比较|条件|符号|关系|运算符)?/.test(text)
    || /(?:应|应该|需要|需|要|必须).{0,8}(?:比较符|比较运算符|关系运算符)/.test(text);
}

function mergeStudentProblemNodes(nodes) {
  const result = [];
  const seen = new Map();
  for (const node of nodes) {
    const key = studentProblemMergeKey(node);
    if (key && seen.has(key)) {
      const target = seen.get(key);
      target.summary = combineMindmapText(target.summary, node.summary);
      target.evidence = dedupeMindmapEvidence([...(target.evidence || []), ...(node.evidence || [])]);
      target.children = dedupeStudentSiblingNodes([...(target.children || []), ...(node.children || [])]);
      continue;
    }
    result.push(node);
    if (key) seen.set(key, node);
  }
  return result;
}

function dedupeStudentSiblingNodes(nodes) {
  const result = [];
  const seen = new Map();
  for (const node of nodes || []) {
    const key = studentNodeMergeKey(node);
    if (key && seen.has(key)) {
      const target = seen.get(key);
      target.summary = combineMindmapText(target.summary, node.summary);
      target.evidence = dedupeMindmapEvidence([...(target.evidence || []), ...(node.evidence || [])]);
      target.children = dedupeStudentSiblingNodes([...(target.children || []), ...(node.children || [])]);
      continue;
    }
    result.push(node);
    if (key) seen.set(key, node);
  }
  return result;
}

function studentNodeMergeKey(node = {}) {
  if (node.type === "fix_hint") {
    const hidden = normalizeMindmapMergeText(`${node.lockedTitle || ""} ${node.lockedSummary || ""}`);
    const evidence = mindmapEvidenceText(node);
    if (evidence) return `fix_hint_evidence:${evidence}`;
    if (node.canonicalKey) return `fix_hint:${normalizeMindmapMergeText(node.canonicalKey)}`;
    if (hidden) return `fix_hint:${hidden}`;
    if (node.id) return `fix_hint:${normalizeMindmapMergeText(node.id)}`;
    return "fix_hint_locked";
  }
  if (node.type === "problem" || node.type === "cause") {
    const evidence = mindmapEvidenceText(node) || childMindmapEvidenceText(node);
    if (evidence) return `${node.type}_evidence:${evidence}`;
  }
  if (node.canonicalKey) return `${node.type}:${normalizeMindmapMergeText(node.canonicalKey)}`;
  return `${node.type}:${normalizeMindmapMergeText(node.title)}:${mindmapEvidenceText(node)}`;
}

function normalizeStudentProblemCauseFixHints(problem) {
  if (!problem || problem.type !== "problem") return problem;
  const causes = [];
  const directFixHints = [];
  for (const child of problem.children || []) {
    if (child?.type === "fix_hint") directFixHints.push(child);
    else if (child?.type === "cause") causes.push(child);
    else if (child?.type && child.type !== "empty") {
      causes.push({
        ...child,
        id: child.id || `${problem.id || "problem"}_cause_${causes.length + 1}`,
        type: "cause",
        title: child.title || "可能原因",
        summary: child.summary || problem.summary || "",
        evidence: child.evidence || problem.evidence || [],
        canonicalKey: child.canonicalKey || `${problem.canonicalKey || problem.id || "problem"}_cause_${causes.length + 1}`
      });
    }
  }
  if (!causes.length) causes.push(createStudentCauseForProblem(problem));
  const normalizedCauses = causes.map((cause, index) => normalizeStudentCauseFixHint(cause, problem, index === 0 ? directFixHints[0] : null));
  return {
    ...problem,
    children: dedupeStudentCausesForProblem(normalizedCauses, problem)
  };
}

function dedupeStudentCausesForProblem(causes, problem) {
  const result = [];
  const seen = new Map();
  for (const cause of causes || []) {
    const key = studentCauseProblemMergeKey(cause, problem);
    if (key && seen.has(key)) {
      const target = seen.get(key);
      target.summary = combineMindmapText(target.summary, cause.summary);
      target.evidence = dedupeMindmapEvidence([...(target.evidence || []), ...(cause.evidence || [])]);
      target.children = dedupeStudentSiblingNodes([...(target.children || []), ...(cause.children || [])]);
      continue;
    }
    result.push(cause);
    if (key) seen.set(key, cause);
  }
  return dedupeStudentSiblingNodes(result);
}

function normalizeStudentCauseFixHint(cause, problem, inheritedFix = null) {
  const children = Array.isArray(cause.children) ? cause.children : [];
  const fixHints = children.filter((child) => child?.type === "fix_hint");
  const nonFixChildren = children.filter((child) => child?.type !== "fix_hint").map((child) => (
    child?.type === "problem" ? normalizeStudentProblemCauseFixHints(child) : child
  ));
  const fixHint = mergeStudentFixHints(fixHints.length ? fixHints : inheritedFix ? [inheritedFix] : [], cause, problem);
  const mergedEvidence = dedupeMindmapEvidence([...(cause.evidence || []), ...(fixHint.evidence || [])]);
  return {
    ...cause,
    type: "cause",
    evidence: mergedEvidence,
    children: dedupeStudentSiblingNodes([...nonFixChildren, fixHint])
  };
}

function mergeStudentFixHints(fixHints, cause, problem) {
  const fallback = createStudentLockedFixHint(cause, problem);
  if (!fixHints.length) return fallback;
  const primary = { ...fallback, ...fixHints[0] };
  primary.lockedTitle = String(primary.lockedTitle || fixHints[0].lockedTitle || fixHints[0].title || fallback.lockedTitle);
  primary.lockedSummary = String(primary.lockedSummary || fixHints[0].lockedSummary || fixHints[0].summary || fallback.lockedSummary);
  for (const extra of fixHints.slice(1)) {
    primary.lockedTitle = combineMindmapText(primary.lockedTitle, extra.lockedTitle || extra.title || "");
    primary.lockedSummary = combineMindmapText(primary.lockedSummary, extra.lockedSummary || extra.summary || "");
    primary.evidence = dedupeMindmapEvidence([...(primary.evidence || []), ...(extra.evidence || [])]);
  }
  return cloneStudentMindmapNode({ ...primary, type: "fix_hint", children: [] });
}

function createStudentCauseForProblem(problem) {
  return {
    id: `${String(problem.id || problem.canonicalKey || "problem").replace(/[^\w-]/g, "_")}_cause`,
    type: "cause",
    title: "可能原因",
    summary: problem.summary || "需要先定位这个问题背后的具体原因。",
    canonicalKey: `${problem.canonicalKey || problem.id || "problem"}_cause`,
    evidence: problem.evidence || [],
    children: []
  };
}

function createStudentLockedFixHint(cause, problem) {
  const base = String(cause.id || cause.canonicalKey || problem.id || "cause").replace(/[^\w-]/g, "_") || "cause";
  return cloneStudentMindmapNode({
    id: `${base}_fix_hint`,
    type: "fix_hint",
    title: "暂未开放",
    summary: "修复提示暂未开放，请先完成观察、猜想和验证。",
    lockedTitle: `修复${cause.title || "问题原因"}`,
    lockedSummary: cause.summary || problem.summary || "隐藏修复方向应足以解决该原因对应的问题。",
    canonicalKey: `${cause.canonicalKey || cause.id || problem.canonicalKey || problem.id || "cause"}_fix_hint`,
    evidence: cause.evidence || problem.evidence || [],
    children: []
  });
}

function studentProblemMergeKey(node = {}) {
  const evidence = mindmapEvidenceText(node);
  if (evidence) return `evidence:${evidence}`;
  const text = normalizeMindmapMergeText(`${node.title || ""} ${node.summary || ""}`);
  if (/while.*i.*n/.test(text) && /(=|<|条件|循环|condition)/.test(text)) return "while_i_n_condition";
  return studentNodeMergeKey(node);
}

function studentCauseProblemMergeKey(cause = {}, problem = {}) {
  const evidence = normalizeMindmapMergeText([mindmapEvidenceText(cause), childMindmapEvidenceText(cause), mindmapEvidenceText(problem)].filter(Boolean).join("|"));
  const causeText = normalizeMindmapMergeText([
    cause.title,
    cause.summary,
    cause.canonicalKey,
    evidence
  ].filter(Boolean).join(" "));
  const problemText = normalizeMindmapMergeText(`${problem.title || ""} ${problem.summary || ""}`);
  const isWhileConditionCause = /while.*i.*n/.test(causeText) || /whilei[=<]+n/.test(causeText) || /i=n/.test(causeText);
  const isConditionLayer = /(condition|while|loop|assignment|comparison|=|<|条件|循环|等号|赋值|比较)/i.test(causeText);
  if (isWhileConditionCause || ((/while.*i.*n/.test(problemText) || /whilei[=<]+n/.test(problemText) || /i=n/.test(problemText)) && isConditionLayer)) {
    return "cause:while_i_n_condition";
  }
  if (evidence) return `cause:evidence:${evidence}`;
  return studentNodeMergeKey(cause);
}

function mindmapEvidenceText(node = {}) {
  return (Array.isArray(node.evidence) ? node.evidence : [])
    .map((item) => normalizeMindmapMergeText(typeof item === "string" ? item : item?.text))
    .filter(Boolean)
    .join("|");
}

function childMindmapEvidenceText(node = {}) {
  return (Array.isArray(node.children) ? node.children : [])
    .flatMap((child) => Array.isArray(child?.evidence) ? child.evidence : [])
    .map((item) => normalizeMindmapMergeText(typeof item === "string" ? item : item?.text))
    .filter(Boolean)
    .join("|");
}

function normalizeMindmapMergeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[：:，,。.;；]/g, "")
    .replace(/==/g, "=")
    .trim();
}

function combineMindmapText(a = "", b = "") {
  const left = String(a || "").trim();
  const right = String(b || "").trim();
  if (!left) return right;
  if (!right || left.includes(right)) return left;
  if (right.includes(left)) return right;
  return `${left} ${right}`.slice(0, 260);
}

function dedupeMindmapEvidence(items = []) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const next = typeof item === "string" ? { source: "unknown", text: item } : item;
    const key = normalizeMindmapMergeText(next?.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(next);
  }
  return result.slice(0, 5);
}

function updateMasterMindmap() {
  const container = $("#masterMindmapContainer");
  if (!container) return;
  
  const lastTurn = getMindmapSourceTurn();
  const latencyStr = lastTurn?.latencyMs ? ` (用时 ${(lastTurn.latencyMs / 1000).toFixed(1)}s)` : "";
  
  const titleBadge = $("#mindmapTitleBadge");
  if (titleBadge) {
    const titlePrefix = state.observationMapExpanded ? "问题定位脑图：大图查看" : "问题定位脑图";
    titleBadge.textContent = `${titlePrefix}${latencyStr}`;
  }

  const boundFileName = state.currentFilePath ? state.currentFilePath.split(/[\/\\]/).pop() : "未知代码项目";
  
  let treeData = lastTurn?.inspectResult?.observationMindmap;
  
  // Backward compatibility: convert old flat format if detected
  if (treeData && (treeData.goals || treeData.problems)) {
    const goalsList = treeData.goals || [];
    const goalChildren = goalsList.length > 0 
      ? goalsList.map((g, idx) => ({ id: `goal_${idx}`, title: g, type: "task", children: [] }))
      : [{ id: "goal_empty", title: "等待对齐项目目标...", type: "empty", children: [] }];

    const problemsList = treeData.problems || [];
    const problemChildren = problemsList.length > 0 
      ? problemsList.map((p, idx) => ({ id: `problem_${idx}`, title: p, type: "problem", children: [] }))
      : [{ id: "problem_empty", title: "未发现运行异常...", type: "empty", children: [] }];
      
    treeData = {
      id: "root",
      type: "root",
      title: boundFileName,
      summary: "旧版历史对话导入",
      canonicalKey: "root_project",
      children: [
        {
          id: "cat_requirements",
          type: "category",
          title: "项目需求",
          canonicalKey: "category_requirements",
          children: goalChildren
        },
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          canonicalKey: "category_problems",
          children: problemChildren
        }
      ]
    };
  }

  if ((!treeData || !treeData.children || treeData.children.length === 0) && lastTurn?.code) {
    treeData = buildLocalMindmapFromTurn(lastTurn, boundFileName);
  }
  if (treeData && treeData.children) {
    treeData = normalizeStudentMindmap(treeData);
    ensureChallengeStateFromMindmap(treeData);
    applyChallengeStatusesToMindmap(treeData);
  }

  // If no treeData is present at all, make a default placeholder tree
  if (!treeData || !treeData.children || treeData.children.length === 0) {
    treeData = {
      id: "root",
      type: "root",
      title: boundFileName,
      summary: "等待AI对齐项目目标...",
      canonicalKey: "root_project",
      children: [
        {
          id: "cat_requirements",
          type: "category",
          title: "项目需求",
          canonicalKey: "category_requirements",
          children: [{ id: "req_empty", type: "empty", title: "等待对齐项目目标...", children: [] }]
        },
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          canonicalKey: "category_problems",
          children: [{ id: "prob_empty", type: "empty", title: "未发现运行异常...", children: [] }]
        }
      ]
    };
  }

  layoutTree(treeData, {
    levelGap: 240,
    nodeGap: 30,
    baseNodeHeight: 42
  });

  const links = [];
  const nodes = [];
  
  // Clear and capture active nodes list for detail querying
  activeMindmapNodes = [];
  
  walkTree(treeData, (node, parent) => {
    activeMindmapNodes.push(node);
    if (parent) {
      links.push(drawLink(parent, node));
    }
    nodes.push(drawNode(node));
  });
  
  const linksGroup = $("#mindmapLinksGroup");
  const nodesGroup = $("#mindmapNodesGroup");
  if (linksGroup && nodesGroup) {
    linksGroup.innerHTML = links.join("");
    nodesGroup.innerHTML = nodes.join("");
  }
  
  updateViewportTransform();
  bindMindmapEvents();
  updateMindmapModeControls();
  renderObservationMiniMap();
}

function getMindmapSourceTurn() {
  if (state.latestObservationTurn?.inspectResult?.observationMindmap) {
    return state.latestObservationTurn;
  }
  for (let i = state.turns.length - 1; i >= 0; i--) {
    if (state.turns[i]?.inspectResult?.observationMindmap) return state.turns[i];
  }
  return state.turns[state.turns.length - 1] || null;
}

function updateDashboardHistory() {
  const list = $("#dashboardHistoryList");
  const feed = $("#dashboardHistoryFeed");
  if (!list || !feed) return;
  
  const turnsCount = state.turns.length;
  if (turnsCount <= 1) {
    feed.style.display = "none";
    return;
  }
  feed.style.display = "block";
  
  const summary = feed.querySelector(".history-summary");
  if (summary) {
    summary.textContent = `查看过往引导记录 (${turnsCount - 1} 条)`;
  }
  
  const pastTurns = state.turns.slice(0, -1);
  list.innerHTML = pastTurns.map((turn) => {
    const clock = formatTurnClock(turn.at);
    const title = clock ? `过往记录 · ${clock}` : "过往记录";
    return `
      <div class="dashboard-history-item" style="padding: 12px 14px; border-bottom: 1px dashed var(--border-mid); font-size: 12px; line-height: 1.6;">
        <div style="font-weight: 600; color: var(--accent-bright); margin-bottom: 6px; font-family: var(--font-body);">${escapeHtml(title)}</div>
        <div style="color: var(--text-primary); margin-bottom: 4px; white-space: pre-wrap;">阶段记录：${escapeHtml(turn.learnerNote || "(无思考)")}</div>
        <div style="color: var(--text-secondary); white-space: pre-wrap;">导师回应：${escapeHtml(turn.response)}</div>
      </div>
    `;
  }).join("");
}

function formatHomeChatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "今天";
  if (date.toDateString() === yesterday.toDateString()) return "昨天";
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

// ── Conversation History ──
function updateSessionBadge() {
  const badge = $("#sessionBadge");
  if (badge) {
    badge.textContent = `${getVisibleConversationTurns().length} 条记录`;
    badge.title = "本次聊天记录数";
  }
}

function formatTurnClock(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function renderTurnThoughtItem(icon, title, text) {
  if (!text) return "";
  return `
    <div class="turn-thought-step">
      <span class="turn-thought-step-icon">${icon}</span>
      <span class="turn-thought-step-copy">
        <strong>${escapeHtml(title)}</strong>
        <span>${escapeHtml(text)}</span>
      </span>
    </div>
  `;
}

function renderHypothesisTargetMarkup(target) {
  if (!target) return "";
  return `
    <div class="turn-target-chip">
      <span>猜想目标</span>
      <strong>${escapeHtml(target.title || "选中的错误点")}</strong>
    </div>
  `;
}

function renderTurnCard(turn) {
  const card = document.createElement("div");
  card.className = "turn-card";
  card.dataset.turnNumber = String(turn.turnNumber);
  const latency = turn.latencyMs ? `${(turn.latencyMs / 1000).toFixed(1)}s` : "";
  const studentName = localStorage.getItem("socrates-student-name") || "同学";
  const turnClock = formatTurnClock(turn.at);
  const modelLabel = [turn.provider, turn.model].filter(Boolean).join(" · ");
  const codeMeta = turn.codeLength ? `${turn.codeLength} 字符` : "";
  const languageMeta = turn.language ? String(turn.language).toUpperCase() : "";
  const contextMeta = [turnClock, languageMeta, codeMeta].filter(Boolean).join(" · ");
  const hasErrorOutput = Boolean(String(turn.errorText || "").trim());
  const attachmentCount = Array.isArray(turn.attachments) ? turn.attachments.length : 0;
  const targetTitle = turn.hypothesisTarget?.title || "";
  const thoughtItems = [
    renderTurnThoughtItem("⌁", "Context", contextMeta || "已载入本轮代码、报错和阶段记录"),
    renderTurnThoughtItem("◎", "Focus", targetTitle),
    renderTurnThoughtItem("↳", "Evidence", hasErrorOutput ? "包含本轮运行输出或报错信息" : ""),
    renderTurnThoughtItem("＋", "Attachment", attachmentCount ? `${attachmentCount} 个附件已随本轮记录保存` : ""),
    renderTurnThoughtItem("✓", "Done", latency ? `导师回复完成 · ${latency}` : "导师回复完成")
  ].filter(Boolean).join("");
  const mindmapHtml = turn.responseKind === "observation_mindmap" ? renderObservationMindmapCard(turn, { compact: true }) : "";
  const tutorText = turn.responseKind === "observation_mindmap" ? "" : escapeHtml(turn.response);
  card.innerHTML = `
    <div class="turn-dialogue">
      <div class="turn-user-row">
        <div class="turn-user-bubble" title="${escapeHtml(studentName)}">
          ${renderHypothesisTargetMarkup(turn.hypothesisTarget)}
          <div class="turn-user-text">${escapeHtml(turn.learnerNote || "(还没有阶段记录)")}</div>
          ${renderAttachmentsMarkup(turn.attachments)}
        </div>
        ${turnClock ? `<div class="turn-message-time">${escapeHtml(turnClock)}</div>` : ""}
      </div>

      <div class="turn-thought">
        <button class="turn-thought-header" type="button" aria-expanded="false">
          <span class="turn-thought-title">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6" /><path d="M10 22h4" /><path d="M8.2 14.2a6 6 0 1 1 7.6 0c-.8.6-1.3 1.5-1.5 2.5H9.7c-.2-1-.7-1.9-1.5-2.5Z" /></svg>
            Thought
          </span>
          ${modelLabel ? `<span class="turn-thought-meta">${escapeHtml(modelLabel)}</span>` : ""}
          <span class="turn-toggle" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </button>
        <div class="turn-thought-body collapsed">
          <div class="turn-thought-track">${thoughtItems}</div>
        </div>
      </div>

      <div class="turn-assistant-row">
        ${tutorText ? `<div class="turn-assistant-text">${tutorText}</div>` : ""}
        ${mindmapHtml ? `<div class="turn-mindmap-wrap">${mindmapHtml}</div>` : ""}
      </div>
    </div>
  `;
  const header = card.querySelector(".turn-thought-header");
  const body = card.querySelector(".turn-thought-body");
  const toggle = card.querySelector(".turn-toggle");
  header.addEventListener("click", () => {
    const collapsed = body.classList.toggle("collapsed");
    toggle.classList.toggle("open", !collapsed);
    header.setAttribute("aria-expanded", String(!collapsed));
  });
  return card;
}

function renderCompletedTurnCard(turn) {
  if (!turn || turn.responseKind === "observation_mindmap") return;
  const turnHistory = $("#turnHistory");
  if (!turnHistory) return;
  const existing = document.querySelector(`[data-turn-number="${turn.turnNumber}"]`);
  const card = renderTurnCard(turn);
  if (existing) {
    existing.replaceWith(card);
  } else {
    turnHistory.appendChild(card);
  }
  const currentStudentMsg = $("#currentStudentMsg");
  if (currentStudentMsg) currentStudentMsg.style.display = "none";
  const responseCard = $("#responseCard");
  if (responseCard) responseCard.style.display = "none";
  syncWelcomeState();
}

function archiveCurrentResponse() {
  const lastTurn = state.turns[state.turns.length - 1];
  if (!lastTurn) return;
  if (lastTurn.responseKind === "observation_mindmap") return;
  if (document.querySelector(`[data-turn-number="${lastTurn.turnNumber}"]`)) return;
  renderCompletedTurnCard(lastTurn);
}

function showResponseCard() {
  const card = $("#responseCard");
  if (card) card.style.display = "";
  syncWelcomeState();
}

function scrollConversation() {
  const area = $("#conversationArea");
  if (area) setTimeout(() => area.scrollTop = area.scrollHeight, 100);
}

function toggleDrawer() {
  const drawer = $("#drawer");
  const backdrop = $("#drawerBackdrop");
  const isOpen = drawer.classList.contains("open");
  drawer.classList.toggle("open", !isOpen);
  backdrop.classList.toggle("open", !isOpen);
}

function closeDrawer() {
  $("#drawer").classList.remove("open");
  $("#drawerBackdrop").classList.remove("open");
}

function selectModel(key) {
  if (!getModelOption(key)) return;
  selectedModelKey = key;
  state.connectionStatus = "configured";
  $("#modelSelect").value = key;
  updateModelSummary();
  updateModelMenuSelection();
  updateConnection();
  if ($("#rememberConfig").checked) persistConfig();
  if (key === "custom" && !isModelConfigured(key)) {
    setTimeout(() => openAdvancedSettings(key), 0);
  }
}

function openAdvancedSettings(key) {
  if (!getModelOption(key)) return;
  activeAdvancedModelKey = key;
  $("#modelSettingsBackdrop").hidden = false;
  $("#advancedPanel").hidden = false;
  fillAdvancedForm(key);
  updateConnection();
  $("#apiKey").focus();
}

function closeAdvancedSettings() {
  $("#modelSettingsBackdrop").hidden = true;
  $("#advancedPanel").hidden = true;
  updateConnection();
}

function renderModelMenu() {
  const panel = $("#modelMenuPanel");
  panel.innerHTML = modelCatalog.map((item) => (item.type === "section" ? renderModelMenuSection(item) : renderModelMenuOption(item))).join("");
  $("#modelSelect").value = getModelOption(selectedModelKey) ? selectedModelKey : "auto";
  updateModelMenuSelection();
}

function renderModelMenuSection(item) {
  return `<div class="model-menu-section">${item.label}</div>`;
}

function renderModelMenuOption(item) {
  const provider = getProviderPreset(item.providerKey);
  const selected = item.key === selectedModelKey;
  const configured = isModelConfigured(item.key);
  const providerLabel = item.custom ? "手动配置 API 服务" : provider.label;
  const modelLabel = item.custom ? "填写 Model ID / Base URL" : item.model;
  return `
    <button
      class="model-menu-option${selected ? " selected" : ""}${configured ? " configured" : ""}"
      type="button"
      role="option"
      aria-selected="${selected ? "true" : "false"}"
      data-model-option="${item.key}"
    >
      <span class="model-option-main">
        <span class="model-option-name">${item.name}</span>
        <span class="model-option-provider">${providerLabel}</span>
      </span>
      <span class="model-option-id">${modelLabel}</span>
      <span class="model-option-check" aria-hidden="true"></span>
    </button>
  `;
}

function updateModelMenuSelection() {
  document.querySelectorAll("[data-model-option]").forEach((option) => {
    const selected = option.dataset.modelOption === selectedModelKey;
    const configured = isModelConfigured(option.dataset.modelOption);
    option.classList.toggle("selected", selected);
    option.classList.toggle("configured", configured);
    option.setAttribute("aria-selected", String(selected));
  });
}

function updateModelSummary() {
  const option = getModelOption(selectedModelKey) || getModelOption("auto");
  const settings = getModelSettings(option.key);
  const provider = getProviderPreset(settings.providerKey);
  $("#selectedModelName").textContent = option.name;
  $("#selectedModelProvider").textContent = provider.label;
  $("#selectedModelId").textContent = settings.model || "未填写 Model ID";
  $("#modelSummary").textContent =
    settings.model && settings.baseUrl
      ? `${provider.label} / ${settings.model} / ${settings.baseUrl}`
      : `${provider.label} / 请填写 Model ID 和 Base URL`;
  $("#openModelSettings").classList.toggle("configured", isModelConfigured(option.key));
}

function fillAdvancedForm(key) {
  const option = getModelOption(key);
  const settings = getModelSettings(key);
  $("#advancedModelName").textContent = option ? `${option.name} 配置` : "模型配置";
  $("#provider").value = settings.providerKey;
  $("#model").value = settings.model;
  $("#apiKey").value = settings.apiKey || "";
  $("#baseUrl").value = settings.baseUrl;
  $("#proxyUrl").value = settings.proxyUrl ?? defaultProxyUrl;
}

function handleProviderChange() {
  const providerKey = $("#provider").value;
  const preset = getProviderPreset(providerKey);
  const option = getModelOption(activeAdvancedModelKey);
  if (option?.custom) {
    $("#model").value = preset.model;
    $("#baseUrl").value = preset.baseUrl;
    markModelSettingsDirty();
    return;
  }
  const usesCatalogProvider = option?.providerKey === providerKey;
  $("#model").value = usesCatalogProvider ? option.model : preset.model;
  $("#baseUrl").value = usesCatalogProvider ? option.baseUrl || preset.baseUrl : preset.baseUrl;
  markModelSettingsDirty();
}

function collectAdvancedSettings() {
  const providerKey = $("#provider").value;
  const provider = getProviderPreset(providerKey);
  return {
    providerKey,
    provider: provider.apiType,
    model: $("#model").value.trim(),
    apiKey: $("#apiKey").value.trim(),
    baseUrl: $("#baseUrl").value.trim(),
    proxyUrl: $("#proxyUrl").value.trim()
  };
}

function getRuntimeModelSettings() {
  if (!$("#advancedPanel").hidden && activeAdvancedModelKey === selectedModelKey) {
    return collectAdvancedSettings();
  }
  return getModelSettings(selectedModelKey);
}

async function runDiagnoseWorkflow() {
  const payload = collectPayload();
  const isObservationRequest = normalizeDebugPhase(state.currentDebugPhase) === "observation";
  const validation = validatePayload(payload);
  if (validation) {
    if (isObservationRequest) {
      showToast(validation, "info");
    } else {
      showResponseCard();
      setResponse(validation, "需要补充");
    }
    return;
  }

  // Clear input box and attachments list synchronously for instant feedback
  $("#learnerNote").value = "";
  attachmentsList = [];
  renderAttachmentsPreview();

  if (!isObservationRequest) {
    archiveCurrentResponse();
    showResponseCard();
  } else {
    $("#responseCard").style.display = "none";
    $("#currentStudentMsg").style.display = "none";
    updateLayoutMode();
  }

  const studentName = localStorage.getItem("socrates-student-name") || "同学";
  const currentStudentMsg = $("#currentStudentMsg");
  const currentStudentMsgAuthor = $("#currentStudentMsgAuthor");
  const currentStudentMsgOutput = $("#currentStudentMsgOutput");
  if (!isObservationRequest && currentStudentMsg && currentStudentMsgAuthor && currentStudentMsgOutput) {
    const currentClock = formatTurnClock(Date.now());
    currentStudentMsgAuthor.textContent = currentClock ? `${studentName} · ${currentClock}` : studentName;
    currentStudentMsgOutput.innerHTML = renderHypothesisTargetMarkup(payload.hypothesisTarget) + `<div class="turn-user-text">${escapeHtml(payload.learnerNote || "(开始引导)")}</div>` + renderAttachmentsMarkup(payload.attachments);
    currentStudentMsg.style.display = "block";
  }

  const diagnoseBtn = $("#diagnose");
  const workflowChatId = state.activeChatId;
  const workflowToken = createScopedToken("diagnose");
  state.diagnoseRunToken = workflowToken;
  diagnoseBtn.disabled = true;
  diagnoseBtn.classList.add("loading");
  if (!isObservationRequest) {
    setThinkingState();
    setResponseBadge("思考中");
    $("#responseCard")?.classList.add("thinking");
    scrollConversation();
  } else {
    setResponseBadge("生成中");
    showToast("正在生成观察脑图...", "info", 1600);
  }

  try {
    const started = Date.now();
    const data = await invokeDiagnose(payload);
    if (state.diagnoseRunToken !== workflowToken || state.activeChatId !== workflowChatId) {
      if (data?.ok) loadChats();
      return;
    }
    if (!data?.ok) {
      throw new Error(data?.error || "模型没有返回内容");
    }
    setConnectionStatus("connected");

    const turn = {
      at: new Date().toISOString(),
      turnNumber: data.turnContext?.turnNumber || state.turns.length + 1,
      provider: payload.provider,
      model: payload.model,
      language: payload.language,
      code: payload.code,
      codeLength: payload.code.length,
      errorText: payload.errorText,
      learnerNote: payload.learnerNote,
      hypothesisTarget: payload.hypothesisTarget,
      challengeId: payload.currentChallengeId || payload.hypothesisTarget?.challengeId || "",
      challengeState: payload.challengeState,
      learningState: payload.learningState,
      attachments: payload.attachments || [],
      response: data.text,
      responseKind: data.turnContext?.responseKind || "mentor_reply",
      latencyMs: Date.now() - started,
      inspectResult: data.turnContext?.inspectResult
    };
    state.turns.push(turn);
    appendTurnToChallengeConversation(turn);
    if (turn.responseKind === "observation_mindmap") {
      state.latestObservationTurn = turn;
      state.challengeState = null;
      ensureChallengeStateFromMindmap(turn.inspectResult?.observationMindmap);
      setLearningState("observation_review", { currentChallengeId: "" });
      setActiveHypothesisTarget(null);
    }
    updateSessionBadge();
    if (turn.responseKind === "observation_mindmap") {
      updatePipelinePhase(state.currentDebugPhase, state.activeMode);

      if (state.currentFilePath) {
        await saveFileState(state.currentFilePath, { debugPhase: state.currentDebugPhase });
      }

      $("#responseCard")?.classList.remove("thinking");
      updateLayoutMode();
      updateMasterMindmap();
      await saveChatDebugPhase(state.currentDebugPhase);
      setResponseBadge("观察脑图");
      if (turn.inspectResult?.mindmapSource === "local_fallback") {
        showToast("大模型脑图生成失败，已临时改用本地分析（内容可能不完整）。请检查网络或模型配置后，再次点击“生成观察脑图”。", "error", 6000);
      } else {
        showToast("观察脑图已更新", "success", 1800);
      }
    } else {
      const learningStatus = normalizeLearningStatus(state.learningState?.status) || "challenge_active";
      state.currentDebugPhase = debugPhaseFromLearningStatus(learningStatus);
      updatePipelinePhase(state.currentDebugPhase, state.activeMode);

      if (state.currentFilePath) {
        await saveFileState(state.currentFilePath, { debugPhase: state.currentDebugPhase });
      }

      $("#responseCard")?.classList.remove("thinking");
      const timeEl = $("#responseTime");
      if (timeEl) timeEl.textContent = `${(turn.latencyMs / 1000).toFixed(1)}s`;
      renderCompletedTurnCard(turn);
      setResponseBadge("引导中");
    }
    scrollConversation();
    if ($("#rememberConfig").checked) saveConfig({ silent: true });
    if (data.chat) {
      state.activeChatTitle = data.chat.title || state.activeChatTitle;
      updateActiveChatHeader(data.chat);
      loadChats();
    }
  } catch (error) {
    if (state.diagnoseRunToken !== workflowToken || state.activeChatId !== workflowChatId) return;

    // Restore input box and attachments so user does not lose input on error
    $("#learnerNote").value = payload.learnerNote;
    attachmentsList = payload.attachments || [];
    renderAttachmentsPreview();

    const responseText = `调用失败：${error.message}\n\n如果同一组 API 在 Python 程序里能用，请确认这里的"网络代理"与 Python 里的 http_proxy / https_proxy 一致。`;
    setConnectionStatus("error");
    $("#responseCard")?.classList.remove("thinking");
    if (!isObservationRequest) {
      state.turns.push({
        at: new Date().toISOString(),
        turnNumber: state.turns.length + 1,
        provider: payload.provider,
        model: payload.model,
        language: payload.language,
        code: payload.code,
        codeLength: payload.code.length,
        errorText: payload.errorText,
        learnerNote: payload.learnerNote,
        challengeId: payload.currentChallengeId || payload.hypothesisTarget?.challengeId || "",
        learningState: payload.learningState,
        attachments: payload.attachments || [],
        response: responseText,
        latencyMs: 0
      });
      setResponse(responseText, "调用失败");
    } else {
      updateLayoutMode();
      setResponseBadge("调用失败");
    }
    updateSessionBadge();
    showToast("调用失败: " + error.message, "error", 4000);
  } finally {
    if (state.diagnoseRunToken === workflowToken) {
      state.diagnoseRunToken = "";
      diagnoseBtn.disabled = false;
      diagnoseBtn.classList.remove("loading");
    }
  }
}

function getModelSettings(key) {
  const settings = {
    ...getModelDefaults(key),
    ...(savedModelSettings[key] || {})
  };
  if (!settings.providerKey) settings.providerKey = inferProviderKey(settings.provider, settings.baseUrl);
  settings.provider = getProviderPreset(settings.providerKey).apiType;
  return settings;
}

function getModelDefaults(key) {
  const option = getModelOption(key) || getModelOption("auto");
  const provider = getProviderPreset(option.providerKey);
  if (option.custom) {
    return {
      providerKey: option.providerKey,
      provider: provider.apiType,
      model: option.model || "",
      apiKey: "",
      baseUrl: option.baseUrl || "",
      proxyUrl: defaultProxyUrl
    };
  }
  return {
    providerKey: option.providerKey,
    provider: provider.apiType,
    model: option.model || provider.model,
    apiKey: "",
    baseUrl: option.baseUrl || provider.baseUrl,
    proxyUrl: defaultProxyUrl
  };
}

function getModelOption(key) {
  return modelCatalog.find((item) => item.key === key);
}

function getProviderPreset(key) {
  return providerPresets[key] || providerPresets.openai;
}

function inferProviderKey(apiType, baseUrl = "") {
  const normalizedUrl = String(baseUrl).replace(/\/+$/, "");
  const foundByUrl = Object.entries(providerPresets).find(([, preset]) => preset.baseUrl.replace(/\/+$/, "") === normalizedUrl);
  if (foundByUrl) return foundByUrl[0];
  const foundByApiType = Object.entries(providerPresets).find(([, preset]) => preset.apiType === apiType);
  return foundByApiType?.[0] || "openai";
}

function isModelConfigured(key) {
  const settings = savedModelSettings[key];
  return Boolean(settings?.apiKey && settings?.model && settings?.baseUrl);
}

function persistConfig() {
  localStorage.setItem(
    configStorageKey,
    JSON.stringify({
      selectedModelKey,
      activeAdvancedModelKey,
      modelSettings: savedModelSettings,
      remember: $("#rememberConfig").checked
    })
  );
}

async function legacySingleCallDiagnose() {
  const payload = collectPayload();
  const validation = validatePayload(payload);
  if (validation) {
    setResponse(validation, "需要补充");
    return;
  }

  const diagnoseBtn = $("#diagnose");
  diagnoseBtn.disabled = true;
  diagnoseBtn.classList.add("loading");
  setResponse("我正在读你的代码。先暂停一下：如果你已经有猜想，请准备把它和我的问题对照起来。", "思考中");

  try {
    const started = Date.now();
    const data = await invokeDiagnose(payload);
    if (!data?.ok) throw new Error(data?.error || "模型没有返回内容");

    const turn = {
      at: new Date().toISOString(),
      turnNumber: state.turns.length + 1,
      provider: payload.provider,
      model: payload.model,
      language: payload.language,
      code: payload.code,
      codeLength: payload.code.length,
      errorText: payload.errorText,
      learnerNote: payload.learnerNote,
      response: data.text,
      latencyMs: Date.now() - started
    };
    state.turns.push(turn);
    state.currentDebugPhase = normalizeDebugPhase(data.turnContext?.inspectResult?.debugPhase);
    updatePipelinePhase(state.currentDebugPhase, state.activeMode);

    renderCompletedTurnCard(turn);
    setResponseBadge("引导中");
    $("#learnerNote").value = "";
    if ($("#rememberConfig").checked) saveConfig({ silent: true });
  } catch (error) {
    const responseText = `调用失败：${error.message}\n\n如果同一组 API 在 Python 程序里能用，请确认这里的“网络代理”与 Python 里的 http_proxy / https_proxy 一致。`;
    const failedTurn = {
      at: new Date().toISOString(),
      turnNumber: state.turns.length + 1,
      provider: payload.provider,
      model: payload.model,
      language: payload.language,
      code: payload.code,
      codeLength: payload.code.length,
      errorText: payload.errorText,
      learnerNote: payload.learnerNote,
      response: responseText,
      latencyMs: 0
    };
    state.turns.push(failedTurn);
    setResponse(responseText, "调用失败");
  } finally {
    diagnoseBtn.disabled = false;
    diagnoseBtn.classList.remove("loading");
  }
}

function collectPayload() {
  const modelSettings = getRuntimeModelSettings();
  return {
    provider: modelSettings.provider,
    model: modelSettings.model,
    apiKey: modelSettings.apiKey,
    baseUrl: modelSettings.baseUrl,
    proxyUrl: modelSettings.proxyUrl,
    mode: "debug",
    isAnalysisMode: false,
    studentName: localStorage.getItem("socrates-student-name") || "同学",
    chatId: state.activeChatId,
    language: $("#language").value,
    code: $("#codeInput").value.trim(),
    errorText: $("#errorInput").value.trim(),
    learnerNote: $("#learnerNote").value.trim(),
    hypothesisTarget: state.activeHypothesisTarget,
    currentChallengeId: getSelectedChallengeId(),
    challengeState: state.challengeState,
    challengeConversations: state.challengeConversations,
    challengeConversation: state.challengeConversations?.[getSelectedChallengeId()] || [],
    learningState: state.learningState,
    hintLevel: getHintLevel(),
    filePath: state.currentFilePath,
    currentDebugPhase: state.currentDebugPhase,
    sandboxRunState: state.sandboxRunState,
    sandboxExitCode: state.sandboxExitCode,
    mainRunState: state.mainRunState,
    mainExitCode: state.mainExitCode,
    attachments: attachmentsList.map(a => ({
      name: a.name,
      type: a.type,
      isImage: a.isImage,
      data: a.data
    }))
  };
}

function validatePayload(payload) {
  if (!payload.chatId) return "请先从首页打开 Python 文件并创建聊天。";
  if (!payload.apiKey) return "还缺 API Key。请打开所选模型的 Advanced settings 填写并保存。";
  if (!payload.model) return "还缺 Model ID。请在所选模型的 Advanced settings 里填写实际模型名。";
  if (!payload.baseUrl) return "还缺 Base URL。请在 Advanced settings 里填写接口地址。";
  if (!payload.code) return modeCopy.debug.empty;
  const learningStatus = normalizeLearningStatus(payload.learningState?.status);
  if (learningStatus === "modification_active") {
    return "验证已通过，请先回到原代码完成最小修正和复测，再点击“我已完成修正”。";
  }
  if (learningStatus === "completed") {
    return "本次教学已经完成。请开启新的聊天或重新生成脑图开始下一次练习。";
  }
  if (learningStatus === "ended_restarted") {
    return "本轮已用新版本重新开始，此聊天已封存，仅供回看。";
  }
  const hasOpenChallenges = payload.challengeState?.challenges?.some((item) => item.status !== "passed");
  const activeChallengeId = payload.challengeState?.activeChallengeId || "";
  if (learningStatus === "challenge_active" && activeChallengeId && payload.currentChallengeId && payload.currentChallengeId !== activeChallengeId) {
    return "你正在查看已完成或待完成的定位点。请切回标记为“当前”的定位点，再继续写判断。";
  }
  if (learningStatus === "challenge_active" && hasOpenChallenges && !payload.hypothesisTarget) {
    return "请先确认当前定位点，再写下自己的判断。";
  }
  return "";
}

async function invokeDiagnose(payload) {
  if (window.socratesAPI?.diagnose) {
    return window.socratesAPI.diagnose(payload);
  }

  const response = await fetch("/api/diagnose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { ok: false, error: data?.error || `HTTP ${response.status}` };
  }
  return data;
}

function getHintLevel() {
  const visibleTurns = getVisibleConversationTurns().length;
  return Math.min(4, Math.max(1, visibleTurns + 1));
}

function updateConnection() {
  const settings = getRuntimeModelSettings();
  const ready = settings.apiKey && settings.model && settings.baseUrl;
  const dot = $("#connectionDot");
  const status = ready ? state.connectionStatus === "connected" || state.connectionStatus === "error" ? state.connectionStatus : "configured" : "unconfigured";
  dot.className = `dot ${status === "unconfigured" ? "" : status}`.trim();
  dot.title =
    status === "connected"
      ? "上一次模型调用成功；当前配置看起来可用。"
      : status === "error"
        ? "上一次模型调用失败；请检查 API、模型名、Base URL 或代理。"
        : ready
          ? "模型配置已填写；实际连通性会在调用时确认。"
          : "模型配置未完整。";
  $("#openModelSettings").classList.toggle("configured", isModelConfigured(selectedModelKey));
}

function markModelSettingsDirty() {
  state.connectionStatus = "configured";
  updateConnection();
}

function setConnectionStatus(status) {
  state.connectionStatus = status;
  updateConnection();
}

function setResponse(text, badge = "等待输入", animate = false) {
  cancelTypewriter();
  const box = $("#responseOutput");
  if (!box) return;
  const wrapper = box;
  box.classList.remove("thinking");
  const observationTurn = state.turns[state.turns.length - 1];
  if (badge === "观察脑图" && observationTurn?.responseKind === "observation_mindmap") {
    box.innerHTML = renderObservationMindmapCard(observationTurn);
    removeSkipButton(wrapper);
    setResponseBadge(badge);
    syncWelcomeState();
    return;
  }
  if (animate && text && badge !== "需要补充" && badge !== "调用失败") {
    startTypewriter(text, box, wrapper);
  } else {
    box.textContent = text;
    removeSkipButton(wrapper);
  }
  setResponseBadge(badge);
  syncWelcomeState();
}

function setThinkingState() {
  cancelTypewriter();
  const box = $("#responseOutput");
  if (!box) return;
  box.classList.add("thinking");
  box.innerHTML = '<div class="thinking-dots"><span></span><span></span><span></span></div><span style="color: var(--text-muted); font-size: 13px;">正在思考中…</span>';
}

function startTypewriter(text, box, wrapper) {
  isTypewriting = true;
  typewriterFullText = text;
  typewriterIndex = 0;
  box.textContent = "";
  const cursor = document.createElement("span");
  cursor.className = "typewriter-cursor";
  box.appendChild(cursor);
  addSkipButton(wrapper, box);
  function typeNext() {
    if (typewriterIndex < typewriterFullText.length) {
      const char = typewriterFullText[typewriterIndex];
      const textNode = document.createTextNode(char);
      box.insertBefore(textNode, cursor);
      typewriterIndex++;
      let delay = 18;
      if (char === '\n') delay = 40;
      else if (/[。！？，、；：]/.test(char)) delay = 80;
      else if (/[.!?,;:]/.test(char)) delay = 60;
      else if (char === ' ') delay = 10;
      typewriterTimer = setTimeout(typeNext, delay);
      box.scrollTop = box.scrollHeight;
    } else {
      finishTypewriter(box, wrapper);
    }
  }
  typewriterTimer = setTimeout(typeNext, 200);
}

function cancelTypewriter() {
  if (typewriterTimer) { clearTimeout(typewriterTimer); typewriterTimer = null; }
  isTypewriting = false;
}

function finishTypewriter(box, wrapper) {
  cancelTypewriter();
  const cursor = box.querySelector(".typewriter-cursor");
  if (cursor) cursor.remove();
  box.textContent = typewriterFullText;
  removeSkipButton(wrapper);

}

function addSkipButton(wrapper, box) {
  removeSkipButton(wrapper);
  const btn = document.createElement("button");
  btn.className = "skip-animation-btn";
  btn.textContent = "跳过动画";
  btn.type = "button";
  btn.addEventListener("click", () => finishTypewriter(box, wrapper));
  wrapper.appendChild(btn);
}

function removeSkipButton(wrapper) {
  const existing = wrapper?.querySelector(".skip-animation-btn");
  if (existing) existing.remove();
}

function loadSample() {
  loadModeSample(state.activeMode);
}

function clearCode() {
  $("#codeInput").value = "";
  $("#errorInput").value = "";
  $("#learnerNote").value = "";
  $("#codeInput").focus();
  renderCodeEditorAnnotations();
}

async function copyResponse() {
  const text = $("#responseOutput").textContent.trim();
  await navigator.clipboard.writeText(text);
  showToast("已复制到剪贴板", "success");
}

async function initRecords() {
  if (window.socratesAPI?.readGlobalMemory) {
    try {
      const result = await window.socratesAPI.readGlobalMemory();
      if (!result?.ok) throw new Error(result?.error || "无法读取全局学习画像");
      state.globalMemory = result.memory || null;
      state.folders = {
        profile: {
          folderName: "student-memory",
          folderPath: result.folderPath || "student-memory"
        },
        issues: {
          folderName: "student-memory",
          folderPath: result.folderPath || "student-memory"
        }
      };
      syncRecordCategoryTabs();
      updateRecordFolderInfo();
      await loadRecordList();
    } catch (error) {
      setRecordStatus(`全局画像初始化失败：${error.message}`);
    }
  } else {
    setRecordStatus("全局画像功能需要在桌面应用中使用。");
  }
}

function handleRecordCategoryClick(event) {
  const button = event.target.closest("[data-record-category]");
  if (!button) return;
  const category = button.dataset.recordCategory;
  if (!category || category === state.activeFileCategory) return;
  state.activeFileCategory = category;
  state.activeRecordName = "";
  $("#activeRecordName").textContent = "未选择文件";
  $("#recordEditor").value = "";
  syncRecordCategoryTabs();
  syncRecordEditorMode();
  updateRecordFolderInfo();
  loadRecordList();
}

function syncRecordCategoryTabs() {
  document.querySelectorAll("[data-record-category]").forEach((button) => {
    const active = button.dataset.recordCategory === state.activeFileCategory;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
}

function updateRecordFolderInfo() {
  const meta = state.folders[state.activeFileCategory];
  if (!meta) return;
  $("#recordFolderName").textContent = meta.folderName;
  $("#recordFolderPath").textContent = meta.folderPath;
}

async function loadRecordList() {
  if (!window.socratesAPI?.readGlobalMemory) {
    $("#recordList").innerHTML = `<div class="record-empty">桌面端不可用。</div>`;
    return;
  }
  try {
    const result = await window.socratesAPI.readGlobalMemory();
    if (!result?.ok) throw new Error(result?.error || "无法读取全局画像");
    state.globalMemory = result.memory || null;
    if (result.folderPath) {
      state.folders.profile = { folderName: "student-memory", folderPath: result.folderPath };
      state.folders.issues = { folderName: "student-memory", folderPath: result.folderPath };
    }
    updateRecordFolderInfo();
    const items = getGlobalRecordItems();
    renderRecordList(items);
    if (items.length && !items.some((item) => item.name === state.activeRecordName)) {
      openRecord(items[0].name);
    }
  } catch (error) {
    $("#recordList").innerHTML = `<div class="record-empty">读取失败：${escapeHtml(error.message)}</div>`;
  }
}

function renderRecordList(files) {
  if (!files.length) {
    $("#recordList").innerHTML = `<div class="record-empty">暂无记录。完成一次教学后会自动生成。</div>`;
    state.activeRecordName = "";
    $("#activeRecordName").textContent = state.activeFileCategory === "issues" ? "暂无知识点摘要" : "总体学生画像";
    $("#recordEditor").value = state.activeFileCategory === "issues"
      ? "还没有形成知识点摘要。完成一次教学并确认修正后，这里会自动生成。"
      : "还没有形成全局学生画像。完成一次教学并确认修正后，这里会自动生成。";
    syncRecordEditorMode();
    setRecordStatus("全局画像和知识点摘要会在学生确认完成修正后更新。");
    return;
  }

  $("#recordList").innerHTML = files
    .map((file, index) => {
      const displayName = file.title || getRecordDisplayName(file.name, index);
      return `
        <button
          class="record-file${file.name === state.activeRecordName ? " active" : ""}"
          type="button"
          role="option"
          aria-selected="${file.name === state.activeRecordName ? "true" : "false"}"
          data-record-name="${escapeHtml(file.name)}"
        >
          <span class="record-file-name">${escapeHtml(displayName)}</span>
          <span class="record-file-meta">${formatRecordTime(file.updatedAt)}${file.meta ? ` · ${escapeHtml(file.meta)}` : ""}</span>
        </button>
      `;
    })
    .join("");
}

function getGlobalRecordItems() {
  const memory = state.globalMemory || {};
  if (state.activeFileCategory === "profile") {
    return [{
      name: "global-profile",
      title: "总体学生画像",
      updatedAt: memory.updatedAt ? new Date(memory.updatedAt).getTime() : Date.now(),
      meta: memory.profileNarrative ? "已生成" : "等待完成教学"
    }];
  }
  return ensureDisplayArray(memory.issueSummaries).map((issue, index) => ({
    name: `issue-${index}`,
    title: `知识点${toChineseOrdinal(index + 1)}`,
    updatedAt: memory.updatedAt ? new Date(memory.updatedAt).getTime() : Date.now(),
    meta: issue.name || "调试问题"
  }));
}

function handleRecordListClick(event) {
  const item = event.target.closest("[data-record-name]");
  if (!item) return;
  openRecord(item.dataset.recordName);
}

async function openRecord(name) {
  try {
    const displayContent = formatGlobalRecordForDisplay(name);
    state.activeRecordName = name;
    $("#activeRecordName").textContent =
      state.activeFileCategory === "issues" ? getIssueSummaryTitle(displayContent) : "总体学生画像";
    $("#recordEditor").value = displayContent;
    syncRecordEditorMode();
    syncRecordSelection();
    if (state.activeFileCategory === "issues") {
      setRecordStatus("已整理成中文知识点摘要，原始代码片段已隐藏。");
      return;
    }
    setRecordStatus("学生画像为只读全局信息，会在完成教学后自动更新。");
  } catch (error) {
    setRecordStatus(`打开失败：${error.message}`);
  }
}

async function saveActiveRecord() {
  setRecordStatus("全局学生画像和知识点摘要为只读，会在完成教学后自动更新。");
}

async function deleteActiveRecord() {
  setRecordStatus("全局学生画像和知识点摘要不会在这里删除。");
}

function syncRecordSelection() {
  document.querySelectorAll("[data-record-name]").forEach((item) => {
    const selected = item.dataset.recordName === state.activeRecordName;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-selected", String(selected));
  });
}

function getRecordDisplayName(name, index = 0) {
  if (state.activeFileCategory !== "issues") return "总体学生画像";
  return `知识点${toChineseOrdinal(index + 1)}`;
}

function getIssueSummaryTitle(content) {
  const firstLine = String(content || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  return firstLine || "知识点摘要";
}

function toChineseOrdinal(value) {
  const labels = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return "";
  if (number <= 10) return labels[number];
  if (number < 20) return `十${labels[number - 10]}`;
  if (number === 20) return "二十";
  return String(number);
}

function setRecordStatus(text) {
  $("#recordStatus").textContent = text;
}

function syncRecordEditorMode() {
  const editor = $("#recordEditor");
  const saveButton = $("#saveRecord");
  if (!editor || !saveButton) return;
  const isIssueView = state.activeFileCategory === "issues";
  editor.readOnly = true;
  editor.classList.toggle("student-summary", true);
  editor.placeholder = isIssueView
    ? "选择一个知识点后，这里只显示中文摘要，不显示原始代码。"
    : "完成一次教学后会在这里显示全局学生画像。";
  saveButton.disabled = true;
  saveButton.title = "全局画像和知识点摘要为只读";
}

function formatRecordContentForDisplay(content) {
  if (state.activeFileCategory !== "issues") return content;
  return formatIssueRecordForDisplay(content);
}

function formatGlobalRecordForDisplay(name) {
  const memory = state.globalMemory || {};
  if (state.activeFileCategory === "profile") {
    const profile = String(memory.profileNarrative || "").trim();
    return profile || "还没有形成全局学生画像。完成一次教学并确认修正后，这里会自动生成。";
  }
  const match = String(name || "").match(/^issue-(\d+)$/);
  const index = match ? Number(match[1]) : -1;
  const issue = ensureDisplayArray(memory.issueSummaries)[index];
  if (!issue) {
    return [
      "知识点：暂无摘要",
      "",
      "问题画像",
      "- 完成一次教学后会根据全局记录生成。",
      "",
      "下一步检查",
      "- 先完成一次完整的观察、定位、验证和修正。"
    ].join("\n");
  }
  return formatIssueRecordForDisplay(JSON.stringify(issue));
}

function formatIssueRecordForDisplay(content) {
  let issue;
  try {
    issue = JSON.parse(content || "{}");
  } catch {
    return [
      "知识点：调试问题",
      "",
      "问题画像",
      `- ${sanitizeIssueDisplayText(content, "这条记录主要包含内部细节，已隐藏原始代码。")}`,
      "",
      "下一步检查",
      "- 先用一句中文说清楚现象，再指出自己怀疑的原因。"
    ].join("\n");
  }

  const title = sanitizeIssueDisplayText(issue.name || "调试问题", "调试问题");
  const mistakes = formatIssueBullets(issue.typicalMistakes, "还没有形成稳定的问题画像。", 5);
  const recentCases = formatIssueBullets(
    [
      ...ensureDisplayArray(issue.recentCases).map((item) => item?.summary || item?.text || item),
      ...collectPhaseCaseSummaries(issue.phaseStats)
    ],
    "最近还没有足够清楚的表现记录。",
    5
  );
  const prompts = formatIssueBullets(
    issue.effectivePrompts,
    "先检查报错现象和自己的猜想是否对应，再做一个最小验证。",
    4
  );

  return [
    `知识点：${title}`,
    `出现次数：${Number(issue.occurrences || 0)} 次`,
    "",
    "问题画像",
    ...mistakes,
    "",
    "最近表现",
    ...recentCases,
    "",
    "下一步检查",
    ...prompts
  ].join("\n");
}

function formatIssueBullets(value, fallback, limit) {
  const seen = new Set();
  const items = ensureDisplayArray(value)
    .map((item) => sanitizeIssueDisplayText(item?.summary || item?.text || item, ""))
    .filter(Boolean)
    .filter((item) => {
      if (seen.has(item)) return false;
      seen.add(item);
      return true;
    })
    .slice(0, limit);
  if (!items.length) return [`- ${fallback}`];
  return items.map((item) => `- ${item}`);
}

function collectPhaseCaseSummaries(phaseStats) {
  if (!phaseStats || typeof phaseStats !== "object") return [];
  return Object.entries(phaseStats).flatMap(([phase, stats]) =>
    ensureDisplayArray(stats?.recentCases).map((item) => `${getIssuePhaseLabel(phase)}：${item?.summary || item?.text || item}`)
  );
}

function ensureDisplayArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === "") return [];
  return [value];
}

function getIssuePhaseLabel(phase) {
  const labels = {
    observation: "观察期",
    hypothesis: "猜想期",
    verification: "验证期",
    modification: "修正期"
  };
  return labels[phase] || "调试过程";
}

function sanitizeIssueDisplayText(value, fallback = "暂未记录") {
  let text = String(value ?? "");
  text = text
    .replace(/```[\s\S]*?```/g, " 代码片段已隐藏 ")
    .replace(/`[^`]*`/g, " 代码片段 ")
    .replace(/[A-Za-z]:\\[^\s，。；、]+/g, " 本地文件 ")
    .replace(/\b[\w.-]+\.(?:py|js|ts|html|css|java|cpp|c|json|md)\b/gi, " 文件 ")
    .replace(/https?:\/\/\S+/gi, " 链接 ");
  text = translateCodeTermsToChinese(text);
  text = text
    .split(/\r?\n+/)
    .map(stripCodeFragments)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/（\s*）/g, "")
    .replace(/^[，。；：、\s-]+|[，。；：、\s-]+$/g, "")
    .trim();
  return text || fallback;
}

function translateCodeTermsToChinese(text) {
  const replacements = [
    [/SyntaxError/gi, "语法错误"],
    [/NameError/gi, "名称错误"],
    [/TypeError/gi, "类型错误"],
    [/ValueError/gi, "取值错误"],
    [/IndexError/gi, "下标错误"],
    [/KeyError/gi, "键名错误"],
    [/IndentationError/gi, "缩进错误"],
    [/ZeroDivisionError/gi, "除零错误"],
    [/Traceback/gi, "报错过程"],
    [/\bwhile\b/gi, "循环条件"],
    [/\bfor\b/gi, "循环"],
    [/\bif\b/gi, "判断条件"],
    [/\belif\b/gi, "分支判断"],
    [/\belse\b/gi, "否则分支"],
    [/\bprint\b/gi, "输出语句"],
    [/\binput\b/gi, "输入语句"],
    [/\bint\b/gi, "整数转换"],
    [/\bfloat\b/gi, "小数转换"],
    [/\bstr\b/gi, "文本转换"],
    [/\breturn\b/gi, "返回语句"],
    [/\btrue\b/gi, "真"],
    [/\bfalse\b/gi, "假"]
  ];
  return replacements.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), text);
}

function stripCodeFragments(text) {
  const hasChinese = /[\u4e00-\u9fa5]/.test(text);
  const codeSymbols = (text.match(/[{}[\]();=<>+\-*\/%\\]/g) || []).length;
  if (!hasChinese && codeSymbols >= 2) return "";
  return text
    .replace(/[{}[\]<>();=+\-*\/%\\]+/g, " ")
    .replace(/["'`]/g, "")
    .replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatRecordTime(value) {
  if (!value) return "未知时间";
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatBytes(value) {
  if (!Number.isFinite(value)) return "0 B";
  if (value < 1024) return `${value} B`;
  return `${(value / 1024).toFixed(1)} KB`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function initTheme() {
  applyTheme(localStorage.getItem(themeStorageKey) || "light", { persist: false });
}

function handleThemeChange(event) {
  applyTheme(event.target.value);
}

function applyTheme(value, { persist = true } = {}) {
  const theme = normalizeThemeValue(value);
  document.body.classList.remove(...themeClassNames);
  if (theme !== "default") {
    document.body.classList.add(`theme-${theme}`);
  }
  const selector = $("#themeSelect");
  if (selector) selector.value = theme;
  if (persist) localStorage.setItem(themeStorageKey, theme);
}

function normalizeThemeValue(value) {
  return themeValues.includes(value) ? value : "light";
}

function saveConfig(event = {}) {
  if (!$("#advancedPanel").hidden) {
    savedModelSettings[activeAdvancedModelKey] = collectAdvancedSettings();
    selectedModelKey = activeAdvancedModelKey;
  }
  if ($("#rememberConfig").checked) {
    persistConfig();
  } else {
    localStorage.removeItem(configStorageKey);
    localStorage.removeItem(legacyConfigStorageKey);
  }
  $("#modelSelect").value = selectedModelKey;
  updateModelSummary();
  updateModelMenuSelection();
  updateConnection();
  if (!event.silent) showToast("设置已保存", "success");
}

function loadSavedConfig() {
  const saved = localStorage.getItem(configStorageKey);
  try {
    if (saved) {
      const config = JSON.parse(saved);
      savedModelSettings = normalizeSavedModelSettings(config.modelSettings, config.selectedModelKey);
      selectedModelKey = getModelOption(config.selectedModelKey) ? config.selectedModelKey : savedModelSettings.custom ? "custom" : "auto";
      activeAdvancedModelKey = getModelOption(config.activeAdvancedModelKey) ? config.activeAdvancedModelKey : selectedModelKey;
      $("#rememberConfig").checked = config.remember !== false;
      return;
    }

    const legacy = localStorage.getItem(legacyConfigStorageKey);
    if (legacy) {
      const config = JSON.parse(legacy);
      const providerKey = providerPresets[config.provider] ? config.provider : "deepseek";
      const provider = getProviderPreset(providerKey);
      const key = findCatalogKeyForSettings(config) || "custom";
      selectedModelKey = key;
      activeAdvancedModelKey = key;
      savedModelSettings = {
        [key]: {
          ...getModelDefaults(key),
          providerKey,
          provider: provider.apiType,
          model: config.model || provider.model,
          apiKey: "",
          baseUrl: config.baseUrl || provider.baseUrl,
          proxyUrl: config.proxyUrl ?? defaultProxyUrl
        }
      };
      $("#rememberConfig").checked = config.remember !== false;
    }
  } catch {
    selectedModelKey = "auto";
    activeAdvancedModelKey = "auto";
    savedModelSettings = {};
  }
}

function findCatalogKeyForSettings(config) {
  const providerKey = providerPresets[config.provider] ? config.provider : inferProviderKey(config.provider, config.baseUrl);
  const model = config.model || "";
  const found = modelCatalog.find((item) => item.key && !item.custom && item.providerKey === providerKey && item.model === model);
  return found?.key;
}

function isCurrentDefaultModelSettings(settings) {
  if (!settings || typeof settings !== "object") return false;
  const defaultOption = getModelOption("auto");
  const providerKey = settings.providerKey || inferProviderKey(settings.provider, settings.baseUrl);
  const model = settings.model || "";
  const baseUrl = String(settings.baseUrl || "").replace(/\/+$/, "");
  const defaultBaseUrl = String(defaultOption.baseUrl || getProviderPreset(defaultOption.providerKey).baseUrl || "").replace(/\/+$/, "");
  return (
    providerKey === defaultOption.providerKey &&
    (!model || model === defaultOption.model) &&
    (!baseUrl || baseUrl === defaultBaseUrl)
  );
}

function normalizeSavedModelSettings(settings, preferredKey = "") {
  const source = settings && typeof settings === "object" ? settings : {};
  const normalized = {};
  if (source.auto) {
    if (isCurrentDefaultModelSettings(source.auto)) {
      normalized.auto = source.auto;
    } else if (!source.custom) {
      normalized.custom = source.auto;
    }
  }
  if (source.custom) normalized.custom = source.custom;
  if (preferredKey && !getModelOption(preferredKey) && source[preferredKey]) {
    normalized.custom = source[preferredKey];
  }
  if (!normalized.custom) {
    const legacyCustom = Object.entries(source).find(([key, value]) => !getModelOption(key) && value && typeof value === "object");
    if (legacyCustom) normalized.custom = legacyCustom[1];
  }
  return normalized;
}

function toggleSecret() {
  const input = $("#apiKey");
  input.type = input.type === "password" ? "text" : "password";
}

// ── Student File Management & Code Execution Helpers ──

async function initFileStates() {
  if (window.socratesAPI?.getFileStates) {
    try {
      const result = await window.socratesAPI.getFileStates();
      if (result?.ok) {
        state.fileStates = result.states || {};
      }
    } catch (e) {
      console.error("Failed to load file states from main process", e);
    }
  } else {
    try {
      const saved = localStorage.getItem("socrates-file-states");
      if (saved) {
        state.fileStates = JSON.parse(saved);
      }
    } catch (e) {
      console.error("Failed to load file states from localStorage", e);
    }
  }
}

async function saveFileState(filePath, fileState) {
  if (!filePath) return;
  state.fileStates[filePath] = {
    ...(state.fileStates[filePath] || {}),
    ...fileState,
    updatedAt: new Date().toISOString()
  };
  
  if (window.socratesAPI?.saveFileState) {
    try {
      await window.socratesAPI.saveFileState({ filePath, state: fileState });
    } catch (e) {
      console.error(e);
    }
  } else {
    try {
      localStorage.setItem("socrates-file-states", JSON.stringify(state.fileStates));
    } catch (e) {
      console.error(e);
    }
  }
}

async function saveChatDebugPhase(debugPhase = state.currentDebugPhase) {
  if (!state.activeChatId || !window.socratesAPI?.updateChatPhase) return;
  const chatId = state.activeChatId;
  try {
    const result = await window.socratesAPI.updateChatPhase({
      chatId,
      debugPhase: normalizeDebugPhase(debugPhase),
      challengeState: state.challengeState,
      challengeConversations: state.challengeConversations,
      learningState: state.learningState,
      uiState: collectChatUiState()
    });
    if (state.activeChatId === chatId && result?.ok && result.chat) {
      state.activeChatTitle = result.chat.title || state.activeChatTitle;
      updateActiveChatHeader(result.chat);
    }
  } catch (error) {
    console.error("Failed to save chat debug phase", error);
  }
}

async function persistCurrentDebugPhase() {
  const debugPhase = normalizeDebugPhase(state.currentDebugPhase);
  if (state.currentFilePath) {
    await saveFileState(state.currentFilePath, { debugPhase });
  }
  await saveChatDebugPhase(debugPhase);
}

function resolveLoadedDebugPhase(filePath, chat) {
  let chatPhase = normalizeDebugPhase(chat?.debugPhase || "");
  if (chatPhase === "observation" && chat?.messages && chat.messages.length > 0) {
    chatPhase = "hypothesis";
  }
  if (chat) return chatPhase || "observation";
  return getInitialDebugPhaseForLoadedFile();
}

function onFileLoaded(filePath, content, options = {}) {
  state.currentFilePath = filePath;
  $("#currentFilePath").textContent = filePath || "未选择";
  $("#codeInput").value = content || "";
  closeVerificationModal();
  resetSandboxState();
  resetMainRuntimeState({ clearTerminal: options.resetChat !== false });
  state.latestObservationTurn = null;
  state.activeHypothesisTarget = null;
  state.challengeState = options.chat?.challengeState || null;
  state.learningState = normalizeLearningState(options.chat?.learningState || null, state.challengeState);
  state.challengeConversations = normalizeChallengeConversations(options.chat?.challengeConversations || null, options.chat?.messages || []);
  state.selectedChallengeId = state.learningState?.currentChallengeId || state.challengeState?.activeChallengeId || "";
  state.observationFloatExpanded = false;
  state.observationMapExpanded = false;
  state.mindmapZoom = 1;
  state.mindmapPanX = 50;
  state.mindmapPanY = 150;
  state.mindmapCollapsed = new Set();
  const bar = $("#filePathBar");
  if (bar) bar.style.display = filePath ? "flex" : "none";
  if (filePath) {
    const ext = filePath.split(".").pop().toLowerCase();
    const langMap = { py: "python", js: "javascript", cpp: "cpp", java: "java" };
    if (langMap[ext]) $("#language").value = langMap[ext];
    if (!options.silent) showToast(`已打开 ${filePath.split(/[\/\\]/).pop()}`, "success");
  }
  state.currentDebugPhase = state.learningState
    ? debugPhaseFromLearningStatus(state.learningState.status)
    : resolveLoadedDebugPhase(filePath, options.chat);
  state.isAnalysisMode = false;
  updateLayoutMode();
  updatePipelinePhase(state.currentDebugPhase, state.activeMode);
  renderCodeEditorAnnotations();
  if (options.chat) updateActiveChatHeader(options.chat);
  ensureChallengeConversationBuckets();
  renderChallengeTabs();
  updateFileSwitchLockState();

  if (options.resetChat === false) {
    applyChatUiState(options.chat || {});
    attachmentsList = [];
    renderAttachmentsPreview();
    updateChallengeControls();
    return;
  }

  state.activeChatId = "";
  state.activeChatTitle = "";
  updateActiveChatHeader({});
  state.turns = [];
  state.verificationAttempts = [];
  state.challengeConversations = {};
  state.selectedChallengeId = "";
  const turnHistory = $("#turnHistory");
  if (turnHistory) turnHistory.innerHTML = "";
  const responseCard = $("#responseCard");
  if (responseCard) responseCard.style.display = "none";
  const currentStudentMsg = $("#currentStudentMsg");
  if (currentStudentMsg) currentStudentMsg.style.display = "none";
  const note = $("#learnerNote");
  if (note) note.value = "";
  attachmentsList = [];
  renderAttachmentsPreview();
  updateChallengeControls();
  updateSessionBadge();
  syncWelcomeState();
  syncInputDockCollapsedState();
  if (isObservationBoardMode()) updateMasterMindmap();
}

async function handleOpenFile(options = {}) {
  if (isFileSwitchLocked()) {
    explainFileSwitchLock();
    return;
  }
  await persistCurrentChatUiState();
  const requestedAnalysisMode = false;
  const openOptions = { ...options, isAnalysisMode: requestedAnalysisMode };
  if (window.socratesAPI?.openStudentFile) {
    try {
      const result = await window.socratesAPI.openStudentFile();
      if (result?.ok) {
        await resetChatRuntimeState({ stopProcesses: true, clearTerminal: true });
        onFileLoaded(result.filePath, result.content, openOptions);
        if (openOptions.createChat) {
          const created = await createChatForCurrentFile({ isAnalysisMode: requestedAnalysisMode });
          if (created) showWorkspace();
        }
      } else if (result?.error) {
        showToast("打开文件失败：" + result.error, "error");
      }
    } catch (e) {
      showToast("打开文件失败：" + e.message, "error");
    }
  } else {
    pendingOpenFileOptions = openOptions;
    $("#webFilePicker").click();
  }
}

function handleWebFilePicker(event) {
  const file = event.target.files[0];
  if (!file) return;
  const options = pendingOpenFileOptions || {};
  pendingOpenFileOptions = {};
  const reader = new FileReader();
  reader.onload = async (e) => {
    await resetChatRuntimeState({ stopProcesses: true, clearTerminal: true });
    onFileLoaded(file.name, e.target.result, options);
    if (options.createChat) showWorkspace();
    setResponse("已载入浏览器缓存: " + file.name, "等待输入");
  };
  event.target.value = "";
  reader.readAsText(file);
}

async function handleNewFile() {
  if (isFileSwitchLocked()) {
    explainFileSwitchLock();
    return;
  }
  await persistCurrentChatUiState();
  const content = "";
  if (window.socratesAPI?.createStudentFile) {
    try {
      const result = await window.socratesAPI.createStudentFile({ content });
      if (result?.ok) {
        await resetChatRuntimeState({ stopProcesses: true, clearTerminal: true });
        onFileLoaded(result.filePath, content, { isAnalysisMode: false });
        await createChatForCurrentFile({ isAnalysisMode: false });
        showWorkspace();
        setResponse("已新建文件并保存", "等待输入");
      } else if (result?.error) {
        alert("创建文件失败：" + result.error);
      }
    } catch (e) {
      alert("创建文件失败：" + e.message);
    }
  } else {
    const fileName = prompt("请输入文件名 (例如 project.py)：", "new_project.py");
    if (fileName) {
      await resetChatRuntimeState({ stopProcesses: true, clearTerminal: true });
      onFileLoaded(fileName, content, { isAnalysisMode: false });
      setResponse("已新建空项目: " + fileName, "等待输入");
    }
  }
}

async function handleSaveFile() {
  const content = $("#codeInput").value;
  if (!state.currentFilePath) {
    await handleNewFile();
    return;
  }

  if (window.socratesAPI?.saveStudentFile) {
    try {
      const result = await window.socratesAPI.saveStudentFile({ filePath: state.currentFilePath, content });
      if (result?.ok) {
        setResponse("文件已成功保存到本地。", "已保存");
        setTimeout(() => setResponse("文件已保存。", state.turns.length ? "引导中" : "等待输入"), 1500);
      } else {
        alert("保存失败：" + result.error);
      }
    } catch (e) {
      alert("保存失败：" + e.message);
    }
  } else {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = state.currentFilePath;
    a.click();
    URL.revokeObjectURL(url);
    setResponse("文件已触发浏览器下载。", "已保存");
  }
}

async function handleRunCode() {
  const runBtn = $("#runCodeBtn");
  if (!state.currentFilePath) {
    alert("请先新建或打开一个文件，以便运行程序。");
    return;
  }

  // If already running, clicking acts as "Stop"
  if (state.isRunning) {
    if (window.socratesAPI?.stopCode) {
      await window.socratesAPI.stopCode();
      $("#errorInput").value += "\n[用户手动终止程序]\n";
      $("#errorInput").scrollTop = $("#errorInput").scrollHeight;
      renderCodeEditorAnnotations();
      state.isRunning = false;
      state.mainRunToken = "";
      runBtn.innerHTML = `
        <svg viewBox="0 0 24 24" class="btn-run-icon" aria-hidden="true">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
        <span>运行程序</span>
      `;
      runBtn.classList.remove("loading");
    }
    return;
  }
  
  if (window.socratesAPI?.saveStudentFile) {
    await window.socratesAPI.saveStudentFile({ filePath: state.currentFilePath, content: $("#codeInput").value });
  }

  $("#errorInput").value = "正在启动程序...\n";
  const runChatId = state.activeChatId;
  const runToken = createScopedToken("main-run");
  state.mainRunToken = runToken;
  state.mainRunState = "running";
  state.mainExitCode = null;
  state.lastTerminalLength = $("#errorInput").value.length;
  $("#errorInput").focus();
  renderCodeEditorAnnotations();

  if (window.socratesAPI?.runCode) {
    try {
      const result = await window.socratesAPI.runCode({
        filePath: state.currentFilePath,
        language: $("#language").value,
        chatId: runChatId,
        runId: runToken
      });
      if (state.mainRunToken !== runToken || state.activeChatId !== runChatId) return;
      if (result?.ok) {
        if (result.isSpawned) {
          state.isRunning = true;
          runBtn.innerHTML = `
            <svg viewBox="0 0 24 24" class="btn-run-icon" style="fill: #ff7070;" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="2" />
            </svg>
            <span>停止运行</span>
          `;
        } else {
          $("#errorInput").value = result.output || "程序运行结束。";
          state.mainRunState = "exited";
          state.mainExitCode = result.hasError ? 1 : 0;
          state.mainRunToken = "";
          state.lastTerminalLength = $("#errorInput").value.length;
          $("#errorInput").scrollTop = $("#errorInput").scrollHeight;
          renderCodeEditorAnnotations();
        }
      } else {
        $("#errorInput").value = "运行失败: " + (result.error || "未知原因");
        state.mainRunState = "failed";
        state.mainRunToken = "";
        renderCodeEditorAnnotations();
      }
    } catch (e) {
      if (state.mainRunToken !== runToken || state.activeChatId !== runChatId) return;
      $("#errorInput").value = "运行异常: " + e.message;
      state.mainRunState = "failed";
      state.mainRunToken = "";
      renderCodeEditorAnnotations();
    }
  } else {
    runBtn.disabled = true;
    runBtn.classList.add("loading");
    setTimeout(() => {
      if (state.mainRunToken !== runToken || state.activeChatId !== runChatId) return;
      $("#errorInput").value = "提示: 网页浏览器模式下无法直接在本地运行代码。\n请在您本机的终端运行该程序，并将报错或结果粘贴到本框内。\n\n当前代码片段:\n" + $("#codeInput").value;
      state.mainRunState = "failed";
      state.mainRunToken = "";
      renderCodeEditorAnnotations();
      runBtn.disabled = false;
      runBtn.classList.remove("loading");
    }, 500);
  }
}

async function maybeResetPhaseAfterMainRun() {
  state.currentDebugPhase = debugPhaseFromLearningStatus(state.learningState?.status) || state.currentDebugPhase;
  updatePipelinePhase(state.currentDebugPhase, state.activeMode);
  await persistCurrentDebugPhase();
}


// ── Splash Screen ──

function initSplashScreen() {
  const splash = $("#splashScreen");
  const enterBtn = $("#splashEnterBtn");
  const canvas = $("#splashCanvas");
  const appShell = $("#appShell");
  if (!splash || !canvas || !appShell) return;
  if (!enterBtn) {
    splash.classList.add("hidden");
    appShell.style.opacity = "1";
    return;
  }
  splash.classList.remove("hidden", "exiting");
  appShell.style.opacity = "0";
  appShell.style.transition = "opacity 0.5s ease";

  const splashSaveNameBtn = $("#splashSaveNameBtn");
  const studentNameInput = $("#studentNameInput");
  const splashNamePrompt = $("#splashNamePrompt");
  const splashEnterText = $("#splashEnterText");

  // Load saved name
  const savedName = localStorage.getItem("socrates-student-name");
  if (savedName) {
    enterBtn.style.display = "inline-flex";
    if (splashEnterText) splashEnterText.textContent = `欢迎回来，${savedName}`;
    if (splashNamePrompt) splashNamePrompt.style.display = "none";
    updateWelcomeText(savedName);
  } else {
    enterBtn.style.display = "none";
    if (splashNamePrompt) splashNamePrompt.style.display = "flex";
  }

  const ctx = canvas.getContext("2d");
  let animFrame;
  const particles = [];
  const particleCount = 60;
  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  class Particle {
    constructor() { this.reset(); }
    reset() {
      this.x = Math.random() * canvas.width;
      this.y = Math.random() * canvas.height;
      this.size = Math.random() * 2 + 0.5;
      this.speedX = (Math.random() - 0.5) * 0.4;
      this.speedY = (Math.random() - 0.5) * 0.4;
      this.opacity = Math.random() * 0.5 + 0.1;
      this.hue = Math.random() > 0.5 ? 188 : 234;
    }
    update() {
      this.x += this.speedX;
      this.y += this.speedY;
      if (this.x < 0 || this.x > canvas.width) this.speedX *= -1;
      if (this.y < 0 || this.y > canvas.height) this.speedY *= -1;
    }
    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${this.hue}, 80%, 65%, ${this.opacity})`;
      ctx.fill();
    }
  }
  for (let i = 0; i < particleCount; i++) particles.push(new Particle());
  function drawConnections() {
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(34, 211, 238, ${0.06 * (1 - dist / 150)})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
  }
  function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => { p.update(); p.draw(); });
    drawConnections();
    animFrame = requestAnimationFrame(animateParticles);
  }
  animateParticles();

  function exitSplash() {
    splash.classList.add("exiting");
    // Trigger smooth fade-in and slide-up transition on the home content
    const homeInner = document.querySelector(".chat-home-inner");
    if (homeInner) {
      homeInner.classList.add("animate");
    }
    setTimeout(() => {
      splash.classList.add("hidden");
      cancelAnimationFrame(animFrame);
      appShell.style.opacity = "1";
    }, 600);
  }

  enterBtn.addEventListener("click", exitSplash);

  if (splashSaveNameBtn && studentNameInput) {
    splashSaveNameBtn.addEventListener("click", () => {
      const name = studentNameInput.value.trim();
      if (!name) {
        showToast("请输入一个称呼，以便开始交流", "error");
        studentNameInput.focus();
        return;
      }
      localStorage.setItem("socrates-student-name", name);
      updateWelcomeText(name);
      
      const nameSettingInput = $("#studentNameSettingInput");
      if (nameSettingInput) nameSettingInput.value = name;

      exitSplash();
    });

    studentNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        splashSaveNameBtn.click();
      }
    });
  }
}


function resetSandboxState({ clearTerminal = false } = {}) {
  state.sandboxRunState = "idle";
  state.sandboxExitCode = null;
  state.sandboxLastOutput = "";
  state.isSandboxRunning = false;
  state.sandboxRunToken = "";
  if (clearTerminal) {
    const terminal = $("#sandboxTerminalOutput");
    if (terminal) terminal.value = "";
  }
  state.sandboxTerminalPromptIndex = $("#sandboxTerminalOutput")?.value.length || 0;
  $("#sandboxCodeInput").readOnly = false;
  $("#sandboxTerminalOutput").readOnly = true;
  updateSandboxActionState();
}

function openVerificationPromptModal() {
  const modal = $("#verificationPromptModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  setTimeout(() => $("#verificationPromptConfirmBtn")?.focus(), 0);
}

function closeVerificationPromptModal() {
  const modal = $("#verificationPromptModal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

function openVerificationChoiceModal() {
  const modal = $("#verificationChoiceModal");
  if (!modal) return;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  setTimeout(() => $("#chooseNewVersionBtn")?.focus(), 0);
}

function closeVerificationChoiceModal() {
  const modal = $("#verificationChoiceModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

function openVerificationOverwriteModal() {
  const modal = $("#verificationOverwriteModal");
  if (!modal) return;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  setTimeout(() => $("#overwriteConfirmBtn")?.focus(), 0);
}

function closeVerificationOverwriteModal() {
  const modal = $("#verificationOverwriteModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

function handleVerificationPromptConfirm() {
  closeVerificationPromptModal();
  if (!canEnterVerification()) {
    showToast("请先完成所有定位点，再进入验证。", "info");
    return;
  }
  openVerificationModal();
}

async function handleVerificationPromptBack() {
  closeVerificationPromptModal();
  showToast("已返回当前学习步骤。", "info");
}

function setSandboxTerminalValue(text, editable = false) {
  const terminal = $("#sandboxTerminalOutput");
  terminal.value = text;
  state.sandboxTerminalPromptIndex = terminal.value.length;
  terminal.readOnly = !editable;
  terminal.scrollTop = terminal.scrollHeight;
}

function appendSandboxTerminal(text) {
  const terminal = $("#sandboxTerminalOutput");
  const hasPendingInput = state.isSandboxRunning && terminal.value.length > state.sandboxTerminalPromptIndex;
  if (!hasPendingInput) {
    terminal.value += text;
    state.sandboxTerminalPromptIndex = terminal.value.length;
  } else {
    const output = terminal.value.slice(0, state.sandboxTerminalPromptIndex);
    const pendingInput = terminal.value.slice(state.sandboxTerminalPromptIndex);
    terminal.value = output + text + pendingInput;
    state.sandboxTerminalPromptIndex = (output + text).length;
    terminal.selectionStart = terminal.value.length;
    terminal.selectionEnd = terminal.value.length;
  }
  terminal.scrollTop = terminal.scrollHeight;
}

function buildVerificationFailureReport({ hypothesisTitle = "", learnerNote = "" } = {}) {
  const terminalText = ($("#sandboxTerminalOutput")?.value || "").trim();
  const rawOutput = (state.sandboxLastOutput || terminalText || "").trim();
  const actual = rawOutput || "验证未产生可见输出 / 进程未正常完成。";
  const lines = [
    "【验证未通过】",
    `学生猜想：${hypothesisTitle || "（未记录具体猜想）"}`
  ];
  const note = String(learnerNote || "").trim().slice(0, 200);
  if (note) lines.push(`学生笔记：${note}`);
  lines.push(
    "预期：学生认为当前定位结论应被验证支持。",
    `实际：${actual}`,
    "下一步：重新观察当前代码与验证结果之间的矛盾。",
    "导师引导要求：先用一句温和的反问，请学生指出本次输出中哪一行与猜想最矛盾，再基于新证据更新脑图；不要直接给出修法。"
  );
  return lines.join("\n");
}

function openVerificationModal() {
  if (!canEnterVerification()) {
    showToast("请先完成所有定位点，再进入验证。", "info");
    return;
  }
  const modal = $("#verificationModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  // 始终以左侧原代码副本作为验证起点
  $("#sandboxCodeInput").value = $("#codeInput").value;
  renderSandboxHighlight();
  setSandboxTerminalValue("这里是原代码的临时副本。请先把它改成能验证当前猜想的最小代码，再点击“运行测试”。\n");
  state.sandboxActive = true;
  resetSandboxState();
  syncWelcomeState();
  setTimeout(() => $("#sandboxCodeInput").focus(), 0);
}

function closeVerificationModal() {
  closeVerificationPromptModal();
  const modal = $("#verificationModal");
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  state.sandboxActive = false;
}

function updateSandboxActionState() {
  const successBtn = $("#verificationSuccessBtn");
  const failedBtn = $("#verificationFailedBtn");
  if (!successBtn || !failedBtn) return;
  const hasFinished = state.sandboxRunState === "exited";
  const canAccept = hasFinished && Number(state.sandboxExitCode) === 0;
  successBtn.disabled = !canAccept;
  successBtn.title = canAccept ? "确认你从输出中得到的验证结论" : "请先运行测试，且进程正常结束后再确认";
  failedBtn.disabled = state.sandboxRunState === "running";
  failedBtn.title = hasFinished ? "记录这次验证发现，并结束本轮流程" : "请先运行测试，再记录验证问题";
}

function handleSandboxCodeEdited() {
  if (!state.sandboxActive || state.sandboxRunState === "idle" || state.sandboxRunState === "running") return;
  state.sandboxRunState = "idle";
  state.sandboxExitCode = null;
  state.sandboxLastOutput = "";
  $("#sandboxTerminalOutput").value = "验证代码已修改，上一轮输出不再作为结论。请重新运行测试。\n";
  state.sandboxTerminalPromptIndex = $("#sandboxTerminalOutput").value.length;
  $("#sandboxTerminalOutput").readOnly = true;
  updateSandboxActionState();
}

// 沙盒代码语法高亮：复用主编辑器的 tokenizer，结构与主编辑器一致（透明文字 textarea + 底层高亮 pre）
function renderSandboxHighlight() {
  const input = $("#sandboxCodeInput");
  const layer = $("#sandboxHighlightLayer");
  if (!input || !layer) return;
  layer.innerHTML = highlightSyntaxCode(input.value, $("#language")?.value || "python");
  syncSandboxHighlightScroll();
}

function syncSandboxHighlightScroll() {
  const input = $("#sandboxCodeInput");
  const layer = $("#sandboxHighlightLayer");
  if (!input || !layer) return;
  layer.style.transform = `translate(${-input.scrollLeft}px, ${-input.scrollTop}px)`;
  layer.style.minWidth = `${Math.max(input.clientWidth, input.scrollWidth)}px`;
}

async function handleSandboxTerminalKeydown(event) {
  if (!state.isSandboxRunning) return;

  const terminal = $("#sandboxTerminalOutput");
  if ((event.key === "Backspace" || event.key === "Delete") && terminal.selectionStart <= state.sandboxTerminalPromptIndex) {
    event.preventDefault();
    return;
  }

  const isShortcut = (event.ctrlKey || event.metaKey) && ["a", "c"].includes(event.key.toLowerCase());
  const isNavigationKey = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Shift", "Control", "Alt", "Meta", "Escape", "Tab"].includes(event.key);
  if (!isShortcut && !isNavigationKey) {
    if (terminal.selectionStart < state.sandboxTerminalPromptIndex) {
      terminal.selectionStart = terminal.value.length;
      terminal.selectionEnd = terminal.value.length;
    }
  }

  if (event.key === "Enter") {
    event.preventDefault();
    const userTyped = terminal.value.slice(state.sandboxTerminalPromptIndex);
    terminal.value += "\n";
    state.sandboxTerminalPromptIndex = terminal.value.length;
    terminal.scrollTop = terminal.scrollHeight;

    if (window.socratesAPI?.writeToSandboxStdin) {
      const result = await window.socratesAPI.writeToSandboxStdin(userTyped + "\n");
      if (!result?.ok) {
        appendSandboxTerminal(`\n[输入发送失败: ${result?.error || "验证程序未运行"}]\n`);
      }
    }
  }
}

async function handleRunSandboxCode() {
  const runBtn = $("#runSandboxCodeBtn");
  if (state.isSandboxRunning) {
    if (window.socratesAPI?.stopSandboxCode) {
      await window.socratesAPI.stopSandboxCode();
      appendSandboxTerminal("\n[验证运行已手动终止]\n");
      state.isSandboxRunning = false;
      state.sandboxRunToken = "";
      state.sandboxRunState = "stopped";
      $("#sandboxCodeInput").readOnly = false;
      $("#sandboxTerminalOutput").readOnly = true;
      runBtn.innerHTML = `
        <svg viewBox="0 0 24 24" class="btn-run-icon" aria-hidden="true">
          <polygon points="5 3 19 12 5 21 5 3" />
        </svg>
        <span>运行测试</span>
      `;
      updateSandboxActionState();
    }
    return;
  }

  setSandboxTerminalValue("正在启动临时验证进程...\n", true);
  const runChatId = state.activeChatId;
  const runToken = createScopedToken("sandbox-run");
  state.sandboxRunToken = runToken;
  state.sandboxLastOutput = "";
  state.sandboxRunState = "running";
  state.sandboxExitCode = null;
  $("#sandboxCodeInput").readOnly = true;
  runBtn.disabled = true;
  updateSandboxActionState();
  
  if (window.socratesAPI?.runSandboxCode) {
    try {
      const result = await window.socratesAPI.runSandboxCode({
        content: $("#sandboxCodeInput").value,
        language: $("#language").value,
        chatId: runChatId,
        runId: runToken
      });
      if (state.sandboxRunToken !== runToken || state.activeChatId !== runChatId) return;
      if (result?.ok) {
        if (result.isSpawned) {
          state.isSandboxRunning = true;
          state.sandboxRunState = "running";
          runBtn.disabled = false;
          runBtn.innerHTML = `
            <svg viewBox="0 0 24 24" class="btn-run-icon" style="fill: #ff7070;" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="2" />
            </svg>
            <span>停止测试</span>
          `;
        } else {
          state.sandboxRunState = "exited";
          state.sandboxExitCode = result.hasError ? 1 : 0;
          state.sandboxRunToken = "";
          state.sandboxLastOutput = result.output || "";
          $("#sandboxCodeInput").readOnly = false;
          setSandboxTerminalValue(result.output || "验证运行结束。");
          runBtn.disabled = false;
          updateSandboxActionState();
        }
      } else {
        setSandboxTerminalValue("验证启动失败: " + (result.error || "未知原因"));
        state.sandboxRunState = "failed";
        state.sandboxRunToken = "";
        $("#sandboxCodeInput").readOnly = false;
        runBtn.disabled = false;
        updateSandboxActionState();
      }
    } catch (e) {
      if (state.sandboxRunToken !== runToken || state.activeChatId !== runChatId) return;
      setSandboxTerminalValue("验证启动异常: " + e.message);
      state.sandboxRunState = "failed";
      state.sandboxRunToken = "";
      $("#sandboxCodeInput").readOnly = false;
      runBtn.disabled = false;
      updateSandboxActionState();
    }
  } else {
    setTimeout(() => {
      if (state.sandboxRunToken !== runToken || state.activeChatId !== runChatId) return;
      setSandboxTerminalValue("提示: 网页浏览器模式下无法进行本地临时验证。");
      state.sandboxRunState = "failed";
      state.sandboxRunToken = "";
      $("#sandboxCodeInput").readOnly = false;
      runBtn.disabled = false;
      updateSandboxActionState();
    }, 500);
  }
}

async function handleVerificationSuccess() {
  if (state.sandboxRunState !== "exited" || Number(state.sandboxExitCode) !== 0) {
    showToast("请先运行测试，并确认验证进程正常结束。", "info");
    return;
  }
  state.isSandboxRunning = false;
  if (window.socratesAPI?.stopSandboxCode) {
    await window.socratesAPI.stopSandboxCode();
  }
  state.verificationAttempts.push({
    at: new Date().toISOString(),
    exitCode: state.sandboxExitCode,
    selfReport: "success",
    outputPreview: String(state.sandboxLastOutput || $("#sandboxTerminalOutput")?.value || "").slice(0, 300)
  });
  openVerificationOverwriteModal();
}

// 验证通过后进入修正期的公共收尾（覆盖保存与跳过覆盖共用）
async function proceedAfterVerificationSuccess() {
  closeVerificationOverwriteModal();
  closeVerificationModal();
  setLearningState("modification_active", { currentChallengeId: "" });
  updatePipelinePhase(state.currentDebugPhase, state.activeMode);
  await persistCurrentDebugPhase();
  
  showResponseCard();
  setResponse("验证结果符合预期。现在请根据你的定位结论回到原代码做最小修改，并运行主程序复测；完成后点击底部的“我已完成修正”。", "进入修正");
  updateChallengeControls();
  syncWelcomeState();
  showToast("已记录验证结果。", "success");
}

async function handleOverwriteConfirm() {
  const newCode = String($("#sandboxCodeInput")?.value ?? "");
  if (state.currentFilePath && window.socratesAPI?.saveStudentFile) {
    try {
      const result = await window.socratesAPI.saveStudentFile({ filePath: state.currentFilePath, content: newCode });
      if (!result?.ok) throw new Error(result?.error || "保存失败");
    } catch (error) {
      showToast("覆盖保存原文件失败：" + error.message, "error", 4000);
      return;
    }
  }
  $("#codeInput").value = newCode;
  renderCodeEditorAnnotations();
  await proceedAfterVerificationSuccess();
}

async function handleOverwriteSkip() {
  await proceedAfterVerificationSuccess();
}

async function handleVerificationFailed() {
  if (state.sandboxRunState === "idle") {
    showToast("请先运行一次测试，再记录验证问题。", "info");
    return;
  }
  state.isSandboxRunning = false;
  if (window.socratesAPI?.stopSandboxCode) {
    await window.socratesAPI.stopSandboxCode();
  }
  // 失败记录只在点击「记录验证问题」时写入一次；随后由学生二选一，不在这里重置状态
  state.verificationAttempts.push({
    at: new Date().toISOString(),
    exitCode: state.sandboxExitCode,
    selfReport: "failed",
    outputPreview: String(state.sandboxLastOutput || $("#sandboxTerminalOutput")?.value || "").slice(0, 300)
  });
  openVerificationChoiceModal();
}

// 学生认为修改版更好：覆盖原代码写盘，封存旧聊天并新建聊天重新开始
async function handleChooseNewVersion() {
  const newCode = String($("#sandboxCodeInput")?.value ?? "");
  $("#codeInput").value = newCode;
  renderCodeEditorAnnotations();
  if (state.currentFilePath && window.socratesAPI?.saveStudentFile) {
    try {
      const result = await window.socratesAPI.saveStudentFile({ filePath: state.currentFilePath, content: newCode });
      if (!result?.ok) throw new Error(result?.error || "保存失败");
    } catch (error) {
      showToast("用新版本覆盖原文件失败：" + error.message + "。未创建新聊天。", "error", 4000);
      return;
    }
  }
  // 失败报告留在旧聊天的终端记录里，便于回看
  const hypothesisTitle = String(state.activeHypothesisTarget?.title || "").trim();
  const learnerNote = String($("#learnerNote")?.value || "").trim();
  const failureReport = buildVerificationFailureReport({ hypothesisTitle, learnerNote });
  const errorInput = $("#errorInput");
  const existingErrorText = errorInput.value.trim();
  errorInput.value = existingErrorText ? `${errorInput.value.trimEnd()}\n\n${failureReport}` : failureReport;
  setLearningState("ended_restarted", { currentChallengeId: "", endedReason: "restarted_with_new_version" });
  await persistCurrentDebugPhase();

  closeVerificationChoiceModal();
  closeVerificationModal();
  resetSandboxState({ clearTerminal: true });
  state.highlightedCodeLines = [];
  renderCodeEditorAnnotations();

  const created = await createChatForCurrentFile();
  if (!created) {
    showToast("创建新聊天失败，请从首页重新打开文件。", "error", 4000);
    return;
  }
  showToast("已用新版本重新开始，旧聊天已封存可回看。", "success");
  await runDiagnoseWorkflow();
}

// 学生认为老版本更好：退出验证窗口，回到猜想阶段，所有定位点重置为未完成（聊天记录保留）
async function handleChooseOldVersion() {
  closeVerificationChoiceModal();
  closeVerificationModal();
  resetSandboxState({ clearTerminal: true });
  // 失败输出作为新证据追加到报错区，供下一轮诊断参考
  const hypothesisTitle = String(state.activeHypothesisTarget?.title || "").trim();
  const learnerNote = String($("#learnerNote")?.value || "").trim();
  const failureReport = buildVerificationFailureReport({ hypothesisTitle, learnerNote });
  const errorInput = $("#errorInput");
  const existingErrorText = errorInput.value.trim();
  errorInput.value = existingErrorText ? `${errorInput.value.trimEnd()}\n\n${failureReport}` : failureReport;
  state.activeHypothesisTarget = null;
  state.highlightedCodeLines = [];
  renderCodeEditorAnnotations();
  // 所有定位点重置为未完成：第一个激活，其余锁定
  const challenges = Array.isArray(state.challengeState?.challenges) ? state.challengeState.challenges : [];
  if (challenges.length) {
    const reset = challenges.map((item, index) => ({ ...item, status: index === 0 ? "active" : "locked" }));
    state.challengeState = { ...state.challengeState, challenges: reset, activeChallengeId: reset[0].id, updatedAt: new Date().toISOString() };
    setLearningState("challenge_active", { currentChallengeId: reset[0].id });
  } else {
    setLearningState("challenge_active", { currentChallengeId: "" });
  }
  updatePipelinePhase(state.currentDebugPhase, state.activeMode);
  await persistCurrentDebugPhase();
  setResponse("验证没有支持刚才的猜想，我们回到猜想阶段。所有定位点已重置为未完成，请结合这次验证输出重新梳理证据和猜想。", "回到猜想");
  showToast("已回到猜想阶段，所有定位点已重置为未完成。", "info");
}

function updateWelcomeText(name) {
  const title = $("#mentorModeTitle");
  if (title) {
    title.textContent = `你好，${name}！我会追问，不会代写`;
  }
}

function handleSaveNameSetting() {
  const input = $("#studentNameSettingInput");
  if (!input) return;
  const name = input.value.trim();
  if (!name) {
    showToast("名字不能为空", "error");
    return;
  }
  localStorage.setItem("socrates-student-name", name);
  updateWelcomeText(name);
  showToast("名字修改成功！", "success");
}

// ── Attachment Helpers ──
function readAttachmentFile(file) {
  return new Promise((resolve, reject) => {
    const isImage = file.type.startsWith("image/");
    const reader = new FileReader();
    reader.onload = (e) => {
      resolve({
        name: file.name,
        type: file.type,
        isImage: isImage,
        data: e.target.result
      });
    };
    reader.onerror = (err) => reject(err);
    if (isImage) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  });
}

function renderAttachmentsPreview() {
  const bar = $("#attachmentPreviewBar");
  if (!bar) return;
  if (attachmentsList.length === 0) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }
  bar.style.display = "flex";
  bar.innerHTML = attachmentsList.map((file, index) => {
    if (file.isImage) {
      return `
        <div class="attachment-thumb">
          <img src="${file.data}" class="attachment-img-preview" />
          <span class="attachment-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
          <button class="attachment-remove-btn" onclick="removeAttachment(${index})" type="button">&times;</button>
        </div>
      `;
    } else {
      return `
        <div class="attachment-thumb">
          <span class="attachment-file-icon">📄</span>
          <span class="attachment-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
          <button class="attachment-remove-btn" onclick="removeAttachment(${index})" type="button">&times;</button>
        </div>
      `;
    }
  }).join("");
}

window.removeAttachment = function(index) {
  attachmentsList.splice(index, 1);
  renderAttachmentsPreview();
};

function renderAttachmentsMarkup(attachments) {
  if (!attachments || attachments.length === 0) return "";
  return `
    <div class="chat-attachments">
      ${attachments.map(att => {
        if (att.isImage) {
          return `<img src="${att.data}" class="chat-attachment-img" onclick="window.socratesAPI?.openImage ? window.socratesAPI.openImage('${att.data}') : window.open('${att.data}')" />`;
        } else {
          return `
            <div class="chat-attachment-file">
              <span class="attachment-file-icon">📄</span>
              <span class="attachment-name">${escapeHtml(att.name)}</span>
            </div>
          `;
        }
      }).join("")}
    </div>
  `;
}

function renderObservationMindmapCard(turn, options = {}) {
  const compact = Boolean(options.compact);
  const treeData = prepareObservationMindmapTree(turn);
  const summary = treeData?.summary || "已根据当前代码、运行现象和你的记录生成观察脑图。";
  const actionHtml = "";
  if (!treeData) {
    return `
      <div class="observation-mindmap-card${compact ? " compact" : ""}" data-turn-number="${escapeHtml(turn.turnNumber || "")}">
        <div class="observation-mindmap-head">
          <span class="observation-mindmap-kicker">观察脑图</span>
          <strong>${escapeHtml(state.activeChatTitle || "当前代码")}</strong>
        </div>
        <div class="observation-empty">暂时没有可展示的观察节点，请补充目标、现象或运行结果后重新生成。</div>
        ${actionHtml}
      </div>
    `;
  }
  const svgHtml = renderObservationMindmapSvg(treeData, turn);

  return `
    <div class="observation-mindmap-card${compact ? " compact" : ""}" data-turn-number="${escapeHtml(turn.turnNumber || "")}">
      <div class="observation-mindmap-head">
        <span class="observation-mindmap-kicker">观察脑图</span>
        <strong>${escapeHtml(treeData.title || state.activeChatTitle || "当前代码")}</strong>
        <p>${escapeHtml(summary)}</p>
      </div>
      <div class="observation-inline-map">${svgHtml}</div>
      <div class="observation-inline-detail" data-observation-detail hidden></div>
      ${actionHtml}
    </div>
  `;
}

function prepareObservationMindmapTree(turn) {
  const fileName = state.currentFilePath ? state.currentFilePath.split(/[\/\\]/).pop() : (state.activeChatTitle || "当前代码");
  let treeData = turn?.inspectResult?.observationMindmap;
  if (treeData && (treeData.goals || treeData.problems)) {
    const goalsList = treeData.goals || [];
    const problemsList = treeData.problems || [];
    treeData = {
      id: "root",
      type: "root",
      title: fileName,
      summary: "旧版脑图数据已转换为观察树。",
      canonicalKey: "root_project",
      children: [
        {
          id: "cat_requirements",
          type: "category",
          title: "项目需求",
          canonicalKey: "category_requirements",
          children: goalsList.length
            ? goalsList.map((title, index) => ({ id: `goal_${index}`, type: "task", title, children: [] }))
            : [{ id: "goal_empty", type: "empty", title: "等待对齐目标", children: [] }]
        },
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          canonicalKey: "category_problems",
          children: problemsList.length
            ? problemsList.map((title, index) => ({ id: `problem_${index}`, type: "problem", title, children: [] }))
            : [{ id: "problem_empty", type: "empty", title: "未发现异常", children: [] }]
        }
      ]
    };
  }
  if ((!treeData || !treeData.children || treeData.children.length === 0) && turn?.code) {
    treeData = buildLocalMindmapFromTurn(turn, fileName);
  }
  if (!treeData || !treeData.children || treeData.children.length === 0) return null;
  const normalized = normalizeStudentMindmap(JSON.parse(JSON.stringify(treeData)));
  ensureChallengeStateFromMindmap(normalized);
  return applyChallengeStatusesToMindmap(normalized);
}

function renderObservationMindmapSvg(treeData, turn) {
  layoutTree(treeData, {
    levelGap: 220,
    nodeGap: 26,
    baseNodeHeight: 38
  });

  const links = [];
  const nodes = [];
  let maxX = 0;
  let maxY = 0;
  walkTree(treeData, (node, parent) => {
    maxX = Math.max(maxX, (node.x || 0) + (node.width || 120) + 36);
    maxY = Math.max(maxY, (node.y || 0) + 36);
    if (parent) links.push(drawLink(parent, node));
    nodes.push(drawNode(node));
  });

  const width = Math.max(760, maxX + 80);
  const height = Math.max(320, maxY + 80);
  const patternId = `inlineDotGrid-${String(turn?.turnNumber || "latest").replace(/[^\w-]/g, "")}`;
  return `
    <svg class="observation-inline-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="观察脑图">
      <defs>
        <pattern id="${patternId}" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="var(--mindmap-grid-dot, rgba(30, 58, 138, 0.08))" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#${patternId})" />
      <g class="observation-inline-viewport" transform="translate(34, 42)">
        <g>${links.join("")}</g>
        <g>${nodes.join("")}</g>
      </g>
    </svg>
  `;
}

function renderObservationSection(title, items, variant) {
  const safeItems = items.length ? items : [{ title: "暂无明确内容", summary: "可以继续补充描述，让脑图更完整。" }];
  return `
    <section class="observation-section ${variant}">
      <h4>${escapeHtml(title)}</h4>
      <div class="observation-node-list">
        ${safeItems.slice(0, 8).map((item) => `
          <article class="observation-node">
            <strong>${escapeHtml(item.title || "未命名节点")}</strong>
            ${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ""}
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function extractObservationSections(mindmap) {
  const sections = { requirements: [], problems: [], evidence: [], gaps: [] };
  if (!mindmap || typeof mindmap !== "object") return sections;

  const rootChildren = Array.isArray(mindmap.children) ? mindmap.children : [];
  const requirementRoot = rootChildren.find((node) => node.id === "cat_requirements" || /需求|目标|require/i.test(node.title || ""));
  const problemRoot = rootChildren.find((node) => node.id === "cat_problems" || /问题|报错|异常|problem/i.test(node.title || ""));

  collectObservationNodes(requirementRoot, sections.requirements, { includeCategories: false });
  collectObservationNodes(problemRoot, sections.problems, { includeCategories: false });
  collectObservationEvidence(mindmap, sections.evidence);

  walkTree(mindmap, (node) => {
    const text = `${node.title || ""} ${node.summary || ""}`;
    if (/等待|不明确|待补充|缺少|unclear|empty/i.test(text) || node.type === "empty") {
      sections.gaps.push({ title: node.title || "待补充", summary: node.summary || "" });
    }
  });

  sections.requirements = dedupeObservationItems(sections.requirements);
  sections.problems = dedupeObservationItems(sections.problems);
  sections.evidence = dedupeObservationItems(sections.evidence);
  sections.gaps = dedupeObservationItems(sections.gaps);
  return sections;
}

function collectObservationNodes(node, target, options = {}) {
  if (!node || typeof node !== "object") return;
  const includeCategories = Boolean(options.includeCategories);
  if ((includeCategories || node.type !== "category") && node.type !== "empty") {
    target.push({ title: node.title || "", summary: node.summary || "" });
  }
  (Array.isArray(node.children) ? node.children : []).forEach((child) => collectObservationNodes(child, target, { includeCategories: true }));
}

function collectObservationEvidence(node, target) {
  if (!node || typeof node !== "object") return;
  (Array.isArray(node.evidence) ? node.evidence : []).forEach((item) => {
    const evidence = typeof item === "string" ? item : item?.text;
    const source = typeof item === "string" ? "" : item?.source;
    if (evidence) target.push({ title: source || "证据", summary: evidence });
  });
  (Array.isArray(node.children) ? node.children : []).forEach((child) => collectObservationEvidence(child, target));
}

function dedupeObservationItems(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const key = normalizeMindmapMergeText(`${item.title || ""}:${item.summary || ""}`);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

async function handleObservationMindmapAction(event) {
  const card = event.target.closest(".observation-mindmap-card");
  const turnNumber = Number(card?.dataset.turnNumber);
  const turn = state.turns.find((item) => Number(item.turnNumber) === turnNumber) || state.turns[state.turns.length - 1];
  const toggle = event.target.closest(".node-toggle");
  if (toggle && card) {
    event.stopPropagation();
    const nodeId = toggle.dataset.nodeId;
    if (state.mindmapCollapsed.has(nodeId)) state.mindmapCollapsed.delete(nodeId);
    else state.mindmapCollapsed.add(nodeId);
    card.outerHTML = renderObservationMindmapCard(turn, { compact: card.classList.contains("compact") });
    return;
  }

  const nodeG = event.target.closest(".mindmap-svg-node");
  if (nodeG && card) {
    event.stopPropagation();
    const nodeId = nodeG.dataset.nodeId;
    const tree = prepareObservationMindmapTree(turn);
    const node = findMindmapNodeById(tree, nodeId);
    if (node?.type === "fix_hint") {
      card.querySelectorAll(".mindmap-svg-node").forEach(n => n.classList.remove("selected"));
      nodeG.classList.add("selected");
      state.highlightedCodeLines = [];
      const parent = findMindmapParentById(tree, nodeId);
      const challenge = getChallengeByFixHint(node, parent);
      if (challenge?.status === "active" || challenge?.status === "locked") {
        selectChallengeTab(challenge.id);
      } else if (challenge?.status === "passed") {
        state.selectedChallengeId = challenge.id;
        renderChallengeTabs();
        renderConversationForSelectedChallenge();
        showToast("这个定位点已完成，可继续查看证据。", "success");
      } else if (challenge) {
        showToast("请先完成当前定位点；这里暂时只能定位代码证据。", "info");
      } else {
        showToast("修复提示暂未开放。", "info");
      }
      highlightEvidenceForMindmapNode(node);
      if (challenge?.status === "passed") return;
      if (!challenge) return;
      showToast("已选中这个错误点，请针对它写猜想。", "info");
      return;
    }
    if (node && node.type !== "empty") {
      showInlineObservationNodeDetails(card, node);
    }
    return;
  }

  const action = event.target.closest("[data-observation-action]")?.dataset.observationAction;
  if (action !== "enter-hypothesis") return;
  await enterHypothesisFromObservationMap();
}

function findMindmapNodeById(node, nodeId) {
  if (!node || !nodeId) return null;
  if (node.id === nodeId) return node;
  for (const child of Array.isArray(node.children) ? node.children : []) {
    const found = findMindmapNodeById(child, nodeId);
    if (found) return found;
  }
  return null;
}

function showInlineObservationNodeDetails(card, node) {
  const detail = card.querySelector("[data-observation-detail]");
  if (!detail) return;
  const typeMap = {
    root: "项目根目录",
    category: "主干类别",
    module: "功能模块",
    task: "具体需求",
    rule: "规则细节",
    problem: "当前问题",
    cause: "可能原因",
    fix_hint: "修复方向",
    empty: "暂无数据"
  };
  const evidence = Array.isArray(node.evidence) ? node.evidence : [];
  detail.innerHTML = `
    <div class="observation-inline-detail-head">
      <strong>${escapeHtml(node.title || "节点详情")}</strong>
      <span>${escapeHtml(typeMap[node.type] || node.type || "未知")}</span>
    </div>
    <p>${escapeHtml(node.summary || "暂无详细描述。")}</p>
    ${node.aliases?.length ? `<div class="observation-detail-tags">${node.aliases.map((alias) => `<span>${escapeHtml(alias)}</span>`).join("")}</div>` : ""}
    ${evidence.length ? `
      <div class="observation-detail-evidence">
        ${evidence.map((item) => {
          const source = typeof item === "string" ? "证据" : (item.source || "证据");
          const text = typeof item === "string" ? item : (item.text || "");
          return `<div><b>${escapeHtml(source)}</b><span>${escapeHtml(text)}</span></div>`;
        }).join("")}
      </div>
    ` : ""}
  `;
  detail.hidden = false;
}
