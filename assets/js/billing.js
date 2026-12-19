(() => {
  const L = (zh, en) => (window.HomeI18n?.language === 'en' ? en : zh);
  const el = (tag, text, props = {}) =>
    Object.assign(document.createElement(tag), text == null ? {} : { textContent: text }, props);
  const btn = (text, onclick, className = '') => el('button', text, { type: 'button', onclick, className });

  const dialog = el('dialog', null, { id: 'billingDialog', className: 'data-dialog billing-dialog' });
  dialog.setAttribute('aria-labelledby', 'billingTitle');
  document.body.append(dialog);

  const fmtMoney = (cents, currency) => {
    const symbol = currency === 'USD' ? '$' : '¥';
    return `${symbol}${(Number(cents || 0) / 100).toFixed(2)}`;
  };
  function accessTitle(entitlement, lifetimeQuote) {
    if (entitlement.source === 'admin') return L('管理员权益', 'Administrator access');
    if (!entitlement.active) return lifetimeQuote
      ? L('兑换永久 Home Pro', 'Redeem lifetime Home Pro')
      : L('解锁 Home Pro 年付版', 'Unlock Home Pro Annual');
    if (entitlement.expires_at === null) return L('Home Pro 已生效 · 永久有效', 'Home Pro Active · Lifetime');
    const date = new Date(entitlement.expires_at).toLocaleDateString();
    return L(`Home Pro 已生效（到期：${date}）`, `Home Pro Active (Expires: ${date})`);
  }

  function open(options = {}) {
    if (dialog.open) return;
    const head = el('div', null, { className: 'data-head' });
    const title = el('h2', 'Home Pro', { id: 'billingTitle' });
    const close = btn('×', () => dialog.close());
    close.setAttribute('aria-label', L('关闭', 'Close'));
    head.append(title, close);

    const body = el('div', null, { className: 'data-body billing-body' });
    const loading = el('span', L('正在加载…', 'Loading…'), { className: 'data-loading', hidden: true });
    const status = el('p', '', { className: 'data-status', role: 'status' });
    dialog.replaceChildren(head, body, loading, status);
    dialog.showModal();

    let busy = false;
    const currency = 'USD';
    let plan = 'pro_pass';
    let plans, serverOffset = 0, countdown, paymentPoll;
    let creemEnabled = false;
    dialog.addEventListener('close', () => {
      clearInterval(countdown);
      clearTimeout(paymentPoll);
    }, { once: true });
    const returnId = /^PRO-[A-Z0-9-]{1,64}$/.test(options.highlightOrderId || '') ? options.highlightOrderId : '';
    let confirming = Boolean(returnId);
    let attempts = 0;
    const isCurrent = () => dialog.open && dialog.contains(body);
    let entitlement = { active: false, plan: 'free', expires_at: null };
    let orders = [];
    let appliedQuote = null;
    let couponDraft = '';


    async function run(fn) {
      if (busy) return;
      busy = true;
      body.inert = true;
      loading.hidden = false;
      status.textContent = '';
      try {
        await fn();
      } catch (error) {
        const messages = {
          '暂时无法撤回折扣，请刷新订单后重试。': 'Could not withdraw the discount. Refresh the order and retry.',
          '订单状态已变化，请刷新。': 'Order status changed. Please refresh.',
          '正在生成付款链接，请稍后再试。': 'Checkout is being prepared. Try again shortly.',
          '已有待支付订单，请先处理或等待订单过期。': 'A pending order already exists. Refresh to view it.',
          '权益期限已变更，请重新应用优惠码。': 'Access duration changed. Apply the coupon again.',
          'Pro 已生效，无需重复订阅。': 'Pro is already active.',
          '优惠码名额已用完或已被待支付订单占用。': 'This coupon is fully used or reserved.',
          'Creem 商品信息已变化，请联系管理员。': 'Product details changed. Contact support.',
          '优惠码不存在。': 'Coupon not found.',
          '该优惠码已停用。': 'This coupon is disabled.',
          '该优惠码已过期。': 'This coupon has expired.',
          '该优惠码已被领完。': 'This coupon has reached its limit.',
          '当前账号已使用过该优惠码。': 'You have already used this coupon.',
          '该优惠码仅适用于 USD 结算。': 'This coupon is only valid for USD.',
          '该优惠码仅适用于 CNY 结算。': 'This coupon is only valid for CNY.',
          '优惠码名额已被待支付订单占用。': 'All remaining uses are reserved by pending orders.',
          '价格已变更，请重新确认优惠码和金额。': 'Price changed. Please reapply the coupon and check the total.',
          'Creem 暂时无法创建结账，请稍后重试。': 'Creem is unavailable. Try again later.',
        };
        status.textContent = L(error.message, messages[error.message] || window.HomeI18n?.translate(error.message) || error.message);
      } finally {
        busy = false;
        body.inert = false;
        loading.hidden = true;
      }
    }

    async function loadAll() {
      clearTimeout(paymentPoll);
      try {
        await refreshOrders();
      } catch (error) {
        if (isCurrent()) {
          if (confirming) scheduleCheck();
          clearInterval(countdown);
          body.replaceChildren(btn(L('刷新状态', 'Refresh status'), () => run(loadAll)));
        }
        throw error;
      }
    }

    async function refreshOrders() {
      const [planRes, orderRes] = await Promise.all([
        plans ? null : window.homeApp.api('billing/plans'),
        window.homeApp.api('billing/orders'),
      ]);
      if (!isCurrent()) return;
      if (planRes) {
        creemEnabled = Boolean(planRes.creem_enabled && planRes.pass_enabled);
        plans = planRes.plans;
      }
      serverOffset = (orderRes.server_time || Date.now()) - Date.now();
      entitlement = orderRes.entitlement || planRes?.entitlement || entitlement;
      orders = orderRes.data || [];
      if (confirming) {
        let hit = orders.find(o => o.id === returnId);
        if (!hit) {
          // A local cancellation or expiry can precede a valid late receipt.
          const detail = await window.homeApp.api('billing/orders/' + returnId).catch(error => {
            if (error.message === 'Order not found.') return null;
            throw error;
          });
          if (!isCurrent()) return;
          hit = detail?.order;
          entitlement = detail?.entitlement || entitlement;
          if (hit?.status === 'paid') orders.unshift(hit);
        }
        confirming = hit?.provider === 'creem' && ['pending', 'expired', 'canceled'].includes(hit.status);
        if (confirming) {
          scheduleCheck();
          status.textContent = paymentPoll
            ? L('正在确认付款，请勿重复支付。', 'Confirming payment. Please do not pay again.')
            : L('尚未收到付款确认，请稍后刷新状态，勿重复支付。', 'Still waiting for confirmation. Refresh later and do not pay again.');
        } else if (hit?.status === 'paid' && entitlement.active) {
          status.textContent = L('支付已完成，Home Pro 权益已解锁！', 'Payment complete! Home Pro is now active.');
        } else if (hit?.status === 'refunded') {
          status.textContent = L('该订单已退款。', 'This order has been refunded.');
        }
      }
      render();
    }

    function scheduleCheck() {
      paymentPoll = ++attempts <= 12
        ? setTimeout(() => { if (isCurrent()) run(loadAll); }, attempts <= 4 ? 2500 : 6000)
        : null;
    }

    async function applyCoupon(code) {
      const clean = String(code || '').trim().toUpperCase();
      couponDraft = clean;
      appliedQuote = null;
      render();
      if (!clean) return;
      const quote = await window.homeApp.api('billing/quote', {
        method: 'POST',
        body: JSON.stringify({ currency, coupon_code: clean }),
      });
      appliedQuote = quote;
      status.textContent = L(
        `已应用优惠码 ${quote.coupon.code}（${quote.discount_percent}% OFF）`,
        `Applied coupon ${quote.coupon.code} (${quote.discount_percent}% OFF)`
      );
      render();
    }

    async function checkout() {
      if (couponDraft.trim() && appliedQuote?.coupon?.code !== couponDraft.trim()) {
        throw new Error(L('请先应用优惠码。', 'Apply your coupon first.'));
      }
      const res = await window.homeApp.api('billing/checkout', {
        method: 'POST',
        body: JSON.stringify({
          currency, plan,
          expected_lifetime: Boolean(appliedQuote?.coupon?.lifetime),
          expected_final_amount: appliedQuote?.final_amount ?? plans[currency].base_amount,
          ...(appliedQuote?.coupon?.code ? { coupon_code: appliedQuote.coupon.code } : {}),
        }),
      }).catch(async error => {
        // A lost response or a concurrent tab may already have created the order.
        appliedQuote = null;
        if (isCurrent()) await loadAll();
        if (entitlement.active) return null;
        if (orders.some(order => order.status === 'pending')) {
          status.textContent = L('已找到待支付订单，请先核对订单状态。', 'Pending order found. Check its status before paying.');
          return null;
        }
        throw error;
      });
      if (!isCurrent() || !res) return;
      if (res.checkout_url) {
        window.location.href = res.checkout_url;
        return;
      }
      if (res.unlocked) {
        appliedQuote = null;
        couponDraft = '';
        await loadAll();
        status.textContent = res.entitlement.expires_at === null
          ? L('兑换成功！Home Pro 永久有效。', 'Redeemed! You now have lifetime Home Pro access.')
          : L('兑换成功！Home Pro 权益已立即解锁（有效期 365 天）。', 'Redeemed! Home Pro is now unlocked for 365 days.');
        return;
      }
      await loadAll();
    }

    function cancelOrder(order) {
      run(async () => {
        try {
          await window.homeApp.api('billing/orders/' + order.id + '/cancel', { method: 'POST', body: '{}' });
        } catch (error) {
          // Payment or expiry may have won the race with confirmation.
          if (isCurrent()) await loadAll();
          if (orders.some(o => o.id === order.id && o.status === 'paid')) {
            status.textContent = L('订单已支付，无法取消。', 'Payment received. This order cannot be canceled.');
            return;
          }
          throw error;
        }
        appliedQuote = null;
        couponDraft = '';
        await loadAll();
        if (orders.some(o => o.id === order.id && o.status === 'paid')) {
          status.textContent = L('已收到付款，请勿重复支付。', 'Payment received. Please do not pay again.');
          return;
        }
        status.textContent = L('订单已取消。请勿继续使用旧的付款链接。', 'Order canceled. Do not use the old checkout link.');
      });
    }

    async function resumePayment(item) {
      const { order } = await window.homeApp.api('billing/orders/' + item.id);
      if (!isCurrent()) return;
      if (order.status === 'pending' && order.checkout_url) {
        window.location.assign(order.checkout_url);
        return;
      }
      await loadAll();
      if (entitlement.active) {
        status.textContent = L('Pro 已生效，无需重复支付。', 'Pro is active. No further payment is needed.');
      } else if (orders.some(o => o.id === item.id && o.status === 'pending')) {
        status.textContent = L('正在生成付款链接，请稍后再试。', 'Checkout is being prepared. Try again shortly.');
      }
    }

    function pendingActions(item, row) {
      const actions = el('div', null, { className: 'billing-order-actions' });
      const warning = el('p', L(
        '请先关闭原收银台。已付款请先刷新状态。取消订单不会退款或停止已生效的续费。',
        'Close the original checkout first. If you paid, refresh the status. Canceling this order does not refund a payment or stop a subscription.'
      ), { className: 'billing-order-warning', hidden: true, role: 'alert' });
      const resume = btn(L('继续支付', 'Resume payment'), () => run(() => resumePayment(item)), 'billing-resume');
      const cancel = btn(L('取消订单', 'Cancel order'), () => {
        clearTimeout(paymentPoll);
        warning.hidden = false;
        actions.replaceChildren(back, confirm);
        back.focus();
      });
      const confirm = btn(L('确认取消', 'Confirm cancellation'), () => cancelOrder(item), 'billing-confirm');
      const back = btn(L('返回', 'Back'), () => {
        warning.hidden = true;
        actions.replaceChildren(...buttons);
        cancel.focus();
      });
      // Legacy manual orders have no online checkout.
      const buttons = item.provider === 'creem' && !entitlement.active ? [resume, cancel] : [cancel];
      actions.append(...buttons);
      row.append(actions, warning);
      return actions;
    }

    function startCountdown(timers) {
      if (!timers.length) return;
      const tick = () => {
        const now = Date.now() + serverOffset;
        let expired = false;
        for (const { deadline, timer, actions } of timers) {
          const left = Math.max(0, Math.ceil((deadline - now) / 1000));
          const time = [Math.floor(left / 60), left % 60].map(n => String(n).padStart(2, '0')).join(':');
          timer.textContent = left ? L('剩余 ', 'Time left ') + time : L('已过期', 'Expired');
          if (!left) {
            for (const button of actions.children) button.disabled = true;
            expired = true;
          }
        }
        if (expired && !busy) {
          clearInterval(countdown);
          run(loadAll);
        }
      };
      countdown = setInterval(tick, 1000);
      tick();
    }

    function renderOrders() {
      const pending = orders.filter(order => order.status === 'pending');
      const visible = [...pending, ...orders.filter(order => order.status === 'paid')].slice(0, 8);
      if (!visible.length && !confirming) return;

      const header = el('div', null, { className: 'billing-history-head' });
      header.append(el('h3', L('我的 Pro 订单', 'My Pro Orders'), { className: 'billing-section-title' }));
      if (pending.length || confirming) header.append(btn(L('刷新状态', 'Refresh status'), () => run(loadAll)));
      const list = el('div', null, { className: 'billing-orders' });
      const timers = [];
      for (const item of visible) {
        const unpaid = item.status === 'pending';
        const row = el('div', null, { className: 'data-row billing-order' });
        const details = el('div', null, { className: 'billing-order-details' });
        const type = item.provider === 'coupon' ? L('兑换', 'Voucher') : item.provider === 'creem'
          ? item.plan === 'pro_pass' ? L('年卡', 'Pass') : L('年订阅', 'Annual subscription') : item.provider;
        const amount = fmtMoney(item.final_amount, item.currency);
        const date = new Date(item.created_at).toLocaleDateString();
        const info = el('div', null, { className: 'billing-order-info' });
        info.append(el('strong', type + ' · ' + amount), el('small', date));
        details.append(info, el('small', item.id));
        if (item.coupon_code) details.append(el('small', item.coupon_code + ' · −' + item.discount_percent + '%'));
        row.append(details);
        if (unpaid) {
          if (item.provider === 'creem') {
            const renewal = fmtMoney(item.base_amount, item.currency);
            details.append(el('small', item.plan === 'pro_pass'
              ? L('365 天，不自动续费', '365 days, no auto-renewal')
              : L(`每年自动续费 ${renewal}`, `Renews at ${renewal} per year`)));
          }
          const state = el('div', L('待支付', 'Pending'), { className: 'billing-order-state' });
          details.append(state);
          if (confirming) {
            if (item.id === returnId) state.textContent = L('确认付款中…', 'Confirming payment…');
          } else if (item.provider === 'creem' || item.provider === 'manual') {
            const actions = pendingActions(item, row);
            if (item.reserved_until) {
              const timer = el('span');
              state.append(timer);
              timers.push({ deadline: item.reserved_until, timer, actions });
            }
          }
        } else {
          row.append(el('small', L('已支付', 'Paid')));
        }
        list.append(row);
      }
      body.append(header, list);
      startCountdown(timers);
    }

    function render() {
      clearInterval(countdown);
      body.replaceChildren();
      const baseAmount = plans.USD.base_amount;
      const quoteMatches = appliedQuote?.currency === currency && appliedQuote.coupon?.code === couponDraft.trim();
      const finalAmount = quoteMatches ? appliedQuote.final_amount : baseAmount;
      const discountPercent = quoteMatches ? appliedQuote.discount_percent : 0;

      const lifetimeQuote = quoteMatches && appliedQuote.coupon.lifetime;
      // 1. Entitlement & Benefits header
      const hero = el('div', null, { className: 'pro-intro billing-hero' });
      hero.append(
        el('strong', accessTitle(entitlement, lifetimeQuote)),
        el('p', lifetimeQuote
          ? L('兑换后即可永久使用 BlueLock、失效链接检测和 35 天自动备份。', 'Get lifetime access to BlueLock, Link Checker and 35-day Automatic Backups.')
          : entitlement.active
          ? L('你已拥有全部 Pro 权益：BlueLock 蓝牙离身锁屏、失效链接检测与 35 天自动备份。',
              'You have full Pro access: BlueLock, Link Checker, and 35-day Automatic Backups.')
          : L('一次开通，全年畅用全部 Pro 工具：BlueLock 蓝牙离身锁屏、失效链接检测、35 天自动备份与恢复。待办、备忘、书签整理与插件持续免费。',
              'Unlock all Pro tools for 1 year: BlueLock, Link Checker, and 35-day Automatic Backups. Tasks, notes, organizer and Chrome extension stay free.'))
      );
      body.append(hero);

      if (entitlement.source === 'admin') {
        hero.append(el('p', L('管理员免费使用全部 Pro 功能。', 'Pro is included for administrators.')));
        return;
      }
      if (orders.some(o => o.provider === 'creem' && o.plan === 'pro_annual' && o.status === 'paid')) {
        hero.append(el('p', L('使用付款邮箱登录 Creem，可管理或取消自动续费。', 'Use your payment email to manage or cancel renewals in Creem.')),
          btn(L('管理订阅 ↗', 'Manage subscription ↗'), () => window.open('https://creem.io/portal/login', '_blank', 'noopener,noreferrer')));
      } else if (entitlement.source === 'creem') {
        hero.append(el('p', L('年卡到期后可重新购买，不会自动扣款。', 'Your pass does not renew automatically. Buy again after it expires.')));
      }
      const awaiting = confirming || orders.some(o => o.status === 'pending');
      const canBuy = !entitlement.active && !awaiting;
      const planRow = el('div', null, { className: 'billing-plans' });
      for (const [code, label, sub] of [
        ['pro_pass', L('一次性年卡', 'One-time pass'), L('365 天 · 不自动续费', '365 days · No renewal')],
        ['pro_annual', L('自动续费', 'Annual subscription'), L('每年扣款一次', 'Renews annually')],
      ]) {
        const card = btn('', () => {
          if (plan === code) return;
          plan = code;
          render();
        }, 'billing-plan-card' + (plan === code ? ' active' : ''));
        card.setAttribute('aria-pressed', String(plan === code));
        card.append(el('span', label, { className: 'billing-plan-label' }),
          el('strong', fmtMoney(baseAmount, currency), { className: 'billing-plan-price' }), el('small', sub));
        planRow.append(card);
      }
      if (canBuy && finalAmount > 0) body.append(planRow);

      // 3. Coupon Code Input
      const couponBox = el('form', null, { className: 'billing-coupon-row' });
      const couponInput = el('input', null, {
        type: 'text',
        value: couponDraft,
        maxLength: 32,
        placeholder: L('有优惠码？输入后可享 5%–100% OFF', 'Have a coupon code? (5%–100% OFF)'),
        autocomplete: 'off',
      });
      couponInput.setAttribute('aria-label', L('优惠码', 'Coupon code'));
      couponInput.oninput = () => {
        couponDraft = couponInput.value.toUpperCase();
        couponInput.value = couponDraft;
        status.textContent = '';
        if (appliedQuote) {
          const pos = couponInput.selectionStart;
          appliedQuote = null;
          render();
          const next = body.querySelector('.billing-coupon-row input');
          next.focus();
          next.setSelectionRange(pos, pos);
        } else {
          cta.disabled = Boolean(couponDraft.trim()) || unavailable;
        }
      };
      const applyBtn = el('button', L('应用优惠码', 'Apply'), { type: 'submit' });
      couponBox.append(couponInput, applyBtn);
      if (quoteMatches) {
        couponBox.append(btn(L('移除', 'Remove'), () => {
          appliedQuote = null;
          couponDraft = '';
          status.textContent = '';
          render();
        }));
      }
      couponBox.onsubmit = event => {
        event.preventDefault();
        run(() => applyCoupon(couponInput.value));
      };
      if (canBuy) body.append(couponBox);

      // 4. Price Summary + Checkout CTA
      const summary = el('div', null, { className: 'billing-summary' });
      const priceLine = el('div', null, { className: 'billing-summary-row' });
      priceLine.append(el('span', plan === 'pro_pass' || !finalAmount ? L('应付金额', 'Total') : L('首年金额', 'First year')));
      const amountWrap = el('span', null, { className: 'billing-amount-wrap' });
      if (discountPercent > 0) {
        amountWrap.append(
          el('s', fmtMoney(baseAmount, currency), { className: 'billing-orig-price' }),
          el('span', `${discountPercent}% OFF`, { className: 'billing-off-pill' })
        );
      }
      amountWrap.append(el('strong', fmtMoney(finalAmount, currency), { className: 'billing-final-price' }));
      priceLine.append(amountWrap);
      summary.append(priceLine);

      const ctaText = finalAmount === 0
        ? L('免费兑换并立即解锁 Pro', 'Redeem for Free & Unlock Pro Now')
        : L('前往 Creem 结账', 'Continue to Creem');
      const cta = btn(ctaText, () => run(checkout), 'billing-cta');
      const unavailable = finalAmount > 0 && !creemEnabled;
      cta.disabled = Boolean(couponDraft.trim() && !quoteMatches) || unavailable;
      if (unavailable) cta.textContent = L('美元支付暂不可用', 'USD checkout unavailable');
      if (finalAmount === 0) {
        summary.append(el('small', lifetimeQuote
          ? L('免费兑换永久 Pro，无需付款，不自动续费。', 'Free lifetime Pro. No payment or automatic renewal.')
          : L('免费兑换 365 天，无需付款，不自动续费。', '365 days free. No payment or automatic renewal.')));
      } else if (plan === 'pro_pass') {
        summary.append(el('small', L('一次付清，可用 365 天。支付宝等付款方式及人民币金额以收银台为准。',
          'Pay once for 365 days. Available methods, including Alipay, and local prices are shown at checkout.')));
      } else {
        summary.append(el('small', L(
          '每年自动续费 ' + fmtMoney(baseAmount, currency) + '，优惠仅限首年。可在 Creem 取消续费。',
          'Renews at ' + fmtMoney(baseAmount, currency) + '/year. Discounts apply to year one. Cancel via Creem.'
        )));
      }
      summary.append(cta);
      if (canBuy) body.append(summary);
      renderOrders();
    }

    const onPageShow = event => {
      if (event.persisted && isCurrent()) run(loadAll);
    };
    window.addEventListener('pageshow', onPageShow);
    dialog.addEventListener('close', () => window.removeEventListener('pageshow', onPageShow), { once: true });
    run(loadAll);
  }

  dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
  window.HomeBilling = { open };

  // Support deep links from BlueLock / payment return (/?upgrade=pro or /?pro_order=...)
  window.addEventListener('DOMContentLoaded', () => {
    const upgradeBtn = document.getElementById('upgradeProBtn');
    if (upgradeBtn) upgradeBtn.addEventListener('click', () => open());

    const params = new URLSearchParams(window.location.search);
    const shouldOpen = params.get('upgrade') === 'pro' || Boolean(params.get('pro_order'));
    if (!shouldOpen) return;
    const highlightOrderId = params.get('pro_order') || '';
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    const tryOpen = () => {
      if (localStorage.getItem('nav-visible-token')) {
        open({ highlightOrderId });
      }
    };
    window.setTimeout(tryOpen, 250);
  });
})();
