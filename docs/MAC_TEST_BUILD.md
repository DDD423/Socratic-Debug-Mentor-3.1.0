# macOS 少量用户测试版打包说明

当前项目已经加入 macOS 测试打包配置，但请注意：macOS 安装包最好在 Mac 或 GitHub Actions 的 macOS runner 上生成。Windows 本机无法可靠地产出可用的 `.dmg` / `.app`。

## 方式一：在 GitHub Actions 生成

1. 把项目推送到 GitHub 仓库。
2. 打开仓库页面，进入 `Actions`。
3. 选择 `Build macOS test package`。
4. 点击 `Run workflow`。
5. 构建完成后，在页面底部下载 artifact：
   `Socratic-Debug-Mentor-3.0.0-mac-test`

里面会包含：

- `Socratic-Debug-Mentor-3.0.0-mac-x64.dmg`
- `Socratic-Debug-Mentor-3.0.0-mac-arm64.dmg`
- 对应的 `.zip`

## 方式二：在一台 Mac 上本地生成

在项目根目录运行：

```bash
npm ci
npm run dist:mac
```

产物会出现在 `release/` 目录。

## 给测试用户的打开方式

这是未签名、未公证的测试版。少量熟人测试可以用，但 macOS 可能会拦截。

如果双击提示“无法打开，因为无法验证开发者”，可以：

1. 打开 `系统设置`
2. 进入 `隐私与安全性`
3. 在底部找到被拦截的应用
4. 点击 `仍要打开`

或者右键应用，选择 `打开`，再确认打开。

## 正式发布前还需要

如果要发给更多用户，建议补上：

- Apple Developer 账号
- Developer ID Application 代码签名
- notarization 公证
- `.icns` 格式 macOS 图标

正式签名和公证后，用户打开时遇到 Gatekeeper 拦截的概率会明显降低。
