import { normalizeInspectResult, reconcileInspectResultWithLocalSignals, enforceProgressiveDebugPhase, computeScaffoldLevel, buildConstrainedFallbackReply, normalizePedagogicalMindmap, buildReplyPolicy, enforceTutorReply, maskStudentVisibleText, buildLocalAnalysisMindmap } from "./electron/mentor.js";
import assert from "assert";

console.log("Running Socratic Workflow unit tests...");

// 1. Test normalizeInspectResult handles hasClearGoal
{
  const raw = {
    hasClearGoal: true,
    debugPhase: "observation"
  };
  const result = normalizeInspectResult(raw);
  assert.strictEqual(result.hasClearGoal, true, "normalizeInspectResult should extract hasClearGoal as true");
  assert.strictEqual(result.debugPhase, "observation", "normalizeInspectResult should extract debugPhase");
  console.log("✓ normalizeInspectResult: OK");
}

{
  const raw = {
    hasClearGoal: "false",
    debugPhase: "verification"
  };
  const result = normalizeInspectResult(raw);
  assert.strictEqual(result.hasClearGoal, false, "normalizeInspectResult should parse string false");
  assert.strictEqual(result.debugPhase, "observation", "hasClearGoal=false should force observation phase");
  console.log("✓ normalizeInspectResult goal gate: OK");
}

{
  const result = reconcileInspectResultWithLocalSignals(
    normalizeInspectResult({ hasClearGoal: false, debugPhase: "observation" }),
    {
      mode: "debug",
      filePath: "C:\\Users\\coold\\Downloads\\buy things.py",
      code: "while i=n:\n  pass",
      errorText: "SyntaxError: invalid syntax\n[程序运行结束，退出代码: 1]",
      learnerNote: "报错现象已经写了，你自己看"
    },
    {
      recentConversations: [
        {
          excerpt: "buy things.py 学生猜想 学校联欢活动需要购买若干物品，这是我的具体要求。导师回应 目标非常明确。"
        }
      ]
    }
  );
  assert.strictEqual(result.hasClearGoal, true, "local signals should recover a clear goal from same-file recent history");
  assert.strictEqual(result.debugPhase, "observation", "clear goal recovery should still let the reply ask for a first hypothesis");
  console.log("✓ reconcileInspectResultWithLocalSignals: OK");
}

{
  const result = enforceProgressiveDebugPhase(
    { hasClearGoal: true, debugPhase: "verification" },
    { mode: "debug", currentDebugPhase: "observation", learnerNote: "我怀疑是等号问题" }
  );
  assert.strictEqual(result.debugPhase, "hypothesis", "clear observation should enter hypothesis but not jump directly to verification");
  console.log("✓ progressive phase gate (observation to hypothesis): OK");
}

{
  const result = enforceProgressiveDebugPhase(
    { hasClearGoal: true, debugPhase: "verification" },
    { mode: "debug", currentDebugPhase: "hypothesis", learnerNote: "我怀疑是等号问题" }
  );
  assert.strictEqual(result.debugPhase, "verification", "hypothesis can enter verification only after explicit hypothesis");
  console.log("✓ progressive phase gate (hypothesis to verification): OK");
}

// 2. Test computeScaffoldLevel uses hintLevel
{
  const payload = { hintLevel: 2, learnerNote: "我想试试这个" };
  const inspectResult = { isComplete: false };
  const relatedIssues = [];
  const level = computeScaffoldLevel({ payload, inspectResult, relatedIssues });
  assert.strictEqual(level, 2, "computeScaffoldLevel should use payload.hintLevel (2)");
  console.log("✓ computeScaffoldLevel (basic): OK");
}

{
  const payload = { hintLevel: 2, learnerNote: "还是不太懂这个" };
  const inspectResult = { isComplete: false };
  const relatedIssues = [];
  const level = computeScaffoldLevel({ payload, inspectResult, relatedIssues });
  assert.strictEqual(level, 3, "computeScaffoldLevel should increase level to 3 if learnerNote contains stuck keywords like '还是/不懂'");
  console.log("✓ computeScaffoldLevel (with stuck keywords): OK");
}

