from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    ListFlowable,
    ListItem,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


OUT = "docs/Socrates_Debug_Mentor_3.0_使用说明.pdf"
FONT = "SimHei"
FONT_PATH = r"C:\Windows\Fonts\simhei.ttf"


def register_fonts():
    pdfmetrics.registerFont(TTFont(FONT, FONT_PATH))


def p(text, style):
    return Paragraph(text, style)


def bullet_list(items, styles):
    return ListFlowable(
        [ListItem(p(item, styles["body"]), leftIndent=8) for item in items],
        bulletType="bullet",
        start="circle",
        leftIndent=18,
        bulletFontName=FONT,
        bulletFontSize=8,
        bulletColor=colors.HexColor("#1F4D78"),
    )


def numbered_list(items, styles):
    return ListFlowable(
        [ListItem(p(item, styles["body"]), leftIndent=8) for item in items],
        bulletType="1",
        leftIndent=18,
        bulletFontName=FONT,
        bulletFontSize=9,
    )


def make_table(headers, rows, widths, styles):
    data = [[p(h, styles["table_header"]) for h in headers]]
    for row in rows:
        data.append([p(cell, styles["table_body"]) for cell in row])
    table = Table(data, colWidths=[w * cm for w in widths], hAlign="LEFT", repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EEF5")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#0B2545")),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#C8D2DE")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    return table


def callout(title, body, styles):
    box = Table(
        [[p(f"<b>{title}</b><br/>{body}", styles["callout"])]],
        colWidths=[16.2 * cm],
        hAlign="LEFT",
    )
    box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F4F6F9")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#D8E2EE")),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return KeepTogether([box, Spacer(1, 8)])


def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setFont(FONT, 8)
    canvas.setFillColor(colors.HexColor("#6B7280"))
    canvas.drawString(2 * cm, 28.45 * cm, "Socratic Debug Mentor 3.0 使用说明")
    canvas.drawRightString(19 * cm, 1.25 * cm, f"第 {doc.page} 页")
    canvas.setStrokeColor(colors.HexColor("#DADCE0"))
    canvas.setLineWidth(0.4)
    canvas.line(2 * cm, 28.25 * cm, 19 * cm, 28.25 * cm)
    canvas.restoreState()


def build_styles():
    sample = getSampleStyleSheet()
    base = {
        "fontName": FONT,
        "wordWrap": "CJK",
        "leading": 15,
        "textColor": colors.HexColor("#111827"),
    }
    return {
        "title": ParagraphStyle(
            "TitleCN",
            parent=sample["Title"],
            fontName=FONT,
            fontSize=24,
            leading=30,
            alignment=TA_CENTER,
            textColor=colors.HexColor("#0B2545"),
            spaceAfter=8,
            wordWrap="CJK",
        ),
        "subtitle": ParagraphStyle(
            "SubtitleCN",
            parent=sample["Normal"],
            fontName=FONT,
            fontSize=11,
            leading=16,
            alignment=TA_CENTER,
            textColor=colors.HexColor("#555555"),
            spaceAfter=14,
            wordWrap="CJK",
        ),
        "h1": ParagraphStyle(
            "H1CN",
            parent=sample["Heading1"],
            fontName=FONT,
            fontSize=15,
            leading=20,
            textColor=colors.HexColor("#2E74B5"),
            spaceBefore=12,
            spaceAfter=6,
            wordWrap="CJK",
        ),
        "h2": ParagraphStyle(
            "H2CN",
            parent=sample["Heading2"],
            fontName=FONT,
            fontSize=12.5,
            leading=17,
            textColor=colors.HexColor("#1F4D78"),
            spaceBefore=8,
            spaceAfter=4,
            wordWrap="CJK",
        ),
        "body": ParagraphStyle(
            "BodyCN",
            parent=sample["BodyText"],
            **base,
            fontSize=9.8,
            spaceAfter=6,
        ),
        "table_header": ParagraphStyle(
            "TableHeaderCN",
            parent=sample["BodyText"],
            fontName=FONT,
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#0B2545"),
            wordWrap="CJK",
        ),
        "table_body": ParagraphStyle(
            "TableBodyCN",
            parent=sample["BodyText"],
            fontName=FONT,
            fontSize=8.6,
            leading=12,
            textColor=colors.HexColor("#111827"),
            wordWrap="CJK",
        ),
        "callout": ParagraphStyle(
            "CalloutCN",
            parent=sample["BodyText"],
            fontName=FONT,
            fontSize=9.3,
            leading=14,
            textColor=colors.HexColor("#1F2937"),
            wordWrap="CJK",
            alignment=TA_LEFT,
        ),
    }


