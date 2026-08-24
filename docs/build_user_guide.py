from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor


OUT = "docs/Socrates_Debug_Mentor_2.6_使用说明.docx"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_text(cell, text, bold=False, color=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    run = p.add_run(text)
    run.bold = bold
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    run.font.size = Pt(9.5)
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def style_run(run, size=None, bold=None, color=None):
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def add_para(doc, text="", style=None, bold_prefix=None):
    p = doc.add_paragraph(style=style)
    p.paragraph_format.line_spacing = 1.18
    p.paragraph_format.space_after = Pt(6)
    if bold_prefix and text.startswith(bold_prefix):
        r1 = p.add_run(bold_prefix)
        style_run(r1, bold=True, color="1F4D78")
        r2 = p.add_run(text[len(bold_prefix):])
        style_run(r2)
    else:
        r = p.add_run(text)
        style_run(r)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.12
        r = p.add_run(item)
        style_run(r, size=10)


def add_numbered(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Number")
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.12
        r = p.add_run(item)
        style_run(r, size=10)


def add_heading(doc, text, level=1):
    p = doc.add_heading(level=level)
    p.paragraph_format.space_before = Pt(12 if level == 1 else 8)
    p.paragraph_format.space_after = Pt(5)
    run = p.add_run(text)
    style_run(run, size=16 if level == 1 else 13, bold=True, color="2E74B5" if level == 1 else "1F4D78")
    return p


def add_note(doc, title, body):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(6.2)
    cell = table.cell(0, 0)
    set_cell_shading(cell, "F4F6F9")
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(title)
    style_run(r, size=10.5, bold=True, color="1F4D78")
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    p2.paragraph_format.line_spacing = 1.15
    r2 = p2.add_run(body)
    style_run(r2, size=9.5)
    doc.add_paragraph()


def add_table(doc, headers, rows, widths=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    table.autofit = False
    if widths:
        for idx, width in enumerate(widths):
            table.columns[idx].width = Inches(width)
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, "E8EEF5")
        set_cell_text(cell, header, bold=True, color="0B2545")
    for row in rows:
        cells = table.add_row().cells
        for i, text in enumerate(row):
            set_cell_text(cells[i], text)
    doc.add_paragraph()
    return table


def setup_document():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.85)
    section.bottom_margin = Inches(0.85)
    section.left_margin = Inches(0.85)
    section.right_margin = Inches(0.85)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.font.size = Pt(10.5)

    for name, size, color in [
        ("Heading 1", 16, "2E74B5"),
        ("Heading 2", 13, "1F4D78"),
        ("Heading 3", 11.5, "1F4D78"),
    ]:
        style = styles[name]
        style.font.name = "Microsoft YaHei"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)

    return doc


