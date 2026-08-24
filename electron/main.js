import { app, BrowserWindow, ipcMain, shell, dialog } from "electron";
import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { exec, spawn } from "node:child_process";
import { diagnose, generateMemoryUpdate } from "./mentor.js";
import { chatSearchText } from "./chat_policy.js";


const __dirname = fileURLToPath(new URL(".", import.meta.url));
const rootDir = join(__dirname, "..");
const tutorialPdfName = "廖雪峰.Python3.教程.pdf";
const tutorialIndexName = "python_tutorial_chapters.json";
const globalMemoryFolderName = "student-memory";
const globalMemoryFileName = "global-memory.json";
const debugPhaseKeys = ["observation", "hypothesis", "verification", "modification"];
let mainStudentProcess = null;
let sandboxStudentProcess = null;
let mainStudentRunMeta = null;
let sandboxStudentRunMeta = null;

const dataFolders = {
  chats: {
    label: "聊天",
    folderName: "chats",
    extensions: [".json"]
  }
};

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1080,
    minHeight: 720,
    title: "Socrates 3.1 — Debug Mentor",
    icon: join(rootDir, "assets", "app-icon.ico"),
    backgroundColor: "#101112",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(join(rootDir, "index.html"));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  ipcMain.handle("diagnose", async (_event, payload) => {
    await ensureDataFolders();
    const startedAt = Date.now();
    if (!payload?.chatId) {
      return { ok: false, error: "请先创建或打开一个聊天。" };
    }
    const chat = await readChat(payload.chatId);
    if (!chat) {
      return { ok: false, error: "找不到这个聊天，请回到首页重新打开。" };
    }
    const turnNumber = Number(chat.turnCount || 0) + 1;
    const turnId = createTurnId(turnNumber);

    let previousMindmap = chat.observationMindmap || null;

    try {
      const globalMemory = await readGlobalMemory();
      const result = await diagnose(payload, {
        turnId,
        turnNumber,
        profile: globalMemoryProfile(globalMemory),
        issues: globalMemoryIssues(globalMemory),
        conversationSummaries: globalConversationSummaries(globalMemory, chat),
        lastPhaseOfThisFile: chat.debugPhase || "observation",
        previousMindmap
      });

      const turnContext = {
        ...result.turnContext,
        mode: "debug",
        provider: payload.provider,
        model: payload.model,
        at: new Date().toISOString(),
        latencyMs: Date.now() - startedAt
      };
      const savedChat = await appendChatMessage(chat, {
        turnId,
        turnNumber,
        at: turnContext.at,
        language: turnContext.language,
        code: turnContext.code,
        errorText: turnContext.errorText,
        learnerNote: turnContext.learnerNote,
        hypothesisTarget: turnContext.hypothesisTarget || payload.hypothesisTarget || null,
        challengeId: payload.currentChallengeId || payload.hypothesisTarget?.challengeId || "",
        challengeState: payload.challengeState || null,
        challengeConversations: payload.challengeConversations || null,
        learningState: payload.learningState || null,
        attachments: payload.attachments || [],
        response: result.text,
        responseKind: turnContext.responseKind || "mentor_reply",
        provider: payload.provider,
        model: payload.model,
        latencyMs: turnContext.latencyMs,
        inspectResult: turnContext.inspectResult,
        debugPhase: turnContext.inspectResult?.debugPhase || chat.debugPhase || "observation"
      });

      return {
        ok: true,
        text: result.text,
        turnContext,
        memoryUpdateSummary: "本轮不刷新画像；完成修正后会更新全局画像和知识点摘要",
        chat: summarizeChat(savedChat),
        recordFile: null
      };
    } catch (error) {
      const failureContext = {
        turnId,
        turnNumber,
        language: payload?.language || "python",
        code: payload?.code || "",
        errorText: payload?.errorText || "",
        learnerNote: payload?.learnerNote || "",
        mode: "debug",
        provider: payload?.provider || "unknown",
        model: payload?.model || "unknown",
        at: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
        visibleReply: "",
        completionState: "failed"
      };
      await appendChatMessage(chat, {
        turnId,
        turnNumber,
        at: failureContext.at,
        language: failureContext.language,
        code: failureContext.code,
        errorText: failureContext.errorText,
        learnerNote: failureContext.learnerNote,
        hypothesisTarget: payload?.hypothesisTarget || null,
        challengeId: payload?.currentChallengeId || payload?.hypothesisTarget?.challengeId || "",
        challengeState: payload?.challengeState || null,
        challengeConversations: payload?.challengeConversations || null,
        learningState: payload?.learningState || null,
        attachments: payload?.attachments || [],
        response: "",
        provider: failureContext.provider,
        model: failureContext.model,
        latencyMs: failureContext.latencyMs,
        failure: error.message || "诊断失败",
        debugPhase: chat.debugPhase || "observation"
      });
      return { ok: false, error: error.message || "诊断失败", recordFile: null };
    }
  });

  ipcMain.handle("chats-list", async (_event, { query } = {}) => listChats(query));
  ipcMain.handle("chats-create", async (_event, { filePath, code, isAnalysisMode } = {}) => createChat({ filePath, code, isAnalysisMode }));
  ipcMain.handle("chats-read", async (_event, chatId) => {
    const chat = await readChat(chatId);
    if (!chat) return { ok: false, error: "聊天不存在。" };
    if (!chat.codeSnapshot) {
      try {
        chat.codeSnapshot = await readFile(chat.boundFilePath, "utf-8");
      } catch {
        // Fall back to the stored snapshot if the original file moved or was deleted.
      }
    }
    return { ok: true, chat };
  });
  ipcMain.handle("chats-update-phase", async (_event, { chatId, debugPhase, challengeState, challengeConversations, learningState, uiState } = {}) => updateChatDebugPhase(chatId, debugPhase, challengeState, challengeConversations, learningState, uiState));
  ipcMain.handle("chats-delete", async (_event, chatId) => deleteChat(chatId));
  ipcMain.handle("read-global-memory", async () => {
    await ensureDataFolders();
    const memory = await readGlobalMemory();
    return { ok: true, memory: summarizeGlobalMemoryForClient(memory), folderPath: getGlobalMemoryDir() };
  });
  ipcMain.handle("complete-learning-session", async (_event, payload = {}) => completeLearningSession(payload));

  ipcMain.handle("data-folders", async () => {
    await ensureDataFolders();
    return {
      ok: true,
      categories: Object.entries(dataFolders).map(([key, meta]) => ({
        key,
        label: meta.label,
        folderName: meta.folderName,
        folderPath: getDataDir(key)
      }))
    };
  });

  ipcMain.handle("files-list", async (_event, category) => listDataFiles(category));
  ipcMain.handle("files-read", async (_event, { category, name }) => readDataFile(category, name));
  ipcMain.handle("files-save", async (_event, { category, name, content }) => saveDataFile(category, name, content));
  ipcMain.handle("files-delete", async (_event, { category, name }) => deleteDataFile(category, name));
  ipcMain.handle("tutorial-index", async () => readTutorialIndex());
  ipcMain.handle("tutorial-open-pdf", async (_event, { page } = {}) => openTutorialPdf(page));

  ipcMain.handle("open-student-file", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile"],
      filters: [
        { name: "Python Script", extensions: ["py"] }
      ]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const filePath = result.filePaths[0];
    try {
      const content = await readFile(filePath, "utf-8");
      return { ok: true, filePath, content };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle("save-student-file", async (_event, { filePath, content }) => {
    if (!filePath) return { ok: false, error: "未指定文件路径。" };
    try {
      await writeFile(filePath, content, "utf-8");
      return { ok: true, filePath };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle("create-student-file", async (_event, { content }) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      filters: [
        { name: "Python Script", extensions: ["py"] }
      ]
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }
    const filePath = result.filePath;
    try {
      await writeFile(filePath, content || "", "utf-8");
      return { ok: true, filePath };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle("run-code", async (_event, { filePath, language, chatId, runId } = {}) => {
    if (!filePath) return { ok: false, error: "未指定文件路径，请先选择或新建保存文件。" };
    
    mainStudentProcess = stopProcess(mainStudentProcess);
    const runMeta = { chatId: cleanText(chatId || ""), runId: cleanText(runId || "") };
    mainStudentRunMeta = runMeta;

    const ext = extname(filePath).toLowerCase();
    let cmd = "";
    let args = [];
    
    if (language === "python" || ext === ".py") {
      cmd = process.platform === "darwin" ? "python3" : "python";
      args = ["-u", filePath];
    } else if (language === "javascript" || ext === ".js") {
      cmd = "node";
      args = [filePath];
    } else if (language === "java" || ext === ".java") {
      cmd = "java";
      args = [filePath];
    } else if (language === "cpp" || ext === ".cpp") {
      const outExe = join(dirname(filePath), `${basename(filePath, ext)}.exe`);
      return new Promise((resolve) => {
        exec(`g++ "${filePath}" -o "${outExe}"`, (compileError, stdout, stderr) => {
          if (compileError) {
            resolve({ ok: true, output: decodeBuffer(stdout) + decodeBuffer(stderr) + "\n编译失败: " + compileError.message, hasError: true });
          } else {
            if (mainStudentRunMeta !== runMeta) {
              resolve({ ok: false, error: "这次运行已被新的聊天或新的运行替换。" });
              return;
            }
            try {
              mainStudentProcess = spawn(outExe, []);
              setupProcessEvents(mainStudentProcess, "terminal", runMeta);
              resolve({ ok: true, isSpawned: true });
            } catch (spawnError) {
              resolve({ ok: false, error: spawnError.message });
            }
          }
        });
      });
    } else {
      return { ok: false, error: "该文件类型不支持在终端直接运行。" };
    }

    try {
      mainStudentProcess = spawn(cmd, args);
      setupProcessEvents(mainStudentProcess, "terminal", runMeta);
      return { ok: true, isSpawned: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle("run-sandbox-code", async (_event, { content, language, chatId, runId } = {}) => {
    try {
      const tempDir = join(app.getPath("temp"), "socrates_sandbox");
      await mkdir(tempDir, { recursive: true });
      
      const extMap = { python: ".py", javascript: ".js", java: ".java", cpp: ".cpp" };
      const ext = extMap[language] || ".py";
      const filename = `temp_sandbox_${Date.now()}${ext}`;
      const tempFilePath = join(tempDir, filename);
      await writeFile(tempFilePath, content, "utf8");
      
      sandboxStudentProcess = stopProcess(sandboxStudentProcess);
      const runMeta = { chatId: cleanText(chatId || ""), runId: cleanText(runId || "") };
      sandboxStudentRunMeta = runMeta;
      
      let cmd = "";
      let args = [];
      if (language === "python") {
        cmd = process.platform === "darwin" ? "python3" : "python";
        args = ["-u", tempFilePath];
      } else if (language === "javascript") {
        cmd = "node";
        args = [tempFilePath];
      } else if (language === "java") {
        cmd = "java";
        args = [tempFilePath];
      } else if (language === "cpp") {
        const outExe = join(tempDir, `temp_sandbox_${Date.now()}.exe`);
        return new Promise((resolve) => {
          exec(`g++ "${tempFilePath}" -o "${outExe}"`, (compileError, stdout, stderr) => {
            if (compileError) {
              resolve({ ok: true, output: decodeBuffer(stdout) + decodeBuffer(stderr) + "\n编译失败: " + compileError.message, hasError: true });
            } else {
              if (sandboxStudentRunMeta !== runMeta) {
                resolve({ ok: false, error: "这次验证运行已被新的聊天或新的运行替换。" });
                return;
              }
              try {
                sandboxStudentProcess = spawn(outExe, []);
                setupProcessEvents(sandboxStudentProcess, "sandbox", runMeta);
                resolve({ ok: true, isSpawned: true });
              } catch (spawnError) {
                resolve({ ok: false, error: spawnError.message });
              }
            }
          });
        });
      } else {
        return { ok: false, error: "不支持该语言运行。" };
      }
      
      sandboxStudentProcess = spawn(cmd, args);
      setupProcessEvents(sandboxStudentProcess, "sandbox", runMeta);
      return { ok: true, isSpawned: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  function setupProcessEvents(proc, target = "terminal", meta = {}) {
    const outputChannel = target === "sandbox" ? "sandbox-output" : "terminal-output";
    const exitChannel = target === "sandbox" ? "sandbox-exit" : "terminal-exit";
    const eventMeta = {
      chatId: cleanText(meta.chatId || ""),
      runId: cleanText(meta.runId || "")
    };
    const sendOutput = (text) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(outputChannel, { ...eventMeta, text });
      }
    };
    proc.stdout.on("data", (data) => {
      sendOutput(decodeBuffer(data));
    });

    proc.stderr.on("data", (data) => {
      sendOutput(decodeBuffer(data));
    });

    proc.on("close", (code) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(exitChannel, { ...eventMeta, code });
      }
      if (target === "sandbox") {
        if (sandboxStudentProcess === proc) {
          sandboxStudentProcess = null;
          sandboxStudentRunMeta = null;
        }
      } else {
        if (mainStudentProcess === proc) {
          mainStudentProcess = null;
          mainStudentRunMeta = null;
        }
      }
    });

    proc.on("error", (err) => {
      sendOutput(`\n进程错误: ${err.message}\n`);
    });
  }

  ipcMain.handle("write-to-stdin", async (_event, text) => {
    if (mainStudentProcess && mainStudentProcess.stdin && mainStudentProcess.stdin.writable) {
      mainStudentProcess.stdin.write(text);
      return { ok: true };
    }
    return { ok: false, error: "程序未运行。" };
  });

  ipcMain.handle("write-to-sandbox-stdin", async (_event, text) => {
    if (sandboxStudentProcess && sandboxStudentProcess.stdin && sandboxStudentProcess.stdin.writable) {
      sandboxStudentProcess.stdin.write(text);
      return { ok: true };
    }
    return { ok: false, error: "验证程序未运行。" };
  });

  ipcMain.handle("stop-code", async () => {
    mainStudentRunMeta = null;
    if (mainStudentProcess) {
      mainStudentProcess = stopProcess(mainStudentProcess);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle("stop-sandbox-code", async () => {
    sandboxStudentRunMeta = null;
    if (sandboxStudentProcess) {
      sandboxStudentProcess = stopProcess(sandboxStudentProcess);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle("get-file-states", async () => {
    const statesFilePath = getFileStatesPath();
    try {
      const content = await readFile(statesFilePath, "utf-8");
      return { ok: true, states: JSON.parse(content) };
    } catch (error) {
      try {
        const legacyContent = await readFile(join(getDataRoot(), "student-profiles", "file-states.json"), "utf-8");
        return { ok: true, states: JSON.parse(legacyContent) };
      } catch {
        return { ok: true, states: {} };
      }
    }
  });

  ipcMain.handle("save-file-state", async (_event, { filePath, state }) => {
    const statesFilePath = getFileStatesPath();
    await mkdir(getGlobalMemoryDir(), { recursive: true });
    let currentStates = {};
    try {
      const content = await readFile(statesFilePath, "utf-8");
      currentStates = JSON.parse(content);
    } catch (error) {
      // ignore
    }
    currentStates[filePath] = {
      ...(currentStates[filePath] || {}),
      ...state,
      updatedAt: new Date().toISOString()
    };
    try {
      await writeFile(statesFilePath, JSON.stringify(currentStates, null, 2), "utf-8");
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

async function ensureDataFolders() {
  await Promise.all([
    mkdir(getChatsDir(), { recursive: true }),
    mkdir(getGlobalMemoryDir(), { recursive: true })
  ]);
}

function getDataRoot() {
  if (app.isPackaged) {
    return process.env.PORTABLE_EXECUTABLE_DIR || dirname(app.getPath("exe"));
  }
  return rootDir;
}

function getDataDir(categoryKey) {
  const meta = getCategoryMeta(categoryKey);
  return join(getDataRoot(), meta.folderName);
}

function getGlobalMemoryDir() {
  return join(getDataRoot(), globalMemoryFolderName);
}

function getGlobalMemoryPath() {
  return join(getGlobalMemoryDir(), globalMemoryFileName);
}

function getFileStatesPath() {
  return join(getGlobalMemoryDir(), "file-states.json");
}

function getCategoryMeta(categoryKey) {
  const meta = dataFolders[categoryKey];
  if (!meta) throw new Error("未知文件夹类型。");
  return meta;
}

function getChatsDir() {
  return getDataDir("chats");
}

function validateChatId(chatId) {
  const id = String(chatId || "");
  if (!/^chat-\d{14}-[a-z0-9]{4,8}$/i.test(id)) {
    throw new Error("聊天 ID 无效。");
  }
  return id;
}

function getChatPath(chatId) {
  return join(getChatsDir(), `${validateChatId(chatId)}.json`);
}

function createChatId() {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `chat-${stamp}-${suffix}`;
}

async function listChats(query = "") {
  await mkdir(getChatsDir(), { recursive: true });
  const entries = await readdir(getChatsDir(), { withFileTypes: true });
  const needle = String(query || "").trim().toLowerCase();
  const chats = [];
  for (const entry of entries) {
    if (!entry.isFile() || extname(entry.name).toLowerCase() !== ".json") continue;
    try {
      const chat = await readJsonFile(join(getChatsDir(), entry.name), null);
      if (!chat?.id) continue;
      const summary = summarizeChat(chat);
      const haystack = chatSearchText(summary);
      if (!needle || haystack.includes(needle)) chats.push(summary);
    } catch {
      // Keep one broken chat file from blocking the homepage.
    }
  }
  chats.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  return { ok: true, chats };
}

async function createChat({ filePath, code, isAnalysisMode }) {
  if (!filePath) return { ok: false, error: "请先选择一个 Python 文件。" };
  if (extname(filePath).toLowerCase() !== ".py") {
    return { ok: false, error: "新聊天目前只绑定 Python 文件。" };
  }
  const now = new Date().toISOString();
  const id = createChatId();
  const boundFileName = basename(filePath);
  const chat = {
    id,
    title: boundFileName.replace(/\.py$/i, "") || boundFileName,
    boundFilePath: filePath,
    boundFileName,
    isAnalysisMode: false,
    createdAt: now,
    updatedAt: now,
    turnCount: 0,
    debugPhase: "observation",
    summary: "新聊天，还没有形成摘要。",
    messages: [],
    codeSnapshot: String(code || "")
  };
  await writeJsonFile(getChatPath(id), chat);
  return { ok: true, chat };
}

async function readChat(chatId) {
  try {
    return normalizeChat(await readJsonFile(getChatPath(chatId), null));
  } catch {
    return null;
  }
}

async function saveChat(chat) {
  const normalized = normalizeChat(chat);
  await writeJsonFile(getChatPath(normalized.id), normalized);
  return normalized;
}

async function deleteChat(chatId) {
  const filePath = getChatPath(chatId);
  await unlink(filePath);
  return { ok: true, id: chatId };
}

function normalizeChat(chat = {}) {
  chat = chat && typeof chat === "object" ? chat : {};
  const now = new Date().toISOString();
  const id = validateChatId(chat.id);
  const messages = Array.isArray(chat.messages) ? chat.messages : [];
  const normalized = {
    id,
    title: String(chat.title || chat.boundFileName || "未命名聊天"),
    boundFilePath: String(chat.boundFilePath || ""),
    boundFileName: String(chat.boundFileName || basename(chat.boundFilePath || "")),
    isAnalysisMode: false,
    createdAt: chat.createdAt || now,
    updatedAt: chat.updatedAt || now,
    turnCount: Number(chat.turnCount || messages.length || 0),
    debugPhase: normalizeDebugPhase(chat.debugPhase || "observation"),
    summary: String(chat.summary || "新聊天，还没有形成摘要。"),
    observationMindmap: chat.observationMindmap || null,
    messages,
    challengeState: normalizeChallengeState(chat.challengeState),
    challengeConversations: normalizeChallengeConversations(chat.challengeConversations),
    learningState: normalizeLearningState(chat.learningState, chat.challengeState),
    codeSnapshot: String(chat.codeSnapshot || "")
  };
  if (Number.isFinite(Number(chat.lastProfileRefreshTurn))) {
    normalized.lastProfileRefreshTurn = Number(chat.lastProfileRefreshTurn || 0);
  }
  if (chat.memory && typeof chat.memory === "object") {
    normalized.memory = {
      profileNarrative: String(chat.memory.profileNarrative || ""),
      issueSummaries: ensureArray(chat.memory.issueSummaries),
      lastRefreshAt: chat.memory.lastRefreshAt || "",
      lastRefreshError: chat.memory.lastRefreshError || "",
      refreshPendingTurn: Number(chat.memory.refreshPendingTurn || 0)
    };
  }
  if (chat.uiState && typeof chat.uiState === "object") {
    normalized.uiState = normalizeChatUiState(chat.uiState);
  }
  // 教学完成时追加的轻量实验指标，向后兼容：仅在有值时透传，不改动旧字段。
  if (chat.metrics && typeof chat.metrics === "object") {
    normalized.metrics = chat.metrics;
  }
  return normalized;
}

function summarizeChat(chat = {}) {
  const normalized = normalizeChat(chat);
  return {
    id: normalized.id,
    title: normalized.title,
    boundFilePath: normalized.boundFilePath,
    boundFileName: normalized.boundFileName,
    isAnalysisMode: false,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
    turnCount: normalized.turnCount,
    debugPhase: normalized.debugPhase,
    challengeState: normalized.challengeState,
    learningState: normalized.learningState,
    summary: normalized.summary
  };
}

async function appendChatMessage(chat, message) {
  const now = new Date().toISOString();
  const normalized = normalizeChat(chat);
  if (message.responseKind === "observation_mindmap") {
    normalized.observationMindmap = message.inspectResult?.observationMindmap || null;
    normalized.debugPhase = "observation";
    normalized.challengeState = normalizeChallengeState(message.challengeState);
    if (message.challengeConversations) normalized.challengeConversations = normalizeChallengeConversations(message.challengeConversations);
    normalized.learningState = normalizeLearningState(message.learningState, normalized.challengeState);
  } else {
    normalized.messages.push(message);
    normalized.turnCount = normalized.messages.length;
    if (message.challengeState) normalized.challengeState = normalizeChallengeState(message.challengeState);
    if (message.challengeConversations) normalized.challengeConversations = normalizeChallengeConversations(message.challengeConversations);
    appendMessageToChallengeConversations(normalized.challengeConversations, message);
    if (message.learningState) normalized.learningState = normalizeLearningState(message.learningState, normalized.challengeState);
  }
  normalized.updatedAt = now;
  normalized.debugPhase = normalizeDebugPhase(message.debugPhase || normalized.debugPhase);
  normalized.codeSnapshot = String(message.code || normalized.codeSnapshot || "");
  normalized.summary = buildChatSummary(normalized, message);
  return saveChat(normalized);
}

async function updateChatDebugPhase(chatId, debugPhase, challengeState = undefined, challengeConversations = undefined, learningState = undefined, uiState = undefined) {
  const chat = await readChat(chatId);
  if (!chat) return { ok: false, error: "聊天不存在。" };
  chat.debugPhase = normalizeDebugPhase(debugPhase || chat.debugPhase);
  if (challengeState !== undefined) chat.challengeState = normalizeChallengeState(challengeState);
  if (challengeConversations !== undefined) chat.challengeConversations = normalizeChallengeConversations(challengeConversations);
  if (learningState !== undefined) chat.learningState = normalizeLearningState(learningState, chat.challengeState);
  if (uiState !== undefined) {
    chat.uiState = normalizeChatUiState(uiState);
    if (typeof uiState?.codeText === "string") chat.codeSnapshot = uiState.codeText;
  }
  chat.updatedAt = new Date().toISOString();
  const saved = await saveChat(chat);
  return { ok: true, chat: summarizeChat(saved) };
}

function buildChatSummary(chat, message) {
  const note = cleanText(message.learnerNote || "");
  const error = cleanText(message.errorText || "");
  const reply = cleanText(message.response || "");
  const parts = [note, error, reply].filter(Boolean).join(" / ");
  return parts ? parts.slice(0, 180) : chat.summary || "新聊天，还没有形成摘要。";
}

function chatConversationSummaries(chat) {
  return ensureArray(chat.messages)
    .slice(-5)
    .map((message) => ({
      file: chat.boundFileName,
      updatedAt: message.at,
      excerpt: cleanText(`学生：${message.learnerNote || ""} 报错：${message.errorText || ""} 导师：${message.response || ""}`).slice(0, 800)
    }));
}

function createEmptyGlobalMemory() {
  return {
    profileNarrative: "",
    issueSummaries: [],
    completedSessions: [],
    updatedAt: "",
    lastRefreshError: ""
  };
}

function normalizeGlobalMemory(value = {}) {
  const source = value && typeof value === "object" ? value : {};
  return {
    profileNarrative: cleanProfileNarrative(source.profileNarrative || ""),
    issueSummaries: ensureArray(source.issueSummaries).map(sanitizeIssueRecord).filter((issue) => issue.name),
    completedSessions: ensureArray(source.completedSessions)
      .map((item) => ({
        id: cleanText(item?.id || ""),
        chatId: cleanText(item?.chatId || ""),
        fileName: cleanText(item?.fileName || ""),
        summary: cleanText(item?.summary || ""),
        completedAt: item?.completedAt || ""
      }))
      .filter((item) => item.summary || item.chatId || item.fileName)
      .slice(-40),
    updatedAt: source.updatedAt || "",
    lastRefreshError: cleanText(source.lastRefreshError || "")
  };
}

async function readGlobalMemory() {
  await mkdir(getGlobalMemoryDir(), { recursive: true });
  const memory = normalizeGlobalMemory(await readJsonFile(getGlobalMemoryPath(), createEmptyGlobalMemory()));
  if (!memory.updatedAt) {
    await saveGlobalMemory(memory);
  }
  return memory;
}

async function saveGlobalMemory(memory) {
  await mkdir(getGlobalMemoryDir(), { recursive: true });
  const normalized = normalizeGlobalMemory(memory);
  await writeJsonFile(getGlobalMemoryPath(), normalized);
  return normalized;
}

function summarizeGlobalMemoryForClient(memory = {}) {
  const normalized = normalizeGlobalMemory(memory);
  return {
    profileNarrative: normalized.profileNarrative,
    issueSummaries: normalized.issueSummaries,
    completedSessions: normalized.completedSessions,
    updatedAt: normalized.updatedAt,
    lastRefreshError: normalized.lastRefreshError
  };
}

function globalMemoryProfile(memory = {}) {
  const normalized = normalizeGlobalMemory(memory);
  return {
    studentId: "global-student",
    narrative: normalized.profileNarrative || createInitialProfileNarrative(),
    totalTurns: normalized.completedSessions.length,
    updatedAt: normalized.updatedAt || ""
  };
}

function globalMemoryIssues(memory = {}) {
  return normalizeGlobalMemory(memory).issueSummaries.map((issue) => ({
    id: safeIssueId(issue.id || issue.name || "global-issue"),
    name: issue.name || "基础调试",
    occurrences: Number(issue.occurrences || 1),
    typicalMistakes: ensureArray(issue.typicalMistakes || issue.typicalMistake).slice(0, 8),
    recentCases: ensureArray(issue.recentCases || issue.latestCase).slice(0, 8),
    effectivePrompts: ensureArray(issue.effectivePrompts || issue.effectivePrompt).slice(0, 8),
    phaseStats: issue.phaseStats || {}
  }));
}

function globalConversationSummaries(memory = {}, chat = {}) {
  const completed = normalizeGlobalMemory(memory).completedSessions.map((session) => ({
    file: session.fileName,
    updatedAt: session.completedAt,
    excerpt: session.summary
  }));
  return [...completed.slice(-12), ...chatConversationSummaries(chat)];
}

async function completeLearningSession(payload = {}) {
  await ensureDataFolders();
  if (!payload.chatId) return { ok: false, error: "请先打开一个聊天。" };
  const chat = await readChat(payload.chatId);
  if (!chat) return { ok: false, error: "聊天不存在。" };
  const oldMemory = await readGlobalMemory();
  const turnContext = buildCompletionMemoryContext(payload, chat, oldMemory);
  try {
    const memoryUpdate = await generateMemoryUpdate(payload, turnContext);
    const nextMemory = mergeGlobalMemory(oldMemory, memoryUpdate, chat, payload, turnContext);
    await saveGlobalMemory(nextMemory);
    chat.learningState = normalizeLearningState({ status: "completed", currentChallengeId: "", endedReason: "learning_session_completed" }, chat.challengeState);
    chat.debugPhase = "modification";
    chat.codeSnapshot = typeof payload.code === "string" ? payload.code : String(chat.codeSnapshot || "");
    chat.summary = cleanText(memoryUpdate?.summary || chat.summary || "本次教学已完成。").slice(0, 220);
    chat.updatedAt = nextMemory.updatedAt;
    try {
      chat.metrics = buildSessionMetrics(chat);
    } catch {
      // 指标统计失败不影响教学完成主流程。
    }
    const savedChat = await saveChat(chat);
    return {
      ok: true,
      memory: summarizeGlobalMemoryForClient(nextMemory),
      chat: summarizeChat(savedChat),
      summary: memoryUpdate?.summary || "本次教学已完成，画像和知识点摘要已更新。"
    };
  } catch (error) {
    const failed = {
      ...oldMemory,
      lastRefreshError: error?.message || String(error || "全局画像更新失败"),
      updatedAt: new Date().toISOString()
    };
    await saveGlobalMemory(failed);
    return { ok: false, error: error?.message || "全局画像更新失败", memory: summarizeGlobalMemoryForClient(failed) };
  }
}

function buildCompletionMemoryContext(payload, chat, globalMemory) {
  const messages = ensureArray(chat.messages);
  const lastMessage = [...messages].reverse().find((message) => message?.response || message?.inspectResult) || {};
  const inspectResult = {
    ...(lastMessage.inspectResult || {}),
    debugPhase: "modification",
    isComplete: true,
    completionState: "solved",
    knowledgePoints: ensureArray(lastMessage.inspectResult?.knowledgePoints).length
      ? lastMessage.inspectResult.knowledgePoints
      : [{ id: "completed-debugging", name: "综合调试" }],
    evidence: ensureArray(lastMessage.inspectResult?.evidence),
    nextFocus: cleanText(lastMessage.inspectResult?.nextFocus || chat.summary || "本次教学已完成。")
  };
  return {
    mode: "debug",
    studentName: payload.studentName || "同学",
    turnId: createTurnId(Number(chat.turnCount || 0) + 1),
    turnNumber: Number(chat.turnCount || 0) + 1,
    language: payload.language || lastMessage.language || "python",
    code: payload.code || chat.codeSnapshot || "",
    errorText: payload.errorText || lastMessage.errorText || "",
    learnerNote: payload.learnerNote || "学生确认已经完成修正和复测。",
    visibleReply: lastMessage.response || "",
    hypothesisTarget: lastMessage.hypothesisTarget || null,
    challengeState: normalizeChallengeState(chat.challengeState),
    learningState: normalizeLearningState({ status: "completed", currentChallengeId: "", endedReason: "learning_session_completed" }, chat.challengeState),
    challengeConversation: Object.values(normalizeChallengeConversations(chat.challengeConversations)).flat().slice(-10),
    attachments: payload.attachments || [],
    inspectResult,
    memorySnapshot: {
      profile: globalMemoryProfile(globalMemory),
      lastPhaseOfThisFile: "modification",
      relatedIssues: globalMemoryIssues(globalMemory).slice(0, 8),
      issueCatalog: globalMemoryIssues(globalMemory),
      recentConversations: globalConversationSummaries(globalMemory, chat)
    },
    completedSession: buildCompletedSessionSummary(chat, payload),
    responseKind: "session_completion",
    completionState: "solved"
  };
}

function buildCompletedSessionSummary(chat, payload = {}) {
  const messages = ensureArray(chat.messages);
  const last = messages[messages.length - 1] || {};
  const summary = cleanText([
    `文件：${chat.boundFileName || "未知文件"}`,
    `学生最终说明：${payload.learnerNote || "学生确认完成修正和复测"}`,
    `最近问题：${last.learnerNote || ""}`,
    `导师最后回应：${last.response || ""}`
  ].filter(Boolean).join(" / ")).slice(0, 500);
  return {
    id: `${chat.id}-${Date.now()}`,
    chatId: chat.id,
    fileName: chat.boundFileName || "",
    summary,
    completedAt: new Date().toISOString()
  };
}

// 轻量实验指标：统计一次完整教学会话的耗时、轮数与学生信号，仅追加到聊天 JSON，不改动旧字段。
// 信号关键词正则与 electron/mentor.js 中的判定保持一致。
const answerSeekingSignalPattern = /(怎么改|如何改|修法|答案|直接告诉|直接给|给我代码|完整代码|改成什么|应该怎么写|帮我改)/;
const stuckSignalPattern = /(还是|仍然|不会|不懂|没看懂|又|卡住|不知道|不确定|然后呢|下一步)/;

function buildSessionMetrics(chat) {
  const messages = ensureArray(chat.messages);
  const now = new Date();
  const createdAt = new Date(chat.createdAt || now);
  const totalDurationSeconds = Number.isFinite(createdAt.getTime())
    ? Math.max(0, Math.round((now.getTime() - createdAt.getTime()) / 1000))
    : 0;
  let answerSeekingCount = 0;
  let stuckSignalCount = 0;
  const challengeTurns = new Map();
  messages.forEach((message) => {
    const note = String(message?.learnerNote || "");
    if (answerSeekingSignalPattern.test(note)) answerSeekingCount += 1;
    if (stuckSignalPattern.test(`${note} ${message?.errorText || ""}`)) stuckSignalCount += 1;
    const challengeId = cleanText(message?.challengeId || "");
    if (challengeId) {
      challengeTurns.set(challengeId, (challengeTurns.get(challengeId) || 0) + 1);
    }
  });
  // 每个定位点从激活到完成所经历的轮数：用该 challengeId 在聊天记录中出现的轮次数近似。
  const challenges = ensureArray(chat.challengeState?.challenges).map((challenge) => ({
    id: cleanText(challenge?.id || ""),
    title: cleanText(challenge?.title || "").slice(0, 100),
    status: ["locked", "active", "passed"].includes(challenge?.status) ? challenge.status : "locked",
    turns: challengeTurns.get(cleanText(challenge?.id || "")) || 0
  }));
  // 验证窗口的尝试记录（成功/失败自报），由前端 uiState 持久化，供 A/B 研究统计。
  const verificationAttempts = ensureArray(chat.uiState?.verificationAttempts).map((attempt) => ({
    at: String(attempt?.at || ""),
    exitCode: attempt?.exitCode == null || !Number.isFinite(Number(attempt.exitCode)) ? null : Number(attempt.exitCode),
    selfReport: attempt?.selfReport === "success" ? "success" : "failed",
    outputPreview: String(attempt?.outputPreview || "").slice(0, 300)
  }));
  return {
    version: 1,
    createdAt: chat.createdAt || "",
    completedAt: now.toISOString(),
    totalDurationSeconds,
    totalTurns: Number(chat.turnCount || messages.length || 0),
    challenges,
    answerSeekingCount,
    stuckSignalCount,
    verificationAttemptCount: verificationAttempts.length,
    verificationAttempts
  };
}

function mergeGlobalMemory(oldMemory, memoryUpdate, chat, payload, turnContext) {
  const now = new Date().toISOString();
  const oldNormalized = normalizeGlobalMemory(oldMemory);
  const completedSession = buildCompletedSessionSummary(chat, payload);
  const profileNarrative = cleanProfileNarrative(memoryUpdate?.profileNarrative)
    || oldNormalized.profileNarrative
    || createInitialProfileNarrative();
  return normalizeGlobalMemory({
    profileNarrative,
    issueSummaries: mergeGlobalIssueSummaries(oldNormalized.issueSummaries, memoryUpdate?.issueUpdates, turnContext),
    completedSessions: [...oldNormalized.completedSessions, completedSession].slice(-40),
    updatedAt: now,
    lastRefreshError: ""
  });
}

function mergeGlobalIssueSummaries(existing = [], incoming = [], turnContext = {}) {
  const result = new Map();
  ensureArray(existing).forEach((issue) => {
    const normalized = normalizeMemoryIssue(issue);
    result.set(issueMergeKey(normalized), normalized);
  });
  const updates = ensureArray(incoming);
  const fallbackPoints = ensureArray(turnContext.inspectResult?.knowledgePoints);
  const normalizedUpdates = updates.length ? updates : fallbackPoints.map((point) => ({
    id: point.id,
    name: point.name,
    typicalMistake: turnContext.inspectResult?.errorType,
    latestCase: turnContext.inspectResult?.nextFocus,
    effectivePrompt: turnContext.visibleReply,
    debugPhase: turnContext.inspectResult?.debugPhase
  }));
  normalizedUpdates.forEach((issue) => {
    const normalized = normalizeMemoryIssue(issue, turnContext);
    const key = issueMergeKey(normalized);
    const oldEntry = findMatchingIssueEntry(result, normalized);
    if (oldEntry) {
      result.delete(oldEntry[0]);
      result.set(issueMergeKey(oldEntry[1]), mergeOneIssue(oldEntry[1], normalized));
    } else {
      result.set(key, normalized);
    }
  });
  return [...result.values()].map(sanitizeIssueRecord);
}

function findMatchingIssueEntry(issueMap, incoming) {
  const incomingId = issueMergeKey(incoming);
  const incomingName = safeIssueId(incoming.name || "");
  for (const entry of issueMap.entries()) {
    const existing = entry[1];
    if (entry[0] === incomingId) return entry;
    if (incomingName && safeIssueId(existing.name || "") === incomingName) return entry;
  }
  return null;
}

function normalizeMemoryIssue(issue = {}, turnContext = {}) {
  const name = sanitizeIssueMemoryText(issue.name || "基础调试", "基础调试");
  const id = safeIssueId(issue.id || name);
  const debugPhase = normalizeDebugPhase(issue.debugPhase || turnContext.inspectResult?.debugPhase || "modification");
  const latestCase = issue.latestCase || issue.recentCases || turnContext.inspectResult?.nextFocus || "";
  const effectivePrompt = issue.effectivePrompt || issue.effectivePrompts || turnContext.visibleReply || "";
  return sanitizeIssueRecord({
    id,
    name,
    occurrences: Number(issue.occurrences || 1),
    typicalMistakes: mergeUnique(issue.typicalMistakes, issue.typicalMistake),
    recentCases: ensureArray(issue.recentCases || latestCase).map((item) => (
      typeof item === "object" ? item : { summary: item, at: new Date().toISOString(), debugPhase }
    )),
    effectivePrompts: mergeUnique(issue.effectivePrompts, effectivePrompt),
    phaseStats: issue.phaseStats || {
      [debugPhase]: {
        occurrences: 1,
        recentCases: latestCase ? [{ summary: latestCase, at: new Date().toISOString() }] : []
      }
    }
  });
}

function issueMergeKey(issue = {}) {
  return safeIssueId(issue.id || issue.name || "global-issue");
}

function mergeOneIssue(oldIssue, newIssue) {
  const phaseStats = mergePhaseStats(oldIssue.phaseStats, newIssue.phaseStats);
  return sanitizeIssueRecord({
    ...oldIssue,
    ...newIssue,
    id: oldIssue.id || newIssue.id,
    name: oldIssue.name || newIssue.name,
    occurrences: Number(oldIssue.occurrences || 0) + Math.max(1, Number(newIssue.occurrences || 1)),
    typicalMistakes: mergeUnique(oldIssue.typicalMistakes, newIssue.typicalMistakes).slice(-12),
    recentCases: [...ensureArray(oldIssue.recentCases), ...ensureArray(newIssue.recentCases)].slice(-12),
    effectivePrompts: mergeUnique(oldIssue.effectivePrompts, newIssue.effectivePrompts).slice(-12),
    phaseStats
  });
}

function mergePhaseStats(oldStats = {}, newStats = {}) {
  const phases = new Set([...Object.keys(oldStats || {}), ...Object.keys(newStats || {})]);
  return [...phases].reduce((result, phase) => {
    const oldPhase = oldStats?.[phase] || {};
    const newPhase = newStats?.[phase] || {};
    result[phase] = {
      occurrences: Number(oldPhase.occurrences || 0) + Number(newPhase.occurrences || 0),
      recentCases: [...ensureArray(oldPhase.recentCases), ...ensureArray(newPhase.recentCases)].slice(-8)
    };
    return result;
  }, {});
}

async function listDataFiles(categoryKey) {
  const folderPath = getDataDir(categoryKey);
  const meta = getCategoryMeta(categoryKey);
  await mkdir(folderPath, { recursive: true });
  const entries = await readdir(folderPath, { withFileTypes: true });
  const files = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && meta.extensions.includes(extname(entry.name).toLowerCase()))
      .map(async (entry) => {
        const filePath = join(folderPath, entry.name);
        const info = await stat(filePath);
        return {
          name: entry.name,
          size: info.size,
          updatedAt: info.mtimeMs
        };
      })
  );
  files.sort((a, b) => b.updatedAt - a.updatedAt);
  return { ok: true, files };
}

async function readDataFile(categoryKey, name) {
  const filePath = await safeDataPath(categoryKey, name);
  const content = await readFile(filePath, "utf-8");
  return { ok: true, name: basename(filePath), content };
}

async function saveDataFile(categoryKey, name, content) {
  const filePath = await safeDataPath(categoryKey, name);
  await writeFile(filePath, String(content ?? ""), "utf-8");
  const info = await stat(filePath);
  return {
    ok: true,
    name: basename(filePath),
    size: info.size,
    updatedAt: info.mtimeMs
  };
}

async function deleteDataFile(categoryKey, name) {
  const filePath = await safeDataPath(categoryKey, name);
  await unlink(filePath);
  return { ok: true, name: basename(filePath) };
}

function tutorialResourceCandidates(...segments) {
  return [
    join(process.resourcesPath || rootDir, ...segments),
    join(rootDir, ...segments)
  ];
}

async function firstExistingPath(candidates) {
  for (const candidate of candidates) {
    try {
      await stat(candidate);
      return candidate;
    } catch {
      // Keep looking.
    }
  }
  return "";
}

async function readTutorialIndex() {
  const filePath = await firstExistingPath(tutorialResourceCandidates("docs", tutorialIndexName));
  if (!filePath) return { ok: false, error: "未找到教程章节索引。" };
  const index = JSON.parse(await readFile(filePath, "utf-8"));
  return { ok: true, index };
}

async function openTutorialPdf(page = 1) {
  const filePath = await firstExistingPath(tutorialResourceCandidates(tutorialPdfName));
  if (!filePath) return { ok: false, error: "未找到教程 PDF 文件。" };
  const safePage = Math.max(1, Number(page) || 1);
  const url = `${pathToFileURL(filePath).href}#page=${safePage}`;
  const tutorialWindow = new BrowserWindow({
    width: 980,
    height: 860,
    title: `教程章节 - 第 ${safePage} 页`,
    parent: mainWindow || undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await tutorialWindow.loadURL(url);
  return { ok: true };
}

async function safeDataPath(categoryKey, name) {
  const folderPath = getDataDir(categoryKey);
  const meta = getCategoryMeta(categoryKey);
  const rawName = String(name || "");
  const safeName = basename(rawName);
  if (!safeName || safeName !== rawName || !meta.extensions.includes(extname(safeName).toLowerCase())) {
    throw new Error("文件名无效。");
  }
  await mkdir(folderPath, { recursive: true });
  return join(folderPath, safeName);
}

function stopProcess(proc) {
  if (!proc) return null;
  try {
    proc.kill();
  } catch {
    // The process may have already exited between UI action and IPC handling.
  }
  return null;
}

function normalizeDebugPhase(value) {
  const phase = String(value || "").toLowerCase().trim();
  return phase === "inactive" || debugPhaseKeys.includes(phase) ? phase : "observation";
}

function normalizeChallengeState(value = null) {
  if (!value || typeof value !== "object") return null;
  const challenges = ensureArray(value.challenges)
    .map((item) => ({
      id: cleanText(item?.id || ""),
      fixHintId: cleanText(item?.fixHintId || ""),
      parentId: cleanText(item?.parentId || ""),
      title: cleanText(item?.title || "选中的错误点").slice(0, 100),
      summary: cleanText(item?.summary || "").slice(0, 260),
      canonicalKey: cleanText(item?.canonicalKey || ""),
      mergeKey: cleanText(item?.mergeKey || item?.id || ""),
      status: ["locked", "active", "passed"].includes(item?.status) ? item.status : "locked",
      tutorialRef: normalizeTutorialRef(item?.tutorialRef || item?.tutorial || item?.chapterRef),
      evidence: ensureArray(item?.evidence).slice(0, 6)
    }))
    .filter((item) => item.id || item.mergeKey || item.fixHintId);
  if (!challenges.length) return null;
  const activeChallengeId = cleanText(value.activeChallengeId || "");
  return {
    challenges,
    activeChallengeId: challenges.some((item) => item.id === activeChallengeId) ? activeChallengeId : (challenges.find((item) => item.status === "active")?.id || ""),
    updatedAt: value.updatedAt || new Date().toISOString()
  };
}

function normalizeLearningState(value = null, challengeState = null) {
  if (!value || typeof value !== "object") return null;
  const status = cleanText(value.status || "");
  if (!["observation_review", "challenge_active", "verification_active", "modification_active", "completed", "ended_failed", "ended_restarted"].includes(status)) return null;
  const normalizedChallengeState = normalizeChallengeState(challengeState);
  const fallbackChallengeId = normalizedChallengeState?.activeChallengeId || "";
  return {
    status,
    currentChallengeId: cleanText(value.currentChallengeId || fallbackChallengeId),
    endedReason: cleanText(value.endedReason || ""),
    updatedAt: value.updatedAt || new Date().toISOString()
  };
}

function normalizeTutorialRef(value = null) {
  if (!value || typeof value !== "object") return null;
  return {
    id: cleanText(value.id || value.chapterId || ""),
    number: cleanText(value.number || ""),
    title: cleanText(value.title || value.chapterTitle || ""),
    pageStart: Number(value.pageStart) || 1,
    pageEnd: Number(value.pageEnd) || Number(value.pageStart) || 1,
    reason: cleanText(value.reason || "").slice(0, 160)
  };
}

function normalizeChallengeConversations(value = null) {
  if (!value || typeof value !== "object") return {};
  return Object.entries(value).reduce((result, [challengeId, turns]) => {
    const id = cleanText(challengeId);
    if (!id) return result;
    result[id] = ensureArray(turns)
      .filter((turn) => turn && typeof turn === "object")
      .map((turn) => ({
        ...turn,
        challengeId: cleanText(turn.challengeId || id)
      }));
    return result;
  }, {});
}

function normalizeChatUiState(value = {}) {
  const source = value && typeof value === "object" ? value : {};
  return {
    codeText: String(source.codeText || "").slice(-200000),
    terminalText: String(source.terminalText || "").slice(-20000),
    learnerNoteDraft: String(source.learnerNoteDraft || "").slice(0, 4000),
    inputDockCollapsed: Boolean(source.inputDockCollapsed),
    verificationAttempts: (Array.isArray(source.verificationAttempts) ? source.verificationAttempts : []).slice(-50).map((attempt) => ({
      at: String(attempt?.at || ""),
      exitCode: attempt?.exitCode == null || !Number.isFinite(Number(attempt.exitCode)) ? null : Number(attempt.exitCode),
      selfReport: attempt?.selfReport === "success" ? "success" : "failed",
      outputPreview: String(attempt?.outputPreview || "").slice(0, 300)
    }))
  };
}

function appendMessageToChallengeConversations(challengeConversations, message) {
  const challengeId = cleanText(message?.challengeId || message?.hypothesisTarget?.challengeId || "");
  if (!challengeId || message?.responseKind === "observation_mindmap") return;
  if (!challengeConversations[challengeId]) challengeConversations[challengeId] = [];
  if (challengeConversations[challengeId].some((turn) => turn.turnNumber === message.turnNumber)) return;
  challengeConversations[challengeId].push({ ...message, challengeId });
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function createTurnId(turnNumber) {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${stamp}-${String(turnNumber).padStart(3, "0")}-${suffix}`;
}

function createInitialProfileNarrative() {
  return "目前的初印象是：这位学生刚开始留下调试记录，暂时还看不出稳定模式，但适合先被引导养成一个顺序：先读报错证据，再说自己的猜想，最后只做一个最小验证。导师语气可以温和一点、节奏慢一点，用具体的小动作帮助他把注意力放回代码和报错之间的关系。";
}

function legacyProfileToNarrative(legacy = {}) {
  const habits = ensureArray(legacy.commonLearningHabits).join("；");
  const recent = ensureArray(legacy.recentTurns)
    .map((turn) => turn?.summary || "")
    .filter(Boolean)
    .slice(0, 3)
    .join("；");
  const tendency = legacy.helpSeekingTendency || "";
  const parts = [habits, recent, tendency].filter(Boolean);
  if (!parts.length) return createInitialProfileNarrative();
  return cleanProfileNarrative(`目前的画像是：${parts.join("。")}。后续导师应继续根据这些记录调整语气和提示强度，让学生先回到证据，再进行最小验证。`);
}

async function readJsonFile(filePath, fallback) {
  try {
    return JSON.parse(await readFile(filePath, "utf-8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

async function writeJsonFile(filePath, value) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf-8");
}

function compactMarkdown(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, "[代码略]")
    .replace(/^#+\s*/gm, "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanProfileNarrative(value) {
  return String(value || "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*(?:[-*]|\d+[.)、])\s+/gm, "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b(studentId|totalTurns|recentTurns|commonLearningHabits|helpSeekingTendency|recommendedScaffoldLevel)\b\s*[:：]?/gi, "")
    .trim();
}

function sanitizeIssueRecord(issue) {
  const next = { ...(issue || {}) };
  next.name = sanitizeIssueMemoryText(next.name, "基础调试");
  next.typicalMistakes = ensureArray(next.typicalMistakes)
    .map((item) => sanitizeIssueMemoryText(item))
    .filter(Boolean)
    .slice(0, 12);
  next.effectivePrompts = ensureArray(next.effectivePrompts)
    .map((item) => sanitizeIssueMemoryText(item))
    .filter(Boolean)
    .slice(0, 12);
  next.recentCases = ensureArray(next.recentCases)
    .map((item) => ({
      ...(item && typeof item === "object" ? item : {}),
      summary: sanitizeIssueMemoryText(item?.summary || item?.text || item, "本轮调试问题")
    }))
    .slice(0, 12);
  if (next.phaseStats && typeof next.phaseStats === "object") {
    next.phaseStats = Object.fromEntries(
      Object.entries(next.phaseStats).map(([phase, stats]) => [
        phase,
        {
          ...stats,
          recentCases: ensureArray(stats?.recentCases)
            .map((item) => ({
              ...(item && typeof item === "object" ? item : {}),
              summary: sanitizeIssueMemoryText(item?.summary || item?.text || item, "本轮调试阶段记录")
            }))
            .slice(0, 8)
        }
      ])
    );
  }
  return next;
}

function sanitizeIssueMemoryText(value, fallback = "") {
  let text = String(value ?? "");
  text = text
    .replace(/```[\s\S]*?```/g, " 代码片段已隐藏 ")
    .replace(/`[^`]*`/g, " 代码片段 ")
    .replace(/[A-Za-z]:\\[^\s，。；、]+/g, " 本地文件 ")
    .replace(/\b[\w.-]+\.(?:py|js|ts|html|css|java|cpp|c|json|md)\b/gi, " 文件 ")
    .replace(/https?:\/\/\S+/gi, " 链接 ");
  text = translateMemoryCodeTerms(text)
    .split(/\r?\n+/)
    .map(stripMemoryCodeFragments)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/（\s*）/g, "")
    .replace(/^[，。；：、\s-]+|[，。；：、\s-]+$/g, "")
    .trim();
  return text || fallback;
}

function translateMemoryCodeTerms(text) {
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
    [/\breturn\b/gi, "返回语句"]
  ];
  return replacements.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), text);
}

function stripMemoryCodeFragments(text) {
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

function mergeUnique(existing, incoming) {
  const values = [...ensureArray(existing), ...ensureArray(incoming)]
    .map((item) => (typeof item === "string" ? item : item?.summary || item?.text || ""))
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  return [...new Set(values)];
}

function ensureArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === "") return [];
  return [value];
}

function safeIssueId(value) {
  const raw = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return raw || `kp-${hashString(value).slice(0, 10)}`;
}

function hashString(value) {
  let hash = 5381;
  for (const char of String(value || "")) {
    hash = ((hash << 5) + hash + char.charCodeAt(0)) >>> 0;
  }
  return hash.toString(36);
}

function decodeBuffer(buffer) {
  if (!buffer || buffer.length === 0) return "";
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch (e) {
    try {
      return new TextDecoder("gbk").decode(buffer);
    } catch (err) {
      return new TextDecoder("utf-8").decode(buffer);
    }
  }
}