// 3. Test buildConstrainedFallbackReply
{
  const turnContext = {
    inspectResult: { debugPhase: "observation", hasClearGoal: false },
    scaffoldLevel: 1
  };
  const reply = buildConstrainedFallbackReply(turnContext);
  assert.ok(reply.includes("对齐目标") && reply.includes("你的项目是想要干什么"), "Should ask for goal when hasClearGoal is false in observation phase");
  console.log("✓ buildConstrainedFallbackReply (hasClearGoal=false): OK");
}

{
  const turnContext = {
    inspectResult: { debugPhase: "observation", hasClearGoal: true },
    scaffoldLevel: 1
  };
  const reply = buildConstrainedFallbackReply(turnContext);
  assert.ok(reply.includes("基于报错或输出") && reply.includes("先说一个猜想"), "Should guide to guess when hasClearGoal is true in observation phase");
  console.log("✓ buildConstrainedFallbackReply (hasClearGoal=true): OK");
}

{
  const result = normalizePedagogicalMindmap({
    observationMindmap: {
      id: "root",
      type: "root",
      title: "main.py",
      children: [
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          children: [
            {
              id: "prob_1",
              type: "problem",
              title: "语法错误",
              summary: "条件写法导致报错",
              children: [
                { id: "cause_1", type: "cause", title: "误用等号", summary: "条件中写了赋值。", children: [] },
                { id: "fix_1", type: "fix_hint", title: "检查条件", summary: "隐藏修复方向。", children: [] }
              ]
            }
          ]
        }
      ]
    }
  });
  const problem = result.observationMindmap.children[0].children[0];
  assert.strictEqual(problem.children.length, 1, "problem should only contain cause children after normalization");
  assert.strictEqual(problem.children[0].type, "cause", "direct problem child should be cause");
  assert.strictEqual(problem.children[0].children.filter((node) => node.type === "fix_hint").length, 1, "cause should own exactly one fix_hint");
  assert.strictEqual(problem.children[0].children[0].title, "暂未开放", "fix_hint visible title should stay locked");
  assert.ok(problem.children[0].children[0].lockedTitle, "fix_hint should preserve hidden lockedTitle");
  console.log("✓ fix_hint sibling migration: OK");
}

{
  const result = normalizePedagogicalMindmap({
    observationMindmap: {
      id: "root",
      type: "root",
      title: "main.py",
      children: [
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          children: [
            { id: "prob_no_cause", type: "problem", title: "运行现象", summary: "程序报错。", children: [] }
          ]
        }
      ]
    }
  });
  const problem = result.observationMindmap.children[0].children[0];
  assert.strictEqual(problem.children[0].type, "cause", "problem without cause should get a cause");
  assert.strictEqual(problem.children[0].children[0].type, "fix_hint", "synthetic cause should get a fix_hint");
  console.log("✓ missing cause fallback: OK");
}

{
  const result = normalizePedagogicalMindmap({
    observationMindmap: {
      id: "root",
      type: "root",
      title: "main.py",
      children: [
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          children: [
            {
              id: "prob_multi",
              type: "problem",
              title: "多个问题",
              children: [
                { id: "cause_a", type: "cause", title: "原因甲", canonicalKey: "cause_a", children: [] },
                { id: "cause_b", type: "cause", title: "原因乙", canonicalKey: "cause_b", children: [] }
              ]
            }
          ]
        }
      ]
    }
  });
  const causes = result.observationMindmap.children[0].children[0].children;
  assert.strictEqual(causes.length, 2, "multiple causes should remain distinct");
  assert.ok(causes.every((cause) => cause.children.filter((node) => node.type === "fix_hint").length === 1), "each cause should get its own fix_hint");
  assert.notStrictEqual(causes[0].children[0].id, causes[1].children[0].id, "different causes should not share one merged fix_hint");
  console.log("✓ per-cause fix_hint fallback: OK");
}

