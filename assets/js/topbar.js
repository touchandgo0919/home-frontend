(() => {
  const PINNED_STORAGE_KEY = "nav-pinned-tools";
  const lang = () => (window.HomeI18n?.language === "en" ? "en" : "zh");
  const L = (zh, en) => (lang() === "en" ? en : zh);

  const config = window.HOME_TOOLS_CONFIG || { maxPinned: 3, categories: [], tools: [] };
  const iconLibrary = window.HOME_TOOL_ICONS || {};
  const maxPinned = Math.max(1, Math.min(4, Number(config.maxPinned) || 3));

  const toolsBtn = document.getElementById("toolsLauncherBtn");
  const toolsPopover = document.getElementById("toolsPopover");
  const toolsCountBadge = document.getElementById("toolsCountBadge");
  const toolsPopoverCount = document.getElementById("toolsPopoverCount");
  const toolsSearchWrap = document.getElementById("toolsSearchWrap");
  const toolsSearchInput = document.getElementById("toolsSearchInput");
  const toolsListEl = document.getElementById("toolsList");
  const toolsFooterHint = document.getElementById("toolsFooterHint");
  const pinnedSlot = document.getElementById("topbarPinnedTools");

  const accountWrap = document.getElementById("accountMenuWrap");
  const accountBtn = document.getElementById("welcomeDisplay");
  const accountPopover = document.getElementById("accountPopover");
  const accountAvatar = document.getElementById("accountAvatar");
  const accountMenuAvatar = document.getElementById("accountMenuAvatar");
  const accountMenuName = document.getElementById("accountMenuName");
  const accountMenuRole = document.getElementById("accountMenuRole");
  const mobileLangBtn = document.getElementById("mobileLangBtn");
  const mobileThemeBtn = document.getElementById("mobileThemeBtn");

  let isAuthenticated = false;
  let activeMenu = null; // "tools" | "account" | null

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function readPinnedIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PINNED_STORAGE_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      const validIds = new Set((config.tools || []).filter((item) => item.status !== "soon").map((item) => item.id));
      return [...new Set(parsed.filter((id) => validIds.has(id)))].slice(0, maxPinned);
    } catch {
      return [];
    }
  }

  function writePinnedIds(ids) {
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(ids.slice(0, maxPinned)));
    } catch {
      // Ignore storage quota errors.
    }
  }

  function visibleTools() {
    return (config.tools || []).filter((tool) => !tool.authRequired || isAuthenticated);
  }

  function toolName(tool) {
    return lang() === "en" ? tool.nameEn || tool.name : tool.name;
  }

  function toolDesc(tool) {
    return lang() === "en" ? tool.descriptionEn || tool.description || "" : tool.description || "";
  }

  function toolBadge(tool) {
    if (tool.pro) return "Pro";
    if (tool.status === "soon") return L("即将上线", "Coming soon");
    return "";
  }

  function renderToolIcon(tool, size = 22) {
    const icon = String(tool.icon || "wrench");
    if (/^(https?:\/\/|\/|\.\/)/.test(icon)) {
      return `<img src="${escapeHtml(icon)}" alt="" width="${size}" height="${size}" class="tool-icon-img" aria-hidden="true">`;
    }
    const paths = iconLibrary[icon] || iconLibrary.wrench || "";
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  function toolControl(tool) {
    const control = document.createElement(tool.action ? "button" : "a");
    if (tool.action) {
      control.type = "button";
    } else {
      control.href = tool.href;
      if (tool.newTab !== false) {
        control.target = "_blank";
        control.rel = "noopener noreferrer";
      }
    }
    control.addEventListener("click", () => {
      closeAll();
      tool.action?.();
    });
    return control;
  }

  function renderPinnedSlot() {
    if (!pinnedSlot) return;
    const pinnedIds = readPinnedIds();
    const available = new Map(visibleTools().filter((item) => item.status !== "soon").map((item) => [item.id, item]));
    const pinnedTools = pinnedIds.map((id) => available.get(id)).filter(Boolean);

    pinnedSlot.innerHTML = "";
    pinnedSlot.hidden = pinnedTools.length === 0;

    for (const tool of pinnedTools) {
      const link = toolControl(tool);
      const label = toolName(tool);
      link.className = `topbar-pinned-item${tool.iconTint ? ` tint-${tool.iconTint}` : ""}`;
      link.title = label;
      link.setAttribute("aria-label", label);
      link.setAttribute("data-user-content", "");
      link.innerHTML = renderToolIcon(tool, 20);
      pinnedSlot.appendChild(link);
    }
  }

  function renderToolCard(tool, pinnedSet) {
    const isSoon = tool.status === "soon";
    const isPinned = pinnedSet.has(tool.id);
    const label = toolName(tool);
    const desc = toolDesc(tool);
    const badge = toolBadge(tool);

    const card = document.createElement("div");
    card.className = `tool-card${isSoon ? " is-soon" : ""}${isPinned ? " is-pinned" : ""}`;
    card.setAttribute("data-user-content", "");

    const main = isSoon ? document.createElement("div") : toolControl(tool);
    main.className = `tool-card-link${tool.linkClass ? ` ${tool.linkClass}` : ""}`;
    if (!isSoon && tool.domId) main.id = tool.domId;

    const iconWrapClass = `tool-card-icon${tool.iconTint ? ` tint-${tool.iconTint}` : ""}${/^(https?:\/\/|\/|\.\/)/.test(String(tool.icon || "")) ? " has-img" : ""}`;
    const extArrow = tool.external
      ? '<svg class="tool-ext-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"></path><path d="M9 7h8v8"></path></svg>'
      : "";

    main.innerHTML = `
      <span class="${iconWrapClass}">${renderToolIcon(tool, 24)}</span>
      <span class="tool-card-body">
        <span class="tool-card-title-row">
          <span class="tool-card-title">${escapeHtml(label)}</span>
          ${extArrow}
        </span>
        ${desc ? `<span class="tool-card-desc">${escapeHtml(desc)}</span>` : ""}
      </span>
    `;
    card.appendChild(main);

    if (!isSoon || badge) {
      const corner = document.createElement("span");
      corner.className = "tool-card-corner";

      if (!isSoon) {
        const pinBtn = document.createElement("button");
        pinBtn.type = "button";
        pinBtn.className = `tool-pin-btn${isPinned ? " active" : ""}`;
        const pinLabel = isPinned ? L("取消固定到顶栏", "Unpin from top bar") : L("固定到顶栏快捷位", "Pin to top bar");
        pinBtn.title = pinLabel;
        pinBtn.setAttribute("aria-label", pinLabel);
        pinBtn.setAttribute("aria-pressed", isPinned ? "true" : "false");
        pinBtn.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"></path><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"></path></svg>';
        pinBtn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          togglePin(tool.id);
        });
        corner.appendChild(pinBtn);
      }

      if (badge) {
        const badgeEl = document.createElement("span");
        badgeEl.className = `tool-card-badge${tool.pro ? " is-pro" : ""}`;
        badgeEl.textContent = badge;
        corner.appendChild(badgeEl);
      }

      card.appendChild(corner);
    }

    return card;
  }

  function togglePin(toolId) {
    const current = readPinnedIds();
    const index = current.indexOf(toolId);
    let next;
    if (index >= 0) {
      next = current.filter((id) => id !== toolId);
    } else if (current.length >= maxPinned) {
      next = [...current.slice(1), toolId];
    } else {
      next = [...current, toolId];
    }
    writePinnedIds(next);
    renderPinnedSlot();
    renderToolsPopover(toolsSearchInput?.value || "");
  }

  function renderToolsPopover(filterQuery = "") {
    if (!toolsListEl) return;
    const allTools = visibleTools();
    const activeTools = allTools.filter((item) => item.status !== "soon");
    const activeCount = activeTools.length;
    const activeIds = new Set(activeTools.map((item) => item.id));
    const pinnedSet = new Set(readPinnedIds().filter((id) => activeIds.has(id)));
    const query = String(filterQuery || "").trim().toLowerCase();

    if (toolsCountBadge) {
      toolsCountBadge.textContent = String(activeCount);
      toolsCountBadge.hidden = activeCount === 0;
    }
    if (toolsPopoverCount) {
      toolsPopoverCount.textContent = L(`${activeCount} 个工具`, `${activeCount} tools`);
    }
    if (toolsSearchWrap) {
      toolsSearchWrap.hidden = allTools.length < 6;
    }

    const filtered = allTools.filter((tool) => {
      if (!query) return true;
      const haystack = `${tool.name || ""} ${tool.nameEn || ""} ${tool.description || ""} ${tool.descriptionEn || ""} ${tool.pro ? "pro" : ""}`.toLowerCase();
      return haystack.includes(query);
    });

    toolsListEl.innerHTML = "";

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "tools-empty";
      empty.setAttribute("data-user-content", "");
      empty.textContent = L("没有找到匹配的工具", "No matching tools found");
      toolsListEl.appendChild(empty);
    } else {
      const categoryOrder = (config.categories || []).map((cat) => cat.id);
      const uniqueCategories = [...new Set(filtered.map((item) => item.category || "apps"))].sort((a, b) => {
        const ia = categoryOrder.indexOf(a);
        const ib = categoryOrder.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      const useGroups = uniqueCategories.length > 0;

      if (!useGroups) {
        const grid = document.createElement("div");
        grid.className = "tools-grid";
        filtered.forEach((tool) => grid.appendChild(renderToolCard(tool, pinnedSet)));
        toolsListEl.appendChild(grid);
      } else {
        const categoryMeta = new Map((config.categories || []).map((cat) => [cat.id, cat]));
        for (const catId of uniqueCategories) {
          const groupItems = filtered.filter((item) => (item.category || "apps") === catId);
          if (!groupItems.length) continue;
          const meta = categoryMeta.get(catId);
          const heading = document.createElement("div");
          heading.className = "tools-group-label";
          heading.setAttribute("data-user-content", "");
          heading.textContent = meta
            ? lang() === "en"
              ? meta.labelEn || meta.label
              : meta.label
            : catId;
          toolsListEl.appendChild(heading);

          const grid = document.createElement("div");
          grid.className = "tools-grid";
          groupItems.forEach((tool) => grid.appendChild(renderToolCard(tool, pinnedSet)));
          toolsListEl.appendChild(grid);
        }
      }
    }

    if (toolsFooterHint) {
      toolsFooterHint.setAttribute("data-user-content", "");
      toolsFooterHint.textContent =
        pinnedSet.size > 0
          ? L(`已固定 ${pinnedSet.size}/${maxPinned} 个到顶栏`, `${pinnedSet.size}/${maxPinned} pinned to top bar`)
          : L("可将常用工具固定到顶栏", "Pin favorites to the top bar");
    }
  }

  function closeAll(restoreFocus = false) {
    const previous = activeMenu;
    activeMenu = null;
    if (toolsPopover) {
      toolsPopover.hidden = true;
      toolsPopover.classList.remove("open");
    }
    if (toolsBtn) toolsBtn.setAttribute("aria-expanded", "false");
    if (accountPopover) {
      accountPopover.hidden = true;
      accountPopover.classList.remove("open");
    }
    if (accountBtn) accountBtn.setAttribute("aria-expanded", "false");

    if (restoreFocus) {
      if (previous === "tools") toolsBtn?.focus({ preventScroll: true });
      if (previous === "account") accountBtn?.focus({ preventScroll: true });
    }
  }

  function openMenu(name) {
    if (activeMenu === name) {
      closeAll();
      return;
    }
    closeAll();
    activeMenu = name;
    if (name === "tools" && toolsPopover && toolsBtn) {
      renderToolsPopover(toolsSearchInput?.value || "");
      toolsPopover.hidden = false;
      toolsPopover.classList.add("open");
      toolsBtn.setAttribute("aria-expanded", "true");
      if (toolsSearchWrap && !toolsSearchWrap.hidden) {
        toolsSearchInput?.focus({ preventScroll: true });
      }
    } else if (name === "account" && accountPopover && accountBtn) {
      syncMobilePrefLabels();
      accountPopover.hidden = false;
      accountPopover.classList.add("open");
      accountBtn.setAttribute("aria-expanded", "true");
    }
  }

  function syncMobilePrefLabels() {
    if (mobileLangBtn) {
      const nextIsEn = lang() === "zh";
      mobileLangBtn.setAttribute("data-user-content", "");
      mobileLangBtn.textContent = nextIsEn ? "English" : "中文";
    }
    if (mobileThemeBtn) {
      const isDark = document.documentElement.dataset.theme === "dark";
      mobileThemeBtn.setAttribute("data-user-content", "");
      mobileThemeBtn.textContent = isDark ? L("切换浅色", "Light mode") : L("切换深色", "Dark mode");
    }
  }

  function roleLabel(role) {
    if (role === "platform") return L("平台管理员", "Platform Admin");
    if (role === "admin") return L("账号管理员", "Account Admin");
    if (role === "editor") return L("编辑者", "Editor");
    return L("已登录", "Signed in");
  }

  function syncAuth(authState, hasToken) {
    isAuthenticated = Boolean(authState?.authenticated);
    document.body.dataset.authenticated = isAuthenticated ? "true" : "false";
    document.body.dataset.hasToken = hasToken ? "true" : "false";

    const showAccount = isAuthenticated || Boolean(hasToken);
    if (accountWrap) accountWrap.style.display = showAccount ? "inline-flex" : "none";

    const rawName = String(authState?.tenant?.name || "").trim();
    const displayName = rawName || (isAuthenticated ? L("已登录", "Signed in") : L("账号", "Account"));
    const initial = displayName.slice(0, 1).toUpperCase() || "U";

    const tokenDisplay = document.getElementById("tokenDisplay");
    if (tokenDisplay) {
      tokenDisplay.setAttribute("data-user-content", "");
      tokenDisplay.textContent = displayName;
    }
    if (accountAvatar) accountAvatar.textContent = initial;
    if (accountMenuAvatar) accountMenuAvatar.textContent = initial;
    if (accountMenuName) {
      accountMenuName.setAttribute("data-user-content", "");
      accountMenuName.textContent = rawName ? L(`欢迎，${rawName}`, `Welcome, ${rawName}`) : displayName;
    }
    if (accountMenuRole) {
      accountMenuRole.setAttribute("data-user-content", "");
      accountMenuRole.textContent = isAuthenticated ? roleLabel(authState?.role) : L("等待同步", "Syncing");
    }

    renderPinnedSlot();
    renderToolsPopover(toolsSearchInput?.value || "");
  }

  toolsBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    openMenu("tools");
  });

  accountBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    openMenu("account");
  });

  toolsSearchInput?.addEventListener("input", () => {
    renderToolsPopover(toolsSearchInput.value);
  });

  accountPopover?.addEventListener("click", (event) => {
    const actionEl = event.target.closest("button, a");
    if (!actionEl) return;
    if (actionEl.id === "mobileLangBtn") {
      document.getElementById("siteLanguage")?.click();
      return;
    }
    if (actionEl.id === "mobileThemeBtn") {
      document.getElementById("themeToggle")?.click();
      syncMobilePrefLabels();
      return;
    }
    closeAll();
  });

  document.addEventListener("click", (event) => {
    if (!activeMenu) return;
    const insideTools = toolsBtn?.contains(event.target) || toolsPopover?.contains(event.target);
    const insideAccount = accountWrap?.contains(event.target);
    if (!insideTools && !insideAccount) {
      closeAll();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (activeMenu) {
        event.preventDefault();
        closeAll(true);
        return;
      }
      const searchInput = document.getElementById("searchInput");
      if (document.activeElement === searchInput && searchInput) {
        if (searchInput.value) {
          searchInput.value = "";
          searchInput.dispatchEvent(new Event("input"));
        } else {
          searchInput.blur();
        }
      }
      return;
    }

    if (
      event.key === "/" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      isAuthenticated &&
      !event.target.closest("input, textarea, select, [contenteditable='true']")
    ) {
      const searchInput = document.getElementById("searchInput");
      if (searchInput && searchInput.offsetParent !== null) {
        event.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    }
  });

  window.HomeTopbar = {
    syncAuth,
    closeAll,
    refreshTools() {
      renderPinnedSlot();
      renderToolsPopover(toolsSearchInput?.value || "");
    },
  };

  renderPinnedSlot();
  renderToolsPopover();
  syncMobilePrefLabels();
})();
