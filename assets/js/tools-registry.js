(() => {
  /**
   * 顶部工具箱注册表（可扩展配置）
   *
   * 将来新增任何工具，只需在 tools 数组中追加一项即可，无需改动顶部工具栏 HTML 或样式。
   *
   * 字段说明：
   * - id:            唯一标识（用于固定到顶栏与 DOM 关联）
   * - domId:         可选，保留给链接元素的 DOM id（例如 "bluelockLink"）
   * - linkClass:     可选，附加到链接元素的类名
   * - name / nameEn: 工具名称（中文 / 英文）
   * - description / descriptionEn: 一句话说明
   * - href:          跳转地址（站内路径如 "/bluelock/" 或外部 URL）
   * - action:        打开站内工具弹窗，替代 href
   * - newTab:        是否新标签页打开（默认 true；仅显式设为 false 时在当前页打开）
   * - external:      是否为站外链接（为 true 时显示外链箭头 ↗，默认 false）
   * - icon:          图片路径（如 "/bluelock/logo.svg"）或内置图标键名（见下方 ICONS）
   * - iconTint:      可选，内置 SVG 图标的淡色背景与主题色（"blue" | "teal" | "violet" | "amber"）
   * - badge / badgeEn: 可选标签（如 "桌面工具" / "扩展" / "Web"）
   * - category:      分组 id（与 categories 对应；当工具数量 > 4 时自动分组显示）
   * - authRequired:  是否仅登录后可见（默认 false）
   * - status:        "active"（默认）| "beta" | "soon"（soon 显示为即将上线预览位）
   */
  const ICONS = {
    backup: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
    tasks: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m7 9 1.5 1.5L11 7.5M14 9h3M7 15h2M13 15h4"/>',
    links: '<path d="m10 13 4-4M8 6l-2-2M5 10H2m17 4h3m-6 4 2 2M14 4l1-1a4.25 4.25 0 0 1 6 6l-4 4a4.25 4.25 0 0 1-6 0M10 20l-1 1a4.25 4.25 0 0 1-6-6l4-4a4.25 4.25 0 0 1 6 0"/>',
    extension:
      '<path d="M14 4.5a2 2 0 1 1 4 0V7h1.5A1.5 1.5 0 0 1 21 8.5V12h-1.8a2 2 0 1 0 0 4H21v3.5a1.5 1.5 0 0 1-1.5 1.5H15v-1.8a2 2 0 1 0-4 0V21H5.5A1.5 1.5 0 0 1 4 19.5V15h1.8a2 2 0 1 0 0-4H4V8.5A1.5 1.5 0 0 1 5.5 7H10V4.5a2 2 0 1 1 4 0Z"></path>',
    wrench:
      '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.3 5.3a1.5 1.5 0 0 0 2.1 2.1l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.1-2.1 2.3-2.3Z"></path>',
    terminal:
      '<rect x="3" y="4" width="18" height="16" rx="2.5"></rect><path d="m7 9 3 3-3 3"></path><path d="M13 15h4"></path>',
    sparkles:
      '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"></path><path d="M19 3v3M20.5 4.5h-3M5 17v3M6.5 18.5h-3"></path>',
    shield:
      '<path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"></path><path d="M9.5 12.2 11.2 14l3.5-3.8"></path>',
    globe:
      '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"></path>',
    code:
      '<path d="m8 9-4 3 4 3"></path><path d="m16 9 4 3-4 3"></path><path d="m13.5 6-3 12"></path>',
    clock:
      '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    file:
      '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"></path><path d="M14 3v5h5"></path>',
  };

  window.HOME_TOOL_ICONS = ICONS;
  window.HOME_TOOLS_CONFIG = {
    maxPinned: 3,
    categories: [
      { id: "apps", label: "效率工具", labelEn: "Apps & Utilities" },
      { id: "extensions", label: "浏览器扩展", labelEn: "Browser Extensions" },
      { id: "utilities", label: "实用小工具", labelEn: "Web Utilities" },
    ],
    tools: [
      {
        id: "notes", name: "备忘录", nameEn: "Notes",
        description: "随手记录，关联收藏或转为待办", descriptionEn: "Link a note to a bookmark or turn it into a task",
        action: () => window.HomePlanner.open("note"), icon: "file", iconTint: "amber",
        badge: "Pro", category: "apps", authRequired: true,
      },
      {
        id: "tasks", name: "待办事项", nameEn: "Tasks",
        description: "安排截止日期，查看今日待办", descriptionEn: "Set due dates and see what’s due today",
        action: () => window.HomePlanner.open("task"), icon: "tasks", iconTint: "teal",
        badge: "Pro", category: "apps", authRequired: true,
      },
      {
        id: "backups", name: "数据备份", nameEn: "Data backups",
        description: "查看、下载和预览恢复备份", descriptionEn: "Review, download or preview a restore",
        action: () => window.NavTools.openBackups(), icon: "backup", iconTint: "teal",
        badge: "免费", badgeEn: "Free", category: "utilities", authRequired: true,
      },
      {
        id: "links", name: "失效链接检测", nameEn: "Link checker",
        description: "检查收藏，可筛选失效结果", descriptionEn: "Check saved links and filter missing pages",
        action: () => window.NavTools.openPro(true), icon: "links", iconTint: "violet",
        badge: "Pro", category: "utilities", authRequired: true,
      },
      {
        id: "organize", name: "书签整理", nameEn: "Organizer",
        description: "批量移动、标签和组合筛选", descriptionEn: "Move, tag and filter bookmarks",
        action: () => window.NavTools.openPro(false), icon: "wrench", iconTint: "blue",
        badge: "Pro", category: "utilities", authRequired: true,
      },
      {
        id: "bluelock",
        domId: "bluelockLink",
        linkClass: "bluelock-entry-button",
        name: "BlueLock 蓝牙锁屏",
        nameEn: "BlueLock",
        description: "iPhone 蓝牙离身自动锁屏",
        descriptionEn: "Auto-lock desktop via iPhone Bluetooth",
        href: "/bluelock/",
        icon: "/bluelock/logo.svg",
        badge: "桌面工具",
        badgeEn: "Desktop",
        category: "apps",
        external: false,
      },
      {
        id: "chrome-extension",
        linkClass: "extension-store-button",
        name: "Chrome 收藏插件",
        nameEn: "Chrome Extension",
        description: "一键将当前网页保存到我的导航",
        descriptionEn: "Save the current tab to My Navigation in one click",
        href: "https://chromewebstore.google.com/detail/mofnenkcgjlicidebgegghfohpmfefil",
        icon: "extension",
        iconTint: "blue",
        badge: "扩展",
        badgeEn: "Extension",
        category: "extensions",
        external: true,
      },
      // 示例（将来扩展新工具时取消注释并按需修改）：
      // {
      //   id: "json-studio",
      //   name: "JSON 格式化",
      //   nameEn: "JSON Studio",
      //   description: "本地校验、对比与格式化 JSON",
      //   descriptionEn: "Validate, diff, and format JSON locally",
      //   href: "/json/",
      //   icon: "code",
      //   iconTint: "teal",
      //   badge: "Web",
      //   badgeEn: "Web",
      //   category: "utilities",
      //   external: false,
      // },
    ],
  };
})();