def build():
    doc = setup_document()

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(2)
    r = title.add_run("Socratic Debug Mentor 2.6 使用说明")
    style_run(r, size=24, bold=True, color="0B2545")

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_after = Pt(14)
    r = subtitle.add_run("面向初学者编程调试训练的苏格拉底式引导工具")
    style_run(r, size=12, color="555555")

    add_note(
        doc,
        "一句话定位",
        "本应用不是替学生直接改代码的答案生成器，而是把学生带回“看证据、提猜想、做验证、再修正”的调试过程，让每一次报错都变成一次可复用的推理训练。",
    )

    add_heading(doc, "1. 项目介绍")
    add_para(
        doc,
        "Socratic Debug Mentor 是一个桌面端编程学习辅助应用，适合 Python、JavaScript、C++、Java 等初学者调试场景。它通过左侧代码与终端、右侧导师对话、临时验证窗口和学习记录抽屉，帮助学生在遇到错误时保持主动思考。",
    )
    add_bullets(
        doc,
        [
            "核心教学目标：让学生学会把报错、输出、变量状态和代码逻辑联系起来。",
            "核心交互方式：导师用问题引导，而不是直接给最终答案或完整修复代码。",
            "核心流程：观察、猜想、验证、修正四个阶段递进，避免学生跳过推理过程。",
            "核心产出：每轮对话会沉淀聊天记录、学生画像和知识点摘要，方便复盘。",
        ],
    )

    add_heading(doc, "1.1 版本 3.1 更新说明", level=2)
    add_bullets(
        doc,
        [
            "导师语气升级：导师回复改为苏格拉底式温和反问，通过循序渐进的提问引导学生自己完成观察、猜想、验证与修正，而不是直接指出问题。",
            "护栏增强：防越狱与答案泄露的防护规则覆盖任意题目，不再限于特定示例代码，导师在任何题目下都不会被诱导直接给出完整答案。",
            "过程指标记录：教学完成后会记录本次调试的过程指标（耗时、对话轮数、求助信号等），保存在本地供教师与研究者做教学分析。",
        ],
    )

    add_heading(doc, "2. 使用背景")
    add_para(
        doc,
        "初学者调试时常见的问题不是不会复制一段修复代码，而是不知道怎样从现象推到原因：看不懂报错、没意识到输出与目标不一致、猜想太模糊，或者一上来就大改原文件。这个项目的设计背景正是把“调试思维”显性化。",
    )
    add_table(
        doc,
        ["课堂痛点", "应用的对应设计"],
        [
            ["学生急着要答案", "导师坚持追问证据与判断，不直接代写修复。"],
            ["学生没有说清目标", "观察期优先追问程序目标、当前现象和报错信息。"],
            ["学生猜想不可验证", "猜想期要求写成“我怀疑……因为……”的可检验判断。"],
            ["学生直接改原文件", "验证期先进入临时代码副本，小实验不会影响原文件。"],
            ["学生反复犯同类错误", "知识点摘要用中文显示问题画像和下一步检查。"],
        ],
        widths=[2.3, 3.9],
    )

    add_heading(doc, "3. 界面组成")
    add_table(
        doc,
        ["区域", "作用", "高效用法"],
        [
            ["代码区", "打开、编辑或新建本地代码文件。支持类似 IDLE 的语法高亮开关。", "先保证左侧是当前真实代码，再进入引导。"],
            ["终端区", "运行主程序并查看报错、输出或交互输入。", "先点击“运行程序”，把真实输出作为观察证据。"],
            ["导师区", "显示苏格拉底式追问、阶段引导和下一步动作。", "不要只读导师话，务必在输入框写下自己的判断。"],
            ["阶段栏", "显示观察、猜想、验证、修正四个阶段。", "看当前阶段决定该写目标、猜想、验证结果还是修改计划。"],
            ["临时验证窗口", "在原代码副本中做最小实验，并使用独立控制台运行。", "只改验证所需的最小部分，不在这里完成大修。"],
            ["学习文件抽屉", "查看聊天记录、学生画像和知识点摘要。", "课后用知识点摘要复盘自己容易卡住的模式。"],
        ],
        widths=[1.25, 2.65, 2.35],
    )

    add_heading(doc, "4. 四阶段调试流程")
    add_table(
        doc,
        ["阶段", "学生要做什么", "进入下一步的标志"],
        [
            ["观察", "说清程序目标、当前现象、报错或不符合预期的输出。", "目标和问题已经清楚，可以开始猜原因。"],
            ["猜想", "写一句可验证判断，例如“我怀疑问题在循环条件，因为输出少算了一项”。", "猜想足够明确，能够设计一次小实验。"],
            ["验证", "在临时代码窗口里运行最小测试，观察输出是否支持猜想。", "验证结果支持或反驳猜想，形成下一步依据。"],
            ["修正", "回到左侧原代码做最小修改，再运行主程序复测。", "主程序通过或出现新问题；新问题回到观察期。"],
        ],
        widths=[1.0, 3.0, 2.2],
    )
    add_note(
        doc,
        "关键原则",
        "四阶段必须递进。不要在观察不清楚时猜修法，也不要在没有明确猜想时进入验证。这样做会慢一点，但能真正训练调试能力。",
    )

    add_heading(doc, "5. 快速开始")
    add_numbered(
        doc,
        [
            "启动应用。如果出现开场动画，点击“进入学习空间”。",
            "在右侧设置中配置模型。默认模型为 DeepSeek；如需其他接口，选择“自定义模型”并填写 API 服务、Model ID、API Key、Base URL 和代理。",
            "点击左侧文件按钮打开代码文件，或直接粘贴代码。",
            "点击“运行程序”，在终端区获得真实输出或报错。",
            "在底部输入框按当前阶段写下内容：观察期写目标和现象，猜想期写怀疑点和理由。",
            "点击“开始引导”，阅读导师问题，并按提示继续补充。",
            "当系统提示进入验证时，确认后进入临时验证窗口，编辑验证代码并运行测试。",
            "根据验证结果选择“我认为符合预期”或“记录验证问题”，再回到原代码完成最小修正。",
        ],
    )

    add_heading(doc, "6. 如何最高效使用")
    add_heading(doc, "6.1 学生使用方法", level=2)
    add_bullets(
        doc,
        [
            "每次提问前先运行主程序，不要凭印象描述错误。",
            "观察期不要写“帮我看看”，要写“我希望程序……但现在……”。",
            "猜想期不要写“我不会”，要写“我怀疑问题在……因为……”。",
            "验证期只做一个小实验，不要在临时代码里顺手改完整答案。",
            "修正期只改最小必要位置，改完必须运行主程序复测。",
            "每节课结束后看“知识点摘要”，把下一步检查变成自己的调试清单。",
        ],
    )
    add_heading(doc, "6.2 教师使用方法", level=2)
    add_bullets(
        doc,
        [
            "课堂开始前统一配置模型和代理，减少学生在 API 配置上分心。",
            "要求学生在每次点击“开始引导”前先写当前阶段记录。",
            "观察学生是否跳过猜想直接改代码，把阶段栏作为课堂提醒工具。",
            "用“知识点摘要”定位学生反复出现的问题模式，例如循环边界、变量拼写、类型转换、条件判断。",
            "评价重点放在调试过程：证据是否清楚、猜想是否可检验、验证是否最小、修正后是否复测。",
        ],
    )

    add_heading(doc, "7. 模型配置说明")
    add_para(
        doc,
        "当前版本的模型选择被简化为两类：DeepSeek 默认模型和自定义模型。这样可以避免学生误以为一长串模型都是系统内置可用模型；除 DeepSeek 以外，其余服务都应由使用者手动配置。",
    )
    add_table(
        doc,
        ["选项", "适用场景", "需要填写"],
        [
            ["DeepSeek", "使用默认 DeepSeek 调用方式。", "API Key；必要时填写代理。"],
            ["自定义模型", "连接 OpenAI 兼容接口、Anthropic、DeepSeek、Qwen、OpenRouter 等。", "API 服务、Model ID、API Key、Base URL；必要时填写代理。"],
        ],
        widths=[1.4, 2.55, 2.25],
    )
    add_note(
        doc,
        "配置建议",
        "如果同一组 API 在其他程序里能用，但本应用调用失败，优先检查 Base URL、Model ID、API 服务协议类型和代理地址是否一致。",
    )

    add_heading(doc, "8. 临时验证窗口")
    add_para(
        doc,
        "当学生有明确猜想后，应用会先出现一个进入验证的确认窗口。确认后才会打开临时验证窗口。这个窗口使用原代码副本，运行结果和左侧原文件互不影响。",
    )
    add_bullets(
        doc,
        [
            "可编辑验证代码：可以添加 print、缩小输入范围、只保留相关分支或变量。",
            "独立验证控制台：支持查看输出，也支持在程序需要 input 时输入内容。",
            "成功按钮有条件：需要先运行测试并正常结束，才能确认“符合预期”。",
            "验证失败会回到猜想期：学生需要记录看到的输出，再重新提出更准确的猜想。",
        ],
    )

    add_heading(doc, "9. 学习记录与知识点摘要")
    add_para(
        doc,
        "应用会把学习过程保存在本地文件夹中，包括 conversation-records 和 student-memory。右侧抽屉中“知识点摘要”会把全局学习记忆转换成学生可读的中文摘要，不显示原始代码片段。",
    )
    add_table(
        doc,
        ["记录类型", "用途"],
        [
            ["聊天记录", "复盘每轮师生对话、阶段判断和导师提示。"],
            ["学生画像", "帮助教师理解学生的调试习惯和求助倾向。"],
            ["知识点摘要", "用中文归纳学生常见问题、最近表现和下一步检查。"],
        ],
        widths=[1.6, 4.6],
    )

    add_heading(doc, "10. 常见问题")
    add_table(
        doc,
        ["问题", "处理方法"],
        [
            ["模型调用失败", "检查 API Key、Model ID、Base URL、API 服务类型和代理。"],
            ["进入不了验证", "先在猜想期写出明确可验证的原因判断。"],
            ["验证按钮不能点", "先运行验证代码，并等待进程正常结束。"],
            ["验证代码影响原文件吗", "不会。验证窗口使用临时副本，原文件只在左侧编辑器中修改。"],
            ["知识点里为什么没有代码", "这是刻意设计：知识点摘要面向学生复盘，只显示中文问题画像，不暴露原始代码。"],
            ["什么时候回到观察期", "主程序复测后出现新报错或新现象时，应重新观察。"],
        ],
        widths=[2.0, 4.2],
    )

    add_heading(doc, "11. 推荐课堂流程")
    add_table(
        doc,
        ["时长", "组织方式"],
        [
            ["10 分钟", "教师演示一次完整四阶段：运行、观察、猜想、验证、修正。"],
            ["20 分钟", "学生独立用应用调试一个小错误，必须保留阶段记录。"],
            ["10 分钟", "两人一组互看知识点摘要，说出自己的一个高频问题。"],
            ["5 分钟", "教师总结：本节课不是谁最快改对，而是谁的证据链最清楚。"],
        ],
        widths=[1.2, 5.0],
    )

    add_note(
        doc,
        "最终提醒",
        "最高效的用法不是让 AI 变得更像答案库，而是让学生每次都留下一个清楚的小推理：我看到什么、我怀疑什么、我怎样验证、我改了什么。",
    )

    doc.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build()
