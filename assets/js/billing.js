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
  const fmtDate = ms => (ms ? new Date(ms).toLocaleDateString() : L('永久有效', 'Lifetime'));
  const statusLabel = status => ({
    pending: L('待支付确认', 'Pending'),
    paid: L('已解锁 Pro', 'Paid · Unlocked'),
    refunded: L('已退款', 'Refunded'),
    canceled: L('已取消', 'Canceled'),
    expired: L('已过期', 'Expired'),
  }[status] || status);

  function open(options = {}) {
    if (dialog.open) return;
    const head = el('div', null, { className: 'data-head' });
    const title = el('h2', L('升级 Home Pro', 'Home Pro'), { id: 'billingTitle' });
    const close = btn('×', () => dialog.close());
    close.setAttribute('aria-label', L('关闭', 'Close'));
    head.append(title, close);

    const body = el('div', null, { className: 'data-body billing-body' });
    const loading = el('span', L('正在加载…', 'Loading…'), { className: 'data-loading', hidden: true });
    const status = el('p', '', { className: 'data-status', role: 'status' });
    dialog.replaceChildren(head, body, loading, status);
    dialog.showModal();

    let busy = false;
    let currency = window.HomeI18n?.language === 'en' ? 'USD' : 'CNY';
    let plans = { USD: { base_amount: 990, duration_days: 365 }, CNY: { base_amount: 6990, duration_days: 365 } };
    let stripeEnabled = false;
    let entitlement = { active: false, plan: 'free', expires_at: null };
    let orders = [];
    let appliedQuote = null;
    let couponDraft = '';
    let activePendingOrder = null;

    async function run(fn) {
      if (busy) return;
      busy = true;
      loading.hidden = false;
      status.textContent = '';
      try {
        await fn();
      } catch (error) {
        status.textContent = window.HomeI18n?.translate(error.message) || error.message;
      } finally {
        busy = false;
        loading.hidden = true;
      }
    }

    async function loadAll() {
      const [planRes, orderRes] = await Promise.all([
        window.homeApp.api('billing/plans'),
        window.homeApp.api('billing/orders'),
      ]);
      plans = planRes.plans || plans;
      stripeEnabled = Boolean(planRes.stripe_enabled);
      entitlement = planRes.entitlement || entitlement;
      orders = orderRes.data || [];
      if (options.highlightOrderId) {
        const hit = orders.find(o => o.id === options.highlightOrderId);
        if (hit && hit.status === 'paid') {
          status.textContent = L('支付已完成，Home Pro 权益已解锁！', 'Payment complete! Home Pro is now active.');
        }
        options.highlightOrderId = '';
      }
      render();
    }

    async function applyCoupon(code) {
      const clean = String(code || '').trim().toUpperCase();
      couponDraft = clean;
      if (!clean) {
        appliedQuote = null;
        render();
        return;
      }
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
      const res = await window.homeApp.api('billing/checkout', {
        method: 'POST',
        body: JSON.stringify({
          currency,
          ...(appliedQuote?.coupon?.code ? { coupon_code: appliedQuote.coupon.code } : {}),
        }),
      });
      if (res.checkout_url) {
        window.location.href = res.checkout_url;
        return;
      }
      if (res.unlocked) {
        appliedQuote = null;
        couponDraft = '';
        activePendingOrder = null;
        await loadAll();
        status.textContent = L('兑换成功！Home Pro 权益已立即解锁（有效期 365 天）。', 'Redeemed! Home Pro is now unlocked for 365 days.');
        return;
      }
      activePendingOrder = res.order;
      await loadAll();
      status.textContent = L(
        `订单 ${res.order.id} 已创建，请按下方指引完成支付后即可解锁 Pro。`,
        `Order ${res.order.id} created. Complete payment below to unlock Pro.`
      );
    }

    function render() {
      body.replaceChildren();
      const baseAmount = plans[currency]?.base_amount ?? (currency === 'USD' ? 990 : 6990);
      const quoteMatches = appliedQuote && appliedQuote.currency === currency;
      const finalAmount = quoteMatches ? appliedQuote.final_amount : baseAmount;
      const discountPercent = quoteMatches ? appliedQuote.discount_percent : 0;

      // 1. Entitlement & Benefits header
      const hero = el('div', null, { className: 'pro-intro billing-hero' });
      hero.append(
        el('strong', entitlement.active
          ? L(`Home Pro 已生效（到期：${fmtDate(entitlement.expires_at)}）`, `Home Pro Active (Expires: ${fmtDate(entitlement.expires_at)})`)
          : L('解锁 Home Pro 年付版', 'Unlock Home Pro Annual')),
        el('p', entitlement.active
          ? L('你已拥有全部 Pro 权益：BlueLock 蓝牙离身锁屏、失效链接检测与 35 天自动备份。续费或兑换优惠码将在当前到期日顺延 365 天。',
              'You have full Pro access: BlueLock, Link Checker, and 35-day Automatic Backups. Renewing extends your expiry by 365 days.')
          : L('一次开通，全年畅用全部 Pro 工具：BlueLock 蓝牙离身锁屏、失效链接检测、35 天自动备份与恢复。待办、备忘、书签整理与插件持续免费。',
              'Unlock all Pro tools for 1 year: BlueLock, Link Checker, and 35-day Automatic Backups. Tasks, notes, organizer and Chrome extension stay free.'))
      );
      body.append(hero);

      // 2. Fixed Annual Pricing Selector (USD $9.9 / CNY ¥69.9)
      const planRow = el('div', null, { className: 'billing-plans' });
      for (const [code, label, priceText, sub] of [
        ['CNY', L('人民币年付', 'Annual (CNY)'), '¥69.9', L('每年 · 365 天', 'per year · 365 days')],
        ['USD', L('美元年付', 'Annual (USD)'), '$9.9', L('每年 · 365 天', 'per year · 365 days')],
      ]) {
        const card = el('button', null, {
          type: 'button',
          className: `billing-plan-card${currency === code ? ' active' : ''}`,
          onclick: () => {
            if (currency === code) return;
            currency = code;
            if (couponDraft) run(() => applyCoupon(couponDraft));
            else { appliedQuote = null; render(); }
          },
        });
        card.append(
          el('span', label, { className: 'billing-plan-label' }),
          el('strong', priceText, { className: 'billing-plan-price' }),
          el('small', sub)
        );
        planRow.append(card);
      }
      body.append(planRow);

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
      couponInput.oninput = () => { couponDraft = couponInput.value.toUpperCase(); couponInput.value = couponDraft; };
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
      body.append(couponBox);

      // 4. Price Summary + Checkout CTA
      const summary = el('div', null, { className: 'billing-summary' });
      const priceLine = el('div', null, { className: 'billing-summary-row' });
      priceLine.append(el('span', L('实付金额（1 年 / 365 天）', 'Total due (1 year / 365 days)')));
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
        : stripeEnabled
          ? L(`立即支付 ${fmtMoney(finalAmount, currency)} 并解锁 Pro`, `Pay ${fmtMoney(finalAmount, currency)} & Unlock Pro`)
          : L(`生成订单（${fmtMoney(finalAmount, currency)}）`, `Create Order (${fmtMoney(finalAmount, currency)})`);
      const cta = btn(ctaText, () => run(checkout), 'billing-cta');
      summary.append(cta);
      body.append(summary);

      // 5. Pending Manual Order Payment Guide
      const pendingOrder = activePendingOrder || orders.find(o => o.status === 'pending' && o.provider === 'manual');
      if (pendingOrder && pendingOrder.status === 'pending' && pendingOrder.provider === 'manual') {
        const guide = el('div', null, { className: 'billing-manual-box' });
        guide.append(
          el('strong', L(`待支付订单：${pendingOrder.id}`, `Pending Order: ${pendingOrder.id}`)),
          el('p', L(
            `应付金额：${fmtMoney(pendingOrder.final_amount, pendingOrder.currency)}${pendingOrder.coupon_code ? `（已用优惠码 ${pendingOrder.coupon_code}，${pendingOrder.discount_percent}% OFF）` : ''}。转账或付款时请备注订单号「${pendingOrder.id}」，管理员核对收款后点击确认即可自动为你解锁 365 天 Pro 权益。`,
            `Amount due: ${fmtMoney(pendingOrder.final_amount, pendingOrder.currency)}${pendingOrder.coupon_code ? ` (coupon ${pendingOrder.coupon_code}, ${pendingOrder.discount_percent}% OFF)` : ''}. Include order ID "${pendingOrder.id}" in your payment note; once confirmed, Pro unlocks automatically for 365 days.`
          ))
        );
        const guideBtns = el('div', null, { className: 'billing-guide-actions' });
        guideBtns.append(
          btn(L('刷新解锁状态', 'Refresh unlock status'), () => run(loadAll)),
          btn(L('取消此订单', 'Cancel order'), () => run(async () => {
            await window.homeApp.api(`billing/orders/${pendingOrder.id}/cancel`, { method: 'POST', body: '{}' });
            activePendingOrder = null;
            await loadAll();
            status.textContent = L('订单已取消。', 'Order canceled.');
          }))
        );
        guide.append(guideBtns);
        body.append(guide);
      }

      // 6. Order History
      if (orders.length) {
        const historyHead = el('h3', L('我的 Pro 订单', 'My Pro Orders'), { className: 'billing-section-title' });
        body.append(historyHead);
        const list = el('div', null, { className: 'billing-orders' });
        for (const item of orders.slice(0, 8)) {
          const row = el('div', null, { className: 'data-row' });
          const label = `${item.id} · ${fmtMoney(item.final_amount, item.currency)}${item.coupon_code ? ` (${item.coupon_code} -${item.discount_percent}%)` : ''}`;
          row.append(
            el('span', label),
            el('small', `${statusLabel(item.status)} · ${new Date(item.created_at).toLocaleDateString()}`)
          );
          if (item.status === 'pending') {
            row.append(btn(L('取消', 'Cancel'), () => run(async () => {
              await window.homeApp.api(`billing/orders/${item.id}/cancel`, { method: 'POST', body: '{}' });
              if (activePendingOrder?.id === item.id) activePendingOrder = null;
              await loadAll();
            })));
          }
          list.append(row);
        }
        body.append(list);
      }
    }

    run(loadAll);
  }

  dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
  window.HomeBilling = { open };

  // Support deep links from BlueLock / Stripe return (/?upgrade=pro or /?pro_order=...)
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