def build():
    register_fonts()
    styles = build_styles()
    doc = BaseDocTemplate(
        OUT,
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=2.3 * cm,
        bottomMargin=1.8 * cm,
        title="Socratic Debug Mentor 3.0 使用说明",
        author="Socratic Debug Mentor",
    )
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="normal")
    doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=header_footer)])

    story = []
    story += [
        Spacer(1, 0.6 * cm),
        p("Socratic Debug Mentor 3.0 使用说明", styles["title"]),
        p("面向初学者编程调试训练的苏格拉底式引导工具 (v3.0.0)", styles["subtitle"]),
        callout(
            "一句话定位",
            "本应用不是替学生直接改代码的答案生成器，而是通过引入可视化脑图和四阶段调试流，把学生带回“看证据、提猜想、做验证、再修正”的推理过程，让每一次报错都变成一次可复用的调试训练。",
            styles,
        ),
    ]

    story += [p("1. 项目介绍", styles["h1"])]
    story += [
        p(
            "Socratic Debug Mentor 3.0 是一个桌面端编程学习辅助应用，适合 Python、JavaScript、C++、Java 等初学者调试场景。它通过左侧代码与终端、右侧导师对话、中央分析控制面板（问题定位脑图）、临时验证窗口和学习记录抽屉，帮助学生在遇到错误时保持主动思考。",
            styles["body"],
        ),
        bullet_list(
            [
                "核心教学目标：让学生学会把报错、输出、变量状态和代码逻辑联系起来，摆脱盲目修改。",
                "核心交互方式：导师用启发式问题引导，不直接给最终答案，绝不代替学生修改代码。",
                "可视化问题定位脑图：Socrates 3.0 标志性新特性，由 AI 脑图智能体（Mindmap Agent）分析代码和报错，将 Bug 故障点进行树状网络化呈现，指导学生掌握结构化调试思维。",
                "核心流程：观察（含脑图确认）、猜想、验证、修正四个阶段严格递进，形成推理闭环。",
                "核心产出：每轮对话会沉淀聊天记录、全局学生画像和知识点摘要，方便课后复盘与教学指导。",
            ],
            styles,
        ),
    ]

    story += [p("1.1 版本 3.1 更新说明", styles["h2"])]
    story += [
        bullet_list(
            [
                "导师语气升级（3.1）：导师回复改为苏格拉底式温和反问，通过循序渐进的提问引导学生自己完成观察、猜想、验证与修正，而不是直接指出问题所在。",
                "护栏增强（3.1）：防越狱与答案泄露的防护规则覆盖任意题目，不再限于特定示例代码，导师在任何题目下都不会被诱导直接给出完整答案。",
                "过程指标记录（3.1）：教学完成后会记录本次调试的过程指标（耗时、对话轮数、求助信号等），保存在本地供教师与研究者做教学分析。",
            ],
            styles,
        ),
    ]

    story += [p("2. 使用背景", styles["h1"])]
    story += [
        p(
            "初学者在调试代码时往往急于大范围改动或直接复制运行答案，缺乏将报错、执行现象和变量状态结合推理的习惯。本应用旨在通过思维显性化，解决初学者“看不懂报错、定位不准、盲目大改”的痛点。",
            styles["body"],
        ),
        make_table(
            ["课堂痛点", "Socrates 3.0 的对应设计"],
            [
                ["学生急着要答案", "导师坚持追问证据与判断，拒绝直接提供修复代码。"],
                ["学生没有说清目标", "观察期配合『问题定位脑图』，理清程序预期行为和当前现象。"],
                ["定位混乱盲目大改", "脑图清晰标记并锁定当前“挑战节点”，高亮显示代码定位证据链。"],
                ["猜想不可验证", "猜想期要求写成“我怀疑……因为……”的逻辑可验证陈述。"],
                ["改坏原代码文件", "验证期提供临时代码副本沙盒，在不破坏原文件的情况下做最小测试。"],
                ["反复犯同类错误", "知识点摘要用中文直观展示学生的问题画像、薄弱点与复查动作。"],
            ],
            [5.2, 10.8],
            styles,
        ),
    ]

    story += [p("3. 界面组成", styles["h1"])]
    story += [
        make_table(
            ["区域", "作用", "高效用法"],
            [
                ["代码区", "打开、编辑或新建本地代码文件。支持语法高亮一键开关。", "先保证左侧是当前待调试代码，再开启引导。"],
                ["终端区", "运行主程序，查看实际报错、输出或控制台交互输入。", "先点击“运行”程序，把真实终端输出作为定位证据。"],
                ["分析控制面板", "3.0 新增。展示 SVG 可视化『问题定位脑图』，支持缩放拖拽。", "通过脑图鸟瞰故障的全局拓扑结构，锁定当前解决的节点。"],
                ["浮动详情面板", "3.0 新增。点击脑图节点弹出，展示分析、来源证据等。", "仔细阅读“来源证据”，理解 AI 为什么把某行代码标记为嫌疑点。"],
                ["导师区", "显示苏格拉底追问、阶段指引和下一步行动建议。", "不要跳过导师追问，务必在输入框中诚实作答。"],
                ["阶段栏", "显示观察、猜想、验证、修正四个阶段的状态与推进。", "用于把控节奏，点击“确认脑图”以锁定目标并进入猜想期。"],
                ["临时验证窗口", "在原代码的独立隔离副本中做最小实验，控制台独立运行。", "只改写验证所需的最小代码，切勿在这里做整体修复。"],
                ["学习文件抽屉", "配置 API 模型、选择界面风格主题、查看全局画像及摘要。", "下课前通过侧边栏的“知识点摘要”复盘自己的高频错误模式。"],
            ],
            [2.4, 6.8, 6.8],
            styles,
        )
    ]

    story += [p("4. 核心亮点：问题定位脑图 (v3.0)", styles["h1"])]
    story += [
        p(
            "Socrates 3.0 的『问题定位脑图』是引导的核心枢纽。在观察期，Mindmap Agent 会在后台启动并分析学生的输入，在界面中央生成可视化语义树：",
            styles["body"],
        ),
        bullet_list(
            [
                "无极缩放与平移：在 SVG 画布上可以通过滚轮进行放大（+）、缩小（-）、拖拽平移，或点击（🎯）一键重置视角。提供全屏查看模式，避免小屏幕视线受阻。",
                "挑战节点与状态：脑图节点会作为调试练习的定位挑战点（Challenge）。随着调试流程的推移，节点的边框与颜色会根据当前状态更新（灰色为未解决，呼吸黄为定位中，绿色为已修复）。",
                "浮动详情卡：点击任意脑图节点可展开右侧的悬浮框，阅读由智能体分析出的『节点类型』、『描述与分析』、『合并别名』及『来源证据』，代码中对应的物理行号或变量表现会作为证据高亮。",
                "确认脑图解锁后续：学生在分析完脑图、明确目标后，点击“确认脑图，开始定位练习”按钮，即可由观察阶段解锁进入猜想阶段。",
            ],
            styles,
        ),
    ]

    story += [p("5. 四阶段调试流程", styles["h1"])]
    story += [
        make_table(
            ["阶段", "学生要做什么", "进入下一步的标志 / 动作"],
            [
                ["观察", "运行主程序，说清程序目标，提供真实报错，分析并阅读定位脑图。", "点击“确认脑图，开始定位练习”按钮，锁定挑战点。"],
                ["猜想", "针对锁定节点写一句可验证判断，例如“我怀疑问题在循环条件，因为输出少算了一项”。", "猜想足够明确，能够用于设计最小实验。"],
                ["验证", "在临时验证窗口中修改并运行副本，观察输出是否符合或反驳猜想。", "在控制台结束运行，并点击“我认为符合预期”或“记录验证问题”。"],
                ["修正", "回到主编辑器修改原代码，运行主程序复测，通过后点击确认。", "主程序输出完全符合预期，AI 增量更新脑图并将节点标记为绿色。"],
            ],
            [2.2, 7.2, 6.6],
            styles,
        ),
        callout(
            "核心调试原则",
            "四个阶段必须逐级前进。严禁在观察不清楚时乱猜，更严禁在没有明确猜想时盲目修改原代码。只有遵循“观察 -> 猜想 -> 验证 -> 修正”才能建立起扎实的调试习惯。",
            styles,
        ),
    ]

    story += [p("6. 快速开始", styles["h1"])]
    story += [
        numbered_list(
            [
                "启动应用。首次运行时系统会贴心引导您输入姓名，以便提供个性化交流。您可以在“设置面板”随时更改此名字。",
                "选择界面风格。点击右上角设置，Socrates 3.0 提供了四种精美主题：极简明亮（Light）、深邃暗蓝（Default）、梦幻极光紫（Purple）与赛博霓虹绿（Cyber），可根据您的光线环境随意切换。",
                "配置 API 模型。默认已预设 DeepSeek 服务。如需使用其他模型，选择“自定义模型”并填写 API 服务、Model ID、Key、Base URL 等配置项。",
                "点击左侧“打开文件”导入您的待调试代码，或者直接在代码框中贴入代码。",
                "点击“运行”按钮，在终端中得到执行输出或报错信息。",
                "在右下方输入框写下观察报告（目标是什么、目前现象是什么），点击“开始引导”。",
                "此时中央分析区将生成『问题定位脑图』。点击节点阅读证据分析，思考清晰后点击『确认脑图，开始定位练习』锁定节点。",
                "按指引写下具体的猜想，获得导师首肯后进入“临时验证窗口”做隔离测试。",
                "测试完成后根据情况点击“符合预期”或“记录问题”，然后回到主文件修改并运行复测，直至解决问题。",
            ],
            styles,
        )
    ]

    story += [p("7. 界面风格与主题选择", styles["h1"])]
    story += [
        p(
            "Socrates 3.0 极大优化了视觉体验，提供四种截然不同的个性化主题，均可在侧边栏抽屉的“界面风格”选项中一键切换，并支持亮暗光线下自动调整：",
            styles["body"],
        ),
        make_table(
            ["主题名称", "设计基调", "适用场景"],
            [
                ["极简明亮 (默认)", "柔和高亮的白底灰字，蓝灰色点缀，保护视力。", "白天的课堂教学或强光环境。"],
                ["深邃暗蓝", "高雅的深蓝色底、浅蓝文字与霓虹指示灯线，充满沉浸感。", "暗光学习室或习惯暗色系的开发者。"],
                ["梦幻极光紫", "神秘深沉的极光紫背景，配以柔和渐变的薰衣草紫节点。", "富有个性的视觉创造，放松眼部压力。"],
                ["赛博霓虹绿", "赛博朋克风的荧光绿和深灰，极客科技感十足。", "夜间沉浸式极客编码调试。"],
            ],
            [3.2, 7.0, 6.0],
            styles,
        ),
    ]

    story += [p("8. 模型配置说明", styles["h1"])]
    story += [
        p(
            "版本 3.0 精简了模型选择层级，主要分为 DeepSeek 默认模型和自定义模型两类，并配备了高级配置面板，可以便捷地填写 API 地址与全局代理：",
            styles["body"],
        ),
        make_table(
            ["选项", "支持场景", "必须填写的项"],
            [
                ["DeepSeek (默认)", "系统内置预设好的 DeepSeek 极速调用方式。", "仅需 API Key；可填代理。"],
                ["自定义模型", "支持标准 OpenAI 格式接口、Gemini、Anthropic、阿里通义千问等。", "API 服务类型、Model ID、API Key、Base URL；可填代理。"],
            ],
            [3.0, 6.3, 6.7],
            styles,
        ),
        callout(
            "代理配置小贴士",
            "如果局域网内有代理服务器限制（如高校机房），可在高级配置的“代理 URL”中填写如 http://127.0.0.1:7897，以保证 AI 服务的连通性。",
            styles,
        ),
    ]

    story += [p("9. 临时验证窗口 (Sandbox)", styles["h1"])]
    story += [
        p(
            "猜想通过后进入的临时验证窗口在后台复制了一份代码副本。这是一个可以让学生随意尝试的纯净沙盒环境：",
            styles["body"],
        ),
        bullet_list(
            [
                "代码修改无压力：支持学生随意插入 print、缩减测试范围或屏蔽不相干的代码块，不会弄乱原始源文件。",
                "控制台独立输入输出：独立进程运行，在代码包含 `input()` 等交互语句时，控制台完美支持回车输入进行互动。",
                "我认为符合预期：只有当学生在沙盒中至少成功运行了一次且进程无报错退出后，该成功按钮才会被解锁，防止随意跳过。",
                "失败退回：如验证失败，学生需要记录错误现象，系统会退回猜想期供学生进行二次思考。",
            ],
            styles,
        ),
    ]

    story += [p("10. 学习记录与知识点摘要", styles["h1"])]
    story += [
        p(
            "应用的学习轨迹存储在本地 `student-memory` 中。在右侧“设置与学习文件”的抽屉内，有两个主要的画像面板：",
            styles["body"],
        ),
        make_table(
            ["学习档案类型", "主要用途与呈现形式"],
            [
                ["学生画像 (Profile)", "AI 自动生成该生的调试行为习惯总结、能力水平评估和学习风格倾向（如是否急躁、是否善于观察）。"],
                ["知识点摘要 (Issues)", "归纳该生近期遇到的核心语法障碍、逻辑盲区（如循环边界条件错误），并给出针对性的下一步检查清单。"],
            ],
            [3.5, 12.7],
            styles,
        ),
    ]

    story += [p("11. 常见问题 FAQ", styles["h1"])]
    story += [
        make_table(
            ["遇到的问题", "排查与解决方法"],
            [
                ["模型连接不上/报错", "请检查 API Key 拼写、Base URL 的斜杠格式，或在高级设置中配置/关闭代理 URL。"],
                ["中间看不到脑图", "脑图必须在『观察期』学生输入具体报错和目标后才会被 AI 智能体生成。若刚开始运行还没有提问，请点击“开始引导”。"],
                ["确认脑图按钮是灰色的/没有", "需要等待导师对您的观察结果给出第一次回应，且脑图加载完成后，阶段栏的“确认脑图”挑战按钮才会完全亮起。"],
                ["在临时窗口怎么输入数据", "验证控制台是完全交互式的，当您的代码需要读取键盘输入时，直接在控制台中键入并按下 Enter 键即可。"],
                ["摘要里为什么没有我的代码", "这是为了防止学生死记硬背代码答案。摘要侧重于提炼认知盲区，促使学生将经验泛化到其他题目中。"],
            ],
            [4.5, 11.7],
            styles,
        )
    ]

    story += [p("12. 推荐课堂教学应用流程", styles["h1"])]
    story += [
        make_table(
            ["时间分配", "建议的教学组织形式"],
            [
                ["10 分钟", "教师演示：在投影仪前演示一次完整的 Socrates 3.0 调试流程（运行、观察脑图、确认挑战、猜想、沙盒验证、修正）。"],
                ["20 分钟", "学生实操：学生自行调试带 Bug 的任务，教师巡视，强制要求学生先看脑图再做答。"],
                ["10 分钟", "同伴教学：学生两人一组，互相打开侧边栏阅读对方的“知识点摘要”，口头交流高频报错模式。"],
                ["5 分钟", "教师总结：表扬证据链最清晰、推理步数最少的同学，重申先观察再动手的理念。"],
            ],
            [2.4, 13.6],
            styles,
        ),
        callout(
            "寄语教师与同学",
            "Socrates 3.0 的核心价值是把传统“单调漫长”的代码排障过程，转换为可视化、结构化、可独立验证的思维训练游戏。祝每位同学都能成长为出色的问题解决者！",
            styles,
        ),
    ]

    doc.build(story)
    print(OUT)


if __name__ == "__main__":
    build()