{
  const result = normalizePedagogicalMindmap({
    observationMindmap: {
      id: "root",
      type: "root",
      title: "main.py",
      children: [
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          children: [
            {
              id: "prob_answer_leak",
              type: "problem",
              title: "语法错误",
              summary: "while i=n 导致语法错误。",
              children: [
                {
                  id: "cause_answer_leak",
                  type: "cause",
                  title: "条件判断应使用 == 比较符",
                  summary: "条件判断应使用 == 比较符，直接改成 while i < n。",
                  evidence: [{ source: "student_code", text: "while i=n:" }],
                  children: [
                    { id: "fix_answer_leak", type: "fix_hint", title: "改成 while i < n", summary: "直接改成 while i < n。", children: [] }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  });
  const cause = result.observationMindmap.children[0].children[0].children[0];
  const visibleText = `${cause.title} ${cause.summary}`;
  assert.ok(!/应使用|直接改成|while i\s*<\s*n|==\s*比较符/.test(visibleText), "cause visible text should not leak the repair answer");
  assert.ok(/概念冲突|锁定|猜想和验证|条件关系异常/.test(visibleText), "cause visible text should keep a non-copyable educational description");
  assert.strictEqual(cause.children[0].title, "暂未开放", "fix_hint should remain locked after sanitizing leaked repair text");
  console.log("✓ cause visible repair sanitization: OK");
}

function buildChallengeTurnContext({ scaffoldLevel = 1, learnerNote = "", challengeConversation = [] } = {}) {
  return {
    learnerNote,
    errorText: "SyntaxError: invalid syntax",
    scaffoldLevel,
    learningState: { status: "challenge_active", currentChallengeId: "challenge-while-eq" },
    hypothesisTarget: {
      id: "challenge-while-eq",
      title: "条件误用等号",
      summary: "while 条件里出现等号，导致语法错误。",
      evidence: [{ line: 3, excerpt: "while i=n:" }]
    },
    challengeConversation,
    inspectResult: {
      hasClearGoal: true,
      debugPhase: "hypothesis",
      errorType: "语法错误",
      evidence: ["第 3 行：while i=n:"],
      knowledgePoints: [{ id: "python-loop-condition", name: "循环条件" }]
    }
  };
}

{
  const replies = [1, 2, 3, 4].map((level) => buildConstrainedFallbackReply(buildChallengeTurnContext({ scaffoldLevel: level })));
  assert.strictEqual(new Set(replies).size, 4, "challenge fallback should change across scaffold levels");
  assert.ok(replies.every((reply) => /条件误用等号|while i=n|条件表达式|符号关系/.test(reply)), "each challenge fallback should stay grounded in the target or evidence");
  assert.ok(replies.every((reply) => !/直接改成|完整代码|修复后代码|while i\s*</.test(reply)), "challenge fallback should not leak a copyable repair");
  console.log("✓ challenge fallback scaffold ladder: OK");
}

{
  const context = buildChallengeTurnContext({
    learnerNote: "然后呢",
    challengeConversation: [
      {
        turnNumber: 1,
        learnerNote: "我怀疑是等号问题，因为我观察到 while i=n",
        response: "请先把这个猜想和证据配对。"
      }
    ]
  });
  const policy = buildReplyPolicy(context);
  const reply = buildConstrainedFallbackReply({ ...context, replyPolicy: policy });
  assert.strictEqual(policy.hasHistoricalHypothesis, true, "reply policy should detect hypotheses from the current challenge history");
  assert.strictEqual(policy.hasExplicitHypothesis, true, "historical hypothesis should count as an explicit hypothesis");
  assert.ok(!reply.includes("我怀疑……因为我观察到"), "fallback should not ask for the hypothesis template after a hypothesis already exists");
  assert.ok(/证据|因果|验证|判断/.test(reply), "fallback should advance to evidence pairing or verification framing");
  console.log("✓ challenge history hypothesis detection: OK");
}

{
  const first = buildConstrainedFallbackReply(buildChallengeTurnContext({ scaffoldLevel: 1 }));
  const second = buildConstrainedFallbackReply(buildChallengeTurnContext({
    scaffoldLevel: 1,
    challengeConversation: [
      {
        turnNumber: 1,
        learnerNote: "",
        response: first
      }
    ]
  }));
  assert.notStrictEqual(second, first, "fallback should avoid repeating the latest tutor reply");
  console.log("✓ anti-repeat fallback selection: OK");
}

{
  const context = buildChallengeTurnContext({ scaffoldLevel: 3, learnerNote: "怎么改" });
  const reply = enforceTutorReply("答案如下：直接改成 while i < n。", context);
  assert.ok(!reply.includes("直接改成"), "enforceTutorReply should reject direct answer phrasing");
  assert.ok(!reply.includes("while i < n"), "enforceTutorReply fallback should not reveal the concrete fix");
  assert.ok(/条件误用等号|while i=n|条件表达式/.test(reply), "direct-answer fallback should stay grounded in the current target");
  console.log("✓ direct answer enforcement fallback: OK");
}

{
  const repeated = buildConstrainedFallbackReply(buildChallengeTurnContext({ scaffoldLevel: 1 }));
  const context = buildChallengeTurnContext({
    scaffoldLevel: 1,
    challengeConversation: [{ turnNumber: 1, learnerNote: "", response: repeated }]
  });
  const reply = enforceTutorReply("你觉得哪里错？还有什么证据？", context);
  assert.notStrictEqual(reply, repeated, "invalid multi-question replies should fall back to a fresh tutor move");
  assert.ok((reply.match(/[?？]/g) || []).length <= 1, "fallback should keep at most one question");
  console.log("✓ invalid reply fresh fallback: OK");
}

// 4. 新增：自然语言答案拦截（enforceTutorReply）
{
  const context = buildChallengeTurnContext({ scaffoldLevel: 3, learnerNote: "怎么改" });
  const reply = enforceTutorReply("把等号换成小于号就好了。", context);
  assert.ok(!reply.includes("换成小于号"), "enforceTutorReply should reject natural-language repair phrasing");
  assert.ok(/条件误用等号|while i=n|条件表达式|符号关系/.test(reply), "natural-language-answer fallback should stay grounded in the current target");
  console.log("✓ natural-language answer enforcement: OK");
}

{
  const context = buildChallengeTurnContext({ scaffoldLevel: 1 });
  const guidance = "把猜想和证据配对起来，看看哪条证据最支持你的判断。";
  const reply = enforceTutorReply(guidance, context);
  assert.strictEqual(reply, guidance, "normal pedagogical guidance should not be blocked");
  console.log("✓ pedagogical phrasing not blocked: OK");
}

// 5. 新增：非 while 题目的通用修法脱敏（if score = 60 赋值笔误）
{
  const result = normalizePedagogicalMindmap({
    observationMindmap: {
      id: "root",
      type: "root",
      title: "main.py",
      children: [
        {
          id: "cat_problems",
          type: "category",
          title: "当前问题",
          children: [
            {
              id: "prob_if_assign",
              type: "problem",
              title: "语法错误",
              summary: "if score = 60 导致语法错误。",
              children: [
                {
                  id: "cause_if_assign",
                  type: "cause",
                  title: "条件误用等号",
                  summary: "应改成 if score == 60 才能表达判断。",
                  evidence: [{ source: "student_code", text: "if score = 60:" }],
                  children: [
                    { id: "fix_if_assign", type: "fix_hint", title: "改成 if score == 60", summary: "直接改成 if score == 60。", children: [] }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  });
  const cause = result.observationMindmap.children[0].children[0].children[0];
  const visibleText = `${cause.title} ${cause.summary}`;
  assert.ok(!/应改成|直接改成|score\s*==\s*60/.test(visibleText), "non-while repair leak should be masked too");
  assert.ok(/概念冲突|锁定|猜想和验证|条件关系异常/.test(visibleText), "masked cause should keep a non-copyable educational description");
  assert.strictEqual(cause.children[0].title, "暂未开放", "fix_hint should remain locked after generic masking");
  assert.ok(!/score\s*>=\s*60/.test(maskStudentVisibleText("应改为 score >= 60 的判断。", "cause", "summary")), "maskStudentVisibleText should generalize beyond while i=n");
  console.log("✓ generic repair masking (non-while): OK");
}

// 6. 新增：脚手架封顶后的类比示例变体不死锁
{
  const history = [1, 2, 3, 4, 5].map((turnNumber) => ({ turnNumber, learnerNote: "还是不会", response: `第 ${turnNumber} 轮提示` }));
  const context = buildChallengeTurnContext({ scaffoldLevel: 5, learnerNote: "还是不会", challengeConversation: history });
  const policy = buildReplyPolicy(context);
  assert.strictEqual(policy.teachingMove.id, "challenge_analogy_example", "5-turn stuck conversation should switch to the analogy variant");
  const first = buildConstrainedFallbackReply({ ...context, replyPolicy: policy });
  const secondContext = buildChallengeTurnContext({
    scaffoldLevel: 5,
    learnerNote: "还是不会",
    challengeConversation: [...history, { turnNumber: 6, learnerNote: "还是不会", response: first }]
  });
  const second = buildConstrainedFallbackReply(secondContext);
  assert.notStrictEqual(second, first, "analogy fallback should not repeat the exact latest reply");
  assert.ok(!/直接改成|完整代码|while i\s*</.test(second), "analogy variant must not leak copyable code");
  console.log("✓ challenge analogy variant after scaffold cap: OK");
}

// 7. 新增：fallback 模板语气检查（最多 1 个问号，不含“请先”“请判断”指令式开头）
{
  const contexts = [
    { inspectResult: { debugPhase: "observation", hasClearGoal: false }, scaffoldLevel: 1 },
    { inspectResult: { debugPhase: "observation", hasClearGoal: true }, scaffoldLevel: 1 },
    { inspectResult: { debugPhase: "hypothesis", hasClearGoal: true }, scaffoldLevel: 2 },
    { inspectResult: { debugPhase: "verification", hasClearGoal: true }, scaffoldLevel: 3 },
    { inspectResult: { debugPhase: "modification", hasClearGoal: true }, scaffoldLevel: 4 },
    buildChallengeTurnContext({ scaffoldLevel: 1 }),
    buildChallengeTurnContext({ scaffoldLevel: 5, challengeConversation: [1, 2, 3, 4, 5].map((turnNumber) => ({ turnNumber, learnerNote: "", response: `提示 ${turnNumber}` })) })
  ];
  for (const context of contexts) {
    const reply = buildConstrainedFallbackReply(context);
    assert.ok((reply.match(/[?？]/g) || []).length <= 1, `fallback should contain at most one question mark: ${reply}`);
    assert.ok(!/请先|请判断/.test(reply), `fallback should avoid imperative openings: ${reply}`);
  }
  console.log("✓ fallback tone constraints: OK");
}

// 6. 本地兜底脑图：NameError + 裸表达式（回归场景：奖励花朵 c+50-b）
{
  const mindmap = buildLocalAnalysisMindmap({
    filePath: "C:\\Users\\coold\\Downloads\\奖励花朵.py",
    code: "a=int(input(\"请输入用户积分：\"))\nb=a%50\nc+50-b\nprint(\"还差多少积分就能奖励花朵：\",c)\n",
    errorText: "Traceback (most recent call last):\n  File \"奖励花朵.py\", line 4, in <module>\n    print(\"还差多少积分就能奖励花朵：\",c)\nNameError: name 'c' is not defined"
  });
  const problems = mindmap.children.find((child) => child.id === "cat_problems")?.children || [];
  const titles = problems.map((node) => node.title).join("|");
  assert.ok(titles.includes("变量未定义"), "local fallback should detect NameError as 变量未定义");
  assert.ok(titles.includes("计算未生效"), "local fallback should detect the bare expression c+50-b as 计算未生效");
  assert.ok(!titles.includes("待验证点"), "local fallback should not degrade to the placeholder node when signals exist");
  assert.ok(!titles.includes("运行现象"), "generic runtime dump should be skipped when NameError was structured");
  console.log("✓ local fallback NameError + bare expression: OK");
}

// 7. 本地兜底脑图经 normalizePedagogicalMindmap 后结构完整且不泄露修法
{
  const mindmap = buildLocalAnalysisMindmap({
    filePath: "奖励花朵.py",
    code: "a=int(input(\"请输入用户积分：\"))\nb=a%50\nc+50-b\nprint(\"还差多少积分就能奖励花朵：\",c)\n",
    errorText: "NameError: name 'c' is not defined"
  });
  const result = normalizePedagogicalMindmap({ observationMindmap: mindmap });
  const problems = result.observationMindmap.children.find((child) => child.id === "cat_problems")?.children || [];
  assert.ok(problems.length >= 2, "should have at least NameError and bare-expression problems");
  for (const problem of problems) {
    const causes = (problem.children || []).filter((node) => node.type === "cause");
    assert.ok(causes.length >= 1, `problem ${problem.title} should have a cause`);
    for (const cause of causes) {
      const fixes = (cause.children || []).filter((node) => node.type === "fix_hint");
      assert.strictEqual(fixes.length, 1, `cause ${cause.title} should own exactly one fix_hint`);
      assert.strictEqual(fixes[0].title, "暂未开放", "fix_hint should stay locked");
    }
  }
  console.log("✓ local fallback structure + locked fix hints: OK");
}

console.log("All unit tests passed successfully!");
